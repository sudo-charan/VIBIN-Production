import { readRpc } from './readRpc';
import { recordEvent } from '@/lib/diagnostics';
import { backendErrorMessage } from '@/lib/services/backendErrors';
import {
  toActivities,
  toActivity,
  toBlockedUsers,
  toChats,
  toMembership,
  toMemberships,
  toMessage,
  toMessages,
  toPerson,
} from '@/lib/services/mappers';
import type { BackendServices, ServiceResult } from '@/lib/services/contracts';
import { newId } from '@/lib/uuid';

/** The slice of the Supabase client the services need; kept small so tests can pass a fake. */
export type RpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message?: string; code?: string; } | null; }>;
};

const failure = <T>(error: string): ServiceResult<T> => ({ ok: false, error });

export function createBackendServices(
  client: RpcClient,
  onChange: () => Promise<void> = async () => { },
): BackendServices {
  async function call(fn: string, args?: Record<string, unknown>): Promise<ServiceResult<unknown>> {
    try {
      const { data, error } = fn === 'get_app_snapshot' || fn === 'get_chat_messages_page'
        ? await readRpc(client, fn, args)
        : await client.rpc(fn, args);
      return error ? failure(backendErrorMessage(error)) : { ok: true, data };
    } catch (reason) {
      return failure(backendErrorMessage(reason));
    }
  }

  /** Runs a command, maps the response, and refreshes shared state after a successful change. */
  async function command<T>(
    fn: string,
    args: Record<string, unknown>,
    map: (data: unknown) => T | null,
  ): Promise<ServiceResult<T>> {
    const result = await call(fn, args);
    if (!result.ok) return result;
    const mapped = map(result.data);
    if (mapped === null) return failure('Something went wrong. Please try again.');
    // A completed write must not become a reported failure if the follow-up refresh fails.
    // The next focus/reconnect refresh will reconcile stale UI data.
    try {
      await onChange();
    } catch {
      // Intentionally non-fatal: the mutation already committed on the server.
    }
    return { ok: true, data: mapped };
  }

  const nothing = () => undefined;
  const activityArgs = (activityId: string) => ({ p_id: activityId });

  return {
    activities: {
      create: (input, publish) =>
        command(
          'create_activity',
          {
            p_id: newId(),
            p_title: input.title,
            p_description: input.description,
            p_category: input.category,
            p_location: input.location,
            p_exact_venue: input.exactVenue,
            p_instructions: input.instructions ?? null,
            p_starts_at: input.startsAt,
            p_ends_at: input.endsAt,
            p_max_participants: input.maxParticipants,
            p_join_policy: input.joinPolicy,
            p_publish: publish,
          },
          toActivity,
        ),
      updateDraft: (activityId, patch) => command('update_draft', { p_id: activityId, p_patch: patch }, toActivity),
      publish: (activityId) => command('publish_activity', activityArgs(activityId), toActivity),
      deleteDraft: (activityId) => command('delete_draft', activityArgs(activityId), nothing),
      cancel: (activityId) => command('cancel_activity', activityArgs(activityId), toActivity),
      complete: (activityId) => command('complete_activity', activityArgs(activityId), toActivity),
      reschedule: (activityId, startsAt, endsAt) =>
        command('reschedule_activity', { p_id: activityId, p_starts_at: startsAt, p_ends_at: endsAt }, toActivity),
      updateCapacity: (activityId, maxParticipants) =>
        command('set_activity_capacity', { p_id: activityId, p_max_participants: maxParticipants }, toActivity),
    },

    memberships: {
      requestJoin: (activityId) => command('request_join', { p_activity_id: activityId }, toMembership),
      leave: (activityId) => command('leave_activity', { p_activity_id: activityId }, toMembership),
      review: (membershipId, approve) =>
        command('review_request', { p_member_id: membershipId, p_approve: approve }, toMembership),
      reopen: (membershipId) => command('reopen_request', { p_member_id: membershipId }, toMembership),
      async person(activityId, userId) {
        const result = await call('get_activity_person', { p_activity_id: activityId, p_user_id: userId });
        if (!result.ok) return result;
        const person = toPerson(result.data);
        return person ? { ok: true, data: person } : failure('That person is no longer available.');
      },
    },

    chats: {
      async messages(activityId, before) {
        const result = await call('get_chat_messages_page', { p_activity_id: activityId, p_before_at: before?.createdAt ?? null, p_before_id: before?.id ?? null });
        if (!result.ok) return result;
        const messages = toMessages(result.data);
        if (!Array.isArray(result.data) || messages.length !== result.data.length) {
          recordEvent('invalidResponses');
          return failure('Could not load messages. Please retry.');
        }
        return { ok: true, data: messages };
      },
      async send(activityId, body, messageId = newId()) {
        const result = await call('send_message', { p_id: messageId, p_activity_id: activityId, p_body: body });
        if (!result.ok) return result;
        const message = toMessage(result.data);
        return message ? { ok: true, data: message } : failure('Something went wrong. Please try again.');
      },
      async markRead(activityId) {
        const result = await call('mark_chat_read', { p_activity_id: activityId });
        return result.ok ? { ok: true, data: undefined } : result;
      },
    },

    moderation: {
      block: async (userId) => {
        const result = await command('block_user', { p_user_id: userId }, () => true);
        return result.ok ? { ok: true, data: undefined } : result;
      },
      unblock: async (userId) => {
        const result = await command('unblock_user', { p_user_id: userId }, () => true);
        return result.ok ? { ok: true, data: undefined } : result;
      },
      async report(targetType, targetId, reason, details) {
        const result = await call('submit_report', {
          p_target_type: targetType,
          p_target_id: targetId,
          p_reason: reason,
          p_details: details,
        });
        return result.ok ? { ok: true, data: undefined } : result;
      },
    },

    async snapshot() {
      const result = await call('get_app_snapshot');
      if (!result.ok) return result;
      const data = result.data as Record<string, unknown> | null;
      const snapshot = {
        activities: toActivities(data?.activities),
        memberships: toMemberships(data?.memberships),
        chats: toChats(data?.chats),
        blockedUsers: toBlockedUsers(data?.blockedUsers),
      };
      for (const [name, rows] of Object.entries(snapshot)) {
        const raw = data?.[name];
        if (!Array.isArray(raw) || raw.length !== rows.length) {
          recordEvent('invalidResponses');
          return failure('Invalid server response.');
        }
      }
      return { ok: true, data: snapshot };
    },
  };
}
