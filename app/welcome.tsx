import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';

export default function WelcomeScreen() {
  const [introVisible, setIntroVisible] = useState(false);
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <View>
          <Text style={styles.brand}>VIBIN.</Text>
          <Text style={styles.tagline}>Get out. Find your people.</Text>
          <Text style={styles.copy}>Make real plans around the things you love, with people nearby.</Text>
        </View>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/sign-up')} style={styles.primary}>
            <Text style={styles.primaryText}>Get started</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/sign-in')} style={styles.secondary}>
            <Text style={styles.secondaryText}>Log in</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setIntroVisible(true)} style={styles.link}>
            <Text style={styles.linkText}>Explore the idea</Text>
          </Pressable>
        </View>
      </View>
      <Modal visible={introVisible} transparent animationType="fade" onRequestClose={() => setIntroVisible(false)}>
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text accessibilityRole="header" style={styles.dialogTitle}>
              A better way to make plans
            </Text>
            <Text style={styles.copy}>
              VIBIN helps adults discover small local activities, meet people who share their interests, and make plans
              together. No swiping. No direct messages. Just activities and group plans.
            </Text>
            <Pressable accessibilityRole="button" onPress={() => setIntroVisible(false)} style={styles.primary}>
              <Text style={styles.primaryText}>Got it</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  content: { flex: 1, justifyContent: 'space-between', padding: 28, paddingTop: 80, paddingBottom: 30 },
  brand: { color: theme.primaryDark, fontSize: 34, fontWeight: '900', letterSpacing: -1.6 },
  tagline: { color: theme.text, fontSize: 29, fontWeight: '900', marginTop: 22 },
  copy: { color: theme.secondaryText, fontSize: 16, lineHeight: 24, marginTop: 12 },
  actions: { gap: 12 },
  primary: {
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: theme.primaryDark,
  },
  primaryText: { color: theme.surface, fontSize: 16, fontWeight: '900' },
  secondary: {
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: theme.surface,
  },
  secondaryText: { color: theme.primaryDark, fontSize: 16, fontWeight: '900' },
  link: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  linkText: { color: theme.secondaryText, fontWeight: '800' },
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.4)' },
  dialog: { backgroundColor: theme.surface, borderRadius: 22, padding: 22, gap: 14 },
  dialogTitle: { color: theme.text, fontSize: 22, fontWeight: '900' },
});
