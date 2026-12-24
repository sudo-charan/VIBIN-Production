import { CurrentPasswordForm } from '@/components/auth/CurrentPasswordForm';
import { GooglePasswordForm } from '@/components/auth/GooglePasswordForm';
import { RecoveryForm } from '@/components/auth/RecoveryForm';
import { updateNotifications } from '@/lib/services/notificationSession';
import { useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View, TextInput } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthState } from '@/components/AuthState';
import { theme } from '@/constants/theme';
import { useAppState } from '@/components/AppState';
import { setActivityRemindersEnabled, syncActivityReminders } from '@/lib/services/activityReminders';
import { deleteOwnAccount } from '@/lib/services/accountDeletion';
import { formatAuthError } from '@/lib/authValidation';
import { enablePushForUser, disablePushForUser } from '@/lib/services/pushNotifications';
const pages: Record<string, { title: string; body: string; }> = {
  help: {
    title: 'Help & Support',
    body: 'A dedicated support contact has not yet been configured. For urgent safety concerns, use the reporting controls on activity and participant screens.',
  },
  about: {
    title: 'About VIBIN',
    body: 'VIBIN helps adults find local group activities and make plans around shared interests. Get out. Find your people.',
  },
  notifications: {
    title: 'Notifications',
    body: 'Membership updates appear in the in-app inbox. Enable device push messages to receive activity updates outside VIBIN.',
  },
  privacy: {
    title: 'Privacy',
    body: 'Supabase stores your account, profile details, photos, activity membership, safety reports and chat data. Your profile photo is private by default and can be viewed by activity participants only through a temporary authorized link. Push notifications require device permission and can be disabled.',
  },
  account: {
    title: 'Account',
    body: 'Manage your password, push notification preferences and account deletion request from Settings. Data is stored securely in Supabase.',
  },
  appearance: {
    title: 'Appearance',
    body: 'VIBIN currently uses its standard display style. Appearance customization is not yet available.',
  },
  'delete-account': {
    title: 'Delete account',
    body: 'Request permanent account deletion. After verifying your password, your account is disabled and signed out. After review, we delete your profile, personal data and account, and anonymize necessary safety records. Hosted activities will be removed; messages you sent in other groups will have their content and sender removed.',
  },
  'change-password': {
    title: 'Change password',
    body: 'Choose how to update your VIBIN password.',
  },
};
export default function SettingsInfoScreen() {
  const { page = 'about' } = useLocalSearchParams<{ page: string; }>();
  const { session, sendPasswordReset } = useAuthState();
  const { activities, joinedIds, hostedIds } = useAppState();
  const [deletePassword, setDeletePassword] = useState('');
  const info = pages[page] ?? pages.about;
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const linkedGoogle = Platform.OS !== 'web' && session?.user.identities?.some(identity => identity.provider === 'google');
  const isDelete = page === 'delete-account';
  const changePassword = async () => {
    const email = session?.user.email;
    if (!email) {
      setMessage('No email address is available for this session.');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await sendPasswordReset(email);
      setMessage('If your account can receive password reset emails, check your inbox for instructions.');
    } catch (error) {
      setMessage(formatAuthError(error) + ' If you know your current password, use the direct password change option.');
    } finally {
      setBusy(false);
    }
  };
  const performDeletion = async () => {
    if (!session?.user.id || !deletePassword || busy) return;
    setBusy(true); setMessage(null);
    try { await deleteOwnAccount(deletePassword,session.user.id); }
    catch (error) {setMessage(error instanceof Error ? error.message : 'Unable to delete account.');}
    finally {setBusy(false);setDeletePassword('');}
  };
  const removeAccount = () => {
    if (!session?.user.id || !deletePassword || busy) return;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Request deletion and immediately disable your account?')) void performDeletion();
      return;
    }
    Alert.alert('Request account deletion?', 'Your account will be disabled now. Data cleanup follows the retention process.', [
      {text:'Keep account',style:'cancel'},
      {text:'Submit request',style:'destructive',onPress:()=>{void performDeletion();}}
    ]);
  };
  const configureReminders = async (enabled: boolean) => {
    const id = session?.user.id;
    if (!id || busy) return;
    setBusy(true); setMessage(null);
    try {
      await updateNotifications(id, async () => {
        await setActivityRemindersEnabled(id, enabled);
        if (enabled) await syncActivityReminders(id, activities, new Set([...joinedIds, ...hostedIds]));
      });
      setMessage(enabled ? 'Activity reminders are enabled on this device.' : 'Scheduled activity reminders have been disabled.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to change reminder settings.'); }
    finally { setBusy(false); }
  };
  const configurePush = async (enabled: boolean) => {
    const id = session?.user.id;
    if (!id || busy) return;
    setBusy(true); setMessage(null);
    try { await updateNotifications(id, () => enabled ? enablePushForUser(id) : disablePushForUser(id));
      setMessage(enabled ? 'Push notifications enabled for this device.' : 'Push notifications disabled for this device.');
    } catch (error) {setMessage(error instanceof Error ? error.message : 'Notification settings could not be updated.');}
    finally {setBusy(false);}
  };
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{info.title}</Text>
        <Text style={styles.body}>{info.body}</Text>
        {page === 'account' && session?.user.email ? (
          <View style={styles.emailCard}>
            <Text style={styles.emailLabel}>ACCOUNT EMAIL</Text>
            <Text style={styles.emailValue}>{session.user.email}</Text>
          </View>
        ) : null}
        {page === 'change-password' ? (
          <>
            {session?.user.email && <CurrentPasswordForm key={session.user.id} userId={session.user.id} email={session.user.email} busy={busy} setBusy={setBusy} />}
            {linkedGoogle && session && <GooglePasswordForm userId={session.user.id} busy={busy} setBusy={setBusy} />}
            <Text style={styles.emailValue}>{session?.user.email ?? 'No signed-in email found'}</Text>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void changePassword()}
              style={styles.actionButton}
            >
              {busy ? (
                <ActivityIndicator color={theme.surface} />
              ) : (
                <Text style={styles.actionButtonText}>Send password reset email</Text>
              )}
            </Pressable>
            {session?.user.email && <RecoveryForm key={session.user.id} email={session.user.email} busy={busy} setBusy={setBusy} />}
          </>
        ) : null}
        {page === 'notifications' ? (
          <View style={{gap:12}}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void configurePush(true)} style={styles.actionButton}><Text style={styles.actionButtonText}>Enable push notifications</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void configurePush(false)} style={styles.back}><Text style={styles.action}>Disable push on this device</Text></Pressable>
            <Text style={styles.body}>Activity reminders are scheduled on this phone for 24 hours, 2 hours, and 30 minutes before approved or hosted activities. They need notification permission and a device build.</Text>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void configureReminders(true)} style={styles.actionButton}><Text style={styles.actionButtonText}>Enable activity reminders</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void configureReminders(false)} style={styles.back}><Text style={styles.action}>Disable activity reminders</Text></Pressable>
          </View>
        ) : null}
        {isDelete ? (
          <View style={{gap:12}}>
            {linkedGoogle && <Pressable accessibilityRole="link" onPress={() => router.push('/settings/change-password')}>
              <Text style={styles.action}>No VIBIN password? Set one with Google first.</Text>
            </Pressable>}
            <Text style={styles.body}>Confirm your password to request deletion and disable access to this account.</Text>
            <TextInput accessibilityLabel="Password for account deletion" secureTextEntry value={deletePassword} onChangeText={setDeletePassword} placeholder="Account password" autoCapitalize="none" style={[styles.emailCard,{color:theme.text}]} />
            <Pressable accessibilityRole="button" disabled={busy || !deletePassword} onPress={removeAccount} style={[styles.dangerButton,{opacity:busy||!deletePassword?0.5:1}]}>
              {busy ? <ActivityIndicator color={theme.surface}/> : <Text style={styles.dangerText}>Request account deletion</Text>}
            </Pressable>
          </View>
        ) : null}
        {message ? (
          <Text accessibilityRole="alert" style={styles.body}>
            {message}
          </Text>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <Text style={styles.action}>Back</Text>
        </Pressable>
      </ScrollView>

    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  content: { padding: 22, gap: 16 },
  title: { color: theme.text, fontSize: 29, fontWeight: '900' },
  body: { color: theme.secondaryText, lineHeight: 22, marginTop: 10 },
  back: { minHeight: 48, justifyContent: 'center' },
  action: { color: theme.primaryDark, fontWeight: '800' },
  emailCard: { backgroundColor: theme.surface, padding: 15, borderRadius: 14, gap: 6 },
  emailLabel: { color: theme.secondaryText, fontWeight: '900', fontSize: 10, letterSpacing: 1 },
  emailValue: { color: theme.text, fontWeight: '800', marginTop: 8 },
  actionButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  actionButtonText: { color: theme.surface, fontWeight: '900' },
  dangerButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: theme.danger,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  dangerText: { color: theme.surface, fontWeight: '900', textAlign: 'center' },
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,.4)' },
  dialog: { backgroundColor: theme.surface, borderRadius: 18, padding: 20, gap: 12 },
  heading: { color: theme.text, fontSize: 20, fontWeight: '900' },
});

