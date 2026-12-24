import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { requestNativePasswordReset } from '@/lib/services/nativePasswordRecovery';
import { normalizeEmail } from '@/lib/authValidation';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { isApprovedDevelopmentSupabaseTarget } from '@/lib/supabaseEnvironment';
import { createIdentityService, type IdentityRpcClient, type OnboardingResult } from '@/lib/services/identityService';
import {
  createProfileBackendService,
  type BackendProfile,
  type BackendProfilePatch,
  type ProfileDataClient,
} from '@/lib/services/profileBackendService';

export type AuthService = {
  configured: boolean;
  subscribe: (listener: (event: AuthChangeEvent, session: Session | null) => void) => (() => void) | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendConfirmation: (email: string) => Promise<void>;
  completeOnboarding: (input: {
    dateOfBirth: string;
    username: string;
    displayName: string;
  }) => Promise<OnboardingResult>;
  isEligibleActiveUser: () => Promise<boolean>;
  getOwnProfile: (userId: string) => Promise<BackendProfile | null>;
  updateOwnProfile: (userId: string, patch: BackendProfilePatch) => Promise<BackendProfile>;
};

const identityService = createIdentityService(
  supabase as unknown as IdentityRpcClient | null,
  isApprovedDevelopmentSupabaseTarget,
);
const profileBackendService = createProfileBackendService(
  supabase as unknown as ProfileDataClient | null,
  isApprovedDevelopmentSupabaseTarget,
);

function requireClient() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export const authService: AuthService = {
  configured: isSupabaseConfigured,
  ...identityService,
  ...profileBackendService,

  subscribe(listener) {
    if (!supabase) return null;
    const { data } = supabase.auth.onAuthStateChange(listener);
    return () => data.subscription.unsubscribe();
  },

  async signIn(email, password) {
    const { error } = await requireClient().auth.signInWithPassword({ email: normalizeEmail(email), password });
    if (error) throw error;
  },

  async signUp(email, password) {
    const { data, error } = await requireClient().auth.signUp({ email: normalizeEmail(email), password });
    if (error) throw error;
    return Boolean(data.session);
  },

  async signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },

  async sendPasswordReset(email) {
    if (Platform.OS !== 'web') return requestNativePasswordReset(email);
    const { error } = await requireClient().auth.resetPasswordForEmail(normalizeEmail(email));
    if (error) throw error;
  },

  async resendConfirmation(email) {
    const { error } = await requireClient().auth.resend({ type: 'signup', email: normalizeEmail(email) });
    if (error) throw error;
  },
};

