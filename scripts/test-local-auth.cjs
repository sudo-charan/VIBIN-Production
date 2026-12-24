'use strict';

// This test may only target a disposable Supabase CLI stack on loopback.
// No hosted project URL, credentials, or real users can enter this test.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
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
  } finally {
    await Promise.all([mainAuth, isolated, verify].map(auth => auth.signOut({ scope: 'local' }).catch(() => undefined)));
  }
}

main().catch(error => {
  // Print assertion messages only; do not dump SDK response/session objects.
  console.error(error instanceof assert.AssertionError ? error.message : 'Local auth validation failed.');
  process.exitCode = 1;
});
