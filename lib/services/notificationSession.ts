import { Alert } from 'react-native';
import { clearActivityReminders } from './activityReminders';
import { disablePushForUser, forgetPushToken } from './pushNotifications';

let owner: string | null = null;
let pending = Promise.resolve();

// Finish any in-flight scheduling or registration before removing notifications.
function enqueue(work: () => Promise<void>) {
  const result = pending.then(work);
  pending = result.catch(() => undefined);
  return result;
}

export function updateNotifications(userId: string, work: () => Promise<void>) {
  return enqueue(async () => {
    if (owner === userId) await work();
  });
}

export function setNotificationOwner(userId: string | null) {
  const previous = owner;
  owner = userId;
  if (previous && previous !== userId) void endNotifications(previous, 'expired');
}

export function endNotifications(userId: string, reason: 'logout' | 'deleted' | 'expired') {
  if (owner === userId) owner = null;
  return enqueue(async () => {
    // Inactive accounts lose remote tokens via inactive_profile_push_cleanup.
    // On expiry retain the token for a later authenticated removal.
    const results = await Promise.allSettled([
      clearActivityReminders(userId),
      reason === 'logout' ? disablePushForUser(userId) :
        reason === 'deleted' ? forgetPushToken(userId) : Promise.resolve(),
    ]);
    if (results.some(result => result.status === 'rejected')) {
      Alert.alert('Notification cleanup incomplete',
        'VIBIN notifications may still appear. Turn them off in device settings before sharing this device.');
    }
  });
}
