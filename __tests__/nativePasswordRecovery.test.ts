jest.mock('expo-constants', () => ({ expoConfig: { scheme: 'vibin' } }));
jest.mock('expo-crypto', () => ({
  getRandomBytesAsync: async () => new Uint8Array(32).fill(12),
  digestStringAsync: async () => 'a+/b=',
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' }, CryptoEncoding: { BASE64: 'base64' },
}));
jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(), getItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: jest.fn(), setSession: jest.fn() } },
  createRecoveryAuth: jest.fn(),
}));

const oldUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const oldKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const originalFetch = global.fetch;
const origin = 'https://example.invalid';
process.env.EXPO_PUBLIC_SUPABASE_URL = origin;
process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'fixture-only';
const { requestNativePasswordReset, finishNativePasswordReset } = jest.requireActual<typeof import('@/lib/services/nativePasswordRecovery')>('@/lib/services/nativePasswordRecovery');
const { redirectSystemPath } = jest.requireActual<typeof import('@/app/+native-intent')>('@/app/+native-intent');
const { takeRecoveryCode } = jest.requireActual<typeof import('@/lib/authCallback')>('@/lib/authCallback');
const { supabase, createRecoveryAuth } = jest.requireMock('@/lib/supabase');
const storage = jest.requireMock('expo-secure-store');
const request = jest.fn();
const temporary = { setSession: jest.fn(), updateUser: jest.fn(), signOut: jest.fn() };
const user = { id: 'fixture', email: 'member@example.com' };
const password = 'Test-only-Password42';
let stored: string | null;
const reset = () => finishNativePasswordReset('abc-123', password, password);

beforeEach(() => {
  jest.resetAllMocks();
  global.fetch = request;
  stored = JSON.stringify({ email: user.email, verifier: '0c'.repeat(32), created: Date.now(), target: origin });
  storage.getItemAsync.mockImplementation(async () => stored);
  storage.setItemAsync.mockImplementation(async (_key: string, value: string) => { stored = value; });
  storage.deleteItemAsync.mockImplementation(async () => { stored = null; });
  supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
  createRecoveryAuth.mockReturnValue(temporary);
  temporary.setSession.mockResolvedValue({ data: { user, session: {} }, error: null });
  temporary.updateUser.mockResolvedValue({ data: { user }, error: null });
  temporary.signOut.mockResolvedValue({});
  request.mockResolvedValue({ ok: true, json: async () => ({ access_token: 'fixture-access', refresh_token: 'fixture-refresh' }) });
});
afterAll(() => {
  global.fetch = originalFetch;
  if (oldUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  else process.env.EXPO_PUBLIC_SUPABASE_URL = oldUrl;
  if (oldKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  else process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = oldKey;
});

test('requests a device-bound default email link without sending the verifier', async () => {
  await requestNativePasswordReset(' MEMBER@EXAMPLE.COM ');
  const [url, options] = request.mock.calls[0];
  expect(new URL(url).searchParams.get('redirect_to')).toBe('vibin://password-recovery');
  expect(JSON.parse(options.body)).toEqual({
    email: user.email, code_challenge: 'a-_b', code_challenge_method: 's256', gotrue_meta_security: {},
  });
  expect(JSON.parse(stored!).verifier).toBe('0c'.repeat(32));
  expect(options.body).not.toContain('0c'.repeat(32));
});

test('email failures clear pending credentials and retain the provider error code', async () => {
  request.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error_code: 'email_address_not_authorized' }) });
  await expect(requestNativePasswordReset(user.email)).rejects.toMatchObject({ code: 'email_address_not_authorized' });
  expect(stored).toBeNull();
});

test.each(['?code=abc&code=other', '?code=abc#token', '?access_token=secret', '?code=abc&refresh_token=secret', '?error=expired'])(
  'router redacts an invalid callback %s', suffix => {
    expect(redirectSystemPath({ path: 'vibin://password-recovery' + suffix, initial: true })).toBe('/password-recovery');
    expect(takeRecoveryCode()).toBeNull();
  },
);
test('router never contains the authorization code and consumes it once', () => {
  expect(redirectSystemPath({path: 'vibin://password-recovery?code=abc-123', initial: true})).toBe('/password-recovery');
  expect(takeRecoveryCode()).toBe('abc-123');
  expect(takeRecoveryCode()).toBeNull();
  expect(redirectSystemPath({path: 'vibin-test://password-recovery?code=abc-123', initial: true})).toBe('/password-recovery');
  expect(takeRecoveryCode()).toBeNull();
});

test('validates new password before consuming the verifier', async () => {
  expect(await finishNativePasswordReset('abc-123', 'short', 'short')).toMatch(/at least/);
  expect(storage.deleteItemAsync).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});

test('exchanges the code once and only updates the temporary session', async () => {
  expect(await reset()).toBeNull();
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ auth_code: 'abc-123', code_verifier: '0c'.repeat(32) });
  expect(temporary.updateUser).toHaveBeenCalledWith({ password });
  expect(temporary.signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(supabase.auth.setSession).not.toHaveBeenCalled();
  expect(await reset()).toMatch(/invalid/);
  expect(request).toHaveBeenCalledTimes(1);
});

test.each(['missing', 'expired', 'wrong project', 'wrong account'])('does not exchange a %s verifier', async kind => {
  if (kind === 'missing') stored = null;
  if (kind === 'expired') stored = JSON.stringify({...JSON.parse(stored!), created: Date.now() - 3600001});
  if (kind === 'wrong project') stored = JSON.stringify({...JSON.parse(stored!), target: 'https://wrong.invalid'});
  if (kind === 'wrong account') supabase.auth.getSession.mockResolvedValue({data: {session: {user: {id: 'other', email: 'other@example.com'}}}});
  expect(await reset()).toMatch(/invalid/);
  expect(request).not.toHaveBeenCalled();
});

test('a mismatched recovery identity is signed out without updating any password', async () => {
  temporary.setSession.mockResolvedValue({data: {session: {}, user: {id: 'other', email: 'other@example.com'}}});
  expect(await reset()).toMatch(/invalid/);
  expect(temporary.updateUser).not.toHaveBeenCalled();
  expect(temporary.signOut).toHaveBeenCalledTimes(1);
});

test('a concurrent account switch cannot authorize a password change', async () => {
  supabase.auth.getSession.mockResolvedValueOnce({data: {session: null}});
  supabase.auth.getSession.mockResolvedValueOnce({data: {session: {user: {id: 'other'}}}});
  expect(await reset()).toMatch(/invalid/);
  expect(temporary.updateUser).not.toHaveBeenCalled();
});
