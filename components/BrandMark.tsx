import { StyleSheet, Text, View } from 'react-native';
import { theme } from '@/constants/theme';

type Props = { size?: number; color?: string; };

/** The VIBIN wordmark: bold type with the signature lime dot. */
export function BrandMark({ size = 28, color = theme.primaryDark }: Props) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="VIBIN" style={styles.row}>
      <Text style={[styles.word, { fontSize: size, color, letterSpacing: -size * 0.05 }]}>VIBIN</Text>
      <View
        style={[
          styles.dot,
          {
            width: size * 0.26,
            height: size * 0.26,
            borderRadius: size * 0.13,
            marginLeft: size * 0.05,
            marginBottom: size * 0.12,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  word: { fontWeight: '900' },
  dot: { backgroundColor: theme.primary, borderWidth: 1.5, borderColor: theme.primaryDark },
});
