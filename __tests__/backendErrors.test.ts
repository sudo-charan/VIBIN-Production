import { backendErrorMessage } from '@/lib/services/backendErrors';

describe('backendErrorMessage', () => {
  it('maps stable database error codes to friendly text', () => {
    expect(backendErrorMessage({ code: 'P0001', message: 'ACTIVITY_FULL' })).toBe('This activity is full.');
    expect(backendErrorMessage({ code: 'P0001', message: 'RATE_LIMITED' })).toMatch(/too quickly/);
  });
  it('does not leak unknown database messages', () => {
    expect(backendErrorMessage({ code: 'P0001', message: 'secret internal detail' })).toBe(
      'Something went wrong. Please try again.',
    );
    expect(backendErrorMessage({ code: '23505', message: 'duplicate key value violates "activities_pkey"' })).toBe(
      'Something went wrong. Please try again.',
    );
  });
  it('recognises missing functions, expired sessions and network failures', () => {
    expect(backendErrorMessage({ code: 'PGRST202' })).toMatch(/updating/);
    expect(backendErrorMessage({ code: '42501', message: 'permission denied for schema auth' })).toMatch(/server permission/);
    expect(backendErrorMessage({ message: 'JWT expired' })).toMatch(/Sign in again/);
    expect(backendErrorMessage(new TypeError('Network request failed'))).toMatch(/connection/);
  });
  it('copes with non-error values', () => {
    expect(backendErrorMessage(null)).toBe('Something went wrong. Please try again.');
    expect(backendErrorMessage('boom')).toBe('Something went wrong. Please try again.');
  });
});
