import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { limits } from '@/constants/limits';
import { theme } from '@/constants/theme';
import type { ReportReason, ReportTargetType } from '@/types/moderation';

const reasons: { code: ReportReason; label: string; }[] = [
  { code: 'inappropriate_behaviour', label: 'Inappropriate behaviour' },
  { code: 'harassment', label: 'Harassment' },
  { code: 'fake_profile', label: 'Fake profile' },
  { code: 'spam', label: 'Spam' },
  { code: 'unsafe_activity', label: 'Unsafe activity' },
  { code: 'misleading_information', label: 'Misleading information' },
  { code: 'other', label: 'Other' },
];
export default function ReportScreen() {
  const { targetType = 'activity', targetId = '' } = useLocalSearchParams<{
    targetType?: ReportTargetType;
    targetId?: string;
  }>();
  const { moderationService } = useAppState();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [details, setDetails] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const submit = async () => {
    if (busy || sent) return;
    if (!reason) {
      setMessage('Choose a report reason.');
      return;
    }
    setBusy(true);
    try {
      const result = await moderationService.report(targetType, targetId, reason, details.trim());
      if (result.ok) setSent(true);
      setMessage(result.ok ? 'Thanks. Your report was sent to the VIBIN team for review.' : result.error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Report {targetType}</Text>
        <Text style={styles.label}>Choose a reason</Text>
        {reasons.map((item) => (
          <Pressable
            key={item.code}
            accessibilityRole="button"
            accessibilityState={{ selected: reason === item.code }}
            onPress={() => setReason(item.code)}
            style={[styles.reason, reason === item.code && styles.selected]}
          >
            <Text style={[styles.reasonText, reason === item.code && styles.selectedText]}>{item.label}</Text>
          </Pressable>
        ))}
        <Text style={styles.label}>Additional details (optional)</Text>
        <TextInput
          accessibilityLabel="Additional details"
          value={details}
          onChangeText={setDetails}
          multiline
          maxLength={limits.reportDetails}
          placeholder="Add context"
          placeholderTextColor={theme.secondaryText}
          style={styles.input}
        />
        {message ? (
          <Text accessibilityRole="alert" style={styles.message}>
            {message}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          disabled={busy || sent}
          onPress={() => void submit()}
          style={[styles.primary, (busy || sent) && { opacity: 0.6 }]}
        >
          <Text style={styles.primaryText}>{busy ? 'Sending…' : sent ? 'Report sent' : 'Submit report'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.cancel}>
          <Text style={styles.link}>Cancel</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  content: { padding: 20, gap: 10 },
  title: { color: theme.text, fontSize: 29, fontWeight: '900' },
  label: { color: theme.text, fontWeight: '800', marginTop: 12 },
  reason: {
    minHeight: 45,
    paddingHorizontal: 13,
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: theme.surface,
  },
  selected: { backgroundColor: theme.primaryDark },
  reasonText: { color: theme.text, fontWeight: '700' },
  selectedText: { color: theme.surface },
  input: {
    minHeight: 100,
    textAlignVertical: 'top',
    padding: 13,
    color: theme.text,
    backgroundColor: theme.surface,
    borderRadius: 13,
  },
  message: { color: theme.primaryDark, lineHeight: 20 },
  primary: {
    minHeight: 52,
    borderRadius: 15,
    backgroundColor: theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  primaryText: { color: theme.surface, fontWeight: '900' },
  cancel: { minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  link: { color: theme.primaryDark, fontWeight: '800' },
});
