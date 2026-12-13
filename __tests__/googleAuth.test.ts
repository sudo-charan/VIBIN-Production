import { redirectSystemPath } from '@/app/+native-intent';

jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { setSession: jest.fn(), getSession: jest.fn() } },
  createRecoveryAuth: jest.fn(),
}));
jest.mock('expo-crypto', () => ({
  getRandomBytesAsync: async () => new Uint8Array(32).fill(12),
  digestStringAsync: async () => 'a+/b=',
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' }, CryptoEncoding: { BASE64: 'base64' },
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const previousUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const previousKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const originalFetch = global.fetch;
const origin = 'https://example.invalid';
process.env.EXPO_PUBLIC_SUPABASE_URL = origin;
process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-only';
const { callbackCode, googleAvailable, signInWithGoogle, setGooglePassword } =
  jest.requireActual<typeof import('@/lib/services/googleAuth')>('@/lib/services/googleAuth');
const { supabase, createRecoveryAuth } = jest.requireMock('@/lib/supabase');
const { openAuthSessionAsync } = jest.requireMock('expo-web-browser');
const callback = 'vibin://google-callback';
const request = jest.fn();
const password = 'OnlyForTests2026';
const temporary = { setSession: jest.fn(), updateUser: jest.fn(), signOut: jest.fn() };

beforeEach(() => {
  jest.resetAllMocks();
  global.fetch = request;
  request.mockResolvedValue({ ok: true, json: async () => ({
    access_token: 'access', refresh_token: 'refresh', provider_token: 'discard',
  }) });
  openAuthSessionAsync.mockResolvedValue({ type: 'success', url: callback + '?code=abc-123' });
  supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
  supabase.auth.setSession.mockResolvedValue({ data: { session: {} } });
  createRecoveryAuth.mockReturnValue(temporary);
  temporary.signOut.mockResolvedValue({});
});
afterAll(() => {
  global.fetch = originalFetch;
  if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  else process.env.EXPO_PUBLIC_SUPABASE_URL = previousUrl;
  if (previousKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  else process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
});

test('only offers Google when the provider is enabled', async () => {
  for (const enabled of [true, false]) {
    request.mockResolvedValueOnce({ ok: true, json: async () => ({ external: { google: enabled } }) });
    expect(await googleAvailable()).toBe(enabled);
  }
  request.mockResolvedValueOnce({ ok: true, json: async () => ({ external: { github: true } }) });
  expect(await googleAvailable()).toBe(false);
  request.mockRejectedValueOnce(Error('offline'));
  expect(await googleAvailable()).toBe(false);
});

test('the browser receives a challenge and the app stores only Supabase credentials', async () => {
  expect(await signInWithGoogle()).toBeNull();
  const [url, target] = openAuthSessionAsync.mock.calls[0];
  expect(target).toBe(callback);
  expect(url).toContain(origin + '/auth/v1/authorize?');
  const query = new URL(url).searchParams;
  expect(query.get('provider')).toBe('google');
  expect(query.get('redirect_to')).toBe(callback);
  expect(query.get('prompt')).toBe('select_account');
  expect(url).toContain('code_challenge_method=s256');
  expect(url).toContain('code_challenge=a-_b');
  expect(url).not.toContain('0c'.repeat(32));
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ auth_code: 'abc-123', code_verifier: '0c'.repeat(32) });
  expect(supabase.auth.setSession).toHaveBeenCalledWith({ access_token: 'access', refresh_token: 'refresh' });
});

test('the router ignores authentication callbacks and preserves other links', () => {
  expect(redirectSystemPath({ path: callback + '?code=abc', initial: false })).toBeNull();
  expect(callbackCode('vibin://github-callback?code=abc')).toBeNull();
  expect(redirectSystemPath({ path: 'vibin://activity/1', initial: true })).toBe('vibin://activity/1');
});

test.each(['.other?code=a', '?code=a&code=b', '?error=denied&code=a', '?code=a#token', '?code='])(
  'ignores unexpected callback %s', suffix => expect(callbackCode(callback + suffix)).toBeNull(),
);

test('cancelling the browser does not start a session', async () => {
  openAuthSessionAsync.mockResolvedValue({ type: 'cancel' });
  expect(await signInWithGoogle()).toBeNull();
  expect(request).not.toHaveBeenCalled();
  expect(supabase.auth.setSession).not.toHaveBeenCalled();
});

test('an existing account cannot be replaced by a late result', async () => {
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'active' } } } });
  expect(await signInWithGoogle()).toBeTruthy();
  expect(supabase.auth.setSession).not.toHaveBeenCalled();
});

test.each(['active', 'other'])('password setup verifies the same user (%s)', async id => {
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'active' } } } });
  temporary.setSession.mockResolvedValue({ data: { user: { id } } });
  temporary.updateUser.mockResolvedValue({ data: { user: { id } } });
  const error = await setGooglePassword('active', password, password);
  expect(error === null).toBe(id === 'active');
  expect(temporary.updateUser).toHaveBeenCalledTimes(id === 'active' ? 1 : 0);
  expect(temporary.signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(supabase.auth.setSession).not.toHaveBeenCalled();
});
