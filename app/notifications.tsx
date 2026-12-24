import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { isApprovedDevelopmentSupabaseTarget } from "@/lib/supabaseEnvironment";
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, Settings2 } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { theme } from '@/constants/theme';

export default function NotificationsScreen() {
  const { userId } = useAppState();
  return <NotificationsContent key={userId} />;
}

function NotificationsContent() {
  const { chats, userId } = useAppState();
  type Notice = { id: string; activity_id: string; kind: string; created_at: string; read_at: string | null; };
  const [notices, setNotices] = useState<Notice[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const client = isApprovedDevelopmentSupabaseTarget() ? supabase : null;
    if (!client) return;
    let active = true;
    let ticket = 0;
    const load = async () => {
      const current = ++ticket;
      const result = await client.from('membership_notifications').select('id,activity_id,kind,created_at,read_at').eq('user_id', userId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(100);
      if (!active || current !== ticket) return;
      if (result.error) setError('Could not load notifications.');
      else { setNotices(result.data ?? []); setError(null); }
    };
    const channel = client.channel(`inbox-screen-${userId}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'membership_notifications', filter: `user_id=eq.${userId}` }, () => void load()).subscribe(status => { if (status === 'SUBSCRIBED') void load(); });
    void load();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void load(); }, 60000);
    const appState = AppState.addEventListener('change', state => { if (state === 'active') void load(); });
    return () => { active = false; clearInterval(timer); appState.remove(); void client.removeChannel(channel); };
  }, [userId]);
  const updates = [
    ...notices.map(n => ({ id: n.id, title: ({ join_request: 'New join request', approved: 'Membership approved', rejected: 'Membership rejected', cancelled: 'Membership cancelled' } as Record<string, string>)[n.kind] ?? 'Membership update', body: new Date(n.created_at).toLocaleString() + (n.read_at ? '' : ' · New'), activityId: n.activity_id, notice: true })),
    ...chats.filter(c => c.unread > 0).map(c => ({ id: 'chat-' + c.id, title: `${c.unread} unread messages`, body: c.name, activityId: c.activityId, notice: false })),
  ];
  const open = async (item: typeof updates[number]) => {
    if (item.notice && supabase && isApprovedDevelopmentSupabaseTarget()) {
      const read_at = new Date().toISOString();
      const result = await supabase.from('membership_notifications').update({ read_at }).eq('id', item.id).eq('user_id', userId);
      if (!result.error) setNotices(old => old.map(n => n.id === item.id ? { ...n, read_at } : n));
    }
    if (!item.notice) {
      const chat = chats.find(c => c.activityId === item.activityId);
      if (chat) { router.push({ pathname: '/chat/[id]', params: { id: chat.id } }); return; }
    }
    router.push({ pathname: '/activity/[id]', params: { id: item.activityId } });
  };
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Notifications</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notification settings"
            onPress={() => router.push('/settings/notifications')}
            style={styles.settings}
          >
            <Settings2 size={20} color={theme.text} />
          </Pressable>
        </View>
        {error ? <Text style={styles.emptyCopy}>{error}</Text> : null}
        {updates.length ? updates.map(item => <Pressable key={item.id} accessibilityRole="button" onPress={() => void open(item)} style={{ padding: 16, backgroundColor: item.notice && notices.some(n => n.id === item.id && !n.read_at) ? theme.primary : theme.surface, borderRadius: 12, minHeight: 72, justifyContent: 'center' }}><Text style={styles.emptyTitle}>{item.title}</Text><Text style={styles.emptyCopy}>{item.body}</Text></Pressable>) : <View style={styles.empty}>
          <View style={styles.icon}>
            <Bell size={25} color={theme.primaryDark} />
          </View>
          <Text style={styles.emptyTitle}>You’re all caught up</Text>
          <Text style={styles.emptyCopy}>
            New activity updates, membership requests and reminders will show up here.
          </Text>
        </View>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  content: { padding: 20, gap: 18 },
  header: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: theme.text, fontSize: 30, fontWeight: '900' },
  settings: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.surface,
  },
  empty: { minHeight: 300, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 10 },
  icon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primary,
  },
  emptyTitle: { color: theme.text, fontSize: 19, fontWeight: '900' },
  emptyCopy: { color: theme.secondaryText, textAlign: 'center', lineHeight: 21 },
});

