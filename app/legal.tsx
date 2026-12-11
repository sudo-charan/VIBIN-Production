import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
export default function LegalScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Terms and Privacy</Text>
        <Text style={styles.heading}>Using VIBIN</Text>
        <Text style={styles.copy}>
          VIBIN is designed for adults to discover and join local group activities. Treat other members respectfully,
          follow activity host instructions, and report unsafe or misleading activity information.
        </Text>
        <Text style={styles.heading}>Privacy</Text>
        <Text style={styles.copy}>
          Account, profile details, activity, membership, chat and safety records are processed using Supabase. Profile photos are stored in a private bucket. Eligible members can receive short-lived links to photos of participants in shared activities. Push registration is optional and device tokens are stored for notification delivery. You can request account deletion in Settings; access is disabled immediately, while final data cleanup follows the retention process. Date of birth is checked during onboarding and cleared after eligibility is established.
        </Text>
        <Text style={styles.heading}>Safety</Text>
        <Text style={styles.copy}>
          Do not share an exact meeting venue publicly. The app limits venue display in the host and approved participants under server-side access rules. Report unsafe behavior using the in-app reporting tools.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  content: { padding: 22, gap: 14 },
  title: { color: theme.text, fontSize: 28, fontWeight: '900' },
  heading: { color: theme.text, fontSize: 18, fontWeight: '900', marginTop: 10 },
  copy: { color: theme.secondaryText, lineHeight: 22 },
});
