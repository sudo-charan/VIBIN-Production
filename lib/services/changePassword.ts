import { normalizeEmail, validateEmail, validateNewPassword } from '@/lib/authValidation';
import { createRecoveryAuth, supabase } from '@/lib/supabase';

const failed = 'Could not confirm the password change. Check your connection and try signing in.';
let pending = false;

/** Reauthenticate in a separate memory-only client. Never replace the active app session. */
export async function changePasswordWithCurrent(
  userId: string,
  email: string,
  currentPassword: string,
  password: string,
  confirm: string,
): Promise<string | null> {
  if (!currentPassword) return 'Enter your current VIBIN password.';
  const issue = validateEmail(email) ?? validateNewPassword(password);
  if (issue) return issue;
  if (password !== confirm) return 'Passwords do not match.';
  if (password === currentPassword) return 'Choose a different password.';
  if (!supabase || pending) return failed;

  const address = normalizeEmail(email);
  pending = true;
  try {
    const active = await supabase.auth.getSession();
    if (active.error || active.data.session?.user.id !== userId ||
        normalizeEmail(active.data.session.user.email ?? '') !== address) return failed;

    const auth = createRecoveryAuth();
    try {
      const verified = await auth.signInWithPassword({ email: address, password: currentPassword });
      if (verified.error?.status === 429) return 'Too many attempts. Wait before trying again.';
      if (verified.error || !verified.data.session ||
          verified.data.user?.id !== userId || normalizeEmail(verified.data.user.email ?? '') !== address)
        return 'Could not verify your current VIBIN password.';

      // Sign-out or an account switch while the network request was pending must
      // not allow a stale settings screen to change another account's password.
      const latest = await supabase.auth.getSession();
      if (latest.error || latest.data.session?.user.id !== userId ||
          normalizeEmail(latest.data.session.user.email ?? '') !== address) return failed;
      const updated = await auth.updateUser({ password });
      if (updated.error?.code === 'same_password') return 'Choose a different password.';
      if (updated.error?.code === 'weak_password') return 'Choose a stronger password.';
      return updated.error || updated.data.user?.id !== userId ? failed : null;
    } finally {
      // The other active app session is not replaced or explicitly signed out.
      await auth.signOut({ scope: 'local' }).catch(() => undefined);
    }
  } catch {
    return failed;
  } finally {
    pending = false;
  }
}
