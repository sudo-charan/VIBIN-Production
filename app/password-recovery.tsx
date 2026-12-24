import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Text, StyleSheet } from 'react-native';
import { AuthShell } from '@/components/auth/AuthShell';
import { AuthTextField } from '@/components/auth/AuthTextField';
import { AuthButton } from '@/components/auth/AuthButton';
import { useAuthState } from '@/components/AuthState';
import { takeRecoveryCode } from '@/lib/authCallback';
import { validateNewPassword } from '@/lib/authValidation';
import { finishNativePasswordReset } from '@/lib/services/nativePasswordRecovery';
import { theme } from '@/constants/theme';

export default function PasswordRecoveryScreen() {
  const { session, eligible, error: accountError } = useAuthState();
  const [code, setCode] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const submitting = useRef(false);
  useFocusEffect(useCallback(() => {
    const incoming = takeRecoveryCode();
    if (incoming) {
      setCode(incoming);
      setError(null);
      setDone(false);
    }
    return () => {
      setCode(null);
      setPassword('');
      setConfirm('');
    };
  }, []));

  const exit = () => {
    if (!session) router.replace('/forgot-password');
    else if (accountError) router.replace('/account-status');
    else if (!eligible) router.replace('/onboarding');
    else router.replace('/settings/change-password');
  };

  const submit = async () => {
    if (submitting.current || !code) return;
    const issue = validateNewPassword(password) ?? (password !== confirm ? 'Passwords do not match.' : null);
    setError(issue);
    if (issue) return;
    submitting.current = true;
    setBusy(true);
    try {
      const result = await finishNativePasswordReset(code, password, confirm);
      setCode(null);
      setPassword('');
      setConfirm('');
      setError(result);
      setDone(!result);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <Text style={styles.title}>Choose a new password</Text>
      {done ? <Text accessibilityRole="alert" style={styles.success}>Password updated. Use your new password next time you log in.</Text> :
        code ? <>
          <Text style={styles.copy}>Your reset link must be from a recent request on this device.</Text>
          <AuthTextField label="New password" value={password} onChangeText={setPassword} autoCapitalize="none" autoCorrect={false}
            secureTextEntry autoComplete="new-password" editable={!busy} />
          <AuthTextField label="Confirm new password" value={confirm} onChangeText={setConfirm} autoCapitalize="none" autoCorrect={false}
            secureTextEntry autoComplete="new-password" editable={!busy} onSubmitEditing={() => void submit()} />
          <AuthButton label="Update password" busy={busy} onPress={() => void submit()} />
        </> : !error ? <Text style={styles.copy}>No valid reset link was received. Request a new email and open its link on this device.</Text> : null}
      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <AuthButton label={done && !session ? 'Back to log in' : done ? 'Continue' : 'Back to password reset'} variant="ghost" disabled={busy}
        onPress={() => done && !session ? router.replace('/sign-in') : exit()} />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  title: { color: theme.text, fontSize: 30, fontWeight: '900', marginTop: 30 },
  copy: { color: theme.secondaryText, lineHeight: 22, marginBottom: 18 },
  error: { color: theme.danger, marginVertical: 10 },
  success: { color: theme.success, marginVertical: 18 },
});
