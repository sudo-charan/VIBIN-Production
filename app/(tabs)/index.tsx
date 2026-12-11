import { router } from 'expo-router';
import { Bell, MapPin, Search, SlidersHorizontal, Map, Sparkles, Bookmark } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { ActivityCard } from '@/components/explore/ActivityCards';
import { FilterSheet } from '@/components/explore/FilterSheet';
import { LoadStatus } from '@/components/LoadStatus';
import { LocationPicker } from '@/components/explore/LocationPicker';
import { activityCategories } from '@/constants/categories';
import { theme } from '@/constants/theme';
import { countActiveFilters, defaultFilters, filterAndSortActivities, type ExploreFilters } from '@/lib/exploreFilters';
import { loadSavedIds, setSavedActivity } from '@/lib/services/socialFeatures';

const categoryChips = ['All', ...activityCategories];

function getGreeting(hour = new Date().getHours()) {
  if (hour < 12) return 'Good morning!';
  if (hour < 17) return 'Good afternoon!';
  return 'Good evening!';
}

export default function ExploreScreen() {
  const { activities, memberships, userId, joinedIds, hostedIds, toggleJoin, membershipFor, profile, loadMoreActivities, refresh } = useAppState();
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void loadSavedIds().then(ids => { if (active) setSavedIds(ids); }).catch(() => { /* A failed bookmark fetch must not hide the feed. */ });
    return () => { active = false; };
  }, []);
  const toggleSaved = async (id: string) => {
    const next = !savedIds.includes(id);
    setSaveError(null);
    try {
      await setSavedActivity(id, next);
      setSavedIds(current => next ? [...current.filter(value => value !== id), id] : current.filter(value => value !== id));
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save that activity.');
    }
  };
  const [refreshing, setRefreshing] = useState(false);
  const pullToRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  };
  const [filters, setFilters] = useState<ExploreFilters>(() => defaultFilters(profile.city));
  const [filterVisible, setFilterVisible] = useState(false);
  const [locationVisible, setLocationVisible] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const patchFilters = (patch: Partial<ExploreFilters>) => setFilters((current) => ({ ...current, ...patch }));
  const resetFilters = () => setFilters(defaultFilters(profile.city));
  const toggleCategory = (category: string) =>
    patchFilters({
      categories: filters.categories.includes(category)
        ? filters.categories.filter((value) => value !== category)
        : [...filters.categories, category],
    });

  const preferredCategories = useMemo(() => {
    const previouslyJoined = new Set(memberships.filter(m => m.userId === userId && m.status === 'approved').map(m => m.activityId));
    return [...new Set(activities.filter(a => previouslyJoined.has(a.id)).map(a => a.category))];
  }, [activities, memberships, userId]);
  const visible = useMemo(
    () => filterAndSortActivities(activities, { ...filters, interests: profile.interests, preferredCategories }, profile.city, now),
    [activities, filters, profile.city, profile.interests, preferredCategories, now],
  );
  const activeFilterCount = countActiveFilters(filters, profile.city);

  const cardProps = (id: string) => {
    const status = membershipFor(id)?.status;
    return {
      joined: joinedIds.has(id) || status === 'pending',
      pending: status === 'pending',
      hosting: hostedIds.has(id),
      onJoin: () => toggleJoin(id),
    };
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void pullToRefresh()} tintColor={theme.primaryDark} />}
      >
        <View style={styles.header}>
          <Text style={styles.brand}>VIBIN.</Text>
          <Text style={styles.greeting}>{getGreeting()}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose city or neighborhood"
            onPress={() => setLocationVisible(true)}
            style={styles.locationButton}
          >
            <MapPin size={15} color={theme.primaryDark} />
            <Text style={styles.locationText} numberOfLines={1}>
              {filters.city || 'Choose a location'}
            </Text>
            <Text style={styles.locationChange}>Change</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            onPress={() => router.push('/notifications')}
            style={styles.bell}
          >
            <Bell size={18} color={theme.primaryDark} />
          </Pressable>
        </View>

        <View style={styles.searchRow}>
          <Pressable
            accessibilityRole="search"
            accessibilityLabel="Search activities"
            onPress={() => router.push('/search')}
            style={styles.search}
          >
            <Search size={20} color={theme.secondaryText} />
            <Text style={styles.searchPlaceholder}>Find activities...</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter and sort activities"
            onPress={() => setFilterVisible(true)}
            style={styles.filterButton}
          >
            <SlidersHorizontal size={20} color={theme.primaryDark} />
            {activeFilterCount > 0 ? <Text style={styles.filterCount}>{activeFilterCount}</Text> : null}
          </Pressable>
        </View>

        <FlatList
          horizontal
          data={categoryChips}
          keyExtractor={(item) => item}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categories}
          renderItem={({ item }) => {
            const selected = item === 'All' ? filters.categories.length === 0 : filters.categories.includes(item);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Filter by ${item}`}
                hitSlop={4}
                onPress={() => (item === 'All' ? patchFilters({ categories: [] }) : toggleCategory(item))}
                style={[styles.category, selected && styles.categoryActive]}
              >
                <Text style={[styles.categoryText, selected && styles.categoryTextActive]}>{item}</Text>
              </Pressable>
            );
          }}
        />

        <View style={styles.discoveryActions}>
          <Pressable accessibilityRole="button" onPress={() => patchFilters({ sortBy: 'For you' })} style={styles.discoveryAction}>
            <Sparkles size={16} color={theme.primaryDark} />
            <Text style={styles.discoveryActionText}>For you</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/saved-activities')} style={styles.discoveryAction}>
            <Bookmark size={16} color={theme.primaryDark} />
            <Text style={styles.discoveryActionText}>Saved</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/explore-map')} style={styles.discoveryAction}>
            <Map size={16} color={theme.primaryDark} />
            <Text style={styles.discoveryActionText}>Explore places</Text>
          </Pressable>
        </View>
        <LoadStatus />
        {saveError ? <Text accessibilityRole="alert" style={{ color: theme.danger, marginHorizontal: 20 }}>{saveError}</Text> : null}
        {visible.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No plans found</Text>
            <Text style={styles.emptyText}>Try another category, date or place.</Text>
            <Pressable accessibilityRole="button" onPress={resetFilters}>
              <Text style={styles.clearText}>Clear filters</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.upcoming}>
            <Text style={styles.sectionTitle}>{filters.sortBy === 'For you' ? 'Picked for your interests' : 'Upcoming activities'}</Text>
            <Text style={styles.sectionSubtitle}>{filters.sortBy === 'For you' ? 'Based on your interests, city and approved activity categories. Your preferences stay on your device.' : 'Good plans are closer than you think.'}</Text>
            {visible.map((item) => (
              <ActivityCard key={item.id} activity={item} {...cardProps(item.id)} saved={savedIds.includes(item.id)} onSave={() => void toggleSaved(item.id)} />
            ))}
          </View>
        )}
        <Pressable accessibilityRole="button" onPress={() => void loadMoreActivities()} style={{ padding: 18, alignItems: 'center' }}><Text style={{ color: theme.text }}>Load more activities</Text></Pressable>
      </ScrollView>

      <LocationPicker
        key={String(locationVisible)}
        visible={locationVisible}
        city={filters.city}
        onClose={() => setLocationVisible(false)}
        onSelect={(city) => patchFilters({ city })}
      />
      <FilterSheet
        visible={filterVisible}
        filters={filters}
        resultCount={visible.length}
        onChange={patchFilters}
        onReset={resetFilters}
        onClose={() => setFilterVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  discoveryActions: { flexDirection: 'row', paddingHorizontal: 20, gap: 10, marginTop: 2 },
  discoveryAction: { flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7 },
  discoveryActionText: { color: theme.text, fontSize: 13, fontWeight: '800' },
  header: { paddingHorizontal: 20, paddingTop: 14 },
  brand: { fontSize: 26, fontWeight: '900', letterSpacing: -1.4, color: theme.primaryDark },
  greeting: { fontSize: 17, fontWeight: '800', color: theme.text, marginTop: 8 },
  locationButton: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 5,
    alignSelf: 'flex-start',
  },
  locationText: { maxWidth: 190, color: theme.secondaryText, fontSize: 12, fontWeight: '700' },
  locationChange: { color: theme.primaryDark, fontSize: 11, fontWeight: '800' },
  bell: {
    position: 'absolute',
    right: 20,
    top: 14,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 20, marginTop: 18 },
  search: {
    flex: 1,
    height: 52,
    backgroundColor: theme.surface,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 9,
  },
  searchPlaceholder: { color: '#9A9D94', fontSize: 14 },
  filterButton: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterCount: { position: 'absolute', top: 4, right: 5, color: theme.primaryDark, fontSize: 10, fontWeight: '900' },
  categories: { paddingHorizontal: 20, gap: 8, paddingVertical: 16 },
  category: {
    height: 38,
    paddingHorizontal: 15,
    borderRadius: 19,
    backgroundColor: theme.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryActive: { backgroundColor: theme.primaryDark },
  categoryText: { color: theme.secondaryText, fontWeight: '700', fontSize: 13 },
  categoryTextActive: { color: theme.surface },
  sectionTitle: { fontSize: 23, fontWeight: '900', color: theme.text, paddingHorizontal: 20, letterSpacing: -0.5 },
  sectionSubtitle: { color: theme.secondaryText, paddingHorizontal: 20, marginTop: 3, marginBottom: 12 },
  upcoming: { paddingTop: 24, paddingHorizontal: 20, paddingBottom: 30 },
  empty: { alignItems: 'center', paddingVertical: 80 },
  emptyTitle: { fontSize: 21, fontWeight: '800', color: theme.text },
  emptyText: { color: theme.secondaryText, marginTop: 6 },
  clearText: {
    color: theme.primaryDark,
    fontWeight: '800',
    marginTop: 14,
    backgroundColor: theme.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
});
