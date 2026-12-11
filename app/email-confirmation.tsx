import { router, useLocalSearchParams } from 'expo-router';
import { MailCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AuthButton } from '@/components/auth/AuthButton';
import { AuthShell } from '@/components/auth/AuthShell';
import { useAuthState } from '@/components/AuthState';
import { theme } from '@/constants/theme';
import { formatAuthError } from '@/lib/authValidation';

const RESEND_COOLDOWN_SECONDS = 30;

export default function EmailConfirmationScreen() {
  const { email = '' } = useLocalSearchParams<{ email?: string; }>();
  const { resendConfirmation } = useAuthState();
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean; } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const resend = async () => {
    if (!email || busy || cooldown > 0) return;
    setBusy(true);
    try {
      await resendConfirmation(email);
      setMessage({ text: 'Confirmation email sent again.', error: false });
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (caught) {
      setMessage({ text: formatAuthError(caught), error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <View style={styles.icon}>
        <MailCheck size={30} color={theme.primaryDark} />
      </View>
      <Text style={styles.title}>Check your email</Text>
      <Text style={styles.copy}>
        We sent a confirmation link to <Text style={styles.email}>{email || 'your email address'}</Text>. Open it, then
        come back and log in.
      </Text>
      {message ? (
        <Text accessibilityRole="alert" style={[styles.message, message.error && styles.error]}>
          {message.text}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <AuthButton label="Back to log in" onPress={() => router.replace('/sign-in')} />
        {email ? (
          <AuthButton
            variant="ghost"
            label={cooldown > 0 ? `Resend email in ${cooldown}s` : 'Resend email'}
            busy={busy}
            disabled={cooldown > 0}
            onPress={() => void resend()}
          />
        ) : null}
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 34,
  },
  title: { color: theme.text, fontSize: 30, fontWeight: '900', letterSpacing: -0.6, marginTop: 20 },
  copy: { color: theme.secondaryText, fontSize: 15, lineHeight: 23, marginTop: 6 },
  email: { color: theme.text, fontWeight: '800' },
  message: { color: theme.success, marginTop: 14, lineHeight: 20 },
  error: { color: theme.danger },
  actions: { gap: 12, marginTop: 24 },
});
