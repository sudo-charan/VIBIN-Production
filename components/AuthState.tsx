import { resetDiagnostics } from '@/lib/diagnostics';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { authService } from '@/lib/services/authService';
import { localProfileService } from '@/lib/services/localProfileService';
import { isApprovedDevelopmentSupabaseTarget } from '@/lib/supabaseEnvironment';
import { setNotificationOwner, endNotifications } from '@/lib/services/notificationSession';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { BackendProfilePatch } from '@/lib/services/profileBackendService';
import type { LocalProfile } from '@/types/profile';
import { withReadDeadline } from '@/lib/services/readDeadline';
import { finishOnboarding } from '@/lib/services/onboardingCompletion';
import { uploadPrivateAvatar } from '@/lib/services/profilePhotoService';

type AuthState = {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  eligible: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendConfirmation: (email: string) => Promise<void>;
  refreshEligibility: () => Promise<boolean>;
  completeOnboarding: (profile: LocalProfile, dateOfBirth: string) => Promise<boolean>;
  updateOwnProfile: (patch: BackendProfilePatch) => Promise<void>;
};

const AuthStateContext = createContext<AuthState | null>(null);

export function AuthStateProvider({ children }: { children: React.ReactNode; }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [eligible, setEligible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeUserId = useRef<string | null>(null);
  const eligibilityGeneration = useRef(0);
  const onboardingUser = useRef<string | null>(null);

  const refreshEligibility = useCallback(async () => {
    const userId = activeUserId.current;
    if (userId && onboardingUser.current === userId) return false;
    const generation = ++eligibilityGeneration.current;
    const isCurrent = () => activeUserId.current === userId && eligibilityGeneration.current === generation;
    try {
      let nextEligible = false;
      let statusError: string | null = null;
      if (userId && authService.configured) {
        nextEligible = await withReadDeadline(authService.isEligibleActiveUser());
        if (nextEligible) {
          const backendProfile = await withReadDeadline(authService.getOwnProfile(userId));
          if (!backendProfile) throw new Error('Your active account profile could not be found. Contact support.');
          const cachedProfile = localProfileService.get(userId);
          const preferences = supabase && isApprovedDevelopmentSupabaseTarget() ? await withReadDeadline(supabase.from('profile_preferences').select('occupation,languages,interests').eq('user_id', userId).maybeSingle()).catch(() => null) : null;
          if (!isCurrent()) return false;
          localProfileService.save({
            id: userId,
            username: backendProfile.username,
            displayName: backendProfile.display_name,
            bio: backendProfile.bio ?? cachedProfile?.bio ?? '',
            city: backendProfile.city ?? cachedProfile?.city ?? '',
            occupation: preferences?.data?.occupation ?? cachedProfile?.occupation,
            languages: preferences?.data?.languages ?? cachedProfile?.languages,
            interests: preferences?.data?.interests ?? cachedProfile?.interests ?? [],
            avatarUri: cachedProfile?.avatarUri ?? null,
            adultSelfAttested: true,
            updatedAt: new Date().toISOString(),
          });
        } else if (supabase && isApprovedDevelopmentSupabaseTarget()) {
          const account = await withReadDeadline(supabase.rpc('get_my_account_status'));
          if (account.error || typeof account.data !== 'string') throw new Error('Could not verify your account status. Try again.');
          if (account.data === 'deletion_pending') {
            statusError = 'Your account deletion request is pending. You cannot access VIBIN while cleanup is under review.';
          } else if (account.data === 'suspended') {
            statusError = 'Your account is suspended. Contact support for further information.';
          } else if (account.data !== 'onboarding') {
            statusError = 'Could not verify your account status. Try again.';
          }
        }
      } else if (userId) {
        nextEligible = localProfileService.get(userId)?.adultSelfAttested === true;
      }
      // A session change may happen while the network request is in flight.
      // Never let an old account's eligibility or errors overwrite the new session.
      if (!isCurrent()) return false;
      setError(statusError);
      setEligible(nextEligible);
      return nextEligible;
    } catch (reason) {
      if (!isCurrent()) return false;
      setError(reason instanceof Error ? reason.message : 'Could not verify your account.');
      setEligible(false);
      return false;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const unsubscribe = authService.subscribe((_event, nextSession) => {
      const nextUserId = nextSession?.user.id ?? null;
      const userChanged = activeUserId.current !== nextUserId;
      if (userChanged) {
        eligibilityGeneration.current += 1;
        onboardingUser.current = null;
        if (activeUserId.current) resetDiagnostics();
        setNotificationOwner(nextUserId);
      }
      activeUserId.current = nextUserId;
      setSession(nextSession);
      if (!nextSession) {
        setError(null);
        setEligible(false);
        setLoading(false);
      } else {
        if (userChanged) {
          setEligible(false);
          setError(null);
          setLoading(true);
        }
        // Keep storage reads outside Supabase's auth callback.
        setTimeout(() => {
          if (!alive) return;
          void refreshEligibility().finally(() => {
            if (alive && activeUserId.current === nextUserId) setLoading(false);
          });
        }, 0);
      }
    });

    if (!unsubscribe) {
      setLoading(false);
      return () => {
        alive = false;
      };
    }
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [refreshEligibility]);

  const signIn = useCallback(async (email: string, password: string) => {
    await authService.signIn(email, password);
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    return authService.signUp(email, password);
  }, []);

  const signOut = useCallback(async () => {
    const signedOutUser = activeUserId.current;
    if (signedOutUser) await endNotifications(signedOutUser, 'logout');
    try {
      await authService.signOut();
    } catch (error) {
      setNotificationOwner(activeUserId.current);
      throw error;
    }
    // Device-only data must not survive a deliberate sign-out.
    if (signedOutUser) localProfileService.remove(signedOutUser);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    await authService.sendPasswordReset(email);
  }, []);

  const resendConfirmation = useCallback(async (email: string) => {
    await authService.resendConfirmation(email);
  }, []);

  const completeOnboarding = useCallback(async (profile: LocalProfile, dateOfBirth: string) => {
    const userId = profile.id;
    if (activeUserId.current !== userId || onboardingUser.current) throw new Error('Your sign-in session is unavailable or setup is already in progress.');
    onboardingUser.current = userId;
    eligibilityGeneration.current += 1;
    try {
      if (!supabase || !authService.configured) throw new Error('VIBIN is not connected to its server.');
      const client = supabase;
      const savedProfile = await finishOnboarding(profile, dateOfBirth, {
        activate: authService.completeOnboarding,
        isCurrentUser: () => activeUserId.current === userId && onboardingUser.current === userId,
        async saveDetails(next) {
          const { error } = await client.rpc('save_profile_and_preferences', {
            p_username: next.username, p_display_name: next.displayName,
            p_bio: next.bio, p_city: next.city, p_occupation: next.occupation ?? '',
            p_languages: next.languages ?? [], p_interests: next.interests,
          });
          if (error) throw new Error('Could not save your profile details. Try again.');
        },
        uploadAvatar: (id, uri) => uploadPrivateAvatar(id, uri, client),
      });
      const saved = localProfileService.save(savedProfile);
      setError(null);
      setEligible(true);
      return saved;
    } finally {
      // Keep validation/save errors on the onboarding form instead of replacing it
      // with the account-status screen, where all entered fields would be lost.
      if (onboardingUser.current === userId) onboardingUser.current = null;
    }
  }, []);

  const updateOwnProfile = useCallback(async (patch: BackendProfilePatch) => {
    if (!authService.configured) return;
    const userId = activeUserId.current;
    if (!userId) throw new Error('Your sign-in session is unavailable. Sign in again.');
    await authService.updateOwnProfile(userId, patch);
  }, []);

  const value = useMemo(
    () => ({
      configured: authService.configured,
      loading,
      session,
      eligible,
      error,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      resendConfirmation,
      refreshEligibility,
      completeOnboarding,
      updateOwnProfile,
    }),
    [
      loading,
      session,
      eligible,
      error,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      resendConfirmation,
      refreshEligibility,
      completeOnboarding,
      updateOwnProfile,
    ],
  );

  return <AuthStateContext.Provider value={value}>{children}</AuthStateContext.Provider>;
}

export function useAuthState() {
  const context = useContext(AuthStateContext);
  if (!context) throw new Error('useAuthState must be used within AuthStateProvider');
  return context;
}

