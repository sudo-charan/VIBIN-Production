import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthState } from '@/components/AuthState';
import { useAppState } from '@/components/AppState';
import { countGraphemes, firstCharacter, normalizeUserText } from '@/constants/text';
import { limits } from '@/constants/limits';
import { theme } from '@/constants/theme';
import { formatDateOfBirthInput, isAtLeast18InIndia } from '@/constants/dateTime';
import { allInterests } from '@/constants/interests';
import type { LocalProfile } from '@/types/profile';
import { normalizeUsernameInput } from '@/lib/services/identityService';
import { persistProfilePhoto } from '@/lib/services/profilePhotoService';

export default function OnboardingScreen() {
  const { session, completeOnboarding, signOut, error: authError } = useAuthState();
  const { replaceProfile } = useAppState();
  const [step, setStep] = useState(1);
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [city, setCity] = useState('Mangaluru');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [interests, setInterests] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const toggleInterest = (interest: string) =>
    setInterests((current) =>
      current.includes(interest) ? current.filter((item) => item !== interest) : [...current, interest],
    );
  const pickPhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]) setAvatarUri(await persistProfilePhoto(result.assets[0].uri));
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : 'Could not save this profile photo. Try another image.');
    }
  };
  const continueStep = () => {
    setMessage(null);
    if (
      step === 1 &&
      (!displayName.trim() ||
        countGraphemes(displayName.trim()) > limits.displayName ||
        !isAtLeast18InIndia(dateOfBirth.trim()))
    ) {
      setMessage(
        !isAtLeast18InIndia(dateOfBirth.trim())
          ? 'VIBIN is for people aged 18 and over. Enter a valid date of birth in YYYY-MM-DD format.'
          : 'Enter a display name of up to 80 characters.',
      );
      return;
    }
    if (step === 2 && !/^[a-z0-9_]{3,20}$/.test(normalizeUsernameInput(username))) {
      setMessage('Username must be 3–20 letters, numbers, or underscores.');
      return;
    }
    if (step === 3 && countGraphemes(bio) > limits.bio) {
      setMessage(`Bio must be ${limits.bio} characters or fewer.`);
      return;
    }
    if (step === 4 && !city.trim()) {
      setMessage('Choose or enter your city.');
      return;
    }
    if (step < 5) setStep((current) => current + 1);
    else void finish();
  };
  const finish = async () => {
    setMessage(null);
    if (!isAtLeast18InIndia(dateOfBirth.trim())) {
      setMessage('VIBIN is for people aged 18 and over. Enter a valid date of birth in YYYY-MM-DD format.');
      setStep(1);
      return;
    }
    const normalizedUsername = normalizeUsernameInput(username);
    if (!/^[a-z0-9_]{3,20}$/.test(normalizedUsername)) {
      setMessage('Username must be 3–20 letters, numbers, or underscores.');
      setStep(2);
      return;
    }
    if (!displayName.trim() || !city.trim()) {
      setMessage('Complete your display name and city.');
      return;
    }
    if (countGraphemes(bio) > limits.bio) {
      setMessage(`Bio must be ${limits.bio} characters or fewer.`);
      setStep(3);
      return;
    }
    if (!session?.user.id) {
      setMessage('Your sign-in session is unavailable. Sign in again to finish setup.');
      return;
    }
    setBusy(true);
    try {
      const profile: LocalProfile = {
        id: session.user.id,
        username: normalizedUsername,
        displayName: normalizeUserText(displayName),
        bio: normalizeUserText(bio),
        city: normalizeUserText(city),
        interests,
        avatarUri,
        adultSelfAttested: true,
        updatedAt: new Date().toISOString(),
      };
      const saved = await completeOnboarding(profile, dateOfBirth.trim());
      replaceProfile(profile);
      setDateOfBirth('');
      if (!saved)
        setMessage(
          'Your profile is active for this session, but local storage is unavailable. It may need to be entered again after restarting.',
        );
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : 'Could not complete your profile setup. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const exit = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      setMessage('Could not sign out. Check your connection and try again.');
    } finally {
      setSigningOut(false);
    }
  };
  const headings = ['Your identity', 'Choose a username', 'About you', 'Your location', 'Your interests'];

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.brand}>VIBIN.</Text>
          <Text style={styles.stepLabel}>STEP {step} OF 5</Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progress, { width: `${step * 20}%` }]} />
          </View>
          <Text style={styles.title}>{headings[step - 1]}</Text>
          <Text style={styles.subtitle}>
            {step === 1
              ? 'Tell people how to recognize you. Your date of birth is only used once to confirm you are 18 or over. VIBIN does not keep it.'
              : 'You can change your profile details later.'}
          </Text>
          {step === 1 ? (
            <>
              <View style={styles.avatarSection}>
                {avatarUri ? (
                  <Image source={{ uri: avatarUri }} style={styles.avatar} />
                ) : (
                  <View style={styles.avatarPlaceholder}>
                    <Text style={styles.avatarInitial}>{firstCharacter(displayName)}</Text>
                  </View>
                )}
                <Pressable accessibilityRole="button" onPress={() => void pickPhoto()} style={styles.photoButton}>
                  <Text style={styles.actionText}>{avatarUri ? 'Change photo' : 'Choose profile photo'}</Text>
                </Pressable>
              </View>
              <Field
                label="Display name"
                value={displayName}
                onChangeText={setDisplayName}
                maxLength={limits.displayName}
              />
              <Field
                label="Date of birth · YYYY-MM-DD"
                value={dateOfBirth}
                onChangeText={(value) => setDateOfBirth(formatDateOfBirthInput(value))}
                keyboardType="number-pad"
                placeholder="YYYY-MM-DD"
                maxLength={10}
              />
            </>
          ) : null}
          {step === 2 ? (
            <Field
              label="Username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={limits.username}
              placeholder="3–20 letters, numbers, underscores"
            />
          ) : null}
          {step === 3 ? (
            <Field label="Bio (optional)" value={bio} onChangeText={setBio} multiline maxLength={limits.bio} />
          ) : null}
          {step === 4 ? <Field label="City" value={city} onChangeText={setCity} maxLength={limits.city} /> : null}
          {step === 5 ? (
            <View style={styles.interests}>
              {allInterests.map((interest) => {
                const selected = interests.includes(interest);
                return (
                  <Pressable
                    key={interest}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => toggleInterest(interest)}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{interest}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {message || authError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {message ?? authError}
            </Text>
          ) : null}
          <View style={styles.buttons}>
            {step > 1 ? (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  setMessage(null);
                  setStep((current) => current - 1);
                }}
                style={styles.back}
              >
                <Text style={styles.backText}>Back</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={continueStep}
              style={[styles.button, step > 1 && styles.continueButton, busy && styles.disabled]}
            >
              {busy ? (
                <ActivityIndicator color={theme.surface} />
              ) : (
                <Text style={styles.buttonText}>{step === 5 ? 'Finish setup' : 'Continue'}</Text>
              )}
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={busy || signingOut}
            onPress={() => void exit()}
            style={styles.signOut}
          >
            {signingOut ? (
              <ActivityIndicator color={theme.secondaryText} />
            ) : (
              <Text style={styles.signOutText}>Sign out</Text>
            )}
          </Pressable>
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
        placeholder={props.placeholder ?? label}
        placeholderTextColor={theme.secondaryText}
        style={[styles.input, props.multiline && styles.multiline]}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: theme.background },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  brand: { color: theme.primaryDark, fontSize: 26, fontWeight: '900' },
  stepLabel: { color: theme.primaryDark, fontWeight: '900', fontSize: 12, marginTop: 18 },
  progressTrack: { height: 6, backgroundColor: theme.muted, borderRadius: 3, overflow: 'hidden', marginTop: 8 },
  progress: { height: '100%', backgroundColor: theme.primaryDark },
  title: { color: theme.text, fontSize: 28, fontWeight: '900', marginTop: 18 },
  subtitle: { color: theme.secondaryText, marginTop: 8, lineHeight: 20, marginBottom: 14 },
  avatarSection: { alignItems: 'center', marginVertical: 18 },
  avatar: { width: 96, height: 96, borderRadius: 48, backgroundColor: theme.muted },
  avatarPlaceholder: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { color: theme.primaryDark, fontSize: 36, fontWeight: '900' },
  photoButton: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' },
  actionText: { color: theme.primaryDark, fontWeight: '800' },
  field: { marginTop: 14 },
  label: { color: theme.text, fontSize: 13, fontWeight: '800', marginBottom: 7 },
  input: { minHeight: 52, borderRadius: 14, backgroundColor: theme.surface, paddingHorizontal: 15, color: theme.text },
  multiline: { height: 130, paddingTop: 12, textAlignVertical: 'top' },
  interests: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 20 },
  chip: {
    minHeight: 40,
    borderRadius: 20,
    paddingHorizontal: 14,
    backgroundColor: theme.muted,
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: theme.primaryDark },
  chipText: { color: theme.secondaryText, fontWeight: '700' },
  chipTextSelected: { color: theme.surface },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 20 },
  button: {
    flex: 1,
    height: 54,
    borderRadius: 15,
    backgroundColor: theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueButton: { flex: 1 },
  disabled: { opacity: 0.5 },
  buttonText: { color: theme.surface, fontWeight: '900', fontSize: 16 },
  back: {
    minWidth: 78,
    height: 54,
    borderRadius: 15,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { color: theme.primaryDark, fontWeight: '800' },
  signOut: { alignItems: 'center', padding: 18 },
  signOutText: { color: theme.secondaryText, fontWeight: '800' },
  error: { color: theme.danger, marginTop: 14, lineHeight: 20 },
});
