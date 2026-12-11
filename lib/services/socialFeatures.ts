import { supabase } from '@/lib/supabase';
import { isApprovedDevelopmentSupabaseTarget } from '@/lib/supabaseEnvironment';

export type ActivityPoll = {
  id: string;
  question: string;
  options: string[];
  counts: number[];
  myChoice: number | null;
};
export type ActivityAnnouncement = { id: string; body: string; createdAt: string };
export type MessageReaction = { messageId: string; emoji: string; count: number; mine: boolean };
export type ActivitySocial = { polls: ActivityPoll[]; announcements: ActivityAnnouncement[] };

function client() {
  if (!supabase || !isApprovedDevelopmentSupabaseTarget()) throw new Error('VIBIN is not connected to its verified server.');
  return supabase;
}
async function call(fn: string, args: Record<string, unknown> = {}) {
  const { data, error } = await client().rpc(fn, args);
  if (error) {
    // Do not surface sensitive Postgres internals to the mobile UI.
    if (error.message?.includes('NOT_ELIGIBLE')) throw new Error('Only the host and approved participants can use this feature.');
    if (error.message?.includes('INVALID_REQUEST')) throw new Error('Check your input and try again.');
    throw new Error('Could not update the activity. Check your connection and try again.');
  }
  return data as unknown;
}
export async function loadSavedIds(): Promise<string[]> {
  const ids = await call('list_saved_activity_ids');
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
}
export async function setSavedActivity(id: string, saved: boolean) {
  await call('set_saved_activity', { aid: id, save_it: saved });
}
export async function getActivitySocial(id: string): Promise<ActivitySocial> {
  const result = await call('list_activity_social', { aid: id }) as Partial<ActivitySocial> | null;
  return {
    polls: Array.isArray(result?.polls) ? result.polls : [],
    announcements: Array.isArray(result?.announcements) ? result.announcements : [],
  };
}
export async function createPoll(activityId: string, question: string, choices: string[]) {
  await call('create_activity_poll', { aid: activityId, question, choices });
}
export async function votePoll(id: string, choice: number) {
  await call('vote_activity_poll', { poll: id, choice_index: choice });
}
export async function publishAnnouncement(activityId: string, message: string) {
  await call('post_activity_announcement', { aid: activityId, message });
}
export async function getReactions(activityId: string): Promise<MessageReaction[]> {
  const result = await call('list_message_reactions', { aid: activityId });
  return Array.isArray(result) ? result as MessageReaction[] : [];
}
export async function reactToMessage(messageId: string, emoji: string | null) {
  await call('set_message_reaction', { mid: messageId, reaction: emoji });
}
