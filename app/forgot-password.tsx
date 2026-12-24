import { RecoveryForm } from '@/components/auth/RecoveryForm';
import { router } from 'expo-router';
import { Mail } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthButton } from '@/components/auth/AuthButton';
import { AuthShell } from '@/components/auth/AuthShell';
import { AuthTextField } from '@/components/auth/AuthTextField';
import { useAuthState } from '@/components/AuthState';
import { theme } from '@/constants/theme';
import { formatAuthError, validateEmail } from '@/lib/authValidation';

export default function ForgotPasswordScreen() {
  const { sendPasswordReset } = useAuthState();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    const emailError = validateEmail(email);
    setError(emailError);
    if (emailError) return;
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (caught) {
      setError(formatAuthError(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <Text style={styles.title}>Reset your password</Text>
      <Text style={styles.copy}>Enter the email for your account. If it exists, we will email you reset instructions.</Text>
      <AuthTextField
        label="Email"
        icon={<Mail size={18} color={theme.secondaryText} />}
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          setError(null);
          setSent(false);
        }}
        error={error}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        returnKeyType="send"
        maxLength={254}
        editable={!busy}
        onSubmitEditing={() => void submit()}
      />
      {sent ? (
        <Text accessibilityRole="alert" style={styles.success}>
          If an account uses this email, reset instructions are on their way. Open the reset link on this device, or enter a reset code if the email contains one. Check your inbox and spam folder.
        </Text>
      ) : null}
      <View style={styles.submit}>
        <AuthButton label={sent ? 'Send again' : 'Send reset email'} busy={busy} onPress={() => void submit()} />
      </View>
      {!validateEmail(email) && <RecoveryForm key={email} email={email} busy={busy} setBusy={setBusy} />}
      <Pressable accessibilityRole="link" onPress={() => router.replace('/sign-in')} style={styles.back}>
        <Text style={styles.link}>Back to log in</Text>
      </Pressable>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  title: { color: theme.text, fontSize: 30, fontWeight: '900', letterSpacing: -0.6, marginTop: 30 },
  copy: { color: theme.secondaryText, fontSize: 15, lineHeight: 22, marginTop: 4, marginBottom: 18 },
  success: { color: theme.success, lineHeight: 20, marginTop: 12 },
  submit: { marginTop: 20 },
  back: { minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  link: { color: theme.primaryDark, fontWeight: '800' },
});

