import { createAttemptLimiter } from '@/lib/attemptLimiter';

describe('createAttemptLimiter', () => {
  const setup = () => {
    let time = 0;
    const limiter = createAttemptLimiter({ maxFailures: 3, baseLockMs: 1000, maxLockMs: 3000, now: () => time });
    return {
      limiter,
      advance: (ms: number) => {
        time += ms;
      },
    };
  };

  it('allows attempts until the failure limit', () => {
    const { limiter } = setup();
    limiter.recordFailure();
    limiter.recordFailure();
    expect(limiter.remainingLockMs()).toBe(0);
    limiter.recordFailure();
    expect(limiter.remainingLockMs()).toBe(1000);
  });

  it('unlocks after the delay and doubles the next lock up to the cap', () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < 3; i += 1) limiter.recordFailure();
    advance(1000);
    expect(limiter.remainingLockMs()).toBe(0);
    for (let i = 0; i < 3; i += 1) limiter.recordFailure();
    expect(limiter.remainingLockMs()).toBe(2000);
    advance(2000);
    for (let i = 0; i < 3; i += 1) limiter.recordFailure();
    expect(limiter.remainingLockMs()).toBe(3000);
  });

  it('reset clears everything', () => {
    const { limiter } = setup();
    for (let i = 0; i < 3; i += 1) limiter.recordFailure();
    limiter.reset();
    expect(limiter.remainingLockMs()).toBe(0);
  });
});
