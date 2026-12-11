import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { CalendarDays, MapPin } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { ActivityCover } from '@/components/ActivityCover';
import { LoadStatus } from '@/components/LoadStatus';
import { formatSchedule } from '@/constants/dateTime';
import { theme } from '@/constants/theme';
const tabs = ['All', 'Joined', 'Hosting', 'Requests', 'Past', 'Cancelled'] as const;
type Tab = (typeof tabs)[number];
export default function PlansScreen() {
  const [tab, setTab] = useState<Tab>('All');
  const [now, setNow] = useState(() => Date.now());
  const { activities, memberships, userId, hostedIds } = useAppState();
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const mine = memberships.filter((item) => item.userId === userId);
  const relevant = (activityId: string) => mine.find((item) => item.activityId === activityId);
  const count = (key: Tab) =>
    activities.filter((a) => matches(a, key, relevant(a.id), hostedIds.has(a.id), now)).length;
  const plans = activities
    .filter((a) => matches(a, tab, relevant(a.id), hostedIds.has(a.id), now))
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <View style={styles.header}>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
          <Text style={styles.title}>Your plans</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Open activity calendar" onPress={() => router.push('/activity-calendar')} style={{padding:9,backgroundColor:theme.primary,borderRadius:12}}>
            <CalendarDays size={22} color={theme.primaryDark} />
          </Pressable>
        </View>
        <View style={styles.summary}>
          {(['All', 'Hosting', 'Requests'] as const).map((key) => (
            <View key={key} style={styles.summaryItem}>
              <Text style={styles.summaryCount}>{count(key)}</Text>
              <Text style={styles.muted}>{key}</Text>
            </View>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {tabs.map((item) => (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{ selected: tab === item }}
              onPress={() => setTab(item)}
              style={[styles.tab, tab === item && styles.tabSelected]}
            >
              <Text style={[styles.tabText, tab === item && styles.tabTextSelected]}>{item}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <LoadStatus />
        {plans.length ? (
          plans.map((activity) => {
            const member = relevant(activity.id);
            const schedule = formatSchedule(activity.startsAt, activity.endsAt);
            const badge =
              activity.status === 'draft'
                ? 'Draft'
                : activity.status === 'cancelled'
                  ? 'Cancelled'
                  : activity.status === 'completed'
                    ? 'Completed'
                    : member?.status === 'pending'
                      ? 'Request pending'
                      : member?.status === 'rejected'
                        ? 'Request rejected'
                        : member?.leftActivity
                          ? 'Left'
                          : hostedIds.has(activity.id)
                            ? 'Hosting'
                            : 'Joined';
            return (
              <Pressable
                key={activity.id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${activity.title}`}
                onPress={() => router.push({ pathname: '/activity/[id]', params: { id: activity.id } })}
                style={styles.card}
              >
                <ActivityCover
                  category={activity.category}
                  accessibilityLabel={`${activity.title} cover`}
                  style={styles.image}
                />
                <View style={styles.cardBody}>
                  <Text style={styles.badge}>{badge}</Text>
                  <Text style={styles.cardTitle}>{activity.title}</Text>
                  <View style={styles.meta}>
                    <CalendarDays size={15} color={theme.secondaryText} />
                    <Text style={styles.muted}>
                      {schedule.date} · {schedule.startTime}
                    </Text>
                  </View>
                  <View style={styles.meta}>
                    <MapPin size={15} color={theme.secondaryText} />
                    <Text style={styles.muted}>{activity.location}</Text>
                  </View>
                  <Text style={styles.muted}>
                    {activity.participantCount}/{activity.maxParticipants} participants ·{' '}
                    {hostedIds.has(activity.id) ? 'Host' : 'Participant'}
                  </Text>
                </View>
              </Pressable>
            );
          })
        ) : (
          <View style={styles.empty}>
            <CalendarDays size={36} color={theme.primaryDark} />
            <Text style={styles.emptyTitle}>Nothing here yet</Text>
            <Text style={styles.muted}>
              {tab === 'Hosting'
                ? 'Create an activity to manage it here.'
                : tab === 'Requests'
                  ? 'You have no pending or rejected requests.'
                  : 'Explore activities to find your next plan.'}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace(tab === 'Hosting' ? '/(tabs)/create' : '/(tabs)')}
              style={styles.primary}
            >
              <Text style={styles.primaryText}>{tab === 'Hosting' ? 'Create an activity' : 'Explore activities'}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
function matches(
  a: { id: string; status?: string; startsAt: string; endsAt: string; },
  tab: Tab,
  member: { status: string; leftActivity?: boolean; } | undefined,
  hosting: boolean,
  now: number,
) {
  const start = new Date(a.startsAt).getTime();
  const end = new Date(a.endsAt).getTime();
  if (tab === 'All') return hosting || Boolean(member && !member.leftActivity);
  if (tab === 'Hosting') return hosting;
  if (tab === 'Requests') return member?.status === 'pending' || member?.status === 'rejected';
  if (tab === 'Past') return (member?.status === 'approved' || hosting) && (a.status === 'completed' || end <= now);
  if (tab === 'Cancelled') return a.status === 'cancelled' && (hosting || member?.status === 'cancelled');
  if (tab === 'Joined')
    return Boolean(member && !member.leftActivity && ['approved', 'cancelled'].includes(member.status));
  return (hosting || member?.status === 'approved') && a.status === 'published' && start > now;
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  header: { paddingHorizontal: 20, paddingTop: 12 },
  title: { color: theme.text, fontSize: 31, fontWeight: '900' },
  summary: { flexDirection: 'row', gap: 10, marginTop: 14 },
  summaryItem: { flex: 1, backgroundColor: theme.surface, borderRadius: 13, alignItems: 'center', paddingVertical: 9 },
  summaryCount: { color: theme.primaryDark, fontSize: 18, fontWeight: '900' },
  muted: { color: theme.secondaryText, fontSize: 12 },
  tabs: { gap: 7, paddingVertical: 12 },
  tab: {
    minHeight: 36,
    paddingHorizontal: 13,
    borderRadius: 18,
    justifyContent: 'center',
    backgroundColor: theme.muted,
  },
  tabSelected: { backgroundColor: theme.primaryDark },
  tabText: { color: theme.secondaryText, fontWeight: '700' },
  tabTextSelected: { color: theme.surface },
  content: { padding: 20, paddingTop: 8, gap: 14 },
  card: { backgroundColor: theme.surface, borderRadius: 18, overflow: 'hidden' },
  image: { width: '100%', height: 145 },
  cardBody: { padding: 14, gap: 6 },
  badge: {
    alignSelf: 'flex-start',
    color: theme.primaryDark,
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 5,
    fontSize: 11,
    fontWeight: '900',
  },
  cardTitle: { color: theme.text, fontSize: 18, fontWeight: '900' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 65 },
  emptyTitle: { color: theme.text, fontWeight: '900', fontSize: 20 },
  primary: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: 14,
    backgroundColor: theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  primaryText: { color: theme.surface, fontWeight: '900' },
});
