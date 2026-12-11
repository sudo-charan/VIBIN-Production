import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ArrowLeft, CalendarDays, Clock, MapPin, MoreHorizontal, Share2, Users } from 'lucide-react-native';
import { Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { ActivityCover } from '@/components/ActivityCover';
import { firstCharacter, normalizeUserText } from '@/constants/text';
import { limits } from '@/constants/limits';
import { theme } from '@/constants/theme';
import { formatSchedule, parseIndiaDateTime, validateFutureSchedule } from '@/constants/dateTime';
import { CalendarClockPicker } from '@/components/CalendarClockPicker';

export default function ActivityDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string; }>();
  const {
    activities,
    joinedIds,
    hostedIds,
    toggleJoin,
    memberships,
    pendingMembersFor,
    approvedMembersFor,
    membershipService,
    activityService,
    chatFor,
    userId,
    feedback,
    clearFeedback,
  } = useAppState();
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [newCapacity, setNewCapacity] = useState('');
  const [editActivityId, setEditActivityId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [leaveVisible, setLeaveVisible] = useState(false);
  const [moreVisible, setMoreVisible] = useState(false);
  const [deleteDraftVisible, setDeleteDraftVisible] = useState(false);

  const [cancelVisible, setCancelVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  // Feedback from joining or leaving one activity must not linger on the next one.
  useEffect(() => {
    clearFeedback();
    return clearFeedback;
  }, [id, clearFeedback]);
  const activity = activities.find((item) => item.id === id);

  if (!activity)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.missing}>
          <Text style={styles.title}>Activity not found</Text>
          <Pressable onPress={() => router.replace('/(tabs)')}>
            <Text style={styles.action}>Explore activities</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  const editingCurrentActivity = editActivityId === activity.id;
  const currentEditTitle = editingCurrentActivity ? editTitle : activity.title;
  const currentEditDescription = editingCurrentActivity ? editDescription : activity.description;
  const currentEditLocation = editingCurrentActivity ? editLocation : activity.location;
  const currentDate = editingCurrentActivity ? newDate : indiaDateInput(activity.startsAt);
  const currentStart = editingCurrentActivity ? newStart : indiaTimeInput(activity.startsAt);
  const currentEnd = editingCurrentActivity ? newEnd : indiaTimeInput(activity.endsAt);
  const currentCapacity = editingCurrentActivity ? newCapacity : String(activity.maxParticipants);
  const hosting = hostedIds.has(activity.id);
  const member = memberships.find((item) => item.activityId === activity.id && item.userId === userId);
  const joined = joinedIds.has(activity.id);
  const pending = pendingMembersFor(activity.id);
  const attendees = approvedMembersFor(activity.id);
  const schedule = formatSchedule(activity.startsAt, activity.endsAt);
  const chat = chatFor(activity.id);
  const isDraft = activity.status === 'draft';
  const isPublished = activity.status === 'published';
  const full = activity.participantCount >= activity.maxParticipants;
  const rejected = member?.status === 'rejected';
  const started = new Date(activity.startsAt).getTime() <= now;
  const ended = new Date(activity.endsAt).getTime() <= now;
  const share = async () => {
    const message = `${activity.title} · ${schedule.date} at ${schedule.startTime} · ${activity.location}`;
    try {
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard?.writeText &&
        !navigator.share
      ) {
        await navigator.clipboard.writeText(message);
        setShareMessage('Activity details copied.');
        return;
      }
      await Share.share({ title: activity.title, message });
      setShareMessage('Share sheet opened.');
    } catch {
      setShareMessage('Could not share activity. Please try again.');
    }
  };
  const run = async (
    action: Promise<{ ok: true; } | { ok: false; error: string; }>,
    successMessage = 'Changes saved.',
  ) => {
    if (busy) return false;
    setBusy(true);
    try {
      const result = await action;
      setShareMessage(result.ok ? successMessage : result.error);
      return result.ok;
    } finally {
      setBusy(false);
    }
  };
  const saveActivityDetails = () => {
    const nextTitle = normalizeUserText(currentEditTitle);
    const nextDescription = normalizeUserText(currentEditDescription);
    const nextLocation = normalizeUserText(currentEditLocation);
    if (!nextTitle || !nextDescription || !nextLocation) {
      setShareMessage('Title, description, and activity area are required.');
      return;
    }
    void run(
      activityService.updateDraft(activity.id, {
        title: nextTitle,
        description: nextDescription,
        location: nextLocation,
      }),
      'Draft updated.',
    );
  };
  const rescheduleActivity = async () => {
    const issue = validateFutureSchedule(currentDate, currentStart, currentEnd);
    if (issue) {
      setShareMessage(issue);
      return;
    }
    const start = parseIndiaDateTime(currentDate, currentStart);
    const end = parseIndiaDateTime(currentDate, currentEnd);
    if (!start || !end) {
      setShareMessage('Choose a valid date and time.');
      return;
    }
    await run(activityService.reschedule(activity.id, start.toISOString(), end.toISOString()), 'Activity rescheduled.');
  };
  const saveCapacity = () =>
    void run(activityService.updateCapacity(activity.id, Number(currentCapacity)), 'Activity capacity updated.');
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView ref={scrollRef}>
        <View style={styles.imageWrap}>
          <ActivityCover
            category={activity.category}
            large
            accessibilityLabel={`${activity.title} cover`}
            style={styles.image}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={styles.back}
          >
            <ArrowLeft size={22} color={theme.primaryDark} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share activity"
            onPress={() => void share()}
            style={styles.share}
          >
            <Share2 size={20} color={theme.primaryDark} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="More activity options"
            onPress={() => setMoreVisible(true)}
            style={styles.more}
          >
            <MoreHorizontal size={20} color={theme.primaryDark} />
          </Pressable>
          <Text style={styles.category}>
            {activity.status && activity.status !== 'published'
              ? `${activity.category} · ${activity.status}`
              : activity.category}
          </Text>
        </View>
        <View style={styles.body}>
          <Text style={styles.title}>{activity.title}</Text>
          <Text style={styles.description}>{activity.description}</Text>
          <View style={styles.card}>
            <Info icon={<CalendarDays size={19} color={theme.primaryDark} />} label="Date" value={schedule.date} />
            <Info
              icon={<Clock size={19} color={theme.primaryDark} />}
              label="Time"
              value={`${schedule.startTime} – ${schedule.endTime}`}
            />
            <Info icon={<MapPin size={19} color={theme.primaryDark} />} label="Area" value={activity.location} />
            <Info
              icon={<MapPin size={19} color={theme.primaryDark} />}
              label="Exact venue"
              value={activity.exactVenue ?? 'Shared with approved participants'}
            />
            <Info
              icon={<Users size={19} color={theme.primaryDark} />}
              label="People"
              value={`${activity.participantCount}/${activity.maxParticipants} joined`}
            />
            {activity.instructions ? (
              <Info
                icon={<Users size={19} color={theme.primaryDark} />}
                label="What to know"
                value={activity.instructions}
              />
            ) : null}
          </View>
          <View style={styles.hostRow}>
            <View style={styles.hostAvatar}>
              <Text style={styles.avatarText}>{firstCharacter(activity.hostName, '?')}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.muted}>Hosted by</Text>
              <Text style={styles.hostName}>{activity.hostName}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: '/member/[id]',
                  params: { id: activity.hostId, activityId: activity.id },
                })
              }
            >
              <Text style={styles.action}>View profile</Text>
            </Pressable>
          </View>
          <View style={styles.participantsHeading}>
            <Text style={styles.section}>Participants ({attendees.length})</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({ pathname: '/participants/[activityId]', params: { activityId: activity.id } })
              }
            >
              <Text style={styles.action}>View all</Text>
            </Pressable>
          </View>
          {attendees.length ? (
            <View style={styles.card}>
              <Text style={styles.section}>Approved participants</Text>
              {attendees.map((person) => (
                <View key={person.id} style={styles.participant}>
                  <View style={styles.participantAvatar}>
                    <Text style={styles.avatarText}>{firstCharacter(person.displayName, '?')}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.hostName}>{person.displayName}</Text>
                    <Text style={styles.muted}>@{person.username}</Text>
                  </View>
                  {person.userId !== userId ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Report ${person.displayName}`}
                      onPress={() =>
                        router.push({ pathname: '/report', params: { targetType: 'user', targetId: person.userId } })
                      }
                    >
                      <Text style={styles.danger}>Report</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
          {shareMessage || feedback ? (
            <Text accessibilityLiveRegion="polite" style={styles.feedback}>
              {shareMessage ?? feedback}
            </Text>
          ) : null}
          {hosting && isDraft ? (
            <View style={styles.card}>
              <Text style={styles.section}>Edit draft</Text>
              <TextInput
                accessibilityLabel="Edit activity title"
                maxLength={limits.activityTitle}
                value={currentEditTitle}
                onChangeText={(value) => {
                  setEditActivityId(activity.id);
                  setEditTitle(value);
                }}
                placeholder={activity.title}
                placeholderTextColor={theme.secondaryText}
                style={styles.input}
              />
              <TextInput
                accessibilityLabel="Edit activity description"
                maxLength={limits.activityDescription}
                value={currentEditDescription}
                onChangeText={(value) => {
                  setEditActivityId(activity.id);
                  setEditDescription(value);
                }}
                placeholder={activity.description}
                placeholderTextColor={theme.secondaryText}
                multiline
                style={[styles.input, styles.multiline]}
              />
              <TextInput
                accessibilityLabel="Edit activity area"
                maxLength={limits.activityLocation}
                value={currentEditLocation}
                onChangeText={(value) => {
                  setEditActivityId(activity.id);
                  setEditLocation(value);
                }}
                placeholder={activity.location}
                placeholderTextColor={theme.secondaryText}
                style={styles.input}
              />
              <Action label="Save draft changes" onPress={saveActivityDetails} />
            </View>
          ) : null}
          {hosting ? (
            <View style={styles.card}>
              <Text style={styles.section}>Host tools</Text>
              {isDraft ? (
                <>
                  <Action
                    label="Publish draft"
                    onPress={() => void run(activityService.publish(activity.id), 'Activity published.')}
                  />
                  <Action label="Delete draft" danger onPress={() => setDeleteDraftVisible(true)} />
                </>
              ) : null}
              {activity.status === 'published' ? (
                <>
                  <Action
                    label="Mark completed"
                    disabled={!ended}
                    onPress={() => void run(activityService.complete(activity.id), 'Activity marked completed.')}
                  />
                  <Action label="Cancel activity" danger onPress={() => setCancelVisible(true)} />
                </>
              ) : null}
              {isDraft || isPublished ? (
                <>
                  {isPublished ? (
                    <Text style={styles.muted}>
                      Title, description, category and venue are locked once published. You can reschedule, change
                      capacity or cancel.
                    </Text>
                  ) : null}
                  <Text style={styles.muted}>Reschedule</Text>
                  <CalendarClockPicker
                    label="Activity date"
                    kind="date"
                    value={currentDate}
                    onChange={(value) => {
                      setEditActivityId(activity.id);
                      setNewDate(value);
                    }}
                  />
                  <View style={styles.inputRow}>
                    <View style={styles.inputFlex}>
                      <CalendarClockPicker
                        label="Start time"
                        kind="time"
                        value={currentStart}
                        onChange={(value) => {
                          setEditActivityId(activity.id);
                          setNewStart(value);
                        }}
                      />
                    </View>
                    <View style={styles.inputFlex}>
                      <CalendarClockPicker
                        label="End time"
                        kind="time"
                        value={currentEnd}
                        onChange={(value) => {
                          setEditActivityId(activity.id);
                          setNewEnd(value);
                        }}
                      />
                    </View>
                  </View>
                  <Action label="Reschedule activity" onPress={() => void rescheduleActivity()} />
                  <TextInput
                    accessibilityLabel="New participant capacity"
                    maxLength={limits.capacityDigits}
                    value={currentCapacity}
                    onChangeText={(value) => {
                      setEditActivityId(activity.id);
                      setNewCapacity(value);
                    }}
                    keyboardType="number-pad"
                    placeholder={`Capacity: ${activity.maxParticipants}`}
                    placeholderTextColor={theme.secondaryText}
                    style={styles.input}
                  />
                  <Action label="Save capacity" onPress={saveCapacity} />
                </>
              ) : null}
              {pending.map((request) => (
                <View key={request.id} style={styles.request}>
                  <Text style={styles.requestName}>{request.displayName} · pending</Text>
                  <Action
                    label="Approve"
                    onPress={() => void run(membershipService.review(request.id, true), 'Request approved.')}
                  />
                  <Action
                    label="Reject"
                    danger
                    onPress={() => void run(membershipService.review(request.id, false), 'Request rejected.')}
                  />
                </View>
              ))}
              {memberships
                .filter((item) => item.activityId === activity.id && item.status === 'rejected')
                .map((request) => (
                  <View key={request.id} style={styles.request}>
                    <Text style={styles.requestName}>{request.displayName} · rejected</Text>
                    <Action
                      label="Reopen request"
                      onPress={() => void run(membershipService.reopen(request.id), 'Request reopened.')}
                    />
                  </View>
                ))}
            </View>
          ) : null}
          {chat ? (
            <Action
              label="Open group chat"
              onPress={() => router.push({ pathname: '/chat/[id]', params: { id: chat.id } })}
            />
          ) : null}
          {member?.status === 'approved' ? (
            <Action label="Leave activity" danger onPress={() => setLeaveVisible(true)} />
          ) : member?.status === 'pending' ? (
            <Action
              label="Withdraw join request"
              danger
              onPress={() => void run(membershipService.leave(activity.id), 'Join request withdrawn.')}
            />
          ) : null}
        </View>
      </ScrollView>
      {activity.status === 'published' ? (
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            disabled={member?.status === 'pending' || rejected || started || (!joined && full)}
            onPress={() => {
              if (hosting) scrollRef.current?.scrollToEnd({ animated: true });
              else if (joined) router.push('/(tabs)/plans');
              else void toggleJoin(activity.id);
            }}
            style={[styles.join, (hosting || joined) && styles.joinActive, !hosting && !joined && full && styles.full]}
          >
            <Text style={[styles.joinText, (hosting || joined) && styles.joinTextActive]}>
              {hosting
                ? 'Manage Activity'
                : member?.status === 'pending'
                  ? 'Request Pending'
                  : rejected
                    ? 'Request Rejected'
                    : joined
                      ? 'View Your Plan'
                      : started
                        ? 'Activity Started'
                        : full
                          ? 'Activity Full'
                          : activity.joinPolicy === 'manual'
                            ? 'Request to Join'
                            : 'Join Activity'}
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.footer}>
          <Text style={styles.statusText}>
            {activity.status === 'completed' ? 'Completed' : activity.status === 'cancelled' ? 'Cancelled' : 'Draft'}
          </Text>
        </View>
      )}
      <Modal visible={leaveVisible} transparent animationType="fade" onRequestClose={() => setLeaveVisible(false)}>
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text accessibilityRole="header" style={styles.section}>
              Leave this activity?
            </Text>
            <Text style={styles.muted}>Your seat will become available to another participant.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void run(membershipService.leave(activity.id), 'You left the activity.').then((ok) => {
                  if (ok) setLeaveVisible(false);
                });
              }}
              style={styles.dangerButton}
            >
              <Text style={styles.dangerButtonText}>Leave activity</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setLeaveVisible(false)} style={styles.actionButton}>
              <Text style={styles.action}>Keep activity</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={cancelVisible} transparent animationType="fade" onRequestClose={() => setCancelVisible(false)}>
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text accessibilityRole="header" style={styles.section}>
              Cancel this activity?
            </Text>
            <Text style={styles.muted}>The activity will be marked cancelled and its group chat will close.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void run(activityService.cancel(activity.id), 'Activity cancelled.').then((ok) => {
                  if (ok) setCancelVisible(false);
                });
              }}
              style={styles.dangerButton}
            >
              <Text style={styles.dangerButtonText}>Cancel activity</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setCancelVisible(false)} style={styles.actionButton}>
              <Text style={styles.action}>Keep activity</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal
        visible={deleteDraftVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteDraftVisible(false)}
      >
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text accessibilityRole="header" style={styles.section}>
              Delete draft?
            </Text>
            <Text style={styles.muted}>This permanently deletes the draft.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void run(activityService.deleteDraft(activity.id), 'Draft deleted.').then((ok) => {
                  if (ok) {
                    setDeleteDraftVisible(false);
                    router.back();
                  }
                });
              }}
              style={styles.dangerButton}
            >
              <Text style={styles.dangerButtonText}>Delete draft</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setDeleteDraftVisible(false)}
              style={styles.actionButton}
            >
              <Text style={styles.action}>Keep draft</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={moreVisible} transparent animationType="fade" onRequestClose={() => setMoreVisible(false)}>
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text style={styles.section}>Activity options</Text>
            <Action
              label="Share activity"
              onPress={() => {
                setMoreVisible(false);
                void share();
              }}
            />
            <Action
              label="Report activity"
              danger
              onPress={() => {
                setMoreVisible(false);
                router.push({ pathname: '/report', params: { targetType: 'activity', targetId: activity.id } });
              }}
            />
            <Action
              label="View host profile"
              onPress={() => {
                setMoreVisible(false);
                router.push({
                  pathname: '/member/[id]',
                  params: { id: activity.hostId, activityId: activity.id },
                });
              }}
            />
            <Action label="Close" onPress={() => setMoreVisible(false)} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
function Action({
  label,
  onPress,
  danger = false,
  disabled = false,
}: {
  label: string;
  onPress: () => unknown;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.actionButton, disabled && styles.actionDisabled]}
    >
      <Text style={[styles.action, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}
function Info({ icon, label, value }: { icon: React.ReactNode; label: string; value: string; }) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.muted}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  imageWrap: { height: 280 },
  image: { width: '100%', height: '100%' },
  back: {
    position: 'absolute',
    top: 14,
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  share: {
    position: 'absolute',
    top: 14,
    right: 68,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  more: {
    position: 'absolute',
    top: 14,
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  category: {
    position: 'absolute',
    left: 20,
    bottom: 16,
    backgroundColor: theme.surface,
    color: theme.primaryDark,
    overflow: 'hidden',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontWeight: '800',
  },
  body: { padding: 20 },
  title: { fontSize: 28, fontWeight: '900', color: theme.text, marginTop: 16 },
  description: { color: theme.secondaryText, lineHeight: 21, marginTop: 10 },
  card: { backgroundColor: theme.surface, borderRadius: 18, padding: 14, marginTop: 18, gap: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  muted: { color: theme.secondaryText, fontSize: 12 },
  infoValue: { color: theme.text, fontSize: 14, fontWeight: '800', marginTop: 2 },
  hostRow: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  hostAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  participantsHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 18 },
  participant: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingTop: 8,
  },
  participantAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: theme.primaryDark, fontWeight: '900', fontSize: 17 },
  hostName: { color: theme.text, fontWeight: '800', fontSize: 15 },
  footer: { padding: 16, backgroundColor: theme.surface, borderTopWidth: 1, borderTopColor: theme.border },
  join: {
    height: 54,
    borderRadius: 16,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinActive: { backgroundColor: theme.primaryDark },
  full: { backgroundColor: theme.muted },
  joinText: { color: theme.primaryDark, fontWeight: '900', fontSize: 16 },
  joinTextActive: { color: theme.surface },
  feedback: { color: theme.primaryDark, marginTop: 12 },
  section: { color: theme.text, fontWeight: '900', fontSize: 18 },
  statusText: { color: theme.secondaryText, textAlign: 'center', fontWeight: '900' },
  request: { borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 8 },
  requestName: { color: theme.text, fontWeight: '700' },
  actionButton: { minHeight: 40, justifyContent: 'center' },
  actionDisabled: { opacity: 0.45 },
  action: { color: theme.primaryDark, fontWeight: '800' },
  danger: { color: theme.danger },
  input: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: theme.background,
    color: theme.text,
    paddingHorizontal: 12,
  },
  multiline: { minHeight: 72, paddingTop: 12, textAlignVertical: 'top' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inputFlex: { flex: 1 },
  missing: { flex: 1, justifyContent: 'center', alignItems: 'center' },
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

function indiaDateInput(value: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
function indiaTimeInput(value: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.hour}:${values.minute}`;
}
