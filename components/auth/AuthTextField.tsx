import { forwardRef, useState, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { theme } from '@/constants/theme';

export type TextInputInstance = ComponentRef<typeof TextInput>;

type Props = TextInputProps & {
  label: string;
  error?: string | null;
  icon?: ReactNode;
  trailing?: ReactNode;
};

export const AuthTextField = forwardRef<TextInputInstance, Props>(function AuthTextField(
  { label, error, icon, trailing, onFocus, onBlur, style, ...input },
  ref,
) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, focused && styles.boxFocused, Boolean(error) && styles.boxError]}>
        {icon ? <View style={styles.icon}>{icon}</View> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={theme.secondaryText}
          style={[styles.input, style]}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          {...input}
        />
        {trailing}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  field: { gap: 7 },
  label: { color: theme.text, fontSize: 13, fontWeight: '800' },
  box: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: theme.border,
    backgroundColor: theme.surface,
    paddingHorizontal: 14,
  },
  boxFocused: { borderColor: theme.primaryDark },
  boxError: { borderColor: theme.danger },
  icon: { width: 20, alignItems: 'center' },
  input: { flex: 1, minHeight: 52, color: theme.text, fontSize: 16 },
  error: { color: theme.danger, fontSize: 12, lineHeight: 17 },
});
