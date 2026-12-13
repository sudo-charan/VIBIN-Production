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

  const refreshEligibility = useCallback(async () => {
    const userId = activeUserId.current;
    try {
      let nextEligible = false;
      let statusError: string | null = null;
      if (userId && authService.configured) {
        nextEligible = await authService.isEligibleActiveUser();
        if (nextEligible) {
          const backendProfile = await authService.getOwnProfile(userId);
          if (!backendProfile) throw new Error('Your active account profile could not be found. Contact support.');
          const cachedProfile = localProfileService.get(userId);
          const preferences = supabase && isApprovedDevelopmentSupabaseTarget() ? await supabase.from('profile_preferences').select('occupation,languages,interests').eq('user_id', userId).maybeSingle() : null;
          if (activeUserId.current !== userId) return false;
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
          const account = await supabase.rpc('get_my_account_status');
          if (!account.error && account.data === 'deletion_pending') {
            statusError = 'Your account deletion request is pending. You cannot access VIBIN while cleanup is under review.';
          } else if (!account.error && account.data === 'suspended') {
            statusError = 'Your account is suspended. Contact support for further information.';
          }
        }
      } else if (userId) {
        nextEligible = localProfileService.get(userId)?.adultSelfAttested === true;
      }
      // A session change may happen while the network request is in flight.
      // Never let an old account's eligibility or errors overwrite the new session.
      if (activeUserId.current !== userId) return false;
      setError(statusError);
      setEligible(nextEligible);
      return nextEligible;
    } catch (reason) {
      if (activeUserId.current !== userId) return false;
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
            if (alive && userChanged && activeUserId.current === nextUserId) setLoading(false);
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
    try {
      let savedProfile = profile;
      if (authService.configured) {
        const result = await authService.completeOnboarding({
          dateOfBirth,
          username: profile.username,
          displayName: profile.displayName,
        });
        const backendProfile = await authService.updateOwnProfile(profile.id, {
          bio: profile.bio,
          city: profile.city,
        });
        savedProfile = {
          ...profile,
          username: result.username,
          displayName: result.display_name,
          bio: backendProfile.bio ?? '',
          city: backendProfile.city ?? '',
        };
      }
      const saved = localProfileService.save(savedProfile);
      activeUserId.current = savedProfile.id;
      setError(null);
      setEligible(true);
      return saved;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not complete onboarding.');
      throw reason;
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
