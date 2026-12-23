import { recordEvent } from '@/lib/diagnostics';
import { readRpc } from '@/lib/services/readRpc';
import { createRefreshQueue, discoveryCursor } from '@/lib/refresh';
import { updateNotifications } from '@/lib/services/notificationSession';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as NativeAppState } from 'react-native';
import { createBackendServices, type RpcClient } from '@/lib/services/backendServices';
import { localProfileService } from '@/lib/services/localProfileService';
import { getPrivateAvatarUrl, removePrivateAvatar, uploadPrivateAvatar } from '@/lib/services/profilePhotoService';
import { isApprovedDevelopmentSupabaseTarget } from '@/lib/supabaseEnvironment';
import { toActivities } from '@/lib/services/mappers';
import { supabase } from '@/lib/supabase';
import { normalizeUserText } from '@/constants/text';
import { syncActivityReminders } from '@/lib/services/activityReminders';
import type {
  ActivityService,
  ChatService,
  MembershipService,
  ModerationService,
  ProfileService,
  Snapshot,
} from '@/lib/services/contracts';
import type { Chat } from '@/types/chat';
import type { ActivityMembership } from '@/types/membership';
import type { BlockedUser } from '@/types/moderation';
import type { LocalProfile } from '@/types/profile';

function discoveryPage(data: unknown) {
  const page = toActivities(data);
  if (!Array.isArray(data) || page.length !== data.length) {
    recordEvent('invalidResponses');
    throw new Error('Invalid activity page');
  }
  return page;
}

const REFRESH_INTERVAL_MS = 120_000;

type AppState = Snapshot & {
  userId: string;
  profile: LocalProfile;
  /** True until the first load from the server finishes. */
  loading: boolean;
  /** A message when the latest refresh failed; the previous data stays visible. */
  loadError: string | null;
  joinedIds: Set<string>;
  hostedIds: Set<string>;
  blockedIds: Set<string>;
  feedback: string | null;
  activityService: ActivityService;
  membershipService: MembershipService;
  chatService: ChatService;
  moderationService: ModerationService;
  profileService: ProfileService;
  refresh: () => Promise<void>;
  loadMoreActivities: () => Promise<void>;
  toggleJoin: (activityId: string) => Promise<void>;
  membershipFor: (activityId: string) => ActivityMembership | undefined;
  pendingMembersFor: (activityId: string) => ActivityMembership[];
  approvedMembersFor: (activityId: string) => ActivityMembership[];
  chatFor: (activityId: string) => Chat | undefined;
  clearFeedback: () => void;
};

const AppStateContext = createContext<AppState | null>(null);

const emptySnapshot: Snapshot = { activities: [], memberships: [], chats: [], blockedUsers: [] };

// Used only if the app somehow runs without a Supabase client; every call then fails with a friendly message.
const unavailableClient: RpcClient = { rpc: async () => ({ data: null, error: { message: 'not configured' } }) };

function initialProfile(userId: string): LocalProfile {
  return (
    localProfileService.get(userId) ?? {
      id: userId,
      username: '',
      displayName: 'VIBIN member',
      bio: '',
      city: '',
      interests: [],
      avatarUri: null,
      adultSelfAttested: true,
      updatedAt: new Date().toISOString(),
    }
  );
}

export function AppStateProvider({ children, userId }: { children: React.ReactNode; userId: string; }) {
  const [snapshot, setSnapshot] = useState<Snapshot>(emptySnapshot);
  const [profile, setProfile] = useState<LocalProfile>(() => initialProfile(userId));
  const profileRevision = useRef(0);
  // Supabase is the source of truth across devices; local storage is just a startup cache.
  useEffect(() => {
    if (!supabase || !isApprovedDevelopmentSupabaseTarget()) return;
    let cancelled = false;
    const client = supabase;
    let running = false;
    const hydrate = async () => {
      if (running) return;
      running = true;
      const revision = profileRevision.current;
      try {
        const [basic, preferences] = await Promise.all([
          client.from('profiles').select('id,username,display_name,bio,city,avatar_path').eq('id', userId).maybeSingle(),
          client.from('profile_preferences').select('occupation,languages,interests').eq('user_id', userId).maybeSingle(),
        ]);
        if (cancelled || revision !== profileRevision.current || basic.error || !basic.data) return;
        const data = basic.data;
        const ownAvatar = data.avatar_path ? await getPrivateAvatarUrl(data.avatar_path, client).catch(() => null) : null;
        if (cancelled || revision !== profileRevision.current) return;
        const extra = preferences.data;
        setProfile(previous => {
          const next: LocalProfile = {
            ...previous,
            username: data.username ?? previous.username,
            displayName: data.display_name ?? previous.displayName,
            bio: data.bio ?? '',
            city: data.city ?? '',
            occupation: preferences.error ? previous.occupation : extra?.occupation ?? '',
            languages: preferences.error ? previous.languages : Array.isArray(extra?.languages) ? extra.languages : [],
            interests: preferences.error ? previous.interests : Array.isArray(extra?.interests) ? extra.interests : [],
            avatarUri: ownAvatar,
            updatedAt: new Date().toISOString(),
          };
          localProfileService.save(next);
          return next;
        });
      } finally { running = false; }
    };
    // A local storage or profile request failure must not crash the signed-in UI.
    const refreshProfile = () => { void hydrate().catch(() => { /* The feed remains usable without optional profile hydration. */ }); };
    refreshProfile();
    const sub = NativeAppState.addEventListener('change', state => { if (state === 'active') refreshProfile(); });
    // Signed avatar links expire after an hour, so refresh them before expiry.
    const timer = setInterval(() => { if (NativeAppState.currentState === 'active') refreshProfile(); }, 45 * 60_000);
    return () => { cancelled = true; sub.remove(); clearInterval(timer); };
  }, [userId]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const ticketRef = useRef(0);
  const loadedPages = useRef(0);
  const refreshing = useRef(false);
  const cursor = useRef<{ startsAt: string; id: string; } | null>(null);
  // Services announce every successful change here; the provider listens and refetches.
  const [changes] = useState(() => {
    const listeners = new Set<() => Promise<void>>();
    return {
      notify: async () => {
        await Promise.all([...listeners].map((listener) => listener()));
      },
      subscribe: (listener: () => Promise<void>) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    };
  });
  const [services] = useState(() => createBackendServices((isApprovedDevelopmentSupabaseTarget() ? supabase : null) ?? unavailableClient, () => changes.notify()));

  const readSnapshot = useCallback(async () => {
    const ticket = ++ticketRef.current;
    refreshing.current = true;
    try {
      const result = await services.snapshot();
      if (!result.ok) {
        if (ticket === ticketRef.current) {
          setLoadError(result.error);
          setLoading(false);
        }
        return;
      }

      // Preserve loaded discovery pages without mutating the service result.
      let activities = result.data.activities;
      let nextCursor = discoveryCursor(activities);
      if (supabase && isApprovedDevelopmentSupabaseTarget()) {
        for (let index = 0; index < loadedPages.current; index += 1) {
          const pageResult = await readRpc(supabase, 'list_discovery_page', {
            p_after_at: nextCursor?.startsAt ?? null,
            p_after_id: nextCursor?.id ?? null,
          });
          if (ticket !== ticketRef.current) return;
          if (pageResult.error) {
            setLoadError('Could not refresh loaded activities.');
            setLoading(false);
            return;
          }
          const page = discoveryPage(pageResult.data);
          if (!page.length) break;
          nextCursor = page[page.length - 1];
          activities = [...new Map([...activities, ...page].map((activity) => [activity.id, activity])).values()];
        }
      }
      if (ticket !== ticketRef.current) return;
      cursor.current = nextCursor;
      setSnapshot({ ...result.data, activities });
      setLoadError(null);
      setLoading(false);
    } catch {
      // Covers unexpected mapper / pagination / storage failures as well as RPC rejections.
      // Never expose raw server details, and do not replace the last good snapshot.
      if (ticket === ticketRef.current) {
        setLoadError('Could not load your activities. Check your connection and try again.');
        setLoading(false);
      }
    } finally {
      if (ticket === ticketRef.current) refreshing.current = false;
    }
  }, [services]);

  const queue = useRef<ReturnType<typeof createRefreshQueue> | null>(null);
  const refresh = useCallback((changed = true) => {
    queue.current ??= createRefreshQueue(readSnapshot);
    return queue.current.request(changed);
  }, [readSnapshot]);

  useEffect(() => {
    const unsubscribe = changes.subscribe(refresh);
    const client = isApprovedDevelopmentSupabaseTarget() ? supabase : null;
    const channel = client?.channel(`membership-inbox-${userId}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "membership_notifications", filter: `user_id=eq.${userId}` }, () => { void refresh(); }).subscribe(status => { if (status === "SUBSCRIBED") void refresh(false); });
    const first = setTimeout(() => void refresh(false), 0);
    const timer = setInterval(() => { if (NativeAppState.currentState === 'active') void refresh(false); }, REFRESH_INTERVAL_MS);
    const subscription = NativeAppState.addEventListener('change', (next) => {
      if (next === 'active') void refresh();
    });
    return () => {
      queue.current?.cancelPending();
      queue.current = null;
      unsubscribe();
      if (client && channel) void client.removeChannel(channel);
      clearTimeout(first);
      clearInterval(timer);
      subscription.remove();
      ticketRef.current += 1;
    };
  }, [changes, refresh, userId]);

  const paging = useRef(false);
  const loadMoreActivities = useCallback(async () => {
    if (!supabase || !isApprovedDevelopmentSupabaseTarget() || paging.current || refreshing.current) return;
    paging.current = true;
    try {
      const ticket = ticketRef.current;
      const { data, error } = await readRpc(supabase, 'list_discovery_page', { p_after_at: cursor.current?.startsAt ?? null, p_after_id: cursor.current?.id ?? null });
      if (ticket !== ticketRef.current) return;
      if (error) { setFeedback('Could not load more activities. Try again.'); return; }
      const page = discoveryPage(data);
      if (!page.length) { setFeedback('No more activities.'); return; }
      cursor.current = page[page.length - 1];
      loadedPages.current += 1;
      setSnapshot(old => ({ ...old, activities: [...new Map([...old.activities, ...page].map(a => [a.id, a])).values()] }));
    } catch {
      setFeedback('Could not load more activities. Check your connection and try again.');
    } finally { paging.current = false; }
  }, []);
  const { activities, memberships, chats, blockedUsers } = snapshot;
  const joinedIds = useMemo(
    () => new Set(memberships.filter((m) => m.userId === userId && m.status === 'approved').map((m) => m.activityId)),
    [memberships, userId],
  );
  const hostedIds = useMemo(
    () => new Set(activities.filter((activity) => activity.hostId === userId).map((activity) => activity.id)),
    [activities, userId],
  );
  useEffect(() => {
    const eligible = new Set([...joinedIds, ...hostedIds]);
    void updateNotifications(userId, () => syncActivityReminders(userId, activities, eligible)).catch(() => { /* Notification permissions and OS scheduling can fail; core activity state remains usable. */ });
  }, [userId, activities, joinedIds, hostedIds]);
  const blockedIds = useMemo(() => new Set(blockedUsers.map((user: BlockedUser) => user.id)), [blockedUsers]);

  const membershipFor = useCallback(
    (activityId: string) => memberships.find((m) => m.activityId === activityId && m.userId === userId),
    [memberships, userId],
  );
  const pendingMembersFor = useCallback(
    (activityId: string) => memberships.filter((m) => m.activityId === activityId && m.status === 'pending'),
    [memberships],
  );
  const approvedMembersFor = useCallback(
    (activityId: string) => memberships.filter((m) => m.activityId === activityId && m.status === 'approved'),
    [memberships],
  );
  const chatFor = useCallback((activityId: string) => chats.find((chat) => chat.activityId === activityId), [chats]);

  const toggleJoin = useCallback(
    async (activityId: string) => {
      const status = membershipFor(activityId)?.status;
      if (status === 'approved' || status === 'pending') {
        const result = await services.memberships.leave(activityId);
        setFeedback(
          result.ok ? (status === 'pending' ? 'Join request withdrawn.' : 'You left this activity.') : result.error,
        );
        return;
      }
      const result = await services.memberships.requestJoin(activityId);
      setFeedback(
        result.ok
          ? result.data.status === 'pending'
            ? 'Join request sent.'
            : 'You joined this activity.'
          : result.error,
      );
    },
    [membershipFor, services],
  );

  const clearFeedback = useCallback(() => setFeedback(null), []);

  const profileService = useMemo<ProfileService>(
    () => ({
      get: () => profile,
      async update(patch) {
        profileRevision.current += 1;
        const updated: LocalProfile = {
          ...profile,
          ...patch,
          displayName: patch.displayName === undefined ? profile.displayName : normalizeUserText(patch.displayName),
          bio: patch.bio === undefined ? profile.bio : normalizeUserText(patch.bio),
          city: patch.city === undefined ? profile.city : normalizeUserText(patch.city),
          occupation: patch.occupation === undefined ? profile.occupation : normalizeUserText(patch.occupation),
          languages: patch.languages?.map(normalizeUserText) ?? profile.languages,
          interests: patch.interests?.map(normalizeUserText) ?? profile.interests,
          id: profile.id,
          adultSelfAttested: profile.adultSelfAttested,
          updatedAt: new Date().toISOString(),
        };
        if (!supabase || !isApprovedDevelopmentSupabaseTarget()) return { ok: false, error: 'A verified Supabase backend is required. Check your environment configuration.' };
        const basicChanged = patch.username !== undefined || patch.displayName !== undefined || patch.bio !== undefined || patch.city !== undefined;
        const { error } = basicChanged
          ? await supabase.rpc('save_profile_and_preferences', { p_username: updated.username, p_display_name: updated.displayName, p_bio: updated.bio, p_city: updated.city, p_occupation: updated.occupation ?? '', p_languages: updated.languages ?? [], p_interests: updated.interests })
          : await supabase.from('profile_preferences').upsert({ user_id: updated.id, occupation: updated.occupation ?? '', languages: updated.languages ?? [], interests: updated.interests });
        if (error?.code === '23505') return { ok: false, error: 'That username is already taken.' };
        if (error) return { ok: false, error: 'Could not synchronize profile preferences.' };
        // Upload the cropped JPEG only after other fields have been saved successfully.
        if (patch.avatarUri !== undefined && patch.avatarUri !== profile.avatarUri) {
          try {
            if (patch.avatarUri?.startsWith('data:image/jpeg;base64,')) {
              updated.avatarUri = await uploadPrivateAvatar(updated.id, patch.avatarUri, supabase);
            } else if (patch.avatarUri === null) {
              await removePrivateAvatar(updated.id, supabase);
              updated.avatarUri = null;
            } else {
              return { ok: false, error: 'Choose a new photo from your gallery.' };
            }
          } catch (reason) {
            return { ok: false, error: reason instanceof Error ? reason.message : 'Could not update profile photo.' };
          }
        }

        profileRevision.current += 1;
        localProfileService.save(updated);
        setProfile(updated);
        return { ok: true, data: updated };
      },
    }),
    [profile],
  );

  const value = useMemo<AppState>(
    () => ({
      activities,
      memberships,
      chats,
      blockedUsers,
      userId,
      profile,
      loading,
      loadError,
      joinedIds,
      hostedIds,
      blockedIds,
      feedback,
      activityService: services.activities,
      membershipService: services.memberships,
      chatService: services.chats,
      moderationService: services.moderation,
      profileService,
      refresh,
      loadMoreActivities,
      toggleJoin,
      membershipFor,
      pendingMembersFor,
      approvedMembersFor,
      chatFor,
      clearFeedback,
    }),
    [
      activities,
      memberships,
      chats,
      blockedUsers,
      userId,
      profile,
      loading,
      loadError,
      joinedIds,
      hostedIds,
      blockedIds,
      feedback,
      services,
      profileService,
      refresh,
      loadMoreActivities,
      toggleJoin,
      membershipFor,
      pendingMembersFor,
      approvedMembersFor,
      chatFor,
      clearFeedback,
    ],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const context = useContext(AppStateContext);
  if (!context) throw new Error('useAppState must be used within AppStateProvider');
  return context;
}

