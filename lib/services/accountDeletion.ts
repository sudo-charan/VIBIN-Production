import { endNotifications } from './notificationSession';
import { supabase } from '@/lib/supabase';
import { localProfileService } from '@/lib/services/localProfileService';

/** A server-verified password is required; the app never has admin credentials. */
export async function deleteOwnAccount(password: string, userId: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (!password) throw new Error('Enter your account password.');
  const { data, error } = await supabase.functions.invoke('delete-account', {
    body: { password, confirmation: 'DELETE MY ACCOUNT' },
  });
  if (error || data?.requested !== true) throw new Error(data?.error || 'Account deletion request was not confirmed.');
  await endNotifications(userId, 'deleted');
  localProfileService.remove(userId);
  try {
    const result = await supabase.auth.signOut({ scope: 'local' });
    if (result.error) throw result.error;
  } catch {
    throw new Error('Deletion requested. Local sign-out failed. Please sign out before sharing this device.');
  }
}
