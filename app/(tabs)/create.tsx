import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, usePreventRemove } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { limits } from '@/constants/limits';
import { theme } from '@/constants/theme';
import { CalendarClockPicker } from '@/components/CalendarClockPicker';
import { activityCategories } from '@/constants/categories';
import { parseIndiaDateTime, validateFutureSchedule } from '@/constants/dateTime';
import { normalizeUserText } from '@/constants/text';
import type { ActivityInput } from '@/types/activity';
const steps = ['Basics', 'Date & time', 'Location', 'Capacity', 'Approval', 'Preview'];
const lastStep = steps.length;
const maxCapacity = 500;
export default function CreateScreen() {
  const { activityService, profile } = useAppState();
  const submitting = useRef(false);
  const [step, setStep] = useState(1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Food');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [city, setCity] = useState(profile.city);
  const [location, setLocation] = useState('');
  const [exactVenue, setExactVenue] = useState('');
  const [maxParticipants, setMaxParticipants] = useState('8');
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);
  const [joinPolicy, setJoinPolicy] = useState<'automatic' | 'manual'>('automatic');
  const [formMessage, setFormMessage] = useState<{ type: 'error' | 'success'; text: string; } | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [repeatRemoval, setRepeatRemoval] = useState<(() => void) | null>(null);
  const disableNavigationGuard = usePreventRemove(isDirty, ({ repeat }) => setRepeatRemoval(() => repeat));
  const validateAll = () => {
    if (!normalizeUserText(title) || !normalizeUserText(description)) return 'Add a title and description.';
    const scheduleError = validateFutureSchedule(date.trim(), startTime.trim(), endTime.trim());
    if (scheduleError) return scheduleError;
    if (!normalizeUserText(city) || !normalizeUserText(location) || !normalizeUserText(exactVenue))
      return 'Enter the city, general area, and exact venue.';
    const capacity = Number(maxParticipants);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > maxCapacity)
      return `Maximum participants must be a whole number from 1 to ${maxCapacity}.`;
    return null;
  };
  const buildInput = (): ActivityInput => ({
    title: normalizeUserText(title),
    description: normalizeUserText(description),
    category,
    location: `${normalizeUserText(location)}, ${normalizeUserText(city)}`,
    exactVenue: normalizeUserText(exactVenue),
    instructions: normalizeUserText(instructions) || undefined,
    startsAt: parseIndiaDateTime(date.trim(), startTime.trim())!.toISOString(),
    endsAt: parseIndiaDateTime(date.trim(), endTime.trim())!.toISOString(),
    maxParticipants: Number(maxParticipants),
    joinPolicy,
  });
  const resetForm = () => {
    setIsDirty(false);
    setStep(1);
    setTitle('');
    setDescription('');
    setCategory('Food');
    setDate('');
    setStartTime('');
    setEndTime('');
    setCity(profile.city);
    setLocation('');
    setExactVenue('');
    setMaxParticipants('8');
    setInstructions('');
    setJoinPolicy('automatic');
  };
  const saveDraft = async (publish: boolean) => {
    if (submitting.current) return;
    setFormMessage(null);
    const issue = validateAll();
    if (issue) {
      setFormMessage({ type: 'error', text: issue });
      return;
    }
    submitting.current = true;
    setSaving(true);
    try {
      const result = await activityService.create(buildInput(), publish);
      if (!result.ok) {
        setFormMessage({ type: 'error', text: result.error });
        return;
      }
      resetForm();
      router.push({ pathname: '/activity/[id]', params: { id: result.data.id } });
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };
  const continueStep = () => {
    setFormMessage(null);
    if (step === 1 && (!normalizeUserText(title) || !normalizeUserText(description))) {
      setFormMessage({ type: 'error', text: 'Add a title and description to continue.' });
      return;
    }
    if (step === 2) {
      const scheduleError = validateFutureSchedule(date.trim(), startTime.trim(), endTime.trim());
      if (scheduleError) {
        setFormMessage({ type: 'error', text: scheduleError });
        return;
      }
    }
    if (step === 3 && (!normalizeUserText(city) || !normalizeUserText(location) || !normalizeUserText(exactVenue))) {
      setFormMessage({ type: 'error', text: 'Enter city, general area, and exact venue.' });
      return;
    }
    if (
      step === 4 &&
      (!Number.isInteger(Number(maxParticipants)) ||
        Number(maxParticipants) < 1 ||
        Number(maxParticipants) > maxCapacity)
    ) {
      setFormMessage({ type: 'error', text: `Capacity must be a whole number from 1 to ${maxCapacity}.` });
      return;
    }
    setStep((current) => Math.min(lastStep, current + 1));
  };
  const discardAndLeave = () => {
    setIsDirty(false);
    const repeat = repeatRemoval;
    setRepeatRemoval(null);
    disableNavigationGuard();
    repeat?.();
  };
  const markDirty =
    <T extends string>(setter: (value: T) => void) =>
      (value: T) => {
        setter(value);
        setIsDirty(true);
        setFormMessage(null);
      };
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        style={styles.flex}
      >
        <Modal
          visible={Boolean(repeatRemoval)}
          transparent
          animationType="fade"
          onRequestClose={() => setRepeatRemoval(null)}
        >
          <View style={styles.overlay}>
            <View accessibilityViewIsModal style={styles.dialog}>
              <Text style={styles.dialogTitle}>Leave this activity draft?</Text>
              <Text style={styles.muted}>Your unsaved form changes will be lost.</Text>
              <View style={styles.actions}>
                <Pressable accessibilityRole="button" onPress={() => setRepeatRemoval(null)}>
                  <Text style={styles.link}>Keep editing</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={discardAndLeave}>
                  <Text style={styles.danger}>Discard changes</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
        <View style={styles.header}>
          <Text style={styles.title}>Create an activity</Text>
          <Text style={styles.subtitle}>
            Step {step} of {lastStep} · {steps[step - 1]}
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progress, { width: `${(step / lastStep) * 100}%` }]} />
          </View>
        </View>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          {step === 1 ? (
            <>
              <Field
                label="Activity title"
                value={title}
                onChangeText={markDirty(setTitle)}
                maxLength={limits.activityTitle}
                placeholder="e.g. Sunday pottery cafe"
              />
              <Field
                label="Description"
                value={description}
                onChangeText={markDirty(setDescription)}
                placeholder="Tell people what to expect"
                multiline
                maxLength={limits.activityDescription}
              />
              <Text style={styles.label}>Category</Text>
              <View style={styles.chips}>
                {activityCategories.map((item) => (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityState={{ selected: category === item }}
                    onPress={() => {
                      setCategory(item);
                      setIsDirty(true);
                      setFormMessage(null);
                    }}
                    style={[styles.chip, category === item && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, category === item && styles.chipTextSelected]}>{item}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
          {step === 2 ? (
            <>
              <CalendarClockPicker label="Activity date" kind="date" value={date} onChange={markDirty(setDate)} />
              <View style={styles.row}>
                <View style={styles.flex}>
                  <CalendarClockPicker
                    label="Start time"
                    kind="time"
                    value={startTime}
                    onChange={markDirty(setStartTime)}
                  />
                </View>
                <View style={styles.flex}>
                  <CalendarClockPicker label="End time" kind="time" value={endTime} onChange={markDirty(setEndTime)} />
                </View>
              </View>
            </>
          ) : null}
          {step === 3 ? (
            <>
              <Field label="City" value={city} onChangeText={markDirty(setCity)} maxLength={limits.city} />
              <Field
                label="General area"
                value={location}
                onChangeText={markDirty(setLocation)}
                maxLength={limits.activityArea}
                placeholder="Neighborhood or public area"
              />
              <Text style={styles.privacyHint}>Exact venue is private to the host and approved participants.</Text>
              <Field
                label="Exact venue or meeting point"
                value={exactVenue}
                onChangeText={markDirty(setExactVenue)}
                maxLength={limits.activityVenue}
              />
              <Field
                label="Venue instructions (optional)"
                value={instructions}
                onChangeText={markDirty(setInstructions)}
                multiline
                maxLength={limits.activityInstructions}
              />
            </>
          ) : null}
          {step === 4 ? (
            <>
              <Text style={styles.muted}>Capacity counts approved participants and excludes the host.</Text>
              <Field
                label="Maximum participants"
                value={maxParticipants}
                onChangeText={markDirty(setMaxParticipants)}
                placeholder="8"
                keyboardType="number-pad"
                maxLength={limits.capacityDigits}
              />
            </>
          ) : null}
          {step === 5 ? (
            <>
              <Text style={styles.section}>Choose how people join</Text>
              {(['automatic', 'manual'] as const).map((policy) => (
                <Pressable
                  key={policy}
                  accessibilityRole="button"
                  accessibilityState={{ selected: joinPolicy === policy }}
                  onPress={() => {
                    setJoinPolicy(policy);
                    setIsDirty(true);
                    setFormMessage(null);
                  }}
                  style={[styles.policy, joinPolicy === policy && styles.policySelected]}
                >
                  <Text style={styles.section}>
                    {policy === 'automatic' ? 'Automatic approval' : 'Manual approval'}
                  </Text>
                  <Text style={styles.muted}>
                    {policy === 'automatic'
                      ? 'Eligible users join immediately when a seat is available.'
                      : 'Review each request before approving a participant.'}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : null}
          {step === 6 ? (
            <>
              <Text style={styles.section}>Preview</Text>
              <Text style={styles.previewTitle}>{title}</Text>
              <Text style={styles.muted}>
                {category} · {date} · {startTime}–{endTime}
              </Text>
              <Text style={styles.muted}>
                {location}, {city}
              </Text>
              <Text style={styles.muted}>
                {Number(maxParticipants)} participants ·{' '}
                {joinPolicy === 'automatic' ? 'Automatic approval' : 'Manual approval'}
              </Text>
              <Text style={styles.previewDescription}>{description}</Text>
              <Text style={styles.privacyHint}>
                Exact venue is visible to you, and to approved participants while the activity is published. Title,
                description, category and venue cannot be changed after publishing.
              </Text>
              <Pressable accessibilityRole="button" onPress={() => setStep(1)}>
                <Text style={styles.link}>Edit details</Text>
              </Pressable>
            </>
          ) : null}
          {formMessage ? (
            <Text
              accessibilityRole={formMessage.type === 'error' ? 'alert' : 'text'}
              style={[styles.formMessage, formMessage.type === 'success' && styles.successMessage]}
            >
              {formMessage.text}
            </Text>
          ) : null}
          <View style={styles.navigation}>
            {step > 1 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setFormMessage(null);
                  setStep((current) => current - 1);
                }}
                style={styles.back}
              >
                <Text style={styles.link}>Back</Text>
              </Pressable>
            ) : null}
            {step < lastStep ? (
              <Pressable accessibilityRole="button" onPress={continueStep} style={[styles.submit, styles.next]}>
                <Text style={styles.submitText}>Continue</Text>
              </Pressable>
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={() => void saveDraft(false)}
                  style={styles.secondary}
                >
                  <Text style={styles.link}>Save draft</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={() => void saveDraft(true)}
                  style={[styles.submit, saving && styles.disabled]}
                >
                  <Text style={styles.submitText}>{saving ? 'Saving…' : 'Publish activity'}</Text>
                </Pressable>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
function Field({ label, ...props }: { label: string; } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        placeholderTextColor={theme.secondaryText}
        style={[styles.input, props.multiline && styles.textArea]}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: theme.background },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 },
  title: { fontSize: 29, fontWeight: '900', color: theme.text },
  subtitle: { color: theme.secondaryText, marginTop: 5 },
  progressTrack: { height: 5, backgroundColor: theme.muted, borderRadius: 3, overflow: 'hidden', marginTop: 10 },
  progress: { height: '100%', backgroundColor: theme.primaryDark },
  form: { padding: 20, paddingBottom: 20, gap: 12 },
  field: { marginBottom: 8 },
  label: { color: theme.text, fontSize: 13, fontWeight: '800', marginBottom: 7 },
  input: { minHeight: 50, borderRadius: 14, backgroundColor: theme.surface, paddingHorizontal: 14, color: theme.text },
  textArea: { minHeight: 100, paddingTop: 14, textAlignVertical: 'top' },
  privacyHint: { color: theme.secondaryText, fontSize: 12, lineHeight: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 19,
    backgroundColor: theme.muted,
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: theme.primaryDark },
  chipText: { color: theme.secondaryText, fontWeight: '700' },
  chipTextSelected: { color: theme.surface },
  row: { flexDirection: 'row', gap: 9 },
  secondary: { minHeight: 42, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  link: { color: theme.primaryDark, fontWeight: '800' },
  danger: { color: theme.danger, fontWeight: '800' },
  muted: { color: theme.secondaryText, lineHeight: 20 },
  section: { color: theme.text, fontSize: 18, fontWeight: '900' },
  policy: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 16,
    padding: 15,
    gap: 5,
  },
  policySelected: { borderColor: theme.primaryDark, backgroundColor: theme.primary },
  previewTitle: { color: theme.text, fontSize: 23, fontWeight: '900' },
  previewDescription: { color: theme.text, lineHeight: 21 },
  navigation: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 10,
  },
  back: { minHeight: 48, paddingHorizontal: 14, justifyContent: 'center' },
  submit: {
    minHeight: 52,
    borderRadius: 15,
    backgroundColor: theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  next: { flex: 1 },
  disabled: { opacity: 0.6 },
  submitText: { color: theme.surface, fontWeight: '900' },
  formMessage: { color: theme.danger, lineHeight: 20 },
  successMessage: { color: theme.success },
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,.4)' },
  dialog: { backgroundColor: theme.surface, padding: 20, borderRadius: 20, gap: 12 },
  dialogTitle: { color: theme.text, fontSize: 19, fontWeight: '900' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
});
