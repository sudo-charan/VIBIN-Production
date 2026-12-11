import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthState } from '@/components/AuthState';
import { theme } from '@/constants/theme';

export default function AccountStatusScreen() {
  const { refreshEligibility, signOut, error } = useAuthState();
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const retry = async () => {
    setBusy(true);
    try {
      await refreshEligibility();
    } catch {
      // The provider keeps the error visible and this route active for another retry.
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setSignOutError(null);
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      setSignOutError('Could not sign out. Check your connection and try again.');
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.brand}>VIBIN.</Text>
        <Text style={styles.title}>{error?.includes('deletion') ? 'Account deletion requested' : 'Can’t verify your account'}</Text>
        <Text style={styles.description}>
          {error ?? 'VIBIN could not verify your account. Check your connection and try again.'}
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={busy || signingOut}
          accessibilityState={{ disabled: busy || signingOut }}
          onPress={() => void retry()}
          style={[styles.button, (busy || signingOut) && styles.disabled]}
        >
          {busy ? <ActivityIndicator color={theme.surface} /> : <Text style={styles.buttonText}>Try again</Text>}
        </Pressable>
        {signOutError ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {signOutError}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          disabled={busy || signingOut}
          onPress={() => void handleSignOut()}
          style={styles.signOut}
        >
          {signingOut ? (
            <ActivityIndicator color={theme.secondaryText} />
          ) : (
            <Text style={styles.signOutText}>Sign out</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, justifyContent: 'center', backgroundColor: theme.background },
  content: { padding: 24 },
  brand: { color: theme.primaryDark, fontSize: 26, fontWeight: '900', letterSpacing: -1 },
  title: { color: theme.text, fontSize: 27, fontWeight: '900', marginTop: 28 },
  description: { color: theme.secondaryText, marginTop: 10, lineHeight: 21 },
  button: {
    height: 54,
    borderRadius: 15,
    backgroundColor: theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },
  disabled: { opacity: 0.5 },
  buttonText: { color: theme.surface, fontWeight: '900', fontSize: 16 },
  signOut: { alignItems: 'center', padding: 18 },
  signOutText: { color: theme.secondaryText, fontWeight: '800' },
  error: { color: theme.danger, marginTop: 12, lineHeight: 20 },
});
