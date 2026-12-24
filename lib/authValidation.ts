export const PASSWORD_MIN_LENGTH = 8;
// Supabase hashes passwords with bcrypt, which ignores everything after 72 bytes.
export const PASSWORD_MAX_BYTES = 72;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  '11111111',
  '00000000',
  'password',
  'password1',
  'password123',
  'qwertyui',
  'qwerty123',
  'iloveyou',
  'abc12345',
  'letmein1',
  'welcome1',
  'admin123',
  'vibin123',
]);

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function validateEmail(value: string): string | null {
  const email = normalizeEmail(value);
  if (!email) return 'Enter your email address.';
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return 'Enter a valid email address.';
  return null;
}

export type PasswordChecks = {
  length: boolean;
  letter: boolean;
  number: boolean;
};

export function getPasswordChecks(password: string): PasswordChecks {
  return {
    length: password.length >= PASSWORD_MIN_LENGTH,
    letter: /\p{L}/u.test(password),
    number: /\d/.test(password),
  };
}

const byteLength = (value: string) => new TextEncoder().encode(value).length;

export function validateNewPassword(password: string): string | null {
  if (!password) return 'Create a password.';
  const checks = getPasswordChecks(password);
  if (!checks.length) return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (!checks.letter || !checks.number) return 'Include at least one letter and one number.';
  if (byteLength(password) > PASSWORD_MAX_BYTES) return 'That password is too long. Use 72 bytes or fewer.';
  if (COMMON_PASSWORDS.has(password.toLowerCase()))
    return 'That password is too common. Choose something harder to guess.';
  return null;
}

export type PasswordStrength = { level: 0 | 1 | 2 | 3 | 4; label: string; };

export function getPasswordStrength(password: string): PasswordStrength {
  if (!password) return { level: 0, label: '' };
  if (validateNewPassword(password)) return { level: 1, label: 'Too weak' };
  const extras =
    Number(password.length >= 12) +
    Number(/\p{Ll}/u.test(password) && /\p{Lu}/u.test(password)) +
    Number(/[^\p{L}\d]/u.test(password));
  const level = (2 + Math.min(extras, 2)) as 2 | 3 | 4;
  return { level, label: level === 2 ? 'Okay' : level === 3 ? 'Good' : 'Strong' };
}

type ErrorLike = { message?: unknown; code?: unknown; status?: unknown; };

/** Turns a Supabase Auth failure into a message a person can act on. */
export function formatAuthError(error: unknown): string {
  const { message, code } = (error && typeof error === 'object' ? error : {}) as ErrorLike;
  const text = typeof message === 'string' ? message.toLowerCase() : '';
  const errorCode = typeof code === 'string' ? code : '';

  if (text.includes('not configured'))
    return 'VIBIN is not connected to its server in this build. Check the app configuration and restart.';
  if (errorCode === 'invalid_credentials' || text.includes('invalid login credentials'))
    return 'Email or password is incorrect.';
  if (errorCode === 'email_not_confirmed' || text.includes('email not confirmed'))
    return 'Confirm your email with the link we sent, then sign in.';
  if (errorCode === 'user_already_exists' || text.includes('already registered'))
    return 'An account already exists for this email. Sign in instead.';
  if (errorCode === 'weak_password' || text.includes('password should'))
    return 'That password is not strong enough. Try a longer one with letters and numbers.';
  if (errorCode === 'signup_disabled') return 'New sign-ups are paused right now. Please try again later.';
  if (errorCode === 'email_address_not_authorized')
    return 'VIBIN’s email service is restricted to approved test addresses. Contact the app administrator.';
  if (errorCode === 'email_provider_disabled')
    return 'Email sign-in is not available right now. Contact the app administrator.';
  if (errorCode === 'over_email_send_rate_limit')
    return 'Too many confirmation or reset emails were requested. Wait before requesting another.';
  if (errorCode === 'email_address_invalid')
    return 'Enter a valid email address.';
  if (errorCode.startsWith('over_') || text.includes('rate limit') || text.includes('too many'))
    return 'Too many attempts. Wait a minute and try again.';
  if (text.includes('fetch') || text.includes('network'))
    return 'Could not reach VIBIN. Check your connection and try again.';
  return 'Something went wrong. Please try again.';
}

