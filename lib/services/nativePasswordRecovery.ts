import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { normalizeEmail, validateEmail, validateNewPassword } from '@/lib/authValidation';
import { recoveryCallback } from '@/lib/authCallback';
import { createRecoveryAuth, supabase } from '@/lib/supabase';

const storageKey = 'vibin.password-recovery.pkce';
const origin = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '');
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const invalid = 'This reset link is invalid, expired, or was requested on another device. Request a new email.';
const uncertain = 'Could not confirm the password change. Try signing in or request a new email.';
let busy = false;

type Pending = { email: string; verifier: string; created: number; target: string };
function readPending(raw: string | null): Pending | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if (typeof p.email !== 'string' || validateEmail(p.email) ||
        typeof p.verifier !== 'string' || !/^[a-f0-9]{64}$/.test(p.verifier) ||
        !Number.isFinite(p.created) || p.created > Date.now() ||
        Date.now() - p.created > 3600000 || p.target !== origin) return null;
    return p;
  } catch {
    return null;
  }
}

async function request(path: string, payload: object) {
  if (!supabase || !origin || !key || Platform.OS === 'web') throw Error('Supabase is not configured.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(origin + '/auth/v1/' + path, {
      method: 'POST', body: JSON.stringify(payload), signal: controller.signal,
      headers: { apikey: key, 'Content-Type': 'application/json' },
    });
    const data = await response.json();
    if (!response.ok) {
      // Return only recognized Auth status metadata, never response secrets.
      throw { status: response.status, code: typeof data?.error_code === 'string' ? data.error_code : '' };
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function requestNativePasswordReset(email: string): Promise<void> {
  if (busy) throw Error('Password reset is already in progress.');
  const issue = validateEmail(email);
  if (issue) throw Error(issue);
  if (!supabase || !origin || !key || Platform.OS === 'web') throw Error('Supabase is not configured.');
  busy = true;
  try {
    const bytes = await Crypto.getRandomBytesAsync(32);
    const verifier = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
      encoding: Crypto.CryptoEncoding.BASE64,
    });
    const challenge = digest.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const address = normalizeEmail(email);
    // Persist before sending the email: the OS may terminate the app while
    // the user opens their inbox. A new request invalidates the older verifier.
    await SecureStore.setItemAsync(storageKey, JSON.stringify({ email: address, verifier, created: Date.now(), target: origin }));
    try {
      await request('recover?' + new URLSearchParams({ redirect_to: recoveryCallback }), {
        email: address, code_challenge: challenge, code_challenge_method: 's256', gotrue_meta_security: {},
      });
    } catch (error) {
      await SecureStore.deleteItemAsync(storageKey).catch(() => undefined);
      throw error;
    }
  } finally {
    busy = false;
  }
}

export async function finishNativePasswordReset(code: string | null, password: string, confirm: string): Promise<string | null> {
  const issue = validateNewPassword(password);
  if (issue) return issue;
  if (password !== confirm) return 'Passwords do not match.';
  if (!supabase || Platform.OS === 'web' || busy || !code || !/^[A-Za-z0-9_-]{1,512}$/.test(code)) return invalid;
  busy = true;
  try {
    const pending = readPending(await SecureStore.getItemAsync(storageKey));
    if (!pending) return invalid;
    // A fabricated link cannot update another account: require the original
    // device verifier and check the returned identity before updating.
    const before = await supabase.auth.getSession();
    if (before.error || (before.data.session &&
        normalizeEmail(before.data.session.user.email ?? '') !== pending.email)) return invalid;
    await SecureStore.deleteItemAsync(storageKey);
    let tokens;
    try {
      tokens = await request('token?grant_type=pkce', { auth_code: code, code_verifier: pending.verifier });
    } catch {
      return invalid;
    }
    if (typeof tokens?.access_token !== 'string' || !tokens.access_token ||
        typeof tokens.refresh_token !== 'string' || !tokens.refresh_token) return invalid;
    const auth = createRecoveryAuth();
    try {
      const verified = await auth.setSession({ access_token: tokens.access_token, refresh_token: tokens.refresh_token });
      const user = verified.data.user;
      const current = await supabase.auth.getSession();
      if (verified.error || !verified.data.session || !user?.id ||
          normalizeEmail(user.email ?? '') !== pending.email || current.error ||
          (before.data.session && before.data.session.user.id !== user.id) ||
          (current.data.session && current.data.session.user.id !== user.id)) return invalid;
      const updated = await auth.updateUser({ password });
      if (updated.error?.code === 'same_password') return 'Choose a different password and request a new email.';
      if (updated.error?.code === 'weak_password') return 'Choose a stronger password and request a new email.';
      return updated.error || updated.data.user?.id !== user.id ? uncertain : null;
    } finally {
      await auth.signOut({ scope: 'local' }).catch(() => undefined);
    }
  } catch {
    return uncertain;
  } finally {
    busy = false;
  }
}
