import { changePasswordWithCurrent } from '@/lib/services/changePassword';
import { createRecoveryAuth, supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: jest.fn() } },
  createRecoveryAuth: jest.fn(),
}));

const user = { id: 'member', email: 'member@example.com' };
const current = 'Current-test-123';
const password = 'New-test-456';
const active = { data: { session: { user } }, error: null };
const auth = { signInWithPassword: jest.fn(), updateUser: jest.fn(), signOut: jest.fn() };
const getSession = supabase!.auth.getSession as jest.Mock;
const change = () => changePasswordWithCurrent(user.id, ' MEMBER@example.com ', current, password, password);

beforeEach(() => {
  jest.resetAllMocks();
  getSession.mockResolvedValue(active);
  (createRecoveryAuth as jest.Mock).mockReturnValue(auth);
  auth.signInWithPassword.mockResolvedValue({ data: { user, session: {} }, error: null });
  auth.updateUser.mockResolvedValue({ data: { user }, error: null });
  auth.signOut.mockResolvedValue({});
});

test('fresh current-password reauthentication uses a separate client and updates only the matching account', async () => {
  expect(await change()).toBeNull();
  expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: user.email, password: current });
  expect(auth.updateUser).toHaveBeenCalledWith({ password });
  expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(getSession).toHaveBeenCalledTimes(2);
});

test('rejects bad input without attempting password verification', async () => {
  expect(await changePasswordWithCurrent(user.id, user.email, '', password, password)).toMatch(/current/);
  expect(await changePasswordWithCurrent(user.id, user.email, current, 'short', 'short')).toMatch(/at least/);
  expect(await changePasswordWithCurrent(user.id, user.email, current, password, 'other')).toMatch(/match/);
  expect(await changePasswordWithCurrent(user.id, user.email, current, current, current)).toMatch(/different/);
  expect(createRecoveryAuth).not.toHaveBeenCalled();
});

test('fails closed on a wrong password or missing verified session', async () => {
  auth.signInWithPassword.mockResolvedValue({ data: { session: null, user: null }, error: { code: 'invalid_credentials' } });
  expect(await change()).toMatch(/verify/);
  expect(auth.updateUser).not.toHaveBeenCalled();
});

test('fails closed when the temporary session belongs to another user', async () => {
  auth.signInWithPassword.mockResolvedValue({ data: { session: {}, user: { ...user, id: 'other' } }, error: null });
  expect(await change()).toMatch(/verify/);
  expect(auth.updateUser).not.toHaveBeenCalled();
});

test('fails closed on a stale settings view or account switch during verification', async () => {
  getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
  expect(await change()).toBeTruthy();
  expect(auth.signInWithPassword).not.toHaveBeenCalled();
  getSession.mockResolvedValueOnce(active).mockResolvedValueOnce({ data: { session: { user: { ...user, id: 'other' } } } });
  expect(await change()).toBeTruthy();
  expect(auth.updateUser).not.toHaveBeenCalled();
});

test('rate limiting, update failures and cleanup do not leak details or retry writes', async () => {
  auth.signInWithPassword.mockResolvedValueOnce({ data: {}, error: { status: 429 } });
  expect(await change()).toMatch(/Too many/);
  auth.updateUser.mockRejectedValueOnce(new Error('private details'));
  expect(await change()).not.toContain('private details');
  auth.signOut.mockRejectedValueOnce(new Error('offline'));
  expect(await change()).toBeNull();
  expect(auth.updateUser).toHaveBeenCalledTimes(2);
});
