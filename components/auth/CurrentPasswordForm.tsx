import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { AuthButton } from './AuthButton';
import { AuthTextField } from './AuthTextField';
import { changePasswordWithCurrent } from '@/lib/services/changePassword';
import { theme } from '@/constants/theme';

type Props = { userId: string; email: string; busy: boolean; setBusy: (value: boolean) => void };

export function CurrentPasswordForm({ userId, email, busy, setBusy }: Props) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const submitting = useRef(false);

  const submit = async () => {
    if (busy || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const issue = await changePasswordWithCurrent(userId, email, current, password, confirm);
      setMessage({ text: issue ?? 'Password updated. Use your new password the next time you log in.', error: !!issue });
      if (!issue) {
        setPassword('');
        setConfirm('');
        setOpen(false);
      }
    } finally {
      setCurrent('');
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8 }}>
      {!open ? (
        <AuthButton label="Change with current password" disabled={busy} onPress={() => { setOpen(true); setMessage(null); }} />
      ) : (
        <>
          <Text style={{ color: theme.secondaryText }}>Verify your current VIBIN password. No reset email is needed.</Text>
          <AuthTextField label="Current VIBIN password" value={current} onChangeText={setCurrent}
            autoCapitalize="none" autoCorrect={false} autoComplete="current-password" secureTextEntry editable={!busy} />
          <AuthTextField label="New password" value={password} onChangeText={setPassword}
            autoCapitalize="none" autoCorrect={false} autoComplete="new-password" secureTextEntry editable={!busy} />
          <AuthTextField label="Confirm new password" value={confirm} onChangeText={setConfirm}
            autoCapitalize="none" autoCorrect={false} autoComplete="new-password" secureTextEntry editable={!busy}
            onSubmitEditing={() => void submit()} />
          <AuthButton label="Verify and update password" busy={busy} onPress={() => void submit()} />
          <AuthButton label="Cancel" variant="ghost" disabled={busy} onPress={() => {
            setCurrent(''); setPassword(''); setConfirm(''); setMessage(null); setOpen(false);
          }} />
        </>
      )}
      {message && <Text accessibilityRole="alert" style={{ color: message.error ? theme.danger : theme.success }}>{message.text}</Text>}
    </View>
  );
}
