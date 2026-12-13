import { diagnostics } from '@/lib/diagnostics';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthState } from '@/components/AuthState';
import { theme } from '@/constants/theme';

const sections = [
  {
    title: 'Account',
    items: [
      ['Edit profile', '/profile/edit'],
      ['Change password', '/settings/change-password'],
      ['Email information', '/settings/account'],
    ],
  },
  {
    title: 'Personalization',
    items: [
      ['Interests', '/profile/interests'],
      ['City', '/profile/edit'],
      ['Appearance', '/settings/appearance'],
    ],
  },
  {
    title: 'Privacy & Safety',
    items: [
      ['Privacy information', '/settings/privacy'],
      ['Blocked users', '/blocked-users'],
    ],
  },
  { title: 'Notifications', items: [['Notification preferences', '/settings/notifications']] },
  {
    title: 'Support',
    items: [
      ['Help centre', '/settings/help'],
      ['Contact support', '/settings/help'],
      ['About VIBIN', '/settings/about'],
    ],
  },
  {
    title: 'Legal',
    items: [
      ['Terms of service', '/legal'],
      ['Privacy policy', '/legal'],
    ],
  },
] as const;

export default function SettingsScreen() {
  const { signOut } = useAuthState();
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const counts = diagnostics();
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const logout = async () => {
    setBusy(true);
    try {
      await signOut();
    } catch {
      setMessage('Sign out failed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        {sections.map((section) => (
          <View key={section.title}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.card}>
              {section.items.map(([label, path]) => (
                <Pressable key={label} accessibilityRole="button" onPress={() => router.push(path)} style={styles.row}>
                  <Text style={styles.label}>{label}</Text>
                  <ChevronRight size={18} color={theme.secondaryText} />
                </Pressable>
              ))}
            </View>
          </View>
        ))}
        <View style={styles.card}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showDiagnostics }}
            onPress={() => setShowDiagnostics(value => !value)} style={styles.row}>
            <Text style={styles.label}>Session diagnostics</Text>
            <Text style={styles.label}>{showDiagnostics ? 'Hide' : 'Show'}</Text>
          </Pressable>
          {showDiagnostics && (
            <View style={styles.diagnostics}>
              <Text style={styles.copy}>Screen errors {counts.screenErrors} · Read timeouts {counts.readTimeouts}</Text>
              <Text style={styles.copy}>Automatic retries {counts.retries} · Successful retries {counts.recovered}</Text>
              <Text style={styles.copy}>Invalid responses {counts.invalidResponses}</Text>
              <Text style={styles.copy}>These counts stay on this device and reset on sign-out or restart.</Text>
            </View>
          )}
        </View>
        <View>
          <Text style={styles.sectionTitle}>Danger zone</Text>
          <View style={styles.card}>
            <Pressable accessibilityRole="button" onPress={() => void logout()} disabled={busy} style={styles.row}>
              <Text style={styles.logout}>{busy ? 'Signing out…' : 'Log out'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setDeleteVisible(true)} style={styles.row}>
              <Text style={styles.delete}>Delete account</Text>
            </Pressable>
          </View>
        </View>
        {message ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {message}
          </Text>
        ) : null}
      </ScrollView>
      <Modal visible={deleteVisible} transparent animationType="fade" onRequestClose={() => setDeleteVisible(false)}>
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text accessibilityRole="header" style={styles.dialogTitle}>
              Delete your account?
            </Text>
            <Text style={styles.copy}>
              Continue to review the deletion request. Submitting it with your password disables account access. Final removal happens later.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setDeleteVisible(false);
                router.push('/settings/delete-account');
              }}
              style={styles.primary}
            >
              <Text style={styles.primaryText}>Continue</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setDeleteVisible(false)} style={styles.cancel}>
              <Text style={styles.label}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  diagnostics: { padding: 16, gap: 6 },
  safe: { flex: 1, backgroundColor: theme.background },
  content: { paddingHorizontal: 20, paddingTop: 0, paddingBottom: 24, gap: 14 },
  sectionTitle: {
    color: theme.secondaryText,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 7,
    marginLeft: 4,
    marginTop: 0,
  },
  card: { backgroundColor: theme.surface, borderRadius: 18, paddingHorizontal: 14 },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  label: { color: theme.text, fontWeight: '700' },
  logout: { color: theme.primaryDark, fontWeight: '800' },
  delete: { color: theme.danger, fontWeight: '800' },
  error: { color: theme.danger },
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.4)' },
  dialog: { backgroundColor: theme.surface, borderRadius: 20, padding: 20, gap: 12 },
  dialogTitle: { color: theme.text, fontSize: 21, fontWeight: '900' },
  copy: { color: theme.secondaryText, lineHeight: 21 },
  primary: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: theme.surface, fontWeight: '900' },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
