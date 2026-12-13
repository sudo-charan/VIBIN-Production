import type { Activity } from '@/types/activity';

// list_activities returns the first 200 discovery rows plus personal activities
// in (starts_at, id) order. Later personal rows must never advance this cursor.
// Counting expired published rows conservatively allows overlap without gaps.
export function discoveryCursor(rows: Pick<Activity, 'id' | 'startsAt' | 'status'>[]) {
  const published = rows.filter(row => row.status === 'published');
  const last = published[Math.min(200, published.length) - 1];
  return last ? { startsAt: last.startsAt, id: last.id } : null;
}

// A change during a read needs one fresh read after it. Passive refreshes
// (timers and initial subscriptions) can share the existing request.
export function createRefreshQueue(read: () => Promise<void>) {
  let running: Promise<void> | null = null;
  let again = false;
  function request(changed = true): Promise<void> {
    if (running) {
      if (changed) again = true;
      return running;
    }
    running = Promise.resolve().then(async () => {
      try {
        do {
          again = false;
          await read();
        } while (again);
      } finally {
        running = null;
      }
    });
    return running;
  }
  return { request, cancelPending: () => { again = false; } };
}
