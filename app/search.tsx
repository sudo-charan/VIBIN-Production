import { router } from 'expo-router';
import { Search, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { ActivityCover } from '@/components/ActivityCover';
import { theme } from '@/constants/theme';
import { activityCategories } from '@/constants/categories';
import { isBrowsable, matchesSearch } from '@/lib/exploreFilters';

const MAX_RECENT = 5;
const MAX_QUERY_LENGTH = 100;

export default function SearchScreen() {
  const { activities } = useAppState();
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const trimmed = query.trim();
  const results = useMemo(
    () => activities.filter((activity) => isBrowsable(activity, now) && matchesSearch(activity, trimmed)),
    [activities, trimmed, now],
  );

  const remember = (value: string) => {
    if (!value) return;
    setRecent((items) => [value, ...items.filter((item) => item !== value)].slice(0, MAX_RECENT));
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()}>
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <View style={styles.search}>
          <Search size={18} color={theme.secondaryText} />
          <TextInput
            accessibilityLabel="Search activity titles, descriptions, places and categories"
            autoFocus
            value={query}
            onChangeText={setQuery}
            maxLength={MAX_QUERY_LENGTH}
            returnKeyType="search"
            placeholder="What do you feel like doing?"
            placeholderTextColor={theme.secondaryText}
            style={styles.input}
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={10}
              onPress={() => setQuery('')}
            >
              <X size={18} color={theme.secondaryText} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!trimmed ? <View><Text style={styles.heading}>Explore by interest</Text><View style={styles.quickChips}>{activityCategories.slice(0, 7).map(category => <Pressable accessibilityRole="button" key={category} onPress={() => setQuery(category)} style={styles.quickChip}><Text style={styles.quickChipText}>{category}</Text></Pressable>)}</View></View> : null}
        {!trimmed && recent.length > 0 ? (
          <View>
            <Text style={styles.heading}>Recent searches</Text>
            {recent.map((item) => (
              <View key={item} style={styles.recent}>
                <Pressable accessibilityRole="button" onPress={() => setQuery(item)} style={styles.recentLabel}>
                  <Text style={styles.body}>{item}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove recent search ${item}`}
                  hitSlop={8}
                  onPress={() => setRecent((items) => items.filter((value) => value !== item))}
                >
                  <Text style={styles.remove}>Remove</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        <Text style={styles.heading}>
          {trimmed
            ? `${results.length} matching ${results.length === 1 ? 'activity' : 'activities'}`
            : 'Discover activities'}
        </Text>
        {results.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.title}`}
            onPress={() => {
              remember(trimmed);
              router.push({ pathname: '/activity/[id]', params: { id: item.id } });
            }}
            style={styles.result}
          >
            <ActivityCover category={item.category} accessibilityLabel={`${item.title} cover`} style={styles.image} />
            <View style={styles.resultText}>
              <Text style={styles.category}>{item.category}</Text>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>
                {item.date} · {item.location}
              </Text>
            </View>
          </Pressable>
        ))}
        {trimmed && results.length === 0 ? (
          <Text style={styles.body}>No matches. Try another title, description, place or category.</Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  quickChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  quickChip: { borderRadius: 18, backgroundColor: theme.primary, paddingHorizontal: 14, minHeight: 38, justifyContent: 'center' },
  quickChipText: { color: theme.text, fontWeight: '700', fontSize: 12 },
  safe: { flex: 1, backgroundColor: theme.background },
  header: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    backgroundColor: theme.surface,
  },
  back: { color: theme.primaryDark, fontSize: 34, paddingHorizontal: 6 },
  search: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: theme.background,
  },
  input: { flex: 1, color: theme.text },
  content: { padding: 18, gap: 12 },
  heading: { color: theme.text, fontSize: 19, fontWeight: '900', marginBottom: 8 },
  recent: {
    minHeight: 42,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  recentLabel: { flex: 1, minHeight: 42, justifyContent: 'center' },
  remove: { color: theme.secondaryText, fontSize: 11 },
  result: {
    minHeight: 86,
    flexDirection: 'row',
    gap: 12,
    backgroundColor: theme.surface,
    borderRadius: 15,
    padding: 8,
    marginBottom: 10,
  },
  image: { width: 72, height: 72, borderRadius: 12 },
  resultText: { flex: 1, justifyContent: 'center', gap: 3 },
  category: { color: theme.primaryDark, fontWeight: '800', fontSize: 11 },
  title: { color: theme.text, fontWeight: '900' },
  body: { color: theme.secondaryText, fontSize: 12 },
});
