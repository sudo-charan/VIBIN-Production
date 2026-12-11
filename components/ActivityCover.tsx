import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '@/constants/theme';

// Soft tints so each category is recognisable at a glance without needing uploaded photos.
const TINTS: Record<string, string> = {
  Sports: '#D5FF52',
  Fitness: '#FFD9A8',
  Outdoors: '#BFE8C5',
  Food: '#FFD1CC',
  Entertainment: '#D9CCFF',
  Creativity: '#FFC9E3',
  Learning: '#C7E3FF',
  Social: '#FFF0A8',
  Travel: '#B8EDE6',
  Gaming: '#CBD1FF',
  Photography: '#E4E4DD',
  Music: '#F3C8FF',
};

type Props = { category: string; style?: StyleProp<ViewStyle>; accessibilityLabel?: string; large?: boolean; };

export function ActivityCover({ category, style, accessibilityLabel, large = false }: Props) {
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? `${category} activity`}
      style={[styles.cover, { backgroundColor: TINTS[category] ?? theme.muted }, style]}
    >
      <Text style={[styles.letter, large && styles.letterLarge]}>{category.trim().charAt(0).toUpperCase() || 'V'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  letter: { color: theme.primaryDark, fontSize: 38, fontWeight: '900', opacity: 0.35 },
  letterLarge: { fontSize: 96 },
});
