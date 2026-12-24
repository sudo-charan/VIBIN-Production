import {
  formatAuthError,
  getPasswordStrength,
  normalizeEmail,
  validateEmail,
  validateNewPassword,
} from '@/lib/authValidation';

describe('email', () => {
  it('normalizes case and whitespace', () => expect(normalizeEmail('  Me@Example.COM ')).toBe('me@example.com'));
  it('accepts a valid address', () => expect(validateEmail('me@example.com')).toBeNull());
  it.each(['', 'me', 'me@', 'me@example', 'a b@example.com'])('rejects %p', (value) =>
    expect(validateEmail(value)).not.toBeNull(),
  );
});

describe('validateNewPassword', () => {
  it('requires 8 characters', () => expect(validateNewPassword('abc12')).toMatch(/at least 8/));
  it('requires a letter and a number', () => {
    expect(validateNewPassword('abcdefgh')).toMatch(/letter and one number/);
    expect(validateNewPassword('12345678x'.replace('x', ''))).toMatch(/letter and one number/);
  });
  it('rejects common passwords', () => expect(validateNewPassword('Password123')).toMatch(/too common/));
  it('rejects more than 72 bytes', () => expect(validateNewPassword(`a1${'x'.repeat(71)}`)).toMatch(/too long/));
  it('accepts a good password', () => expect(validateNewPassword('river-stone-42')).toBeNull());
});

describe('getPasswordStrength', () => {
  it('scores weak, okay and strong passwords', () => {
    expect(getPasswordStrength('').level).toBe(0);
    expect(getPasswordStrength('abc').level).toBe(1);
    expect(getPasswordStrength('goodpass1').level).toBe(2);
    expect(getPasswordStrength('Correct-Horse-9-Battery').level).toBe(4);
  });
});

describe('formatAuthError', () => {
  it('maps known errors without leaking raw messages', () => {
    expect(formatAuthError({ code: 'invalid_credentials' })).toBe('Email or password is incorrect.');
    expect(formatAuthError({ message: 'Email not confirmed' })).toMatch(/Confirm your email/);
    expect(formatAuthError({ code: 'over_request_rate_limit' })).toMatch(/Too many/);
    expect(formatAuthError({ code: 'email_address_not_authorized' })).toMatch(/restricted to approved test addresses/);
    expect(formatAuthError({ code: 'email_provider_disabled' })).toMatch(/not available/);
    expect(formatAuthError({ code: 'over_email_send_rate_limit' })).toMatch(/confirmation or reset emails/);
    expect(formatAuthError({ code: 'email_address_invalid' })).toMatch(/valid email address/);
    expect(formatAuthError(new Error('boom: secret detail'))).toBe('Something went wrong. Please try again.');
    expect(formatAuthError(null)).toBe('Something went wrong. Please try again.');
  });
});

