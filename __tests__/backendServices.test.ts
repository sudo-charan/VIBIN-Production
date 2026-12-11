import { createBackendServices, type RpcClient } from '@/lib/services/backendServices';

jest.mock('@/lib/uuid', () => ({ newId: () => '00000000-0000-4000-8000-000000000001' }));

const row = {
  id: 'a1',
  title: 'T',
  startsAt: '2026-12-13T04:00:00Z',
  endsAt: '2026-12-13T06:00:00Z',
};

function fake(handler: (fn: string, args?: Record<string, unknown>) => { data?: unknown; error?: unknown; }) {
  const calls: { fn: string; args?: Record<string, unknown>; }[] = [];
  const client: RpcClient = {
    rpc: async (fn, args) => {
      calls.push({ fn, args });
      const { data = null, error = null } = handler(fn, args);
      return { data, error: error as never };
    },
  };
  return { client, calls };
}

describe('backend services', () => {
  it('creates an activity with a client-generated id and refreshes afterwards', async () => {
    const { client, calls } = fake(() => ({ data: row }));
    const onChange = jest.fn(async () => { });
    const services = createBackendServices(client, onChange);
    const result = await services.activities.create(
      {
        title: 'T',
        description: 'D',
        category: 'Food',
        location: 'Puttur',
        exactVenue: 'Cafe',
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        maxParticipants: 5,
        joinPolicy: 'automatic',
      },
      true,
    );
    expect(result.ok).toBe(true);
    expect(calls[0].fn).toBe('create_activity');
    expect(calls[0].args).toMatchObject({ p_id: '00000000-0000-4000-8000-000000000001', p_publish: true });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('does not report a committed mutation as failed when refresh throws', async () => {
    const { client } = fake(() => ({ data: row }));
    const onChange = jest.fn(async () => {
      throw new Error('Temporary refresh failure');
    });
    const result = await createBackendServices(client, onChange).activities.publish('a1');
    expect(result.ok).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('returns a friendly error and does not refresh when the database refuses', async () => {
    const { client } = fake(() => ({ error: { code: 'P0001', message: 'ACTIVITY_FULL' } }));
    const onChange = jest.fn(async () => { });
    const result = await createBackendServices(client, onChange).memberships.requestJoin('a1');
    expect(result).toEqual({ ok: false, error: 'This activity is full.' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('surfaces a safe permission error instead of silently losing the feed', async () => {
    const { client } = fake(() => ({ error: { code: '42501', message: 'permission denied for schema auth' } }));
    const result = await createBackendServices(client).snapshot();
    expect(result).toEqual({
      ok: false,
      error: 'VIBIN could not load your data because of a server permission problem. Please try again shortly or contact support.',
    });
  });

  it('turns thrown network errors into results', async () => {
    const client: RpcClient = {
      rpc: async () => {
        throw new TypeError('Network request failed');
      },
    };
    const result = await createBackendServices(client).chats.messages('a1');
    expect(result.ok).toBe(false);
  });

  it('sends chat messages with the supplied idempotency id', async () => {
    const { client, calls } = fake(() => ({
      data: { id: 'm1', senderName: 'Me', mine: true, text: 'hi', createdAt: '2026-12-09T10:00:00Z' },
    }));
    const result = await createBackendServices(client).chats.send('a1', 'hi', 'client-id');
    expect(result.ok).toBe(true);
    expect(calls[0]).toEqual({
      fn: 'send_message',
      args: { p_id: 'client-id', p_activity_id: 'a1', p_body: 'hi' },
    });
  });

  it('loads the snapshot in one RPC and rejects malformed responses', async () => {
    const ok = fake(() => ({ data: { activities: [row], memberships: [], chats: [], blockedUsers: [] } }));
    const snapshot = await createBackendServices(ok.client).snapshot();
    expect(ok.calls.map(c => c.fn)).toEqual(['get_app_snapshot']);
    expect(snapshot.ok && snapshot.data.activities).toHaveLength(1);
    const bad = fake(() => ({ data: [] }));
    expect((await createBackendServices(bad.client).snapshot()).ok).toBe(false);
  });
  it('passes the chat cursor to the authorized page RPC', async () => {
    const { client, calls } = fake(() => ({ data: [] }));
    await createBackendServices(client).chats.messages('a1', { id: 'm1', createdAt: '2026-12-09T10:00:00Z' });
    expect(calls[0]).toEqual({ fn: 'get_chat_messages_page', args: { p_activity_id: 'a1', p_before_id: 'm1', p_before_at: '2026-12-09T10:00:00Z' } });
  });

  it('submits reports with the reason code', async () => {
    const { client, calls } = fake(() => ({ data: 'r1' }));
    const result = await createBackendServices(client).moderation.report('message', 'm1', 'spam', 'details');
    expect(result.ok).toBe(true);
    expect(calls[0].args).toEqual({
      p_target_type: 'message',
      p_target_id: 'm1',
      p_reason: 'spam',
      p_details: 'details',
    });
  });
});
