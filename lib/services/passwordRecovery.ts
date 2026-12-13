import { normalizeEmail, validateEmail, validateNewPassword } from '@/lib/authValidation';
import { createRecoveryAuth } from '@/lib/supabase';

const invalidCode = 'The code is invalid or expired. Request a new email and use the latest code.';
const unconfirmed = 'Could not confirm the password change. Try signing in or request a new email.';

export async function recoverPassword(email: string, code: string, password: string, confirm: string): Promise<string | null> {
  const issue = validateEmail(email) ?? validateNewPassword(password);
  if (issue) return issue;
  if (password !== confirm) return 'Passwords do not match.';
  if (!/^\d{6,10}$/.test(code.trim())) return 'Enter the numeric code from your reset email.';

  const address = normalizeEmail(email);
  try {
    const auth = createRecoveryAuth();
    const { data, error } = await auth.verifyOtp({ email: address, token: code.trim(), type: 'recovery' });
    if (error?.status === 429) return 'Too many attempts. Wait before requesting another code.';
    if (error || !data.session) return invalidCode;
    try {
      if (!data.user?.email || normalizeEmail(data.user.email) !== address) return invalidCode;
      const updated = await auth.updateUser({ password });
      if (updated.error?.code === 'same_password') return 'Choose a different password and request a new code.';
      if (updated.error?.code === 'weak_password') return 'Choose a stronger password and request a new code.';
      return updated.error || updated.data.user?.id !== data.user.id ? unconfirmed : null;
    } finally {
      // Only end the temporary recovery session. A cleanup failure must not
      // prompt a second password update after the first one succeeded.
      await auth.signOut({ scope: 'local' }).catch(() => undefined);
    }
  } catch {
    return unconfirmed;
  }
}
