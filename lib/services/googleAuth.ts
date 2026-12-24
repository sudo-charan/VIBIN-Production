import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { createRecoveryAuth, supabase } from '@/lib/supabase';
import { validateNewPassword } from '@/lib/authValidation';

import { googleCallback as callback } from '@/lib/authCallback';
const origin = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '');
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const failed = 'Google sign-in could not be completed. Please try again.';
let pending = false;

async function request(path: string, body?: string) {
  // The main client only exists after the project and publishable key checks.
  if (!supabase || !origin || !key) throw Error(failed);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(origin + '/auth/v1/' + path, {
      method: body ? 'POST' : 'GET', body, signal: controller.signal,
      headers: { apikey: key, 'Content-Type': 'application/json' },
    });
    if (!response.ok) throw Error(failed);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function googleAvailable(): Promise<boolean> {
  if (Platform.OS === 'web' || !supabase) return false;
  try {
    return (await request('settings'))?.external?.google === true;
  } catch {
    return false;
  }
}

export function callbackCode(url: string): string | null {
  if (!url.startsWith(callback + '?') || url.includes('#')) return null;
  const params = new URLSearchParams(url.slice(callback.length + 1));
  const codes = params.getAll('code');
  if (params.has('error') || params.has('error_description') || codes.length !== 1) return null;
  return /^[a-zA-Z0-9_-]{1,512}$/.test(codes[0]) ? codes[0] : null;
}

// Use native SHA-256 even when the JS runtime lacks Web Crypto. The verifier
// stays in this invocation and cannot be restored from an incoming deep link.
async function authorize() {
  if (!supabase || !origin || Platform.OS === 'web') throw Error(failed);
  const bytes = await Crypto.getRandomBytesAsync(32);
  const verifier = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  const challenge = digest.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const params = new URLSearchParams({
    provider: 'google', prompt: 'select_account', redirect_to: callback, code_challenge: challenge, code_challenge_method: 's256',
  });
  const response = await WebBrowser.openAuthSessionAsync(origin + '/auth/v1/authorize?' + params, callback);
  if (response.type === 'cancel' || response.type === 'dismiss') return null;
  const code = response.type === 'success' && callbackCode(response.url);
  if (!code) throw Error(failed);
  const result = await request('token?grant_type=pkce', JSON.stringify({ auth_code: code, code_verifier: verifier }));
  if (typeof result?.access_token !== 'string' || !result.access_token ||
      typeof result.refresh_token !== 'string' || !result.refresh_token) throw Error(failed);
  // Discard provider-specific tokens. Only Supabase session fields enter storage.
  return { access_token: result.access_token, refresh_token: result.refresh_token };
}

export async function signInWithGoogle(): Promise<string | null> {
  if (pending || !supabase) return failed;
  pending = true;
  try {
    const tokens = await authorize();
    if (!tokens) return null;
    const current = await supabase.auth.getSession();
    if (current.error || current.data.session) return failed;
    const result = await supabase.auth.setSession(tokens);
    return result.error || !result.data.session ? failed : null;
  } catch {
    return failed;
  } finally {
    pending = false;
  }
}

export async function setGooglePassword(userId: string, password: string, confirm: string) {
  const issue = validateNewPassword(password);
  if (issue) return issue;
  if (password !== confirm) return 'Passwords do not match.';
  if (pending || !supabase) return failed;
  pending = true;
  try {
    const tokens = await authorize();
    if (!tokens) return 'Google verification cancelled.';
    const auth = createRecoveryAuth();
    try {
      const verified = await auth.setSession(tokens);
      const current = await supabase.auth.getSession();
      if (verified.error || verified.data.user?.id !== userId || current.error ||
          current.data.session?.user.id !== userId) return 'Verify with the Google account linked to this profile.';
      const result = await auth.updateUser({ password });
      return result.error || result.data.user?.id !== userId ? 'Could not update your VIBIN password.' : null;
    } finally {
      await auth.signOut({ scope: 'local' }).catch(() => undefined);
    }
  } catch {
    return 'Could not confirm the password change. Check your connection and try again.';
  } finally {
    pending = false;
  }
}

