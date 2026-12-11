import { useEffect, useMemo, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Camera, ChevronRight, MapPin, MoreHorizontal, Settings2, X } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthState } from '@/components/AuthState';
import { useAppState } from '@/components/AppState';
import { ActivityCover } from '@/components/ActivityCover';
import { formatSchedule } from '@/constants/dateTime';
import { firstCharacter } from '@/constants/text';
import { theme } from '@/constants/theme';
import type { Activity } from '@/types/activity';

type ActivityTab = 'Hosted' | 'Joined' | 'Past' | 'Cancelled';
const activityTabs: ActivityTab[] = ['Hosted', 'Joined', 'Past', 'Cancelled'];

export default function ProfileScreen() {
  const { signOut } = useAuthState();
  const { profile, profileService, activities, memberships, userId } = useAppState();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState<ActivityTab>('Hosted');
  const [showAllInterests, setShowAllInterests] = useState(false);
  const [moreVisible, setMoreVisible] = useState(false);
  const [photoActionsVisible, setPhotoActionsVisible] = useState(false);
  const [photoViewerVisible, setPhotoViewerVisible] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const ownActivities = activities.filter((item) => item.hostId === userId);
  const approvedIds = new Set(
    memberships
      .filter((item) => item.userId === profile.id && item.status === 'approved')
      .map((item) => item.activityId),
  );
  const joinedActivities = activities.filter(
    (item) =>
      approvedIds.has(item.id) &&
      item.hostId !== userId &&
      item.status === 'published' &&
      new Date(item.startsAt).getTime() > now,
  );
  const pastActivities = activities.filter(
    (item) => item.status === 'completed' && (item.hostId === userId || approvedIds.has(item.id)),
  );
  const cancelledActivities = activities.filter(
    (item) =>
      item.status === 'cancelled' &&
      (item.hostId === userId ||
        memberships.some(
          (membership) =>
            membership.activityId === item.id && membership.userId === profile.id && membership.status === 'cancelled',
        )),
  );
  const listedActivities = useMemo(() => {
    if (activeTab === 'Hosted')
      return ownActivities.filter((item) => item.status !== 'cancelled' && item.status !== 'completed');
    if (activeTab === 'Joined') return joinedActivities;
    if (activeTab === 'Past') return pastActivities;
    return cancelledActivities;
  }, [activeTab, ownActivities, joinedActivities, pastActivities, cancelledActivities]);
  const joinedCount = new Set(
    [...approvedIds].filter((id) => activities.some((activity) => activity.id === id && activity.hostId !== userId)),
  ).size;
  const profileSteps = [Boolean(profile.displayName.trim()), Boolean(profile.username.trim()), Boolean(profile.bio.trim()), Boolean(profile.city.trim()), Boolean(profile.avatarUri), profile.interests.length > 0];
  const completion = Math.round((profileSteps.filter(Boolean).length / profileSteps.length) * 100);
  const visibleInterests = showAllInterests ? profile.interests : profile.interests.slice(0, 6);

  const share = async () => {
    setMoreVisible(false);
    try {
      await Share.share({
        title: 'VIBIN profile',
        message: `${profile.displayName} (@${profile.username})${profile.city ? ` · ${profile.city}` : ''}`,
      });
      setMessage('Profile sharing opened.');
    } catch {
      setMessage('Could not share this profile.');
    }
  };
  const logout = async () => {
    setMoreVisible(false);
    setBusy(true);
    try {
      await signOut();
    } catch {
      setMessage('Could not sign out. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  const removePhoto = async () => {
    setPhotoActionsVisible(false);
    try {
      const result = await profileService.update({ avatarUri: null });
      setMessage(result.ok ? 'Profile photo removed.' : result.error);
    } catch {
      setMessage('Could not remove profile photo. Try again.');
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>YOUR VIBIN PROFILE</Text>
            <Text style={styles.title}>Profile</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Settings"
              onPress={() => router.push('/settings')}
              style={styles.iconButton}
            >
              <Settings2 size={20} color={palette.cream} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="More profile options"
              onPress={() => setMoreVisible(true)}
              style={styles.iconButton}
            >
              <MoreHorizontal size={22} color={palette.cream} />
            </Pressable>
          </View>
        </View>
        <View style={styles.hero}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={profile.avatarUri ? 'Profile photo options' : 'Add a profile photo'}
            onPress={() => setPhotoActionsVisible(true)}
            style={styles.avatarPressable}
          >
            {profile.avatarUri ? (
              <Image source={{ uri: profile.avatarUri }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Text style={styles.initial}>{firstCharacter(profile.displayName)}</Text>
              </View>
            )}
            <View style={styles.cameraBadge}>
              <Camera size={15} color={palette.ink} />
            </View>
          </Pressable>
          <View style={styles.identity}>
            <Text style={styles.name}>{profile.displayName}</Text>
            <Text style={styles.username}>@{profile.username}</Text>
            {profile.city ? (
              <View style={styles.cityRow}>
                <MapPin size={14} color={palette.accent} />
                <Text style={styles.city}>{profile.city}</Text>
              </View>
            ) : null}
            <Text style={styles.bio} numberOfLines={3}>
              {profile.bio || 'Add a short introduction so people know what you enjoy.'}
            </Text>
            <Text style={styles.memberLabel}>VIBIN MEMBER</Text>
          </View>
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel={`Profile ${completion}% complete. Edit profile`} onPress={() => router.push('/profile/edit')} style={styles.completion}>
          <View style={styles.completionHeader}><Text style={styles.completionTitle}>Your profile · {completion}% complete</Text><ChevronRight size={18} color={theme.primaryDark}/></View>
          <View style={styles.completionTrack}><View style={[styles.completionFill, { width: `${completion}%` as `${number}%` }]} /></View>
          <Text style={styles.completionSub}>Add a photo, bio, city and interests to help people recognize you.</Text>
        </Pressable>
        <View style={styles.stats}>
          <Stat count={ownActivities.length} label="Hosted" />
          <View style={styles.statDivider} />
          <Stat count={joinedCount} label="Joined" />
          <View style={styles.statDivider} />
          <Stat count={profile.interests.length} label="Interests" />
        </View>
        <View style={styles.section}>
          <View style={styles.sectionHeading}>
            <SectionTitle title="About me" />
            <Pressable accessibilityRole="button" onPress={() => router.push('/profile/edit')}>
              <Text style={styles.limeText}>Edit</Text>
            </Pressable>
          </View>
          <Text style={styles.aboutBio}>{profile.bio || 'Your introduction will appear here.'}</Text>
          <View style={styles.aboutMeta}>
            <Text style={styles.aboutMetaLabel}>CITY</Text>
            <Text style={styles.aboutMetaValue}>{profile.city || 'Add your city'}</Text>
          </View>
          {profile.occupation ? (
            <View style={styles.aboutMeta}>
              <Text style={styles.aboutMetaLabel}>WORK / STUDY</Text>
              <Text style={styles.aboutMetaValue}>{profile.occupation}</Text>
            </View>
          ) : null}
          {profile.languages?.length ? (
            <View style={styles.aboutMeta}>
              <Text style={styles.aboutMetaLabel}>LANGUAGES</Text>
              <Text style={styles.aboutMetaValue}>{profile.languages.join(' · ')}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeading}>
            <SectionTitle title="My interests" />
            <Pressable accessibilityRole="button" onPress={() => router.push('/profile/interests')}>
              <Text style={styles.limeText}>Edit</Text>
            </Pressable>
          </View>
          <View style={styles.interestWrap}>
            {visibleInterests.length ? (
              visibleInterests.map((interest, index) => (
                <Text key={interest} style={[styles.interestChip, index % 3 === 1 && styles.interestChipAlt]}>
                  {interest}
                </Text>
              ))
            ) : (
              <Text style={styles.muted}>Choose interests that feel like you.</Text>
            )}
          </View>
          {profile.interests.length > 6 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showAllInterests }}
              onPress={() => setShowAllInterests((value) => !value)}
              style={styles.textAction}
            >
              <Text style={styles.limeText}>
                {showAllInterests ? 'Show less' : `View all ${profile.interests.length} interests`}
              </Text>
            </Pressable>
          ) : !profile.interests.length ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/profile/interests')}
              style={styles.textAction}
            >
              <Text style={styles.limeText}>Add interests</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.activitySection}>
          <View style={styles.activityHeading}>
            <View>
              <Text style={styles.sectionKicker}>YOUR EXPERIENCES</Text>
              <Text style={styles.sectionTitle}>My activities</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/plans')} style={styles.allPlans}>
              <Text style={styles.limeText}>All plans</Text>
              <ChevronRight size={15} color={palette.accent} />
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
            {activityTabs.map((tab) => (
              <Pressable
                key={tab}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === tab }}
                onPress={() => setActiveTab(tab)}
                style={[styles.tab, activeTab === tab && styles.tabActive]}
              >
                <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>{tab}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {listedActivities.length ? (
            <View style={styles.activityList}>
              {listedActivities.map((item) => (
                <ActivityCard key={item.id} activity={item} label={activityLabel(item, activeTab)} />
              ))}
            </View>
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{emptyTitle(activeTab)}</Text>
              <Text style={styles.emptyBody}>{emptyBody(activeTab)}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(activeTab === 'Hosted' ? '/(tabs)/create' : '/(tabs)')}
                style={styles.emptyAction}
              >
                <Text style={styles.emptyActionText}>
                  {activeTab === 'Hosted' ? 'Create an activity' : 'Explore activities'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {message ? (
          <Text accessibilityRole="status" style={styles.message}>
            {message}
          </Text>
        ) : null}
        {busy ? <Text style={styles.message}>Signing out…</Text> : null}
      </ScrollView>

      <Modal
        visible={photoActionsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoActionsVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View accessibilityViewIsModal style={styles.actionSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Profile photo</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={() => setPhotoActionsVisible(false)}
              >
                <X color={palette.cream} />
              </Pressable>
            </View>
            {profile.avatarUri ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setPhotoActionsVisible(false);
                  setPhotoViewerVisible(true);
                }}
                style={styles.modalAction}
              >
                <Text style={styles.modalActionText}>View photo</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setPhotoActionsVisible(false);
                router.push('/profile/edit');
              }}
              style={styles.modalAction}
            >
              <Text style={styles.modalActionText}>{profile.avatarUri ? 'Change photo' : 'Add photo'}</Text>
            </Pressable>
            {profile.avatarUri ? (
              <Pressable accessibilityRole="button" onPress={removePhoto} style={styles.modalAction}>
                <Text style={styles.modalDanger}>Remove photo</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setPhotoActionsVisible(false)}
              style={styles.modalCancel}
            >
              <Text style={styles.muted}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal
        visible={photoViewerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoViewerVisible(false)}
      >
        <View style={styles.photoBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close photo"
            onPress={() => setPhotoViewerVisible(false)}
            style={styles.photoClose}
          >
            <X color={palette.cream} size={26} />
          </Pressable>
          {profile.avatarUri ? (
            <Image source={{ uri: profile.avatarUri }} resizeMode="contain" style={styles.largePhoto} />
          ) : null}
        </View>
      </Modal>
      <Modal visible={moreVisible} transparent animationType="fade" onRequestClose={() => setMoreVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View accessibilityViewIsModal style={styles.actionSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Profile options</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setMoreVisible(false)}>
                <X color={palette.cream} />
              </Pressable>
            </View>
            <MenuAction
              label="Edit profile"
              onPress={() => {
                setMoreVisible(false);
                router.push('/profile/edit');
              }}
            />
            <MenuAction
              label="Manage interests"
              onPress={() => {
                setMoreVisible(false);
                router.push('/profile/interests');
              }}
            />
            <MenuAction label="Share profile" onPress={() => void share()} />
            <MenuAction
              label="Blocked users"
              onPress={() => {
                setMoreVisible(false);
                router.push('/blocked-users');
              }}
            />
            <MenuAction label="Log out" danger onPress={() => void logout()} />
            <Pressable accessibilityRole="button" onPress={() => setMoreVisible(false)} style={styles.modalCancel}>
              <Text style={styles.muted}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function activityLabel(activity: Activity, tab: ActivityTab) {
  if (activity.status === 'cancelled') return 'Cancelled';
  if (activity.status === 'completed') return 'Completed';
  return tab === 'Hosted' ? (activity.status === 'draft' ? 'Draft' : 'Hosting') : 'Joined';
}

function emptyTitle(tab: ActivityTab) {
  return {
    Hosted: 'Your next plan starts here',
    Joined: 'No upcoming plans yet',
    Past: 'Your completed experiences will appear here',
    Cancelled: 'No cancelled activities',
  }[tab];
}
function emptyBody(tab: ActivityTab) {
  return tab === 'Hosted'
    ? 'Create an activity and invite your community.'
    : tab === 'Joined'
      ? 'Find something you would love to do.'
      : tab === 'Past'
        ? 'Completed activities will be collected here.'
        : 'Activities you cancel or leave will show here.';
}

function Stat({ count, label }: { count: number; label: string; }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statCount}>{String(count).padStart(2, '0')}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}
function SectionTitle({ title }: { title: string; }) {
  return <Text style={styles.sectionTitle}>{title}</Text>;
}
function MenuAction({ label, danger, onPress }: { label: string; danger?: boolean; onPress: () => void; }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.modalAction}>
      <Text style={danger ? styles.modalDanger : styles.modalActionText}>{label}</Text>
    </Pressable>
  );
}

function ActivityCard({ activity, label }: { activity: Activity; label: string; }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${activity.title}, ${label}, view activity`}
      onPress={() => router.push({ pathname: '/activity/[id]', params: { id: activity.id } })}
      style={styles.activityCard}
    >
      <ActivityCover
        category={activity.category}
        accessibilityLabel={`${activity.title} cover`}
        style={styles.activityImage}
      />
      <View style={styles.activityInfo}>
        <View style={styles.activityMetaRow}>
          <Text style={styles.activityCategory}>{activity.category}</Text>
          <Text style={styles.activityStatus}>{label}</Text>
        </View>
        <Text style={styles.activityName} numberOfLines={2}>
          {activity.title}
        </Text>
        <Text style={styles.activityDate}>
          {formatSchedule(activity.startsAt, activity.endsAt).date} ·{' '}
          {formatSchedule(activity.startsAt, activity.endsAt).startTime}
        </Text>
        <Text style={styles.participantText}>{activity.participantCount} participants</Text>
      </View>
      <ChevronRight size={17} color={palette.accent} />
    </Pressable>
  );
}

const palette = {
  ink: theme.primaryDark,
  panel: theme.surface,
  panelSoft: theme.muted,
  cream: theme.text,
  muted: theme.secondaryText,
  lime: theme.primary,
  accent: theme.primaryDark,
  line: theme.border,
  danger: theme.danger,
};
const styles = StyleSheet.create({
  completion: { backgroundColor: theme.surface, padding: 16, borderRadius: 16, marginTop: 14, gap: 10 },
  completionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  completionTitle: { color: theme.text, fontWeight: '900', fontSize: 14 },
  completionTrack: { height: 8, borderRadius: 4, backgroundColor: theme.muted, overflow: 'hidden' },
  completionFill: { height: 8, borderRadius: 4, backgroundColor: theme.success },
  completionSub: { color: theme.secondaryText, fontSize: 12 },
  safe: { flex: 1, backgroundColor: theme.background },
  content: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 34, gap: 17 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { color: palette.accent, fontSize: 10, fontWeight: '900', letterSpacing: 1.6 },
  title: { color: palette.cream, fontSize: 30, fontWeight: '900', marginTop: 3 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: palette.panel,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hero: {
    backgroundColor: palette.panel,
    borderRadius: 24,
    padding: 17,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderWidth: 1,
    borderColor: palette.line,
  },
  avatarPressable: { position: 'relative' },
  avatar: { width: 100, height: 100, borderRadius: 50, backgroundColor: palette.panelSoft },
  avatarFallback: { justifyContent: 'center', alignItems: 'center', backgroundColor: palette.lime },
  initial: { color: palette.ink, fontSize: 39, fontWeight: '900' },
  cameraBadge: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: palette.lime,
    borderWidth: 2,
    borderColor: palette.panel,
    justifyContent: 'center',
    alignItems: 'center',
  },
  identity: { flex: 1 },
  name: { color: palette.cream, fontSize: 23, fontWeight: '900' },
  username: { color: palette.muted, fontSize: 13, marginTop: 2 },
  cityRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  city: { color: palette.cream, fontSize: 12 },
  bio: { color: palette.muted, fontSize: 12, lineHeight: 17, marginTop: 8 },
  memberLabel: { color: palette.accent, fontSize: 9, fontWeight: '900', letterSpacing: 1.2, marginTop: 8 },
  stats: {
    minHeight: 85,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 10,
    borderRadius: 19,
    backgroundColor: palette.panel,
  },
  stat: { flex: 1, alignItems: 'center', gap: 3 },
  statCount: { color: palette.accent, fontSize: 24, fontWeight: '900' },
  statLabel: { color: palette.muted, fontSize: 11, fontWeight: '700' },
  statDivider: { height: 34, width: 1, backgroundColor: palette.line },
  section: {
    padding: 17,
    borderRadius: 20,
    backgroundColor: palette.panel,
    gap: 11,
    borderWidth: 1,
    borderColor: palette.line,
  },
  sectionTitle: { color: palette.cream, fontSize: 19, fontWeight: '900' },
  aboutBio: { color: palette.cream, fontSize: 14, lineHeight: 21 },
  aboutMeta: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: palette.line,
    paddingTop: 8,
  },
  aboutMetaLabel: { color: palette.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  aboutMetaValue: { color: palette.cream, fontSize: 12, fontWeight: '700', flexShrink: 1, textAlign: 'right' },
  textAction: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  limeText: { color: palette.accent, fontSize: 12, fontWeight: '900' },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  interestWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  interestChip: {
    overflow: 'hidden',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: palette.ink,
    backgroundColor: palette.lime,
    fontSize: 12,
    fontWeight: '800',
  },
  interestChipAlt: { backgroundColor: '#BFEA63' },
  muted: { color: palette.muted, fontSize: 13 },
  activitySection: { gap: 13 },
  activityHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  sectionKicker: { color: palette.accent, fontSize: 9, fontWeight: '900', letterSpacing: 1.5, marginBottom: 4 },
  allPlans: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingBottom: 3 },
  tabs: { gap: 8, paddingVertical: 2 },
  tab: {
    minHeight: 37,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: palette.panel,
    justifyContent: 'center',
  },
  tabActive: { backgroundColor: palette.lime },
  tabText: { color: palette.muted, fontWeight: '800', fontSize: 12 },
  tabTextActive: { color: palette.ink },
  activityList: { gap: 9 },
  activityCard: {
    minHeight: 104,
    padding: 9,
    borderRadius: 17,
    backgroundColor: palette.panel,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1,
    borderColor: palette.line,
  },
  activityImage: { width: 80, height: 84, borderRadius: 12, backgroundColor: palette.panelSoft },
  activityInfo: { flex: 1, gap: 4 },
  activityMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  activityCategory: { color: palette.accent, fontSize: 10, fontWeight: '900' },
  activityStatus: { color: palette.muted, fontSize: 9, fontWeight: '800' },
  activityName: { color: palette.cream, fontSize: 14, lineHeight: 18, fontWeight: '900' },
  activityDate: { color: palette.muted, fontSize: 10 },
  participantText: { color: palette.muted, fontSize: 10 },
  empty: { padding: 19, borderRadius: 18, backgroundColor: palette.panel, alignItems: 'flex-start', gap: 8 },
  emptyTitle: { color: palette.cream, fontSize: 16, fontWeight: '900' },
  emptyBody: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  emptyAction: { minHeight: 37, justifyContent: 'center' },
  emptyActionText: { color: palette.accent, fontWeight: '900', fontSize: 12 },
  message: { color: palette.accent, fontSize: 12, textAlign: 'center' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', padding: 14, backgroundColor: 'rgba(0,0,0,.64)' },
  actionSheet: {
    backgroundColor: palette.panel,
    borderRadius: 22,
    padding: 17,
    borderWidth: 1,
    borderColor: palette.line,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 10 },
  modalTitle: { color: palette.cream, fontSize: 18, fontWeight: '900' },
  modalAction: { minHeight: 49, justifyContent: 'center', borderTopWidth: 1, borderTopColor: palette.line },
  modalActionText: { color: palette.cream, fontWeight: '700' },
  modalDanger: { color: palette.danger, fontWeight: '800' },
  modalCancel: {
    minHeight: 43,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: palette.line,
  },
  photoBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,.94)', justifyContent: 'center', alignItems: 'center' },
  photoClose: { position: 'absolute', right: 22, top: 55, zIndex: 1, padding: 10 },
  largePhoto: { width: '92%', height: '72%' },
});
