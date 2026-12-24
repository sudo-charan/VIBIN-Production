import { createRefreshQueue } from '@/lib/refresh';
import { backendErrorMessage } from '@/lib/services/backendErrors';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, MoreHorizontal, Send, X, Reply } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { ActivityCover } from '@/components/ActivityCover';
import { formatClockTime } from '@/constants/dateTime';
import { firstCharacter } from '@/constants/text';
import { newId } from '@/lib/uuid';
import { limits } from '@/constants/limits';
import { theme } from '@/constants/theme';
import type { Message } from '@/types/chat';
import { supabase } from '@/lib/supabase';
import { isApprovedDevelopmentSupabaseTarget } from '@/lib/supabaseEnvironment';
import { getReactions, reactToMessage, type MessageReaction } from '@/lib/services/socialFeatures';
// Realtime triggers a targeted refetch; a slow poll recovers missed socket events.
const POLL_MS = 60_000;

export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string; }>();
  // A dynamic route can be reused by Expo Router. Keep pending sends, drafts, and
  // older-message requests isolated to a single conversation instance.
  return <Conversation key={id} id={id} />;
}

function Conversation({ id }: { id: string }) {
  const { chats, chatService, approvedMembersFor, refresh } = useAppState();
  const chat = chats.find((item) => item.id === id);
  const activityId = chat?.activityId;
  const listRef = useRef<FlatList<Message>>(null);
  const sending = useRef(false);
  const [sendBusy, setSendBusy] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [olderBusy, setOlderBusy] = useState(false);
  const [hasOlder, setHasOlder] = useState(true);
  const [pending, setPending] = useState<Message[]>([]);
  const retryLoad = useRef<(() => void) | null>(null);
  const accessAllowed = useRef(true);
  const [olderError, setOlderError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<Message | null>(null);
  const [reactions, setReactions] = useState<MessageReaction[]>([]);
  const [reactionTarget, setReactionTarget] = useState<Message | null>(null);

  useEffect(() => {
    let current = true;
    void Promise.resolve().then(() => {
      if (!current) return;
      setMessages([]);
      setReactions([]);
      setHasOlder(true);
      setOlderError(null);
      setLoadError(null);
    });
    return () => { current = false; };
  }, [activityId]);

  const isFocused = useIsFocused();
  useEffect(() => {
    if (!activityId || !isFocused) return;
    let focused = true;
    const visible = () => focused && AppState.currentState === 'active';
    const queue = createRefreshQueue(async () => {
      if (!visible()) return;
      const result = await chatService.messages(activityId);
      if (!visible()) return;
      if (result.ok) {
        accessAllowed.current = true;
        setMessages(current => { const merged = new Map(current.map(m => [m.id, m])); result.data.forEach(m => merged.set(m.id, m)); return [...merged.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)); });
        setLoadError(null);
        void getReactions(activityId).then(result => { if (visible() && accessAllowed.current) setReactions(result); }).catch(() => undefined);
        void chatService.markRead(activityId);
      } else {
        // Clear cached messages when the server revokes access, not merely on
        // temporary network failures. Never keep rendering private chat history.
        if (['NOT_FOUND','NOT_ELIGIBLE'].some(code => result.error === backendErrorMessage({ code: 'P0001', message: code })) ||
            result.error === backendErrorMessage({ code: '401' })) {
          accessAllowed.current = false;
          setMessages([]);
          setPending([]);
          setReactions([]);
          setReplyTo(null);
        }
        setLoadError(result.error);
      }
    });
    const load = (changed = true) => {
      if (visible()) void queue.request(changed).catch(() => {
        if (visible()) setLoadError('Could not refresh messages. Please retry.');
      });
    };
    retryLoad.current = () => load(false);
    load(false);
    const client = isApprovedDevelopmentSupabaseTarget() ? supabase : null;
    const channel = client?.channel(`chat-activity-${activityId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_messages', filter: `activity_id=eq.${activityId}` }, () => { void load(); })
      .subscribe((status) => { if (status === 'SUBSCRIBED') load(false); });
    const timer = setInterval(() => load(false), POLL_MS);
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void load(); });
    return () => {
      focused = false;
      retryLoad.current = null;
      queue.cancelPending();
      clearInterval(timer);
      if (client && channel) void client.removeChannel(channel);
      sub.remove();
    };
  }, [activityId, chatService, isFocused]);

  const loadOlder = async () => {
    if (!activityId || olderBusy || !messages.length) return;
    setOlderBusy(true);
    setOlderError(null);
    try {
      const result = await chatService.messages(activityId, messages[0]);
      if (result.ok && accessAllowed.current) {
        setHasOlder(result.data.length === 50);
        setMessages(current => [...result.data.filter(m => !current.some(c => c.id === m.id)), ...current]);
      } else if (!result.ok) setOlderError(result.error);
    } finally { setOlderBusy(false); }
  };
  const send = async () => {
    const content = text.trim();
    if (!content || !chat || chat.status !== 'open' || sending.current || !accessAllowed.current) return;
    const outgoing = replyTo ? `↪ ${replyTo.senderName.slice(0, 30)}: ${replyTo.text.slice(0, 60)}\n${content}` : content;
    if (outgoing.length > limits.chatMessage) { setSendError('Message is too long after adding the reply. Shorten your text.'); return; }
    sending.current = true;
    setSendBusy(true);
    setSendError(null);
    const messageId = newId();
    const optimistic: Message = {
      id: messageId,
      sender: 'me',
      senderName: 'You',
      text: outgoing,
      createdAt: new Date().toISOString(),
      pending: true,
    };
    setPending((current) => [...current, optimistic]);
    try {
      const result = await chatService.send(chat.id, outgoing, messageId);
      setPending((current) => current.filter((item) => item.id !== messageId));
      if (result.ok && accessAllowed.current) {
        setText('');
        setReplyTo(null);
        setMessages((current) => (current.some((m) => m.id === result.data.id) ? current : [...current, result.data]));
        void refresh();
      } else if (!result.ok) {
        setSendError(result.error);
      }
    } finally {
      sending.current = false;
      setSendBusy(false);
    }
  };
  const sendReaction = async (item: Message, emoji: string) => {
    if (!activityId) return;
    const mine = reactions.find(r => r.messageId === item.id && r.emoji === emoji && r.mine);
    setReactionTarget(null);
    try { await reactToMessage(item.id, mine ? null : emoji); setReactions(await getReactions(activityId)); }
    catch { setSendError('Could not update reaction. Please retry.'); }
  };
  const shown = [...messages, ...pending.filter((item) => !messages.some((m) => m.id === item.id))];
  if (!chat)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.missing}>
          <Text style={styles.title}>Conversation unavailable</Text>
          <Text style={styles.muted}>You may no longer have access to this activity chat.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.back()}>
            <Text style={styles.link}>Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  const readOnly = chat.status !== 'open';
  const participantCount = approvedMembersFor(chat.activityId).length + 1;
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={styles.icon}
        >
          <ArrowLeft size={21} color={theme.primaryDark} />
        </Pressable>
        <ActivityCover category={chat.category} accessibilityLabel="Activity cover" style={styles.image} />
        <View style={styles.headerText}>
          <Text style={styles.title} numberOfLines={1}>
            {chat.name}
          </Text>
          <Text style={styles.subtitle}>
            {participantCount} participants ·{' '}
            {chat.status === 'closed' ? 'Closed' : chat.status === 'read_only' ? 'Read only' : 'Group chat'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More chat options"
          onPress={() => setMenuOpen(true)}
          style={styles.icon}
        >
          <MoreHorizontal size={22} color={theme.primaryDark} />
        </Pressable>
      </View>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        style={styles.flex}
      >
        {loadError && (
          <Pressable accessibilityRole="button" onPress={() => retryLoad.current?.()}>
            <Text accessibilityRole="alert" style={styles.closed}>{loadError} Tap to retry.</Text>
          </Pressable>
        )}
        <FlatList
          ref={listRef}
          data={shown}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messages}
          accessibilityLabel="Group conversation messages"
          ListEmptyComponent={
            loadError ? undefined : <Text style={styles.muted}>No messages yet. Start the conversation.</Text>
          }
          maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
          ListHeaderComponent={hasOlder && messages.length >= 50 ? <Pressable disabled={olderBusy} onPress={() => void loadOlder()}><Text style={styles.link}>{olderBusy ? 'Loading…' : olderError ? 'Retry loading older messages' : 'Load older messages'}</Text></Pressable> : undefined}
          renderItem={({ item }) => (
            <Pressable
              accessibilityHint={item.sender === 'other' ? 'Long press to report this message' : undefined}
              onLongPress={() => item.sender === 'other' && setReportTarget(item)}
              style={[styles.messageRow, item.sender === 'me' && styles.myRow]}
            >
              {item.sender === 'other' ? (
                <View style={styles.senderHead}>
                  <View style={styles.senderAvatar}>
                    <Text style={styles.senderInitial}>{firstCharacter(item.senderName ?? '', '?')}</Text>
                  </View>
                  <Text style={styles.senderName}>{item.senderName ?? 'Participant'}</Text>
                </View>
              ) : null}
              <View style={[styles.bubble, item.sender === 'me' ? styles.myBubble : styles.otherBubble]}>
                <Text style={[styles.messageText, item.sender === 'me' && styles.myText]}>{item.text}</Text>
              </View>
              <View style={styles.messageFooter}>
                <Text style={styles.time}>{item.pending ? 'Sending…' : formatClockTime(item.createdAt)}</Text>
                {!readOnly && !item.pending ? <Pressable accessibilityRole="button" accessibilityLabel={`Reply to ${item.senderName}`} onPress={() => setReplyTo(item)} style={styles.replyAction}><Reply size={14} color={theme.secondaryText}/><Text style={styles.replyLabel}>Reply</Text></Pressable> : null}
                {!readOnly && !item.pending ? <Pressable accessibilityRole="button" accessibilityLabel="React to message" onPress={() => setReactionTarget(item)} style={styles.replyAction}><Text style={styles.replyLabel}>React 😊</Text></Pressable> : null}
              </View>
              <View style={styles.reactionRow}>{reactions.filter(r => r.messageId === item.id).map(r => <Pressable key={r.emoji} accessibilityRole="button" accessibilityLabel={r.emoji + ' reaction count ' + r.count} onPress={() => void sendReaction(item,r.emoji)} style={[styles.reactionChip,r.mine && styles.reactionMine]}><Text style={styles.reactionText}>{r.emoji} {r.count}</Text></Pressable>)}</View>
            </Pressable>
          )}
        />
        {sendError ? (
          <Text accessibilityRole="alert" style={styles.closed}>
            {sendError}
          </Text>
        ) : null}
        {readOnly ? (
          <Text style={styles.closed}>
            {chat.status === 'closed'
              ? 'This group chat is closed. You can still view its message history.'
              : 'This completed activity chat is read only for seven days.'}
          </Text>
        ) : (
          <View style={styles.composer}>
            {replyTo ? <View style={styles.replyBanner}><Text style={styles.replyBannerText} numberOfLines={1}>Replying to {replyTo.senderName}: {replyTo.text}</Text><Pressable accessibilityRole="button" accessibilityLabel="Cancel reply" onPress={() => setReplyTo(null)}><X size={19} color={theme.text} /></Pressable></View> : null}
            <TextInput
              accessibilityLabel="Write a message"
              value={text}
              onChangeText={setText}
              editable={!sendBusy}
              onSubmitEditing={() => void send()}
              returnKeyType="send"
              placeholder="Write a message…"
              maxLength={limits.chatMessage}
              placeholderTextColor={theme.secondaryText}
              style={styles.input}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              disabled={sendBusy || !text.trim()}
              onPress={() => void send()}
              style={[styles.send, (sendBusy || !text.trim()) && styles.disabled]}
            >
              <Send size={19} color={theme.primaryDark} />
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>
      <Modal visible={Boolean(reactionTarget)} transparent animationType="fade" onRequestClose={() => setReactionTarget(null)}>
        <View style={styles.overlay}><View style={styles.dialog}>
          <Text style={styles.dialogTitle}>React to message</Text>
          <View style={styles.reactionRow}>{['👍','❤️','😂','🎉','👏'].map(emoji => <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={'React ' + emoji} onPress={() => { if (reactionTarget) void sendReaction(reactionTarget,emoji); }} style={styles.reactionPicker}><Text style={styles.reactionEmoji}>{emoji}</Text></Pressable>)}</View>
          <MenuAction label="Cancel" onPress={() => setReactionTarget(null)}/>
        </View></View>
      </Modal>
      <Modal
        visible={Boolean(reportTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setReportTarget(null)}
      >
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text style={styles.dialogTitle}>Report this message?</Text>
            <MenuAction
              label="Report message"
              onPress={() => {
                const target = reportTarget;
                setReportTarget(null);
                if (target)
                  router.push({ pathname: '/report', params: { targetType: 'message', targetId: target.id } });
              }}
            />
            <MenuAction label="Cancel" onPress={() => setReportTarget(null)} />
          </View>
        </View>
      </Modal>
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text style={styles.dialogTitle}>Group chat</Text>
            <MenuAction label="Group polls & announcements" onPress={() => { setMenuOpen(false); router.push({ pathname:'/activity-social',params:{activityId:chat.activityId} }); }} />
            <MenuAction
              label="Activity details"
              onPress={() => {
                setMenuOpen(false);
                router.push({ pathname: '/activity/[id]', params: { id: chat.activityId } });
              }}
            />
            <MenuAction
              label="View participants"
              onPress={() => {
                setMenuOpen(false);
                router.push({ pathname: '/participants/[activityId]', params: { activityId: chat.activityId } });
              }}
            />
            <MenuAction
              label="Report activity"
              onPress={() => {
                setMenuOpen(false);
                router.push({ pathname: '/report', params: { targetType: 'activity', targetId: chat.activityId } });
              }}
            />
            <MenuAction label="Close" onPress={() => setMenuOpen(false)} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
function MenuAction({ label, onPress }: { label: string; onPress: () => void; }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.menuAction}>
      <Text style={styles.link}>{label}</Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  messageFooter: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reactionRow:{flexDirection:'row',gap:6,flexWrap:'wrap',alignItems:'center'},
  reactionChip:{padding:5,backgroundColor:theme.muted,borderRadius:12},
  reactionMine:{backgroundColor:theme.primary},
  reactionText:{fontSize:12,color:theme.text},
  reactionPicker:{padding:10},
  reactionEmoji:{fontSize:26},
  replyAction: { minHeight: 30, alignItems: 'center', flexDirection: 'row', gap: 4 },
  replyLabel: { color: theme.secondaryText, fontSize: 11, fontWeight: '700' },
  replyBanner: { flexDirection: 'row', flexBasis: '100%', alignItems: 'center', justifyContent: 'space-between', padding: 9, backgroundColor: theme.muted, borderRadius: 12 },
  replyBannerText: { flex: 1, color: theme.text, fontSize: 12, paddingRight: 8 },
  safe: { flex: 1, backgroundColor: theme.background },
  flex: { flex: 1 },
  header: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    gap: 7,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    backgroundColor: theme.surface,
  },
  icon: { width: 42, height: 46, alignItems: 'center', justifyContent: 'center' },
  image: { width: 42, height: 42, borderRadius: 21 },
  headerText: { flex: 1 },
  title: { color: theme.text, fontSize: 15, fontWeight: '900' },
  subtitle: { color: theme.primaryDark, fontSize: 11, marginTop: 3, fontWeight: '700' },
  messages: { padding: 16, paddingBottom: 20, gap: 8 },
  muted: { color: theme.secondaryText, textAlign: 'center', lineHeight: 20 },
  messageRow: { alignSelf: 'flex-start', maxWidth: '82%', marginBottom: 8 },
  myRow: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  senderHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  senderAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  senderInitial: { color: theme.primaryDark, fontSize: 10, fontWeight: '900' },
  senderName: { color: theme.secondaryText, fontSize: 11, fontWeight: '700' },
  bubble: { borderRadius: 16, paddingHorizontal: 13, paddingVertical: 10 },
  otherBubble: { backgroundColor: theme.surface, borderBottomLeftRadius: 5 },
  myBubble: { backgroundColor: theme.primaryDark, borderBottomRightRadius: 5 },
  messageText: { color: theme.text, lineHeight: 19 },
  myText: { color: theme.surface },
  time: { color: theme.secondaryText, fontSize: 10, marginTop: 4, marginHorizontal: 4 },
  composer: {
    minHeight: 68,
    backgroundColor: theme.surface,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 46,
    backgroundColor: theme.background,
    borderRadius: 24,
    paddingHorizontal: 16,
    color: theme.text,
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.45 },
  closed: { padding: 16, color: theme.secondaryText, textAlign: 'center', backgroundColor: theme.surface },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 20 },
  link: { color: theme.primaryDark, fontWeight: '800', paddingVertical: 10 },
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,.4)' },
  dialog: { backgroundColor: theme.surface, borderRadius: 18, padding: 20 },
  dialogTitle: { color: theme.text, fontSize: 20, fontWeight: '900', marginBottom: 8 },
  menuAction: { minHeight: 44, justifyContent: 'center' },
});

