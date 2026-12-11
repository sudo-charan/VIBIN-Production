import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { interestGroups } from '@/constants/interests';
import { theme } from '@/constants/theme';

export default function InterestsScreen() {
  const { profileService, profile } = useAppState();
  const [selected, setSelected] = useState(profile.interests);
  const [message, setMessage] = useState<string | null>(null);
  const toggle = (name: string) =>
    setSelected((items) => (items.includes(name) ? items.filter((item) => item !== name) : [...items, name]));
  const save = async () => {
    const result = await profileService.update({ interests: selected });
    if (!result.ok) setMessage(result.error);
    else router.back();
  };
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Your interests</Text>
        <Text style={styles.subtitle}>Choose the things you enjoy. Select as many as you like.</Text>
        {interestGroups.map((group) => (
          <View key={group.category} style={styles.group}>
            <Text style={styles.groupTitle}>{group.category}</Text>
            <View style={styles.chips}>
              {group.items.map((name) => {
                const active = selected.includes(name);
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => toggle(name)}
                    style={[styles.chip, active && styles.active]}
                  >
                    <Text style={[styles.chipText, active && styles.activeText]}>{name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        {message ? (
          <Text accessibilityRole="alert" style={styles.message}>
            {message}
          </Text>
        ) : null}
        <Pressable accessibilityRole="button" onPress={save} style={styles.button}>
          <Text style={styles.buttonText}>Save {selected.length} interests</Text>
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
  content: { padding: 20, paddingBottom: 40, gap: 15 },
  title: { color: theme.text, fontSize: 30, fontWeight: '900' },
  subtitle: { color: theme.secondaryText, lineHeight: 20 },
  group: { gap: 10, paddingVertical: 7 },
  groupTitle: { color: theme.text, fontSize: 17, fontWeight: '900' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 13,
    borderRadius: 20,
    backgroundColor: theme.surface,
    justifyContent: 'center',
  },
  active: { backgroundColor: theme.primaryDark },
  chipText: { color: theme.secondaryText, fontWeight: '700' },
  activeText: { color: theme.surface },
  message: { color: theme.danger },
  button: {
    minHeight: 52,
    backgroundColor: theme.primaryDark,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: theme.surface, fontWeight: '900' },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  link: { color: theme.primaryDark, fontWeight: '800' },
});
