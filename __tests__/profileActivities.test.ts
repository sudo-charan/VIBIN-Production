import { groupProfileActivities } from '@/lib/profileActivities';
import { indiaDateInput, indiaTimeInput, parseIndiaDateTime } from '@/constants/dateTime';
import type { ActivityStatus } from '@/types/activity';
import type { MembershipStatus } from '@/types/membership';

const start = '2027-01-01T00:00:00Z';
const now = Date.parse(start) - 1;
const plan = (id: string, status: ActivityStatus, hostId = 'other') => ({ id, status, hostId, startsAt: start });
const member = (activityId: string, status: MembershipStatus, userId = 'me') => ({ activityId, status, userId });

test('host totals include historical plans while Hosted excludes them', () => {
  const draft = plan('a', 'draft', 'me');
  const past = plan('b', 'completed', 'me');
  const cancelled = plan('c', 'cancelled', 'me');
  const result = groupProfileActivities([draft, past, cancelled], [member('a', 'approved')], 'me', now);
  expect(result).toEqual({
    hostedCount: 3, joinedCount: 0,
    tabs: { Hosted: [draft], Joined: [], Past: [past], Cancelled: [cancelled] },
  });
});

test('joined totals count unique approved activities while Joined only shows future plans', () => {
  const future = plan('a', 'published');
  const past = plan('b', 'completed');
  const memberships = [member('a', 'approved'), member('a', 'approved'), member('b', 'approved')];
  const result = groupProfileActivities([future, past], memberships, 'me', now);
  expect(result.joinedCount).toBe(2);
  expect(result.tabs.Joined).toEqual([future]);
  expect(result.tabs.Past).toEqual([past]);
  expect(groupProfileActivities([future], memberships, 'me', now + 1).tabs.Joined).toEqual([]);
});

test('other members and pending requests do not populate personal tabs', () => {
  const cancelled = plan('a', 'cancelled');
  const result = groupProfileActivities(
    [cancelled, plan('b', 'published'), plan('c', 'cancelled')],
    [member('a', 'cancelled'), member('b', 'pending'), member('b', 'approved', 'other'), member('c', 'cancelled', 'other')],
    'me', now,
  );
  expect(result.tabs).toEqual({ Hosted: [], Joined: [], Past: [], Cancelled: [cancelled] });
  expect(result.joinedCount).toBe(0);
});

test.each([
  ['2026-12-31T18:30:00.000Z', '2027-01-01', '00:00'],
  ['2028-02-29T18:29:00.000Z', '2028-02-29', '23:59'],
])('edit inputs round-trip India time for %s', (iso, date, time) => {
  expect(indiaDateInput(iso)).toBe(date);
  expect(indiaTimeInput(iso)).toBe(time);
  expect(parseIndiaDateTime(date, time)?.toISOString()).toBe(iso);
});
