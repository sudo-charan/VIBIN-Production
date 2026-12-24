import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});
// This endpoint verifies the user's intent, disables the account and creates a
// durable request. Irreversible cleanup is a separate reviewed operation.
Deno.serve(async request => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return json({ error: 'Sign in required' }, 401);
  const url = Deno.env.get('SUPABASE_URL'), anon = Deno.env.get('SUPABASE_ANON_KEY'),
    service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !service) return json({ error: 'Server not configured' }, 503);
  let payload;
  try { payload = await request.json(); } catch { return json({ error: 'Invalid request' }, 400); }
  if (payload?.confirmation !== 'DELETE MY ACCOUNT' || typeof payload?.password !== 'string' ||
      !payload.password || payload.password.length > 1024) return json({ error: 'Password and deletion confirmation required' }, 400);
  try {
    const client = createClient(url, anon, { auth: { persistSession: false } });
    const { data: identity, error: identityError } = await client.auth.getUser(token);
    if (identityError || !identity.user?.email) return json({ error: 'Sign in again' }, 401);
    const { data: verified, error: passwordError } = await client.auth.signInWithPassword({
      email: identity.user.email, password: payload.password,
    });
    try {
      if (passwordError || verified.user?.id !== identity.user.id) {
        if (passwordError?.status === 429) return json({ error: 'Too many attempts. Wait and retry.' }, 429);
        return json({ error: 'Incorrect password' }, 403);
      }
      const admin = createClient(url, service, { auth: { persistSession: false } });
      const { data, error } = await admin.rpc('submit_verified_account_deletion', { p_user_id: identity.user.id });
      if (error || !data) return json({ error: 'Unable to submit deletion request' }, 503);
      // Disable access in the database first; revoke refresh tokens for all sessions.
      // Existing short-lived access JWTs still depend on database eligibility checks.
      if (verified.session) await client.auth.signOut({ scope: 'global' }).catch(() => undefined);
      return json({ requested: true, requestId: data, status: 'requested' });
    } finally {
      // Never leave the temporary password-verification session on an error.
      if (verified.session) await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
    }
  } catch { return json({ error: 'Unable to process deletion request. Retry shortly.' }, 503); }
});
