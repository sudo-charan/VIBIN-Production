import { Pressable, StyleSheet, Text } from 'react-native';
import { theme } from '@/constants/theme';
import type { Activity } from '@/types/activity';

type Props = {
  activity: Activity;
  joined: boolean;
  pending: boolean;
  hosting: boolean;
  onPress: () => void;
  compact?: boolean;
};

export function JoinButton({ activity, joined, pending, hosting, onPress, compact = false }: Props) {
  const full = activity.participantCount >= activity.maxParticipants;
  const disabled = hosting || (!joined && full);
  const label = hosting ? 'Hosting' : pending ? 'Pending' : joined ? 'Leave' : full ? 'Full' : 'Join';
  const accessibilityLabel = hosting
    ? `You are hosting ${activity.title}`
    : joined
      ? `Leave ${activity.title}`
      : full
        ? `${activity.title} is full`
        : `Join ${activity.title}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      hitSlop={6}
      disabled={disabled}
      onPress={(event) => {
        event.stopPropagation();
        onPress();
      }}
      style={[
        compact ? styles.compact : styles.regular,
        joined && styles.joined,
        !compact && full && !joined && styles.full,
      ]}
    >
      <Text style={[compact ? styles.compactText : styles.regularText, (joined || hosting) && styles.joinedText]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  regular: {
    backgroundColor: theme.primary,
    height: 38,
    minWidth: 72,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: {
    minWidth: 62,
    paddingHorizontal: 7,
    height: 36,
    borderRadius: 11,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joined: { backgroundColor: theme.primaryDark },
  full: { backgroundColor: theme.muted },
  regularText: { color: theme.primaryDark, fontWeight: '800' },
  compactText: { color: theme.primaryDark, fontSize: 12, fontWeight: '800' },
  joinedText: { color: theme.surface },
});
