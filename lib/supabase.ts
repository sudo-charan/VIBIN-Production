import 'react-native-url-polyfill/auto';
// Provides localStorage on native for the non-secret local caches (profile, preview state).
import 'expo-sqlite/localStorage/install';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createChunkedSecureStorage } from '@/lib/secureSessionStorage';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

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
