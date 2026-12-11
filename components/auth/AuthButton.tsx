import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { theme } from '@/constants/theme';

type Props = { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; variant?: 'primary' | 'ghost'; };

export function AuthButton({ label, onPress, busy = false, disabled = false, variant = 'primary' }: Props) {
  const inactive = busy || disabled;
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        primary ? styles.primary : styles.ghost,
        inactive && styles.inactive,
        pressed && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? theme.surface : theme.primaryDark} />
      ) : (
        <Text style={[styles.text, !primary && styles.ghostText]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  primary: { backgroundColor: theme.primaryDark },
  ghost: { backgroundColor: theme.surface, borderWidth: 1.5, borderColor: theme.border },
  inactive: { opacity: 0.5 },
  pressed: { transform: [{ scale: 0.985 }] },
  text: { color: theme.surface, fontSize: 16, fontWeight: '900' },
  ghostText: { color: theme.primaryDark },
});
