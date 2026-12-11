import { router } from 'expo-router';
import { Bookmark, BookmarkCheck } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActivityCover } from '@/components/ActivityCover';
import { JoinButton } from '@/components/explore/JoinButton';
import { theme } from '@/constants/theme';
import type { Activity } from '@/types/activity';

type Props = { activity: Activity; joined: boolean; pending: boolean; hosting: boolean; onJoin: () => void; saved?: boolean; onSave?: () => void; };

export function ActivityCard({ activity, joined, pending, hosting, onJoin, saved, onSave }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${activity.title}`}
      onPress={() => router.push({ pathname: '/activity/[id]', params: { id: activity.id } })}
      style={styles.card}
    >
      <ActivityCover category={activity.category} style={styles.cover} />
      <View style={styles.body}>
        <Text style={styles.category}>{activity.category} · {Math.max(0, activity.maxParticipants - activity.participantCount)} spaces left</Text>
        <Text style={styles.title} numberOfLines={1}>
          {activity.title}
        </Text>
        <Text style={styles.meta}>
          {activity.date} · {activity.startTime}
        </Text>
        <Text style={styles.location} numberOfLines={1}>
          {activity.location}
        </Text>
      </View>
      <View style={styles.actions}>
        {onSave ? <Pressable accessibilityRole="button" accessibilityLabel={saved ? `Unsave ${activity.title}` : `Save ${activity.title}`} onPress={onSave} style={styles.bookmark}>
          {saved ? <BookmarkCheck size={20} color={theme.primaryDark} /> : <Bookmark size={20} color={theme.secondaryText} />}
        </Pressable> : null}
        <JoinButton compact activity={activity} joined={joined} pending={pending} hosting={hosting} onPress={onJoin} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 118,
    backgroundColor: theme.surface,
    borderRadius: 18,
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 9,
  },
  cover: { width: 100, height: 100, borderRadius: 14 },
  actions: { gap: 8, alignItems: 'center' },
  bookmark: { padding: 8, minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, paddingHorizontal: 12 },
  category: { color: theme.success, fontSize: 11, fontWeight: '800', marginBottom: 3 },
  title: { color: theme.text, fontSize: 15, fontWeight: '800' },
  meta: { color: theme.secondaryText, fontSize: 12, marginTop: 5 },
  location: { color: theme.secondaryText, fontSize: 11, marginTop: 3 },
});
