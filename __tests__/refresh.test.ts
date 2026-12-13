import { createRefreshQueue, discoveryCursor } from '@/lib/refresh';

const row = (id: number) => ({ id: String(id), startsAt: '2026-12-14T12:00:00Z', status: 'published' as const });

test('discovery starts after the snapshot window even with personal rows and tied dates', () => {
  const rows = Array.from({ length: 201 }, (_, index) => row(index + 1));
  expect(discoveryCursor([{ ...row(0), status: 'draft' }, ...rows])).toEqual({
    id: '200', startsAt: rows[199].startsAt,
  });
});

test('empty and partial discovery snapshots preserve the last published cursor', () => {
  expect(discoveryCursor([])).toBeNull();
  expect(discoveryCursor([row(1), { ...row(2), status: 'cancelled' }])?.id).toBe('1');
});

test('passive requests reuse the active read', async () => {
  const read = jest.fn(async () => undefined);
  const queue = createRefreshQueue(read);
  const first = queue.request();
  await Promise.resolve();
  expect(queue.request(false)).toBe(first);
  await first;
  expect(read).toHaveBeenCalledTimes(1);
});

test('multiple changes during a read trigger one follow-up without overlapping', async () => {
  let finish!: () => void;
  const read = jest.fn(async () => {}).mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
  const queue = createRefreshQueue(read);
  const first = queue.request();
  await Promise.resolve();
  queue.request();
  queue.request();
  expect(read).toHaveBeenCalledTimes(1);
  finish();
  await first;
  expect(read).toHaveBeenCalledTimes(2);
});

test('leaving a screen cancels pending work', async () => {
  const read = jest.fn(async () => undefined);
  const queue = createRefreshQueue(read);
  const first = queue.request();
  await Promise.resolve();
  queue.request();
  queue.cancelPending();
  await first;
  expect(read).toHaveBeenCalledTimes(1);
});

test('a rejected read does not prevent retry', async () => {
  const read = jest.fn(async () => undefined).mockRejectedValueOnce(Error('offline'));
  const queue = createRefreshQueue(read);
  await expect(queue.request()).rejects.toThrow('offline');
  await queue.request();
  expect(read).toHaveBeenCalledTimes(2);
});
