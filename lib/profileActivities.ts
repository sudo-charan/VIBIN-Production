import type { Activity } from '@/types/activity';
import type { ActivityMembership } from '@/types/membership';

export const activityTabs = ['Hosted', 'Joined', 'Past', 'Cancelled'] as const;
export type ActivityTab = typeof activityTabs[number];

export function groupProfileActivities<T extends Pick<Activity, 'id' | 'hostId' | 'status' | 'startsAt'>>(
  activities: readonly T[],
  memberships: readonly Pick<ActivityMembership, 'activityId' | 'userId' | 'status'>[],
  userId: string,
  now: number,
) {
  const approved = new Set<string>();
  const cancelled = new Set<string>();
  for (const member of memberships) {
    if (member.userId !== userId) continue;
    if (member.status === 'approved') approved.add(member.activityId);
    if (member.status === 'cancelled') cancelled.add(member.activityId);
  }

  const tabs: Record<ActivityTab, T[]> = { Hosted: [], Joined: [], Past: [], Cancelled: [] };
  // Profile totals include historical plans even when their tabs show upcoming plans.
  let hostedCount = 0;
  const joined = new Set<string>();
  for (const activity of activities) {
    const mine = activity.hostId === userId;
    const accepted = approved.has(activity.id);
    if (mine) hostedCount++;
    else if (accepted) joined.add(activity.id);

    if (activity.status === 'completed') {
      if (mine || accepted) tabs.Past.push(activity);
    } else if (activity.status === 'cancelled') {
      if (mine || cancelled.has(activity.id)) tabs.Cancelled.push(activity);
    } else if (mine) {
      tabs.Hosted.push(activity);
    } else if (accepted && activity.status === 'published' && Date.parse(activity.startsAt) > now) {
      tabs.Joined.push(activity);
    }
  }
  return { tabs, hostedCount, joinedCount: joined.size };
}
