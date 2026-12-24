import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { supabase } from '@/lib/supabase';
import * as SecureStore from 'expo-secure-store';
import { isApprovedDevelopmentSupabaseTarget } from '@/lib/supabaseEnvironment';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** Explicit opt-in: never request OS permissions automatically when a session starts. */
export async function enablePushForUser(userId: string): Promise<void> {
  if (Platform.OS === 'web') throw new Error('Push notifications are supported only by Android and iOS builds.');
  if (!supabase || !isApprovedDevelopmentSupabaseTarget()) throw new Error('Supabase is not configured for this project.');
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  if (typeof projectId !== 'string' || !projectId) throw new Error('Configure the EAS project ID before enabling push notifications.');
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('activity-updates', {
    name: 'Activity updates', importance: Notifications.AndroidImportance.DEFAULT,
  });
  const existing = await Notifications.getPermissionsAsync();
  const permission = existing.granted ? existing : await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error('Allow notifications in device settings to enable push messages.');
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  if (!/^Expo(nent)?PushToken\[[^\]]+\]$/.test(token)) throw new Error('Push registration returned an invalid token.');
  const { data: identity, error: identityError } = await supabase.auth.getUser();
  if (identityError || identity.user?.id !== userId) throw new Error('Sign in again before enabling notifications.');
  const { error } = await supabase.rpc('register_device_push_token', { p_token: token, p_platform: Platform.OS });
  if (error) throw new Error('Could not save device notification registration.');
  await SecureStore.setItemAsync(`vibin-push-${userId}`,token).catch(()=>undefined);
}

export async function forgetPushToken(userId: string) {
  if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(`vibin-push-${userId}`);
}

export async function disablePushForUser(userId: string): Promise<void> {
  if (!supabase || !isApprovedDevelopmentSupabaseTarget()) throw new Error('Supabase is not configured for this project.');
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  if (Platform.OS === 'web') return;
  try {
    const token = (await SecureStore.getItemAsync(`vibin-push-${userId}`)) ?? (projectId ? (await Notifications.getExpoPushTokenAsync({projectId})).data : null);
    if (!token) return;
    const {error}=await supabase.from('device_push_tokens').delete().eq('user_id',userId).eq('token',token);
    if(error) throw error;
    await forgetPushToken(userId);
  } catch { throw new Error('Could not disable notifications for this device.'); }
}

