import {
  countActiveFilters,
  currentWeekendDays,
  defaultFilters,
  filterAndSortActivities,
  isSameIndiaDay,
  matchesSearch,
} from '@/lib/exploreFilters';
import type { Activity } from '@/types/activity';

// Wednesday 2026-12-09 12:00 in India (06:30 UTC)
const NOW = Date.UTC(2026, 11, 9, 6, 30);

const make = (id: string, overrides: Partial<Activity> = {}): Activity =>
  ({
    id,
    title: `Plan ${id}`,
    description: 'A plan',
    category: 'Sports',
    location: 'Puttur',
    createdAt: new Date(NOW).toISOString(),
    startsAt: new Date(NOW + 86_400_000).toISOString(),
    participantCount: 1,
    maxParticipants: 5,
    status: 'published',
    ...overrides,
  }) as Activity;

describe('weekend and day helpers', () => {
  it('finds the coming Saturday and Sunday on a weekday', () =>
    expect(currentWeekendDays(NOW)).toEqual(['2026-12-12', '2026-12-13']));
  it('keeps the current weekend on Sunday', () =>
    expect(currentWeekendDays(Date.UTC(2026, 11, 13, 6, 30))).toEqual(['2026-12-12', '2026-12-13']));
  it('compares days in India time', () => {
    expect(isSameIndiaDay('2026-12-09T19:00:00.000Z', '2026-12-10')).toBe(true);
    expect(isSameIndiaDay('2026-12-09T05:00:00.000Z', NOW)).toBe(true);
  });
});

describe('filterAndSortActivities', () => {
  const base = defaultFilters('Puttur');

  it('hides past, unpublished and non-matching plans', () => {
    const list = [
      make('a'),
      make('past', { startsAt: new Date(NOW - 1000).toISOString() }),
      make('draft', { status: 'cancelled' } as Partial<Activity>),
      make('food', { category: 'Food' }),
    ];
    expect(filterAndSortActivities(list, { ...base, categories: ['Sports'] }, 'Puttur', NOW).map((a) => a.id)).toEqual([
      'a',
    ]);
  });

  it('shows everything for the profile city but narrows for another place', () => {
    const list = [make('a', { location: 'Kadri, Mangaluru' }), make('b', { location: 'Puttur' })];
    expect(filterAndSortActivities(list, base, 'Puttur', NOW)).toHaveLength(2);
    expect(filterAndSortActivities(list, { ...base, city: 'Mangaluru' }, 'Puttur', NOW).map((a) => a.id)).toEqual([
      'a',
    ]);
  });

  it('filters by date, space and approval', () => {
    const tomorrow = make('t');
    const later = make('l', {
      startsAt: new Date(NOW + 5 * 86_400_000).toISOString(),
      participantCount: 5,
      joinPolicy: 'manual',
    } as Partial<Activity>);
    const list = [tomorrow, later];
    expect(filterAndSortActivities(list, { ...base, date: 'Tomorrow' }, 'Puttur', NOW).map((a) => a.id)).toEqual(['t']);
    expect(filterAndSortActivities(list, { ...base, onlyWithSpace: true }, 'Puttur', NOW).map((a) => a.id)).toEqual([
      't',
    ]);
    expect(filterAndSortActivities(list, { ...base, approval: 'Manual' }, 'Puttur', NOW).map((a) => a.id)).toEqual([
      'l',
    ]);
  });

  it('ranks activities from past approved categories and the member city only in For you mode', () => {
    const local = make('local', { category: 'Food', location: 'Puttur' });
    const other = make('other', { category: 'Sports', location: 'Mangaluru' });
    const ranked = filterAndSortActivities(
      [other, local], { ...base, sortBy: 'For you', preferredCategories: ['Food'] }, 'Puttur', NOW,
    );
    expect(ranked.map(a => a.id)).toEqual(['local','other']);
  });

  it('sorts soonest first by default and newest first on request', () => {
    const soon = make('soon', { createdAt: new Date(NOW - 5000).toISOString() });
    const later = make('later', {
      startsAt: new Date(NOW + 3 * 86_400_000).toISOString(),
      createdAt: new Date(NOW - 1000).toISOString(),
    });
    expect(filterAndSortActivities([later, soon], base, 'Puttur', NOW).map((a) => a.id)).toEqual(['soon', 'later']);
    expect(
      filterAndSortActivities([soon, later], { ...base, sortBy: 'Recently added' }, 'Puttur', NOW).map((a) => a.id),
    ).toEqual(['later', 'soon']);
  });
});

describe('counts and search', () => {
  it('counts only changed filters', () => {
    expect(countActiveFilters(defaultFilters('Puttur'), 'Puttur')).toBe(0);
    expect(
      countActiveFilters(
        { ...defaultFilters('Puttur'), categories: ['Food'], date: 'Today', city: 'Mangaluru' },
        'Puttur',
      ),
    ).toBe(3);
  });
  it('matches search text across fields ignoring case', () => {
    expect(matchesSearch(make('a', { title: 'Sunrise Hike' }), 'sunrise')).toBe(true);
    expect(matchesSearch(make('a'), 'zzz')).toBe(false);
    expect(matchesSearch(make('a'), '')).toBe(true);
  });
});
