import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight, MoreHorizontal, X } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { supabase } from '@/lib/supabase';
import { ActivityCover } from '@/components/ActivityCover';
import { formatSchedule } from '@/constants/dateTime';
import { firstCharacter } from '@/constants/text';
import { theme } from '@/constants/theme';
import type { Activity } from '@/types/activity';

export default function MemberProfileScreen() {
  const { id = '', activityId = '' } = useLocalSearchParams<{ id: string; activityId?: string; }>();
  const { profile, activities, userId, blockedIds, membershipService, moderationService } = useAppState();
  const [person, setPerson] = useState<{ username: string; displayName: string; } | null>(null);
  const [personError, setPersonError] = useState<string | null>(null);
  const [moreVisible, setMoreVisible] = useState(false);
  const [blockVisible, setBlockVisible] = useState(false);
  const [photoVisible, setPhotoVisible] = useState(false);
  const [memberAvatar, setMemberAvatar] = useState<{ profileKey: string; url: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const activity = activities.find((item) => item.id === activityId);
  const isSelf = id === userId;
  const isBlocked = blockedIds.has(id);
  const isHost = activity?.hostId === id;
  const name = isSelf
    ? profile.displayName
    : (person?.displayName ?? (isHost ? activity?.hostName : undefined) ?? 'VIBIN member');
  const username = isSelf ? profile.username : (person?.username ?? '');
  const avatar = isSelf ? profile.avatarUri : (!isBlocked && person && memberAvatar?.profileKey === `${activityId}:${id}` ? memberAvatar.url : null);
  const city = isSelf ? profile.city : '';
  const bio = isSelf ? profile.bio : '';
  const interests = isSelf ? profile.interests : [];
  const occupation = isSelf ? profile.occupation : undefined;
  const languages = isSelf ? profile.languages : undefined;
  const hosted = activities.filter(
    (item) => item.hostId === id && (item.status === 'published' || item.status === 'completed'),
  );
  // Other members' basic details come from the server, and only for people who share an activity with you.
  useEffect(() => {
    if (isSelf || !activityId || !id) return;
    let active = true;
    void membershipService.person(activityId, id).then((result) => {
      if (!active) return;
      if (result.ok) setPerson(result.data);
      else setPersonError(result.error);
    });
    return () => {
      active = false;
    };
  }, [activityId, id, isSelf, membershipService]);
  useEffect(() => {
    if (isSelf || !activityId || !id || isBlocked || !person || !supabase) return;
    let active = true;
    void supabase.functions.invoke('member-avatar', {body:{activityId,userId:id}}).then(({data,error}) => {
      if (active) setMemberAvatar(!error && typeof data?.url==='string' ? { profileKey: `${activityId}:${id}`, url: data.url } : null);
    }).catch(() => {if(active) setMemberAvatar(null);});
    return () => {active=false;};
  }, [isSelf, activityId, id, isBlocked, person]);
  const share = async () => {
    setMoreVisible(false);
    try {
      await Share.share({ title: `${name} on VIBIN`, message: `${name} (@${username})${city ? ` · ${city}` : ''}` });
      setMessage('Profile sharing opened.');
    } catch {
      setMessage('Could not share this profile.');
    }
  };
  const report = () => {
    setMoreVisible(false);
    router.push({ pathname: '/report', params: { targetType: 'user', targetId: id } });
  };
  const block = async () => {
    setBlockVisible(false);
    setMoreVisible(false);
    const result = await (isBlocked ? moderationService.unblock(id) : moderationService.block(id));
    setMessage(
      !result.ok
        ? result.error
        : isBlocked
          ? `${name} was unblocked.`
          : `${name} was blocked. Shared activities and group chats stay available.`,
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => router.back()}
            style={styles.back}
          >
            <Text style={styles.backText}>‹</Text>
          </Pressable>
          <Text style={styles.headerTitle}>VIBIN MEMBER</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="More profile options"
            onPress={() => setMoreVisible(true)}
            style={styles.icon}
          >
            <MoreHorizontal color={palette.cream} />
          </Pressable>
        </View>

        <View style={styles.hero}>
          {avatar ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="View profile photo"
              onPress={() => setPhotoVisible(true)}
            >
              <Image source={{ uri: avatar }} style={styles.avatar} />
            </Pressable>
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.initial}>{firstCharacter(name)}</Text>
            </View>
          )}
          <Text style={styles.name}>{name}</Text>
          {username ? <Text style={styles.username}>@{username}</Text> : null}
          {city ? <Text style={styles.city}>{city}</Text> : null}
          {bio ? <Text style={styles.bio}>{bio}</Text> : null}
          {occupation ? <Text style={styles.meta}>{occupation}</Text> : null}
          {languages?.length ? <Text style={styles.meta}>{languages.join(' · ')}</Text> : null}
        </View>

        {interests.length ? (
          <View style={styles.card}>
            <Text style={styles.section}>Interests</Text>
            <View style={styles.chips}>
              {interests.map((item) => (
                <Text key={item} style={styles.chip}>
                  {item}
                </Text>
              ))}
            </View>
          </View>
        ) : null}
        <View style={styles.card}>
          <Text style={styles.section}>Hosted activities</Text>
          {hosted.length ? (
            hosted.map((item) => <PublicActivity key={item.id} activity={item} />)
          ) : (
            <Text style={styles.muted}>No public hosted activities to show.</Text>
          )}
        </View>
        {activity ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/activity/[id]', params: { id: activity.id } })}
            style={styles.activityLink}
          >
            <Text style={styles.activityLinkText}>{isHost ? 'View hosted activity' : 'View shared activity'}</Text>
            <ChevronRight size={17} color={palette.ink} />
          </Pressable>
        ) : null}
        {isBlocked ? <Text style={styles.message}>You have blocked this user.</Text> : null}
        {personError ? <Text style={styles.message}>{personError}</Text> : null}
        {message ? (
          <Text accessibilityRole="status" style={styles.message}>
            {message}
          </Text>
        ) : null}
        {isSelf ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/profile/edit')}
            style={styles.activityLink}
          >
            <Text style={styles.activityLinkText}>Edit my profile</Text>
            <ChevronRight size={17} color={palette.ink} />
          </Pressable>
        ) : null}
      </ScrollView>

      <Modal visible={moreVisible} transparent animationType="fade" onRequestClose={() => setMoreVisible(false)}>
        <View style={styles.backdrop}>
          <View accessibilityViewIsModal style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Profile options</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setMoreVisible(false)}>
                <X color={palette.cream} />
              </Pressable>
            </View>
            <Pressable accessibilityRole="button" onPress={() => void share()} style={styles.action}>
              <Text style={styles.actionText}>Share profile</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={report} style={styles.action}>
              <Text style={styles.actionText}>Report user</Text>
            </Pressable>
            {!isSelf ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMoreVisible(false);
                  setBlockVisible(true);
                }}
                style={styles.action}
              >
                <Text style={styles.danger}>{isBlocked ? 'Unblock user' : 'Block user'}</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" onPress={() => setMoreVisible(false)} style={styles.cancel}>
              <Text style={styles.muted}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={blockVisible} transparent animationType="fade" onRequestClose={() => setBlockVisible(false)}>
        <View style={styles.confirmBackdrop}>
          <View accessibilityViewIsModal style={styles.confirm}>
            <Text style={styles.sheetTitle}>{isBlocked ? `Unblock ${name}?` : `Block ${name}?`}</Text>
            <Text style={styles.muted}>
              {isBlocked
                ? 'They will be removed from your blocked users list.'
                : 'They will not be removed from shared activities or group chats.'}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => void block()} style={styles.blockButton}>
              <Text style={styles.blockButtonText}>{isBlocked ? 'Unblock user' : 'Block user'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setBlockVisible(false)} style={styles.cancel}>
              <Text style={styles.actionText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={photoVisible} transparent animationType="fade" onRequestClose={() => setPhotoVisible(false)}>
        <View style={styles.photoBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close photo"
            onPress={() => setPhotoVisible(false)}
            style={styles.photoClose}
          >
            <X color={palette.cream} size={26} />
          </Pressable>
          {avatar ? <Image source={{ uri: avatar }} resizeMode="contain" style={styles.largePhoto} /> : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function PublicActivity({ activity }: { activity: Activity; }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View ${activity.title}`}
      onPress={() => router.push({ pathname: '/activity/[id]', params: { id: activity.id } })}
      style={styles.activity}
    >
      <ActivityCover
        category={activity.category}
        accessibilityLabel={`${activity.title} cover`}
        style={styles.activityImage}
      />
      <View style={styles.activityInfo}>
        <Text style={styles.category}>
          {activity.category} · {activity.status}
        </Text>
        <Text style={styles.activityTitle}>{activity.title}</Text>
        <Text style={styles.muted}>
          {formatSchedule(activity.startsAt, activity.endsAt).date} · {activity.participantCount} participants
        </Text>
      </View>
      <ChevronRight color={palette.accent} size={17} />
    </Pressable>
  );
}

const palette = {
  ink: theme.primaryDark,
  panel: theme.surface,
  cream: theme.text,
  muted: theme.secondaryText,
  lime: theme.primary,
  accent: theme.primaryDark,
  line: theme.border,
  danger: theme.danger,
};
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  content: { padding: 18, paddingBottom: 35, gap: 14 },
  header: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  backText: { color: palette.cream, fontSize: 35 },
  headerTitle: { color: palette.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.6 },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.panel,
  },
  hero: {
    alignItems: 'center',
    padding: 22,
    borderRadius: 22,
    backgroundColor: palette.panel,
    borderWidth: 1,
    borderColor: palette.line,
  },
  avatar: { width: 116, height: 116, borderRadius: 58, backgroundColor: palette.panel },
  avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: palette.lime },
  initial: { color: palette.ink, fontSize: 42, fontWeight: '900' },
  name: { color: palette.cream, fontSize: 25, fontWeight: '900', marginTop: 14 },
  username: { color: palette.muted, marginTop: 3 },
  city: { color: palette.accent, marginTop: 8, fontSize: 13 },
  bio: { color: palette.cream, textAlign: 'center', lineHeight: 21, marginTop: 14 },
  meta: { color: palette.muted, fontSize: 12, marginTop: 6 },
  card: {
    padding: 16,
    borderRadius: 19,
    backgroundColor: palette.panel,
    borderWidth: 1,
    borderColor: palette.line,
    gap: 12,
  },
  section: { color: palette.cream, fontSize: 18, fontWeight: '900' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    overflow: 'hidden',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: palette.ink,
    backgroundColor: palette.lime,
    fontWeight: '800',
    fontSize: 12,
  },
  muted: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  activity: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: palette.line,
    paddingTop: 10,
  },
  activityImage: { width: 64, height: 64, borderRadius: 12, backgroundColor: theme.background },
  activityInfo: { flex: 1, gap: 4 },
  category: { color: palette.accent, fontSize: 10, fontWeight: '900', textTransform: 'capitalize' },
  activityTitle: { color: palette.cream, fontSize: 14, fontWeight: '900' },
  activityLink: {
    minHeight: 48,
    paddingHorizontal: 15,
    backgroundColor: palette.lime,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activityLinkText: { color: palette.ink, fontWeight: '900' },
  message: { color: palette.accent, fontSize: 12, lineHeight: 18 },
  backdrop: { flex: 1, justifyContent: 'flex-end', padding: 14, backgroundColor: 'rgba(0,0,0,.45)' },
  sheet: { backgroundColor: palette.panel, borderRadius: 22, padding: 17, borderWidth: 1, borderColor: palette.line },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8 },
  sheetTitle: { color: palette.cream, fontSize: 18, fontWeight: '900' },
  action: { minHeight: 49, justifyContent: 'center', borderTopWidth: 1, borderTopColor: palette.line },
  actionText: { color: palette.cream, fontWeight: '700' },
  danger: { color: palette.danger, fontWeight: '900' },
  cancel: {
    minHeight: 43,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: palette.line,
  },
  confirmBackdrop: { flex: 1, justifyContent: 'center', padding: 23, backgroundColor: 'rgba(0,0,0,.45)' },
  confirm: {
    backgroundColor: palette.panel,
    borderRadius: 20,
    padding: 20,
    gap: 13,
    borderWidth: 1,
    borderColor: palette.line,
  },
  blockButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: theme.muted,
  },
  blockButtonText: { color: palette.danger, fontWeight: '900' },
  photoBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,.94)', justifyContent: 'center', alignItems: 'center' },
  photoClose: { position: 'absolute', right: 22, top: 55, zIndex: 1, padding: 10 },
  largePhoto: { width: '92%', height: '72%' },
});
