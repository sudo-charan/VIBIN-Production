import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '@/constants/theme';

const prompts = {
  leave: {
    title: 'Leave this activity?',
    body: 'Your seat will become available to another participant.',
    confirm: 'Leave activity',
    keep: 'Keep activity',
  },
  cancel: {
    title: 'Cancel this activity?',
    body: 'The activity will be marked cancelled and its group chat will close.',
    confirm: 'Cancel activity',
    keep: 'Keep activity',
  },
  deleteDraft: {
    title: 'Delete draft?',
    body: 'This permanently deletes the draft.',
    confirm: 'Delete draft',
    keep: 'Keep draft',
  },
};

export type ConfirmationKind = keyof typeof prompts;

type Props = {
  kind: ConfirmationKind;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export function ActivityConfirmation({ kind, busy, onClose, onConfirm }: Props) {
  const prompt = prompts[kind];
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text accessibilityRole="header" style={styles.section}>{prompt.title}</Text>
          <Text style={styles.muted}>{prompt.body}</Text>
          <Pressable accessibilityRole="button" disabled={busy} onPress={onConfirm} style={styles.dangerButton}>
            <Text style={styles.dangerButtonText}>{prompt.confirm}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.actionButton}>
            <Text style={styles.action}>{prompt.keep}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  muted: { color: theme.secondaryText, fontSize: 12 },
  section: { color: theme.text, fontWeight: '900', fontSize: 18 },
  actionButton: { minHeight: 40, justifyContent: 'center' },
  action: { color: theme.primaryDark, fontWeight: '800' },
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,.4)' },
  dialog: { backgroundColor: theme.surface, borderRadius: 18, padding: 20, gap: 10 },
  dangerButton: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: theme.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerButtonText: { color: theme.surface, fontWeight: '900' },
});
