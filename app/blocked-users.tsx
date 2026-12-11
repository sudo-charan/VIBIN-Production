import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { theme } from '@/constants/theme';
export default function BlockedUsersScreen() {
  const { blockedUsers, moderationService } = useAppState();
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Blocked users</Text>
        {blockedUsers.length ? (
          blockedUsers.map((user) => (
            <View key={user.id} style={styles.row}>
              <View style={styles.user}>
                <Text style={styles.name}>{user.displayName}</Text>
                <Text style={styles.muted}>@{user.username}</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => setPending(user.id)}>
                <Text style={styles.action}>Unblock</Text>
              </Pressable>
            </View>
          ))
        ) : (
          <Text style={styles.empty}>You have no blocked users.</Text>
        )}
        {message ? (
          <Text accessibilityRole="alert" style={styles.action}>
            {message}
          </Text>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <Text style={styles.action}>Back</Text>
        </Pressable>
      </ScrollView>
      <Modal visible={Boolean(pending)} transparent animationType="fade" onRequestClose={() => setPending(null)}>
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text style={styles.name}>Unblock this user?</Text>
            <Text style={styles.muted}>They will be removed from your blocked list.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const target = pending;
                setPending(null);
                if (!target) return;
                void moderationService
                  .unblock(target)
                  .then((result) => setMessage(result.ok ? 'User unblocked.' : result.error));
              }}
              style={styles.action}
            >
              <Text style={styles.action}>Unblock user</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setPending(null)} style={styles.back}>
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
  content: { padding: 20 },
  title: { color: theme.text, fontSize: 30, fontWeight: '900', marginBottom: 15 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.surface,
    borderRadius: 15,
    padding: 14,
    marginTop: 10,
  },
  user: { flex: 1 },
  name: { color: theme.text, fontWeight: '800' },
  muted: { color: theme.secondaryText, marginTop: 4 },
  action: { color: theme.primaryDark, fontWeight: '800', padding: 8 },
  empty: { color: theme.secondaryText, marginVertical: 24 },
  back: { minHeight: 46, justifyContent: 'center' },
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,.4)' },
  dialog: { backgroundColor: theme.surface, borderRadius: 18, padding: 20, gap: 10 },
});
