import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// An internal operator tool, never called by the mobile app or by the public
// scheduler. An independent approval in the database is always required.
Deno.serve(async request => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL'), service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !service) return json({ error: 'Not configured' }, 503);
  const supplied = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!supplied || supplied !== service) return json({ error: 'Unauthorized' }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid request' }, 400); }
  if (typeof body?.requestId !== 'string' || !UUID.test(body.requestId) ||
      body.confirmation !== 'PROCESS APPROVED DELETION') return json({ error: 'Explicit request confirmation required' }, 400);

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const lease = crypto.randomUUID();
  const { data, error } = await admin.rpc('claim_reviewed_deletion', { p_request: body.requestId, p_lease: lease });
  if (error) return json({ error: 'Unable to claim request' }, 503);
  const job = data?.[0];
  if (!job) return json({ error: 'Request not approved, already completed, or being processed' }, 409);
  const update = async (patch: Record<string, unknown>) => {
    const { data, error } = await admin.from('account_deletion_requests').update({
      ...patch, cleanup_lease_id: null, cleanup_lease_until: null,
    }).eq('id', job.id).eq('cleanup_lease_id', lease).select('id').maybeSingle();
    if (error || !data) throw new Error('LEASE_LOST');
  };
  try {
    if (job.user_id) {
      const { data: prepared, error: prepareError } = await admin.rpc('prepare_reviewed_deletion', {
        p_request: job.id, p_lease: lease,
      });
      if (prepareError || prepared !== true) throw new Error('CONTENT_CLEANUP');
      // Current avatar policy permits precisely one canonical JPEG per account.
      // Remove via Storage API, not storage.objects SQL, so the actual blob is erased.
      const bucket = admin.storage.from('vibin-avatars');
      const { error: storageError } = await bucket.remove([job.user_id + '/avatar.jpg']);
      if (storageError) throw new Error('STORAGE_CLEANUP');
      const { data: remaining, error: remainingError } = await bucket.list(job.user_id, { limit: 1 });
      // Fail closed on any unexpected older object; an operator must inspect it.
      if (remainingError || remaining?.length) throw new Error('STORAGE_CLEANUP');
      const { error: authError } = await admin.auth.admin.deleteUser(job.user_id, false);
      if (authError) throw new Error('AUTH_DELETE');
    }
    // auth.users FK clears user_id on successful hard deletion. If the worker
    // crashed just after Auth cleanup, the next approved retry finishes the row.
    const { data: verified, error: checkError } = await admin.from('account_deletion_requests')
      .select('user_id').eq('id', job.id).single();
    if (checkError || verified?.user_id !== null) throw new Error('VERIFY_DELETION');
    await update({ status: 'completed', processed_at: new Date().toISOString(), last_error_code: null });
    return json({ completed: true, requestId: job.id });
  } catch (error) {
    const safeCodes = ['STORAGE_CLEANUP', 'CONTENT_CLEANUP', 'AUTH_DELETE', 'VERIFY_DELETION'];
    const code = error instanceof Error && safeCodes.includes(error.message) ? error.message : 'CLEANUP_FAILED';
    try { await update({ status: 'external_cleanup_pending', last_error_code: code }); } catch { /* lease expires */ }
    return json({ error: 'Deletion remains disabled and can be retried by an operator' }, 503);
  }
});
