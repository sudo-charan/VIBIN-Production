import { recordEvent } from '@/lib/diagnostics';
import type { RpcClient } from './backendServices';

type ReadName = 'get_app_snapshot' | 'get_chat_messages_page' | 'list_discovery_page';
type Response = Awaited<ReturnType<RpcClient['rpc']>>;

function transient(error: unknown) {
  if (!error || typeof error !== 'object' || !('message' in error)) return false;
  if ('code' in error && error.code) return false;
  return typeof error.message === 'string' && /network request failed|failed to fetch|fetch failed|networkerror/i.test(error.message);
}

async function attempt(client: RpcClient, name: ReadName, args?: Record<string, unknown>): Promise<Response> {
  const request = client.rpc(name, args);
  const controller = new AbortController();
  const read = 'abortSignal' in request && typeof request.abortSignal === 'function'
    ? request.abortSignal(controller.signal) as PromiseLike<Response>
    : request;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        recordEvent('readTimeouts');
        reject(new Error('Network timeout'));
        controller.abort();
      }, 15_000);
    });
    return await Promise.race([read, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

// Never replay commands. The snapshot can also close expired requests, so it
// uses the deadline but leaves retry to the user or the next normal refresh.
export async function readRpc(client: RpcClient, name: ReadName, args?: Record<string, unknown>): Promise<Response> {
  try {
    const first = await attempt(client, name, args);
    if (name === 'get_app_snapshot' || !transient(first.error)) return first;
  } catch (error) {
    if (name === 'get_app_snapshot' || !transient(error)) throw error;
  }
  recordEvent('retries');
  await new Promise<void>(resolve => setTimeout(resolve, 500));
  const result = await attempt(client, name, args);
  if (!result.error) recordEvent('recovered');
  return result;
}
