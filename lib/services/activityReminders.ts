import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { Activity } from '@/types/activity';
import { planActivityReminders } from '@/lib/services/reminderPlanner';

const key = (userId: string) => `vibin_activity_reminders_${userId}`;
const marker = 'vibin-reminder-v1';

export async function remindersEnabled(userId: string) {
  try { return (await SecureStore.getItemAsync(key(userId))) === 'yes'; } catch { return false; }
}

/** Opt-in reminders only, never prompts for permission silently on application launch. */
export async function setActivityRemindersEnabled(userId: string, enabled: boolean) {
  if (Platform.OS === 'web') throw Error('Local activity reminders need an Android or iOS build.');
  if (enabled) {
    const result = await Notifications.requestPermissionsAsync();
    if (!result.granted) throw Error('Notification permission was not granted. You can enable it in your device settings.');
  }
  await SecureStore.setItemAsync(key(userId), enabled ? 'yes' : 'no');
  if (!enabled) await clearActivityReminders(userId);
}

export async function clearActivityReminders(userId: string) {
  if (Platform.OS === 'web') return;
  const results = await Promise.allSettled([
    SecureStore.deleteItemAsync(key(userId)),
    Notifications.getAllScheduledNotificationsAsync().then(async scheduled => {
      const own = scheduled.filter(n => n.content.data?.source === marker && n.content.data.userId === userId);
      const cancellations = await Promise.allSettled(own.map(n => Notifications.cancelScheduledNotificationAsync(n.identifier)));
      if (cancellations.some(r => r.status === 'rejected')) throw Error('Could not cancel all reminders.');
    }),
  ]);
  if (results.some(r => r.status === 'rejected')) throw Error('Could not clear reminders.');
}

/** Called when joined/hosted activities change. Only schedules future, authorized activities. */
export async function syncActivityReminders(userId: string, activities: Activity[], ids: ReadonlySet<string>) {
  if (Platform.OS === 'web' || !(await remindersEnabled(userId))) return;
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;
  const wanted = planActivityReminders(activities, ids, Date.now());
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const ourScheduled = scheduled.filter(n => n.content.data?.source === marker);
  const wantedKeys = new Set(wanted.map(item => item.reminderKey));
  const existingKeys = new Set<string>();
  // Keep identical reminders on refresh; update only changed/cancelled activities.
  for (const notification of ourScheduled) {
    const data = notification.content.data;
    const reminderKey = typeof data?.reminderKey === 'string' ? data.reminderKey : '';
    const sameUser = data?.userId === userId;
    if (!sameUser || !wantedKeys.has(reminderKey) || existingKeys.has(reminderKey)) {
      await Notifications.cancelScheduledNotificationAsync(notification.identifier);
    } else existingKeys.add(reminderKey);
  }
  for (const item of wanted) {
    if (existingKeys.has(item.reminderKey)) continue;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Your VIBIN activity is ${item.label}`,
        body: `${item.title} · ${item.locality}`,
        data: { source: marker, activityId: item.activityId, userId, reminderKey: item.reminderKey },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(item.at) },
    });
  }
}
