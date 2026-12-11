import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppState } from '@/components/AppState';
import { theme } from '@/constants/theme';

/** Shows a spinner during the first load and a retry banner when the server could not be reached. */
export function LoadStatus() {
  const { loading, loadError, refresh } = useAppState();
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
      <Pressable accessibilityRole="button" onPress={() => void refresh()} hitSlop={8}>
        <Text style={styles.retry}>Retry</Text>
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
