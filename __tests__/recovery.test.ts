import { diagnostics, resetDiagnostics } from '@/lib/diagnostics';
import { createRefreshQueue } from '@/lib/refresh';
import { createBackendServices, type RpcClient } from '@/lib/services/backendServices';
import { readRpc } from '@/lib/services/readRpc';
import { toActivity } from '@/lib/services/mappers';

jest.mock('@/lib/uuid', () => ({ newId: () => 'message-id' }));

const ok = { data: [], error: null };
const offline = { data: null, error: { message: 'TypeError: Network request failed' } };

beforeEach(() => {
  jest.useFakeTimers();
  resetDiagnostics();
});

afterEach(() => {
  jest.useRealTimers();
});

test('a stalled snapshot releases the refresh queue and a manual retry succeeds', async () => {
  const abort = jest.fn();
  const stalled = Object.assign(new Promise<never>(() => {}), {
    abortSignal(signal: AbortSignal) {
      signal.addEventListener('abort', abort);
      return this;
    },
  });
  const rpc = jest.fn().mockReturnValueOnce(stalled).mockResolvedValue({
    data: { activities: [], memberships: [], chats: [], blockedUsers: [] }, error: null,
  });
  const services = createBackendServices({ rpc });
  const results: boolean[] = [];
  const queue = createRefreshQueue(async () => { results.push((await services.snapshot()).ok); });
  const first = queue.request();
  await jest.advanceTimersByTimeAsync(15_000);
  await first;
  expect(abort).toHaveBeenCalledTimes(1);
  expect(rpc).toHaveBeenCalledTimes(1);
  await queue.request();
  expect(results).toEqual([false, true]);
  expect(diagnostics().readTimeouts).toBe(1);
});

test('chat recovers after a transient failure and preserves pagination arguments', async () => {
  const rpc = jest.fn().mockResolvedValueOnce(offline).mockResolvedValue(ok);
  const result = createBackendServices({ rpc }).chats.messages('plan', { id: 'm', createdAt: '2026-01-01' });
  await jest.advanceTimersByTimeAsync(500);
  expect(await result).toEqual({ ok: true, data: [] });
  expect(rpc.mock.calls[1]).toEqual(rpc.mock.calls[0]);
  expect(diagnostics()).toMatchObject({ retries: 1, recovered: 1 });
  expect(jest.getTimerCount()).toBe(0);
});

test('discovery retries a rejected network request only once', async () => {
  const rpc = jest.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(offline);
  const result = readRpc({ rpc }, 'list_discovery_page');
  await jest.advanceTimersByTimeAsync(500);
  expect(await result).toEqual(offline);
  expect(rpc).toHaveBeenCalledTimes(2);
  expect(diagnostics().recovered).toBe(0);
});

test('permission errors are not retried and raw details stay private', async () => {
  const rpc = jest.fn().mockResolvedValue({ data: null, error: { code: '42501', message: 'private details' } });
  const result = await createBackendServices({ rpc }).chats.messages('plan');
  expect(result.ok).toBe(false);
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(JSON.stringify([result, diagnostics()])).not.toContain('private details');
});

test('a send that lost its response is never replayed automatically', async () => {
  const rpc = jest.fn().mockResolvedValue(offline);
  const result = await createBackendServices({ rpc }).chats.send('plan', 'private text', 'm');
  expect(result.ok).toBe(false);
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(diagnostics().retries).toBe(0);
});

test('invalid dates and malformed messages cannot silently replace loaded data', async () => {
  const row = { id: 'a', startsAt: 'invalid', endsAt: 'invalid' };
  expect(toActivity(row)).toBeNull();
  const client: RpcClient = { rpc: async name => ({
    data: name === 'get_app_snapshot' ? { activities: [row], memberships: [], chats: [], blockedUsers: [] } : [null],
    error: null,
  }) };
  const services = createBackendServices(client);
  expect((await services.snapshot()).ok).toBe(false);
  expect((await services.chats.messages('plan')).ok).toBe(false);
  expect(diagnostics().invalidResponses).toBe(2);
  resetDiagnostics();
  expect(diagnostics().invalidResponses).toBe(0);
});
