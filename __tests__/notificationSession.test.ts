import { Alert } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { endNotifications, setNotificationOwner, updateNotifications } from '@/lib/services/notificationSession';
import { disablePushForUser, forgetPushToken } from '@/lib/services/pushNotifications';
import { deleteOwnAccount } from '@/lib/services/accountDeletion';
import { supabase } from '@/lib/supabase';

jest.mock('expo-notifications', () => ({
  getAllScheduledNotificationsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
}));
jest.mock('expo-secure-store', () => ({ deleteItemAsync: jest.fn() }));
jest.mock('@/lib/services/pushNotifications', () => ({
  disablePushForUser: jest.fn(), forgetPushToken: jest.fn(),
}));
jest.mock('@/lib/supabase', () => ({
  supabase: { functions: { invoke: jest.fn() }, auth: { signOut: jest.fn() } },
}));

const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
const invoke = supabase!.functions.invoke as jest.Mock;
const signOut = supabase!.auth.signOut as jest.Mock;
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
const reminder = (identifier: string, userId: string, source = 'vibin-reminder-v1') =>
  ({ identifier, content: { data: { userId, source } } });

beforeEach(() => {
  jest.clearAllMocks();
  setNotificationOwner('a');
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValue([
    reminder('one', 'a'), reminder('two', 'a'), reminder('other', 'b'), reminder('different', 'a', 'other'),
  ]);
  signOut.mockResolvedValue({ error: null });
  invoke.mockResolvedValue({ data: { requested: true } });
});

test('logout cancels only the departing account reminders and removes its push registration', async () => {
  await endNotifications('a', 'logout');
  expect(cancel.mock.calls).toEqual([['one'], ['two']]);
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('vibin_activity_reminders_a');
  expect(disablePushForUser).toHaveBeenCalledWith('a');
  expect(alert).not.toHaveBeenCalled();
});

test('cleanup follows pending writes and rejects stale scheduling after account switch', async () => {
  const stale = jest.fn();
  const events: string[] = [];
  const write = updateNotifications('a', async () => {
    await Promise.resolve();
    events.push('scheduled');
  });
  await Promise.resolve();
  cancel.mockImplementationOnce(async () => { events.push('cancelled'); });
  setNotificationOwner('b');
  await write;
  await updateNotifications('a', stale);
  expect(stale).not.toHaveBeenCalled();
  expect(events).toEqual(['scheduled', 'cancelled']);
  await endNotifications('b', 'expired');
});

test('push failure warns without blocking logout or exposing error details', async () => {
  (disablePushForUser as jest.Mock).mockRejectedValueOnce(Error('private'));
  await endNotifications('a', 'logout');
  expect(cancel).toHaveBeenCalledTimes(2);
  expect(alert).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(alert.mock.calls)).not.toContain('private');
});

test('a failed cancellation still attempts remaining reminders and push removal', async () => {
  cancel.mockRejectedValueOnce(Error());
  await endNotifications('a', 'logout');
  expect(cancel).toHaveBeenCalledTimes(2);
  expect(disablePushForUser).toHaveBeenCalled();
  expect(alert).toHaveBeenCalled();
});

test('unconfirmed deletion leaves notifications and session untouched', async () => {
  invoke.mockResolvedValueOnce({ data: { requested: false } });
  await expect(deleteOwnAccount('test', 'a')).rejects.toThrow();
  expect(cancel).not.toHaveBeenCalled();
  expect(signOut).not.toHaveBeenCalled();
  expect(forgetPushToken).not.toHaveBeenCalled();
});

test('confirmed deletion clears local reminders and cached push token before sign-out', async () => {
  await deleteOwnAccount('test', 'a');
  expect(cancel).toHaveBeenCalledTimes(2);
  expect(forgetPushToken).toHaveBeenCalledWith('a');
  expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(signOut.mock.invocationCallOrder[0]);
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
});

test('confirmed deletion reports a failed local sign-out accurately', async () => {
  signOut.mockResolvedValueOnce({ error: Error() });
  await expect(deleteOwnAccount('test', 'a')).rejects.toThrow('Deletion requested. Local sign-out failed');
});
