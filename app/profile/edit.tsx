import { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { useAuthState } from '@/components/AuthState';
import { commonLanguages, interestGroups } from '@/constants/interests';
import { countGraphemes, firstCharacter, normalizeUserText } from '@/constants/text';
import { limits } from '@/constants/limits';
import { theme } from '@/constants/theme';
import { normalizeUsernameInput } from '@/lib/services/identityService';
import { persistProfilePhoto } from '@/lib/services/profilePhotoService';

export default function EditProfileScreen() {
  const { profile, profileService } = useAppState();
  const { configured } = useAuthState();
  const [name, setName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [city, setCity] = useState(profile.city);
  const [cityDraft, setCityDraft] = useState(profile.city);
  const [cityPickerVisible, setCityPickerVisible] = useState(false);
  const [occupation, setOccupation] = useState(profile.occupation ?? '');
  const [languages, setLanguages] = useState(profile.languages ?? []);
  const [avatarUri, setAvatarUri] = useState(profile.avatarUri);
  const [pendingAvatar, setPendingAvatar] = useState<string | null>(null);
  const [selected, setSelected] = useState(profile.interests);
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profileSavedToBackend, setProfileSavedToBackend] = useState(false);

  const choosePhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]) setPendingAvatar(await persistProfilePhoto(result.assets[0].uri));
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : 'Could not save this profile photo. Try another image.');
    }
  };

  const save = async () => {
    const normalized = normalizeUsernameInput(username);
    const normalizedName = normalizeUserText(name);
    const normalizedBio = normalizeUserText(bio);
    const normalizedCity = normalizeUserText(city);
    if (!normalizedName || countGraphemes(normalizedName) > limits.displayName) {
      setMessage('Enter a display name of up to 80 characters.');
      return;
    }
    if (!/^[a-z0-9_]{3,20}$/.test(normalized)) {
      setMessage('Username must be 3-20 lowercase letters, numbers, or underscores.');
      return;
    }
    if (!normalizedCity || Array.from(normalizedCity).length > 100) {
      setMessage('Enter a city up to 100 characters long.');
      return;
    }
    if (countGraphemes(bio) > limits.bio) {
      setMessage(`Bio must be ${limits.bio} characters or fewer.`);
      return;
    }
    if (Array.from(normalizedBio).length > 500) {
      setMessage('Bio contains more characters than the account can store.');
      return;
    }
    if (countGraphemes(occupation) > limits.occupation) {
      setMessage('Occupation or college must be 80 characters or fewer.');
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const result = await profileService.update({
        displayName: normalizedName,
        username: normalized,
        bio: normalizedBio,
        city: normalizedCity,
        occupation: normalizeUserText(occupation),
        languages,
        avatarUri,
        interests: selected,
      });
      if (!result.ok) setMessage(result.error);
      else {
        setProfileSavedToBackend(configured);
        setSaved(true);
      }
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Could not save your profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const toggle = (items: string[], value: string, setter: (next: string[]) => void) =>
    setter(items.includes(value) ? items.filter((item) => item !== value) : [...items, value]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Edit profile</Text>

        <View style={styles.avatarWrap}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.avatar} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.initial}>{firstCharacter(name)}</Text>
            </View>
          )}
          <Pressable accessibilityRole="button" onPress={() => void choosePhoto()} style={styles.photoButton}>
            <Text style={styles.action}>{avatarUri ? 'Change photo' : 'Add profile photo'}</Text>
          </Pressable>
          {avatarUri ? (
            <Pressable accessibilityRole="button" onPress={() => setAvatarUri(null)} style={styles.photoButton}>
              <Text style={styles.danger}>Remove photo</Text>
            </Pressable>
          ) : null}
        </View>
        <Field label="Display name" value={name} onChangeText={setName} maxLength={limits.displayName} />
        <Field
          label="Username"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={20}
        />
        <Field
          label="Bio"
          value={bio}
          onChangeText={setBio}
          multiline
          maxLength={limits.bio}
          helper={`${countGraphemes(bio)}/${limits.bio}`}
        />
        <View style={styles.field}>
          <Text style={styles.label}>City</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="City"
            onPress={() => {
              setCityDraft(city);
              setCityPickerVisible(true);
            }}
            style={styles.cityButton}
          >
            <Text style={city ? styles.cityValue : styles.cityPlaceholder}>{city || 'Choose your city'}</Text>
            <Text style={styles.action}>Change</Text>
          </Pressable>
        </View>
        <Field
          label="Occupation or college (optional)"
          value={occupation}
          onChangeText={setOccupation}
          maxLength={limits.occupation}
        />
        <Text style={styles.section}>Languages</Text>
        <Text style={styles.hint}>Choose any languages you are comfortable speaking.</Text>
        <View style={styles.chips}>
          {commonLanguages.map((item) => (
            <Choice
              key={item}
              label={item}
              selected={languages.includes(item)}
              onPress={() => toggle(languages, item, setLanguages)}
            />
          ))}
        </View>
        <View style={styles.sectionRow}>
          <Text style={styles.section}>Interests</Text>
          <Pressable accessibilityRole="button" onPress={() => setSelected([])}>
            <Text style={styles.action}>Clear all</Text>
          </Pressable>
        </View>
        {interestGroups.map((group) => (
          <View key={group.category} style={styles.group}>
            <Text style={styles.groupTitle}>{group.category}</Text>
            <View style={styles.chips}>
              {group.items.map((item) => (
                <Choice
                  key={item}
                  label={item}
                  selected={selected.includes(item)}
                  onPress={() =>
                    setSelected((items) =>
                      items.includes(item) ? items.filter((value) => value !== item) : [...items, item],
                    )
                  }
                />
              ))}
            </View>
          </View>
        ))}
        {message ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {message}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => void save()}
          style={[styles.primary, saving && { opacity: 0.6 }]}
        >
          <Text style={styles.primaryText}>{saving ? 'Saving...' : 'Save changes'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.cancel}>
          <Text style={styles.action}>Cancel</Text>
        </Pressable>
      </ScrollView>
      <Modal
        visible={Boolean(pendingAvatar)}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingAvatar(null)}
      >
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text style={styles.dialogTitle}>Preview profile photo</Text>
            {pendingAvatar ? <Image source={{ uri: pendingAvatar }} style={styles.preview} /> : null}
            <View style={styles.dialogActions}>
              <Pressable accessibilityRole="button" onPress={() => setPendingAvatar(null)}>
                <Text style={styles.action}>Choose another</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setAvatarUri(pendingAvatar);
                  setPendingAvatar(null);
                }}
                style={styles.primary}
              >
                <Text style={styles.primaryText}>Use photo</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        visible={cityPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCityPickerVisible(false)}
      >
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text style={styles.dialogTitle}>Choose your city</Text>
            <View style={styles.cityOptions}>
              {['Mangaluru', 'Bengaluru', 'Mumbai', 'Delhi', 'Chennai', 'Hyderabad', 'Pune', 'Kolkata'].map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  accessibilityState={{ selected: cityDraft === item }}
                  onPress={() => {
                    setCity(item);
                    setCityPickerVisible(false);
                  }}
                  style={[styles.cityOption, cityDraft === item && styles.cityOptionSelected]}
                >
                  <Text style={[styles.cityOptionText, cityDraft === item && styles.cityOptionTextSelected]}>
                    {item}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>Another city</Text>
            <TextInput
              accessibilityLabel="Enter another city"
              value={cityDraft}
              onChangeText={setCityDraft}
              maxLength={limits.city}
              placeholder="Type a city"
              placeholderTextColor={theme.secondaryText}
              style={styles.input}
            />
            <View style={styles.dialogActions}>
              <Pressable accessibilityRole="button" onPress={() => setCityPickerVisible(false)}>
                <Text style={styles.action}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={!cityDraft.trim()}
                onPress={() => {
                  setCity(cityDraft.trim());
                  setCityPickerVisible(false);
                }}
                style={styles.primary}
              >
                <Text style={styles.primaryText}>Use this city</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal visible={saved} transparent animationType="fade" onRequestClose={() => setSaved(false)}>
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text style={styles.dialogTitle}>Profile updated</Text>
            <Text style={styles.hint}>
              {profileSavedToBackend
                ? 'Name, username, bio, and city are saved to your account. Interests, occupation and languages sync privately. Photo remains on this device.'
                : 'Your changes are saved on this device.'}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.primary}>
              <Text style={styles.primaryText}>Return to Profile</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Field({
  label,
  helper,
  ...props
}: { label: string; helper?: string; } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={styles.field}>
      <View style={styles.fieldHeader}>
        <Text style={styles.label}>{label}</Text>
        {helper ? <Text style={styles.counter}>{helper}</Text> : null}
      </View>
      <TextInput
        {...props}
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={theme.secondaryText}
        style={[styles.input, props.multiline && styles.multiline]}
      />
    </View>
  );
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void; }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipActive]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  content: { padding: 20, paddingBottom: 40, gap: 14 },
  title: { color: theme.text, fontSize: 30, fontWeight: '900' },
  avatarWrap: { alignItems: 'center', gap: 5, paddingVertical: 8 },
  avatar: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { color: theme.primaryDark, fontWeight: '900', fontSize: 38 },
  photoButton: { minHeight: 38, justifyContent: 'center' },
  action: { color: theme.primaryDark, fontWeight: '800', padding: 6 },
  danger: { color: theme.danger, fontWeight: '800', padding: 6 },
  field: { gap: 6 },
  fieldHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { color: theme.text, fontWeight: '800' },
  counter: { color: theme.secondaryText, fontSize: 12 },
  input: { minHeight: 50, borderRadius: 14, backgroundColor: theme.surface, color: theme.text, paddingHorizontal: 14 },
  cityButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: theme.surface,
    paddingHorizontal: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cityValue: { color: theme.text, fontWeight: '700' },
  cityPlaceholder: { color: theme.secondaryText },
  cityOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cityOption: {
    minHeight: 38,
    paddingHorizontal: 11,
    borderRadius: 19,
    backgroundColor: theme.muted,
    justifyContent: 'center',
  },
  cityOptionSelected: { backgroundColor: theme.primaryDark },
  cityOptionText: { color: theme.secondaryText, fontWeight: '700' },
  cityOptionTextSelected: { color: theme.surface },
  multiline: { minHeight: 100, paddingTop: 13, textAlignVertical: 'top' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { color: theme.text, fontSize: 18, fontWeight: '900' },
  group: { gap: 8 },
  groupTitle: { color: theme.secondaryText, fontWeight: '800' },
  hint: { color: theme.secondaryText, fontSize: 13, lineHeight: 19 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 38,
    borderRadius: 19,
    paddingHorizontal: 13,
    justifyContent: 'center',
    backgroundColor: theme.surface,
  },
  chipActive: { backgroundColor: theme.primaryDark },
  chipText: { color: theme.secondaryText, fontWeight: '700' },
  chipTextActive: { color: theme.surface },
  primary: {
    minHeight: 50,
    borderRadius: 15,
    backgroundColor: theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  primaryText: { color: theme.surface, fontWeight: '900' },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  error: { color: theme.danger },
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,.55)' },
  dialog: { backgroundColor: theme.surface, borderRadius: 20, padding: 20, gap: 14 },
  dialogTitle: { color: theme.text, fontSize: 20, fontWeight: '900' },
  preview: { width: 220, height: 220, borderRadius: 110, alignSelf: 'center' },
  dialogActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
});
