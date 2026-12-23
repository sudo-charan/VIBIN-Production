import { withReadDeadline } from '@/lib/services/readDeadline';

afterEach(() => jest.useRealTimers());

test('a stalled eligibility request reaches a recoverable deadline', async () => {
  jest.useFakeTimers();
  const request = withReadDeadline(new Promise<never>(() => {}), 100);
  const assertion = expect(request).rejects.toThrow('Check your connection');
  await jest.advanceTimersByTimeAsync(100);
  await assertion;
  expect(jest.getTimerCount()).toBe(0);
});

test('a successful read clears the pending timer', async () => {
  jest.useFakeTimers();
  await expect(withReadDeadline(Promise.resolve(true))).resolves.toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});
