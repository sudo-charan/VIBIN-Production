import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { limits } from '@/constants/limits';
import { theme } from '@/constants/theme';

type Props = { visible: boolean; city: string; onClose: () => void; onSelect: (city: string) => void; };

export function LocationPicker({ visible, city, onClose, onSelect }: Props) {
  const [draft, setDraft] = useState(city);
  const choose = (value: string) => {
    onSelect(value.trim());
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss location picker"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View accessibilityViewIsModal style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Choose a city or neighborhood</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close location picker"
              onPress={onClose}
              style={styles.close}
            >
              <X size={20} color={theme.secondaryText} />
            </Pressable>
          </View>
          <TextInput
            accessibilityLabel="City or neighborhood"
            autoCapitalize="words"
            value={draft}
            onChangeText={setDraft}
            maxLength={limits.city}
            placeholder="e.g. Mangaluru or Kadri"
            placeholderTextColor={theme.secondaryText}
            style={styles.input}
          />
          <Pressable accessibilityRole="button" onPress={() => choose(draft)} style={styles.primary}>
            <Text style={styles.primaryText}>Explore this location</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => choose('')} style={styles.secondary}>
            <Text style={styles.secondaryLabel}>Show all locations</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,.4)' },
  card: { backgroundColor: theme.surface, borderRadius: 20, padding: 20, gap: 12 },
  header: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1, color: theme.text, fontSize: 20, fontWeight: '900' },
  close: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minHeight: 50,
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: theme.background,
    color: theme.text,
  },
  primary: {
    minHeight: 46,
    borderRadius: 13,
    backgroundColor: theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: theme.surface, fontWeight: '900' },
  secondary: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  secondaryLabel: { color: theme.secondaryText, fontWeight: '700', fontSize: 12 },
});
