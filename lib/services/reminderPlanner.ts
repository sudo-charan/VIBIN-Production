import type { Activity } from '@/types/activity';

const MINUTE = 60_000;
const offsets = [
  { minutes: 1440, label: 'tomorrow' },
  { minutes: 120, label: 'in two hours' },
  { minutes: 30, label: 'in 30 minutes' },
] as const;

export type PlannedReminder = {
  activityId: string;
  title: string;
  locality: string;
  label: string;
  at: number;
  reminderKey: string;
};

/** Max 18 * 3 = 54 scheduled reminders; stays under common OS scheduling limits. */
export function planActivityReminders(
  activities: readonly Activity[],
  eligibleActivityIds: ReadonlySet<string>,
  now: number,
): PlannedReminder[] {
  return activities
    .filter(a =>
      eligibleActivityIds.has(a.id) && a.status === 'published' &&
      Number.isFinite(Date.parse(a.startsAt)) && Date.parse(a.startsAt) > now,
    )
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .slice(0, 18)
    .flatMap(a => offsets.flatMap(offset => {
      const at = Date.parse(a.startsAt) - offset.minutes * MINUTE;
      return at > now + 5000 ? [{
        activityId: a.id, title: a.title, locality: a.location, label: offset.label,
        at, reminderKey: `${a.id}:${a.startsAt}:${offset.minutes}`,
      }] : [];
    }));
}
