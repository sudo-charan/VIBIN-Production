import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { AuthButton } from '@/components/auth/AuthButton';
import { AuthTextField } from '@/components/auth/AuthTextField';
import { theme } from '@/constants/theme';
import { recoverPassword } from '@/lib/services/passwordRecovery';

type Props = { email: string; busy: boolean; setBusy: (value: boolean) => void };

export function RecoveryForm({ email, busy, setBusy }: Props) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);

  const submit = async () => {
    if (busy || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const issue = await recoverPassword(email, code, password, confirm);
      if (issue) setError(issue);
      else {
        setDone(true);
        setCode('');
        setPassword('');
        setConfirm('');
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  if (done) return <Text accessibilityRole="alert" style={{ color: theme.success }}>Password updated. Use your new password the next time you log in.</Text>;
  if (!open) return <AuthButton label="I have a reset code" variant="ghost" disabled={busy} onPress={() => setOpen(true)} />;
  return (
    <View style={{ gap: 8 }}>
      <AuthTextField label="Reset code" value={code} onChangeText={setCode} maxLength={10}
        keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" editable={!busy} />
      <AuthTextField label="New password" value={password} onChangeText={setPassword}
        autoCapitalize="none" autoCorrect={false} autoComplete="new-password" secureTextEntry editable={!busy} />
      <AuthTextField label="Confirm new password" value={confirm} onChangeText={setConfirm}
        autoCapitalize="none" autoCorrect={false} autoComplete="new-password" secureTextEntry editable={!busy}
        onSubmitEditing={() => void submit()} />
      {error && <Text accessibilityRole="alert" style={{ color: theme.danger }}>{error}</Text>}
      <AuthButton label="Update password" onPress={() => void submit()} busy={busy} />
    </View>
  );
}
