import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

/**
 * VIBIN's private dispatch endpoint. Invoke from a trusted scheduler only.
 * Expo "ok" tickets mean accepted for delivery, NOT proof the OS displayed a notification.
 * Never put the service-role key or dispatcher secret into the mobile app.
 */
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const titles: Record<string, string> = {
  join_request: 'New activity join request',
  approved: 'You have been approved',
  rejected: 'Membership request update',
  cancelled: 'Membership cancelled',
};

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const secret = Deno.env.get('VIBIN_PUSH_DISPATCH_SECRET');
  if (!url || !serviceRole || !secret) return json({ error: 'Not configured' }, 503);
  if (request.headers.get('x-vibin-dispatch-secret') !== secret)
    return json({ error: 'Unauthorized' }, 401);

  const admin = createClient(url, serviceRole, { auth: { persistSession: false } });
  const { data: jobs, error: queueError } = await admin
    .from('push_delivery_queue')
    .select('id,notification_id,recipient_id,attempts')
    .is('delivered_at', null)
    .lte('next_attempt_at', new Date().toISOString())
    .lt('attempts', 5)
    .order('created_at', { ascending: true })
    .limit(30);

  if (queueError) return json({ error: 'Queue unavailable' }, 503);

  const deadline = Date.now() + 45_000;
  let accepted = 0;
  let skipped = 0;
  let retried = 0;
  for (const job of jobs ?? []) {
    // Leave enough time for the current provider request and queue update.
    // Unprocessed jobs remain queued for the next scheduled invocation.
    if (Date.now() + 25_000 >= deadline) break;
    const finish = async () => {
      const { error } = await admin.from('push_delivery_queue')
        .update({ delivered_at: new Date().toISOString(), last_error: null }).eq('id', job.id);
      if (error) throw error;
    };
    const retry = async () => {
      const attempts = job.attempts + 1;
      const { error } = await admin.from('push_delivery_queue').update({
        attempts,
        next_attempt_at: new Date(Date.now() + Math.min(60, 2 ** attempts) * 60_000).toISOString(),
        last_error: 'Push dispatch attempt failed; inspect server logs',
      }).eq('id', job.id);
      if (error) throw error;
      retried += 1;
    };

    try {
      // Queue writes can outlive a deletion request. Never notify non-active accounts.
      const { data: profile, error: profileError } = await admin.from('profiles')
        .select('account_status').eq('id', job.recipient_id).maybeSingle();
      if (profileError) throw profileError;
      if (profile?.account_status !== 'active') {
        await finish();
        skipped++;
        continue;
      }

      const { data: notice, error: noticeError } = await admin.from('membership_notifications')
        .select('id,kind,activity_id').eq('id', job.notification_id).maybeSingle();
      if (noticeError) throw noticeError;
      if (!notice) {
        await finish();
        skipped++;
        continue;
      }

      const { data: tokens, error: tokenError } = await admin.from('device_push_tokens')
        .select('token').eq('user_id', job.recipient_id);
      if (tokenError) throw tokenError;
      if (!tokens?.length) {
        await finish();
        skipped++;
        continue;
      }

      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(tokens.map(({ token }) => ({
          to: token,
          sound: 'default',
          title: titles[notice.kind] ?? 'VIBIN update',
          body: 'Open VIBIN to view your activity update.',
          data: { activityId: notice.activity_id, notificationId: notice.id },
        }))),
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) throw new Error('Expo push API did not accept the request');
      const result = await response.json();
      const tickets = Array.isArray(result.data) ? result.data : [result.data];
      if (tickets.length !== tokens.length) throw new Error('Expo returned an unexpected ticket count');

      let transientError = false;
      for (let index = 0; index < tickets.length; index++) {
        const ticket = tickets[index] as { status?: string; details?: { error?: string } } | null;
        if (ticket?.status === 'ok') continue;
        if (ticket?.details?.error === 'DeviceNotRegistered') {
          // Expo has explicitly invalidated this device address. Never retry it.
          const { error } = await admin.from('device_push_tokens').delete()
            .eq('user_id', job.recipient_id).eq('token', tokens[index].token);
          if (error) transientError = true;
        } else {
          transientError = true;
        }
      }
      if (transientError) throw new Error('At least one Expo ticket failed');
      await finish();
      accepted++;
    } catch {
      try { await retry(); } catch {
        return json({ error: 'Queue retry could not be recorded', accepted, skipped, retried }, 503);
      }
    }
  }

  // accepted is provider ticket acknowledgement, NOT confirmed device delivery.
  return json({ accepted, skipped, retried });
});

