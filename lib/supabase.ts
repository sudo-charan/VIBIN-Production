import 'react-native-url-polyfill/auto';
// Provides localStorage on native for the non-secret local caches (profile, preview state).
import 'expo-sqlite/localStorage/install';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { validClientConfiguration } from '@/lib/supabaseEnvironment';
import { createChunkedSecureStorage } from '@/lib/secureSessionStorage';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

export const isSupabaseConfigured = validClientConfiguration({
  url: supabaseUrl,
  environment: process.env.EXPO_PUBLIC_VIBIN_BACKEND_ENV,
  approvedProjectRef: process.env.EXPO_PUBLIC_VIBIN_APPROVED_PROJECT_REF,
}, supabasePublishableKey);

// Auth tokens live in the platform keystore on native. The web has no keystore, so it uses localStorage.
const authStorage =
  Platform.OS === 'web'
    ? typeof localStorage === 'undefined'
      ? undefined
      : localStorage
    : createChunkedSecureStorage(SecureStore);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabasePublishableKey!, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: false,
      persistSession: true,
      storage: authStorage,
    },
  })
  : null;

// Recovery verification creates a session. Keep it out of the main auth listener
// and device storage so verification alone never signs the user into VIBIN.
export function createRecoveryAuth() {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
  return createClient(supabaseUrl!, supabasePublishableKey!, {
    auth: {
      storageKey: 'vibin-recovery',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }).auth;
}
