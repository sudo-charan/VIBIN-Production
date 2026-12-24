import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});
const titles: Record<string, string> = {
  join_request: 'New activity join request', approved: 'You have been approved',
  rejected: 'Membership request update', cancelled: 'Membership cancelled',
};
type Ticket = { status?: string; id?: string; details?: { error?: string } };
const expo = async (path: string, body: unknown) => {
  const response = await fetch('https://exp.host/--/api/v2/push/' + path, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error('Expo request failed');
  return (await response.json()).data;
};
function equalSecret(requestSecret: string, expected: string) {
  const a = new TextEncoder().encode(requestSecret), b = new TextEncoder().encode(expected);
  let difference = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) difference |= (a[i] ?? 0) ^ b[i];
  return difference === 0;
}
Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const secret = Deno.env.get('VIBIN_PUSH_DISPATCH_SECRET');
  if (!url || !key || !secret) return json({ error: 'Not configured' }, 503);
  if (!equalSecret(request.headers.get('x-vibin-dispatch-secret') ?? '', secret)) return json({ error: 'Unauthorized' }, 401);
  const admin = createClient(url, key, { auth: { persistSession: false } });
  const started = Date.now();
  const stats = { accepted: 0, skipped: 0, retried: 0, exhausted: 0, receiptsOk: 0, receiptsError: 0 };
  const invalidToken = async (recipient: string, token: string) => {
    const { error } = await admin.from('device_push_tokens').delete().eq('user_id', recipient).eq('token', token);
    if (error) throw error;
  };
  try {
    // Receipts are checked separately; provider acceptance is not device delivery.
    const { data: receipts, error: receiptError } = await admin.from('push_delivery_receipts')
      .select('receipt_id,recipient_id,token,created_at').is('checked_at', null)
      .lte('check_after', new Date().toISOString()).order('check_after').limit(100);
    if (receiptError) throw receiptError;
    if (receipts?.length) {
      const results = await expo('getReceipts', { ids: receipts.map(r => r.receipt_id) });
      for (const receipt of receipts) {
        const result: Ticket | undefined = results?.[receipt.receipt_id];
        const expired = Date.now() - Date.parse(receipt.created_at) > 24 * 60 * 60_000;
        if (result?.details?.error === 'DeviceNotRegistered') await invalidToken(receipt.recipient_id, receipt.token);
        const outcome = result?.status === 'ok' ? 'ok' : result?.status === 'error' ? 'error' : expired ? 'expired' : null;
        const { error } = await admin.from('push_delivery_receipts').update(outcome
          ? { outcome, checked_at: new Date().toISOString(), token: '' }
          : { check_after: new Date(Date.now() + 15 * 60_000).toISOString() })
          .eq('receipt_id', receipt.receipt_id).is('checked_at', null);
        if (error) throw error;
        if (outcome === 'ok') stats.receiptsOk++;
        if (outcome === 'error' || outcome === 'expired') stats.receiptsError++;
      }
    }
    const { error: cleanupError } = await admin.from('push_delivery_receipts').delete()
      .lt('checked_at', new Date(Date.now() - 7 * 24 * 60 * 60_000).toISOString());
    if (cleanupError) throw cleanupError;
    // Claim one job at a time. A crashed worker's lease expires automatically.
    while (Date.now() - started < 28_000) {
      const lease = crypto.randomUUID();
      const { data: claimed, error: claimError } = await admin.rpc('claim_push_delivery_job', { p_lease: lease });
      if (claimError) throw claimError;
      const job = claimed?.[0];
      if (!job) break;
      const accepted = new Set<string>(job.accepted_tokens);
      const update = async (values: Record<string, unknown>) => {
        const { error } = await admin.from('push_delivery_queue').update(values).eq('id', job.id).eq('lease_id', lease);
        if (error) throw error;
      };
      const finish = async () => {
        const outcome = accepted.size ? 'accepted' : 'skipped';
        await update({ outcome, delivered_at: new Date().toISOString(), last_error: null,
          accepted_tokens: [], lease_id: null, lease_until: null });
        stats[outcome]++;
      };
      try {
        const { data: payload, error } = await admin.rpc('get_push_delivery_payload', { p_job: job.id, p_lease: lease });
        if (error) throw error;
        if (!payload?.tokens?.length) { await finish(); continue; }
        const tokens: string[] = payload.tokens.slice(0, 100);
        const tickets: Ticket[] = await expo('send', tokens.map(token => ({
          to: token, sound: 'default', channelId: 'activity-updates',
          title: titles[payload.kind] ?? 'VIBIN update', body: 'Open VIBIN to view your activity update.',
          data: { activityId: payload.activityId, notificationId: payload.notificationId },
        })));
        if (!Array.isArray(tickets) || tickets.length !== tokens.length) throw new Error('Unexpected push tickets');
        let failure = false;
        for (let i = 0; i < tickets.length; i++) {
          const ticket = tickets[i], token = tokens[i];
          if (ticket?.status === 'ok' && typeof ticket.id === 'string') {
            // Persist acceptance before advancing to other tokens so retries avoid
            // resending successful tickets (network failures may still duplicate).
            accepted.add(token);
            await update({ accepted_tokens: [...accepted] });
            const { error: receiptError } = await admin.from('push_delivery_receipts').upsert({
              receipt_id: ticket.id, recipient_id: job.recipient_id, token,
            }, { onConflict: 'receipt_id', ignoreDuplicates: true });
            if (receiptError) throw receiptError;
          } else if (ticket?.details?.error === 'DeviceNotRegistered') {
            await invalidToken(job.recipient_id, token);
          } else failure = true;
        }
        if (failure) throw new Error('Push ticket failed');
        if (payload.tokens.length > tokens.length) {
          await update({ lease_id: null, lease_until: null });
          continue;
        }
        await finish();
      } catch {
        const attempts = job.attempts + 1;
        await update({ attempts, accepted_tokens: attempts >= 5 ? [] : [...accepted],
          next_attempt_at: new Date(Date.now() + Math.min(60, 2 ** attempts) * 60_000).toISOString(),
          outcome: attempts >= 5 ? 'exhausted' : null, last_error: 'Push dispatch attempt failed',
          lease_id: null, lease_until: null });
        if (attempts >= 5) stats.exhausted++; else stats.retried++;
      }
    }
    return json(stats);
  } catch {
    // Never log credentials, tokens, or provider payloads.
    return json({ error: 'Push worker unavailable', ...stats }, 503);
  }
});
