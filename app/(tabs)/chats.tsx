import { router } from 'expo-router';

import { Search, Users } from 'lucide-react-native';

import { useState } from 'react';

import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppState } from '@/components/AppState';

import { ActivityCover } from '@/components/ActivityCover';
import { LoadStatus } from '@/components/LoadStatus';
import { formatClockTime } from '@/constants/dateTime';
import { theme } from '@/constants/theme';
import { normalizeSearchText } from '@/constants/text';

export default function ChatsScreen() {
  const { chats } = useAppState();

  const [query, setQuery] = useState('');

  const filtered = chats.filter((chat) =>
    normalizeSearchText(`${chat.name} ${chat.lastMessage}`).includes(normalizeSearchText(query)),
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Chats</Text>

        <View style={styles.search}>
          <Search size={18} color={theme.secondaryText} />

          <TextInput
            accessibilityLabel="Search conversations"
            value={query}
            onChangeText={setQuery}
            placeholder="Search conversations"
            placeholderTextColor="#9A9D94"
            style={styles.input}
          />
        </View>
      </View>

      <FlatList
        ListHeaderComponent={<LoadStatus />}
        data={filtered}

        keyExtractor={(item) => item.id}

        contentContainerStyle={styles.list}

        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No conversations found</Text>
          </View>
        }

        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open activity group chat for ${item.name}${item.unread ? `, ${item.unread} unread` : ''}`}
            onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })}
            style={styles.chat}
          >
            <View>
              <ActivityCover category={item.category} accessibilityLabel={`${item.name} cover`} style={styles.avatar} />

              <View style={styles.groupBadge}>
                <Users size={10} color={theme.primaryDark} />
              </View>
            </View>

            <View style={styles.body}>
              <View style={styles.chatTop}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.time}>{formatClockTime(item.lastMessageAt)}</Text>
              </View>

              {item.status !== 'open' ? (
                <Text style={styles.status}>{item.status === 'read_only' ? 'Read only' : 'Closed'}</Text>
              ) : null}

              <View style={styles.chatBottom}>
                <Text style={styles.preview} numberOfLines={1}>
                  {item.lastMessage}
                </Text>
                {item.unread > 0 ? (
                  <View style={styles.unread}>
                    <Text style={styles.unreadText}>{item.unread}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },

  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 },

  title: { fontSize: 32, fontWeight: '900', color: theme.text, letterSpacing: -1, marginBottom: 16 },

  search: {
    height: 50,
    backgroundColor: theme.surface,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },

  input: { flex: 1, color: theme.text },

  list: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 30 },

  chat: {
    height: 82,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },

  avatar: { width: 58, height: 58, borderRadius: 29 },

  groupBadge: {
    position: 'absolute',
    right: -2,
    bottom: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: theme.background,
  },

  body: { flex: 1, marginLeft: 13 },

  chatTop: { flexDirection: 'row', alignItems: 'center' },

  name: { flex: 1, fontSize: 16, fontWeight: '800', color: theme.text },

  time: { color: theme.secondaryText, fontSize: 11, marginLeft: 8 },

  status: { color: theme.primaryDark, fontSize: 10, fontWeight: '800', marginTop: 2 },

  chatBottom: { flexDirection: 'row', alignItems: 'center', marginTop: 7 },

  preview: { flex: 1, color: theme.secondaryText, fontSize: 13 },

  unread: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },

  unreadText: { color: theme.surface, fontSize: 11, fontWeight: '800' },

  empty: { alignItems: 'center', paddingTop: 60 },

  emptyTitle: { color: theme.secondaryText },
});
