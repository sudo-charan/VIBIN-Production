import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { Activity } from '@/types/activity';

const key = (userId: string) => `vibin_activity_reminders_${userId}`;
const marker = 'vibin-reminder-v1';
const offsets = [{ minutes: 1440, label: 'tomorrow' }, { minutes: 120, label: 'in two hours' }, { minutes: 30, label: 'in 30 minutes' }] as const;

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
  if (!enabled) await clearActivityReminders();
}

async function clearActivityReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled.filter((n) => n.content.data?.source === marker).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

/** Called when joined/hosted activities change. Only schedules future, authorized activities. */
export async function syncActivityReminders(userId: string, activities: Activity[], ids: ReadonlySet<string>) {
  if (Platform.OS === 'web' || !(await remindersEnabled(userId))) return;
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;
  const now = Date.now();
  const upcoming = activities.filter((a) => ids.has(a.id) && a.status === 'published' && Date.parse(a.startsAt) > now).slice(0, 35);
  // Clear only VIBIN reminder notifications, never the user's other scheduled notifications.
  await clearActivityReminders();
  for (const activity of upcoming) {
    for (const item of offsets) {
      const scheduledAt = Date.parse(activity.startsAt) - item.minutes * 60_000;
      if (scheduledAt <= now + 5000) continue;
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Your VIBIN activity is ${item.label}`,
          body: `${activity.title} · ${activity.location}`,
          data: { source: marker, activityId: activity.id },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(scheduledAt) },
      });
    }
  }
}
