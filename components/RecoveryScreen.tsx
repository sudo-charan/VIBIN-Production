import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { theme } from '@/constants/theme';
import { recordEvent } from '@/lib/diagnostics';

export function RecoveryScreen({ retry }: ErrorBoundaryProps) {
  const recorded = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (recorded.current) return;
    recorded.current = true;
    recordEvent('screenErrors');
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  const recover = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await retry();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.page}>
      <Text accessibilityRole="header" style={styles.title}>VIBIN couldn’t open this screen</Text>
      <Text accessibilityRole="alert" style={styles.body}>
        {failed ? 'Close and reopen VIBIN to try again.' : 'Try again. If this keeps happening, close and reopen the app.'}
      </Text>
      <Pressable accessibilityRole="button" disabled={busy} style={styles.button} onPress={() => void recover()}>
        <Text style={styles.label}>{busy ? 'Retrying…' : 'Try again'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', padding: 28, gap: 16, backgroundColor: theme.background },
  title: { fontSize: 24, fontWeight: '800', color: theme.text },
  body: { fontSize: 16, lineHeight: 23, color: theme.text },
  button: { alignSelf: 'flex-start', backgroundColor: theme.primary, borderRadius: 16, padding: 16 },
  label: { color: theme.primaryDark, fontWeight: '800' },
});
