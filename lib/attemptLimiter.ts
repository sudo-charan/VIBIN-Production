type Options = {
  maxFailures?: number;
  baseLockMs?: number;
  maxLockMs?: number;
  now?: () => number;
};

/**
 * Client-side brake for repeated failed sign-ins. Supabase enforces the real rate limit on the
 * server; this keeps the UI from hammering it and discourages password guessing from a stolen phone.
 */
export function createAttemptLimiter({
  maxFailures = 5,
  baseLockMs = 30_000,
  maxLockMs = 300_000,
  now = Date.now,
}: Options = {}) {
  let failures = 0;
  let lockouts = 0;
  let lockedUntil = 0;

  return {
    /** Milliseconds left on the current lock, or 0 when another attempt is allowed. */
    remainingLockMs() {
      return Math.max(0, lockedUntil - now());
    },
    recordFailure() {
      failures += 1;
      if (failures < maxFailures) return;
      failures = 0;
      lockedUntil = now() + Math.min(baseLockMs * 2 ** lockouts, maxLockMs);
      lockouts += 1;
    },
    reset() {
      failures = 0;
      lockouts = 0;
      lockedUntil = 0;
    },
  };
}
