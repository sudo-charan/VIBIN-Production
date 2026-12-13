import { recoverPassword } from '@/lib/services/passwordRecovery';
import { createRecoveryAuth } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({ createRecoveryAuth: jest.fn() }));

const user = { id: 'member', email: 'member@example.com' };
const password = 'Sample-only-4931';
const code = '001243';
const auth = { verifyOtp: jest.fn(), updateUser: jest.fn(), signOut: jest.fn() };
const recover = () => recoverPassword(' MEMBER@example.com ', code, password, password);

beforeEach(() => {
  jest.resetAllMocks();
  (createRecoveryAuth as jest.Mock).mockReturnValue(auth);
  auth.verifyOtp.mockResolvedValue({ data: { user, session: {} }, error: null });
  auth.updateUser.mockResolvedValue({ data: { user }, error: null });
  auth.signOut.mockResolvedValue({ error: null });
});

test('only verifies recovery codes and closes the temporary session', async () => {
  expect(await recover()).toBeNull();
  expect(auth.verifyOtp).toHaveBeenCalledWith({ email: user.email, token: code, type: 'recovery' });
  expect(auth.updateUser).toHaveBeenCalledWith({ password });
  expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
});

test('bad input does not consume an email code', async () => {
  expect(await recoverPassword(user.email, code, password, 'mismatch')).toMatch(/match/);
  expect(await recoverPassword(user.email, code, 'short', 'short')).toMatch(/at least/);
  expect(await recoverPassword(user.email, 'abc', password, password)).toMatch(/numeric/);
  expect(createRecoveryAuth).not.toHaveBeenCalled();
});

test('expired codes cannot trigger a password update', async () => {
  auth.verifyOtp.mockResolvedValue({ data: { session: null }, error: { status: 403 } });
  expect(await recover()).toMatch(/expired/);
  expect(auth.updateUser).not.toHaveBeenCalled();
});

test('rate limits do not trigger automatic retries', async () => {
  auth.verifyOtp.mockResolvedValue({ data: {}, error: { status: 429 } });
  expect(await recover()).toMatch(/Wait/);
  expect(auth.verifyOtp).toHaveBeenCalledTimes(1);
  expect(auth.updateUser).not.toHaveBeenCalled();
});

test('mismatched accounts are rejected and signed out of the recovery client', async () => {
  auth.verifyOtp.mockResolvedValue({ data: { session: {}, user: { email: 'another@example.com' } } });
  expect(await recover()).toMatch(/invalid/);
  expect(auth.updateUser).not.toHaveBeenCalled();
  expect(auth.signOut).toHaveBeenCalledTimes(1);
});

test('an interrupted update does not leak backend errors or repeat writes', async () => {
  auth.updateUser.mockRejectedValue(new Error('private error details'));
  const result = await recover();
  expect(result).toMatch(/Could not confirm/);
  expect(result).not.toContain('private');
  expect(auth.updateUser).toHaveBeenCalledTimes(1);
  expect(auth.signOut).toHaveBeenCalledTimes(1);
});

test('a failed sign-out request does not misreport an updated password', async () => {
  auth.signOut.mockRejectedValue(new Error('offline'));
  expect(await recover()).toBeNull();
  expect(auth.updateUser).toHaveBeenCalledTimes(1);
});
