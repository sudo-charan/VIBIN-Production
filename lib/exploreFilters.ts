import { normalizeSearchText } from '@/constants/text';
import type { Activity } from '@/types/activity';

export const dateFilters = ['Any time', 'Today', 'Tomorrow', 'This weekend', 'Choose date'] as const;
export const approvalFilters = ['Any', 'Automatic', 'Manual'] as const;
export const sortOptions = ['Soonest', 'Recently added', 'For you'] as const;

export type DateFilter = (typeof dateFilters)[number];
export type ApprovalFilter = (typeof approvalFilters)[number];
export type SortOption = (typeof sortOptions)[number];

export type ExploreFilters = {
  categories: string[];
  date: DateFilter;
  /** YYYY-MM-DD, used when `date` is "Choose date". */
  customDate: string;
  onlyWithSpace: boolean;
  approval: ApprovalFilter;
  sortBy: SortOption;
  city: string;
  /** Optional user-selected interests; never transmitted by the filter helper. */
  interests?: string[];
  /** Activity categories the member previously joined; used locally for ranking. */
  preferredCategories?: string[];
};

const DAY_MS = 86_400_000;
const INDIA_TIME_ZONE = 'Asia/Kolkata';
const indiaDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: INDIA_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export const defaultFilters = (city: string): ExploreFilters => ({
  categories: [],
  date: 'Any time',
  customDate: '',
  onlyWithSpace: false,
  approval: 'Any',
  sortBy: 'Soonest',
  city,
});

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const startOf = (activity: Activity) => new Date(activity.startsAt).getTime();

/** True when two instants fall on the same calendar day in India. A string is treated as a YYYY-MM-DD day. */
export function isSameIndiaDay(isoDate: string, other: number | string) {
  const expected = typeof other === 'number' ? indiaDay.format(new Date(other)) : other;
  return indiaDay.format(new Date(isoDate)) === expected;
}

/** The Saturday and Sunday of the current weekend (today counts when it is Saturday or Sunday), as YYYY-MM-DD. */
export function currentWeekendDays(now: number): [string, string] {
  const [year, month, day] = indiaDay.format(new Date(now)).split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysUntilSaturday = weekday === 0 ? -1 : 6 - weekday;
  const format = (offset: number) => indiaDay.format(new Date(Date.UTC(year, month - 1, day + offset, 6, 30)));
  return [format(daysUntilSaturday), format(daysUntilSaturday + 1)];
}

/** Only published plans that have not started yet are shown to people browsing. */
export const isBrowsable = (activity: Activity, now: number) =>
  (activity.status ?? 'published') === 'published' && startOf(activity) > now;

function matchesDate(activity: Activity, filters: ExploreFilters, now: number) {
  switch (filters.date) {
    case 'Today':
      return isSameIndiaDay(activity.startsAt, now);
    case 'Tomorrow':
      return isSameIndiaDay(activity.startsAt, now + DAY_MS);
    case 'This weekend':
      return currentWeekendDays(now).some((day) => isSameIndiaDay(activity.startsAt, day));
    case 'Choose date':
      return Boolean(filters.customDate) && isSameIndiaDay(activity.startsAt, filters.customDate);
    default:
      return true;
  }
}

// Your own city is the default and shows every upcoming plan; choosing another place narrows the list to it.
function matchesCity(activity: Activity, city: string, profileCity: string) {
  const wanted = city.trim();
  return !wanted || sameText(wanted, profileCity) || activity.location.toLowerCase().includes(wanted.toLowerCase());
}

export function filterAndSortActivities(
  activities: Activity[],
  filters: ExploreFilters,
  profileCity: string,
  now: number,
): Activity[] {
  const matches = activities.filter((activity) => {
    if (!isBrowsable(activity, now)) return false;
    if (filters.categories.length > 0 && !filters.categories.includes(activity.category)) return false;
    if (!matchesCity(activity, filters.city, profileCity)) return false;
    if (!matchesDate(activity, filters, now)) return false;
    if (filters.approval === 'Automatic' && activity.joinPolicy === 'manual') return false;
    if (filters.approval === 'Manual' && activity.joinPolicy !== 'manual') return false;
    return !filters.onlyWithSpace || activity.participantCount < activity.maxParticipants;
  });

  if (filters.sortBy === 'For you') {
    const score = (a: Activity) => recommendationScore(a, filters.interests ?? [], filters.preferredCategories ?? []) +
      (profileCity.trim() && a.location.toLowerCase().includes(profileCity.trim().toLowerCase()) ? 3 : 0);
    return matches.sort((a, b) => score(b) - score(a) || startOf(a) - startOf(b));
  }
  if (filters.sortBy === 'Recently added') {
    return matches.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }
  return matches.sort((a, b) => startOf(a) - startOf(b));
}

export function countActiveFilters(filters: ExploreFilters, profileCity: string) {
  return (
    filters.categories.length +
    Number(filters.date !== 'Any time') +
    Number(filters.onlyWithSpace) +
    Number(filters.approval !== 'Any') +
    Number(filters.sortBy !== 'Soonest') +
    Number(Boolean(filters.city.trim()) && !sameText(filters.city, profileCity))
  );
}

export const matchesSearch = (activity: Activity, query: string) =>
  normalizeSearchText(`${activity.title} ${activity.description} ${activity.category} ${activity.location}`).includes(
    normalizeSearchText(query),
  );

/** Transparent interest-only ranking. Does not require profiling, AI services or private location. */
export function recommendationScore(activity: Activity, interests: readonly string[], preferredCategories: readonly string[] = []): number {
  const haystack = normalizeSearchText(`${activity.category} ${activity.title} ${activity.description}`);
  const matches = interests.filter((interest) => interest.trim() && haystack.includes(normalizeSearchText(interest)));
  const categoryPreference = preferredCategories.some(category => category.toLowerCase() === activity.category.toLowerCase()) ? 8 : 0;
  return Math.min(matches.length, 5) * 10 + categoryPreference + (activity.participantCount < activity.maxParticipants ? 1 : 0);
}
