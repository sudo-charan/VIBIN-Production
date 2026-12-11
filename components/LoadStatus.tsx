import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppState } from '@/components/AppState';
import { theme } from '@/constants/theme';

/** Shows a spinner during the first load and a retry banner when the server could not be reached. */
export function LoadStatus() {
  const { loading, loadError, refresh } = useAppState();
  const [retrying, setRetrying] = useState(false);
  const retry = async () => {
    if (retrying) return;
    setRetrying(true);
    try { await refresh(); } finally { setRetrying(false); }
  };
  if (loading) {
    return (
      <View style={styles.row} accessibilityLiveRegion="polite">
        <ActivityIndicator color={theme.primaryDark} />
        <Text style={styles.text}>Loading plans…</Text>
      </View>
    );
  }
  if (!loadError) return null;
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <Text style={[styles.text, styles.error]}>{loadError}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Retry loading activities" disabled={retrying} onPress={() => void retry()} hitSlop={8}>
        <Text style={styles.retry}>{retrying ? 'Retrying…' : 'Retry'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 10 },
  text: { flex: 1, color: theme.secondaryText, fontSize: 13 },
  error: { color: theme.danger },
  retry: { color: theme.primaryDark, fontWeight: '900' },
});
