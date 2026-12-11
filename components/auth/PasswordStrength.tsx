import { Check, Circle } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '@/constants/theme';
import { PASSWORD_MIN_LENGTH, getPasswordChecks, getPasswordStrength } from '@/lib/authValidation';

const levelColors = [theme.border, theme.danger, theme.warning, theme.success, theme.success];

export function PasswordStrength({ password }: { password: string; }) {
  if (!password) return null;
  const strength = getPasswordStrength(password);
  const checks = getPasswordChecks(password);
  const rules = [
    { label: `${PASSWORD_MIN_LENGTH}+ characters`, met: checks.length },
    { label: 'A letter', met: checks.letter },
    { label: 'A number', met: checks.number },
  ];
  return (
    <View accessible accessibilityLabel={`Password strength: ${strength.label}`} style={styles.wrap}>
      <View style={styles.bars}>
        {[1, 2, 3, 4].map((bar) => (
          <View
            key={bar}
            style={[
              styles.bar,
              { backgroundColor: bar <= strength.level ? levelColors[strength.level] : theme.border },
            ]}
          />
        ))}
        <Text style={styles.label}>{strength.label}</Text>
      </View>
      <View style={styles.rules}>
        {rules.map((rule) => (
          <View key={rule.label} style={styles.rule}>
            {rule.met ? (
              <Check size={13} color={theme.success} strokeWidth={3} />
            ) : (
              <Circle size={12} color={theme.secondaryText} />
            )}
            <Text style={[styles.ruleText, rule.met && styles.ruleMet]}>{rule.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginTop: -2 },
  bars: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  bar: { flex: 1, height: 5, borderRadius: 3 },
  label: { minWidth: 62, textAlign: 'right', color: theme.secondaryText, fontSize: 12, fontWeight: '800' },
  rules: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  ruleText: { color: theme.secondaryText, fontSize: 12 },
  ruleMet: { color: theme.success, fontWeight: '700' },
});
