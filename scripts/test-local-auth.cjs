'use strict';

// This test may only target a disposable Supabase CLI stack on loopback.
// No hosted project URL, credentials, or real users can enter this test.
const assert = require('node:assert/strict');
const { randomUUID, randomBytes, createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { createClient } = require('@supabase/supabase-js');

async function main() {
  const status = JSON.parse(execFileSync('npx', ['--no-install', 'supabase', 'status', '-o', 'json'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }));
  const url = status.API_URL;
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'http://127.0.0.1:54321', 'Expected only the ephemeral loopback stack');
  assert.equal(parsed.pathname, '/');
  assert.equal(parsed.username + parsed.password + parsed.search + parsed.hash, '');
  const key = status.PUBLISHABLE_KEY || status.ANON_KEY;
  assert.ok(typeof key === 'string' && key.length > 16 && !key.startsWith('sb_secret_'), 'Local public client key missing');

  const client = (label) => createClient(parsed.origin, key, {
    auth: { storageKey: 'vibin-fixture-' + label, autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  }).auth;
  const email = 'fixture-' + randomUUID() + '@example.com';
  const oldPassword = 'Initial9-' + randomUUID();
  const newPassword = 'Replacement9-' + randomUUID();
  const mainAuth = client('main');
  const isolated = client('temporary');
  const verify = client('verify');
  try {
    const weak = await mainAuth.signUp({ email, password: 'weak' });
    assert.equal(weak.error?.code, 'weak_password', 'Backend must reject weak passwords');
    const signup = await mainAuth.signUp({ email, password: oldPassword });
    assert.ok(!signup.error && signup.data.session && signup.data.user?.id, 'Synthetic local signup failed');
    const id = signup.data.user.id;

    const incorrect = await isolated.signInWithPassword({ email, password: 'wrong-password' });
    assert.ok(incorrect.error, 'An incorrect current password was accepted');
    const renewed = await isolated.signInWithPassword({ email, password: oldPassword });
    assert.ok(!renewed.error && renewed.data.session && renewed.data.user?.id === id, 'Fresh password verification failed');
    const updated = await isolated.updateUser({ password: newPassword });
    assert.ok(!updated.error && updated.data.user?.id === id, 'Fresh verified password change failed');
    const signedOut = await isolated.signOut({ scope: 'local' });
    assert.ok(!signedOut.error, 'Temporary sign-out failed');

    const revoked = await verify.signInWithPassword({ email, password: oldPassword });
    assert.ok(revoked.error, 'Previous password is still accepted');
    const successful = await verify.signInWithPassword({ email, password: newPassword });
    assert.ok(!successful.error && successful.data.session && successful.data.user?.id === id, 'New password did not work');
    console.log('Local Auth: weak password rejected, fresh current-password change accepted, previous password rejected, replacement verified.');

    // Email delivery is entirely local: read the default reset link from
    // Mailpit without printing a link, code, password or token.
    const verifier = randomBytes(32).toString('hex');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const callback = 'vibin-test://password-recovery';
    const headers = { apikey: key, 'Content-Type': 'application/json' };
    const send = await fetch(parsed.origin + '/auth/v1/recover?' + new URLSearchParams({ redirect_to: callback }), {
      method: 'POST', headers, body: JSON.stringify({
        email, code_challenge: challenge, code_challenge_method: 's256', gotrue_meta_security: {},
      }),
    });
    assert.ok(send.ok, 'Local PKCE reset request failed');
    const mail = 'http://127.0.0.1:54324/api/v1';
    let message;
    for (let attempt = 0; attempt < 20 && !message; attempt++) {
      const listing = await fetch(mail + '/messages');
      assert.ok(listing.ok, 'Local Mailpit unavailable');
      message = (await listing.json()).messages?.find(m => m.To?.some(t => t.Address === email));
      if (!message) await new Promise(resolve => setTimeout(resolve, 500));
    }
    assert.ok(message?.ID, 'No local password reset email received');
    const read = await fetch(mail + '/message/' + encodeURIComponent(message.ID));
    assert.ok(read.ok, 'Local reset email unavailable');
    const html = (await read.json()).HTML;
    const href = typeof html === 'string' && html.match(/href=["']([^"']*\/auth\/v1\/verify[^"']*)["']/i)?.[1];
    assert.ok(href, 'Default email must contain a verification link');
    const link = new URL(href.replace(/&amp;/g, '&'));
    assert.ok(link.origin === parsed.origin && link.pathname === '/auth/v1/verify', 'Reset link must point only to local Auth');
    const redeemed = await fetch(link, { redirect: 'manual' });
    const redirect = redeemed.headers.get('location');
    assert.ok(redirect?.startsWith(callback + '?'), 'Reset link did not return to the expected app callback');
    const code = new URL(redirect).searchParams.get('code');
    assert.ok(code && /^[A-Za-z0-9_-]{1,512}$/.test(code), 'PKCE callback was not an authorization code');
    const exchange = () => fetch(parsed.origin + '/auth/v1/token?grant_type=pkce', {
      method: 'POST', headers, body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    });
    const tokenResponse = await exchange();
    assert.ok(tokenResponse.ok, 'Local PKCE exchange failed');
    const { access_token, refresh_token } = await tokenResponse.json();
    const recovery = await isolated.setSession({ access_token, refresh_token });
    assert.ok(!recovery.error && recovery.data.session && recovery.data.user?.id === id, 'Recovery session did not match fixture account');
    const resetPassword = 'Reset9-' + randomUUID();
    const reset = await isolated.updateUser({ password: resetPassword });
    assert.ok(!reset.error && reset.data.user?.id === id, 'Recovery password update failed');
    assert.ok(!(await exchange()).ok, 'Recovery authorization code could be replayed');
    await isolated.signOut({ scope: 'local' });
    assert.ok((await verify.signInWithPassword({ email, password: newPassword })).error, 'Pre-reset password was still accepted');
    const confirmed = await verify.signInWithPassword({ email, password: resetPassword });
    assert.ok(!confirmed.error && confirmed.data.user?.id === id, 'Password from email recovery did not work');
    console.log('Local Auth: default recovery email, PKCE exchange, one-time callback and replacement password verified.');
  } finally {
    await Promise.all([mainAuth, isolated, verify].map(auth => auth.signOut({ scope: 'local' }).catch(() => undefined)));
  }
}

main().catch(error => {
  // Print assertion messages only; do not dump SDK response/session objects.
  console.error(error instanceof assert.AssertionError ? error.message : 'Local auth validation failed.');
  process.exitCode = 1;
});
