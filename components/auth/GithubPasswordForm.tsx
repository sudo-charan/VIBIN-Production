import { useState } from 'react';
import { Text, View } from 'react-native';
import { AuthButton } from './AuthButton';
import { AuthTextField } from './AuthTextField';
import { setGithubPassword } from '@/lib/services/githubAuth';
import { theme } from '@/constants/theme';

type Props = { userId: string; busy: boolean; setBusy: (value: boolean) => void };

export function GithubPasswordForm({ userId, busy, setBusy }: Props) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const issue = await setGithubPassword(userId, password, confirm);
      setMessage(issue ?? 'VIBIN password updated.');
      if (!issue) {
        setPassword('');
        setConfirm('');
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.text }}>Choose a new password for VIBIN. Never enter your GitHub password here.</Text>
      <AuthTextField label="New VIBIN password" value={password} onChangeText={setPassword}
        autoCapitalize="none" autoCorrect={false} autoComplete="new-password" secureTextEntry editable={!busy} />
      <AuthTextField label="Confirm VIBIN password" value={confirm} onChangeText={setConfirm}
        autoCapitalize="none" autoCorrect={false} autoComplete="new-password" secureTextEntry editable={!busy} />
      <AuthButton label="Verify with GitHub and save" busy={busy} onPress={() => void submit()} />
      {!!message && <Text accessibilityRole="alert" style={{ color: theme.text }}>{message}</Text>}
    </View>
  );
}
