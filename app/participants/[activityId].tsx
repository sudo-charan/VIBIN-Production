import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { firstCharacter } from '@/constants/text';
import { theme } from '@/constants/theme';
export default function ParticipantsScreen() {
  const { activityId = '' } = useLocalSearchParams<{ activityId: string; }>();
  const { activities, approvedMembersFor, userId, moderationService } = useAppState();
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const activity = activities.find((item) => item.id === activityId);
  const people = approvedMembersFor(activityId);
  const block = async () => {
    if (!selectedUser) return;
    const target = selectedUser;
    setSelectedUser(null);
    const result = await moderationService.block(target);
    setMessage(result.ok ? 'User blocked. They remain in the shared activity and its group chat.' : result.error);
  };
  if (!activity)
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.title}>Activity not found</Text>
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Participants</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/member/[id]', params: { id: activity.hostId, activityId } })}
          style={styles.row}
        >
          <View style={styles.avatar}>
            <Text style={styles.initial}>{firstCharacter(activity.hostName, 'H')}</Text>
          </View>
          <View style={styles.person}>
            <Text style={styles.name}>{activity.hostName}</Text>
            <Text style={styles.muted}>Host</Text>
          </View>
          <Text style={styles.hostTag}>HOST</Text>
        </Pressable>
        {people.map((person) => (
          <View key={person.id} style={styles.row}>
            <View style={styles.avatar}>
              <Text style={styles.initial}>{firstCharacter(person.displayName, '?')}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/member/[id]', params: { id: person.userId, activityId } })}
              style={styles.person}
            >
              <Text style={styles.name}>{person.displayName}</Text>
              <Text style={styles.muted}>@{person.username}</Text>
            </Pressable>
            {person.userId !== userId ? (
              <View style={styles.tools}>
                <Pressable accessibilityRole="button" onPress={() => setSelectedUser(person.userId)}>
                  <Text style={styles.action}>Block</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({ pathname: '/report', params: { targetType: 'user', targetId: person.userId } })
                  }
                >
                  <Text style={styles.danger}>Report</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ))}
        {message ? (
          <Text accessibilityRole="alert" style={styles.action}>
            {message}
          </Text>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <Text style={styles.action}>Back</Text>
        </Pressable>
      </ScrollView>
      <Modal
        visible={Boolean(selectedUser)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedUser(null)}
      >
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text style={styles.name}>Block this user?</Text>
            <Text style={styles.muted}>
              They remain in shared activity and group chat. Blocking affects supported direct-contact features if
              available.
            </Text>
            <Pressable accessibilityRole="button" onPress={block}>
              <Text style={styles.action}>Block user</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setSelectedUser(null)} style={styles.back}>
              <Text style={styles.muted}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  content: { padding: 20, gap: 10 },
  title: { color: theme.text, fontSize: 28, fontWeight: '900' },
  row: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.surface,
    padding: 10,
    borderRadius: 14,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { color: theme.primaryDark, fontWeight: '900' },
  person: { flex: 1 },
  name: { color: theme.text, fontWeight: '800' },
  muted: { color: theme.secondaryText, fontSize: 12, marginTop: 3 },
  hostTag: { color: theme.primaryDark, fontSize: 11, fontWeight: '900' },
  tools: { flexDirection: 'row', gap: 5 },
  action: { color: theme.primaryDark, fontWeight: '800', padding: 7 },
  danger: { color: theme.danger, fontWeight: '800', padding: 7 },
  back: { minHeight: 44, justifyContent: 'center' },
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,.4)' },
  dialog: { backgroundColor: theme.surface, borderRadius: 18, padding: 20, gap: 10 },
});
