import type { Activity, ActivityInput } from '@/types/activity';
import type { Chat, Message } from '@/types/chat';
import type { ActivityMembership } from '@/types/membership';
import type { ActivityPerson, BlockedUser, ReportReason, ReportTargetType } from '@/types/moderation';
import type { LocalProfile } from '@/types/profile';

export type ServiceResult<T> = { ok: true; data: T; } | { ok: false; error: string; };

export type ActivityService = {
  create: (input: ActivityInput, publish: boolean) => Promise<ServiceResult<Activity>>;
  updateDraft: (activityId: string, patch: Partial<ActivityInput>) => Promise<ServiceResult<Activity>>;
  publish: (activityId: string) => Promise<ServiceResult<Activity>>;
  deleteDraft: (activityId: string) => Promise<ServiceResult<void>>;
  cancel: (activityId: string) => Promise<ServiceResult<Activity>>;
  complete: (activityId: string) => Promise<ServiceResult<Activity>>;
  reschedule: (activityId: string, startsAt: string, endsAt: string) => Promise<ServiceResult<Activity>>;
  updateCapacity: (activityId: string, maxParticipants: number) => Promise<ServiceResult<Activity>>;
};

export type MembershipService = {
  requestJoin: (activityId: string) => Promise<ServiceResult<ActivityMembership>>;
  leave: (activityId: string) => Promise<ServiceResult<ActivityMembership>>;
  review: (membershipId: string, approve: boolean) => Promise<ServiceResult<ActivityMembership>>;
  reopen: (membershipId: string) => Promise<ServiceResult<ActivityMembership>>;
  person: (activityId: string, userId: string) => Promise<ServiceResult<ActivityPerson>>;
};

export type ChatService = {
  messages: (activityId: string, before?: { createdAt: string; id: string; }) => Promise<ServiceResult<Message[]>>;
  send: (activityId: string, text: string, messageId?: string) => Promise<ServiceResult<Message>>;
  markRead: (activityId: string) => Promise<ServiceResult<void>>;
};

export type ModerationService = {
  block: (userId: string) => Promise<ServiceResult<void>>;
  unblock: (userId: string) => Promise<ServiceResult<void>>;
  report: (
    targetType: ReportTargetType,
    targetId: string,
    reason: ReportReason,
    details: string,
  ) => Promise<ServiceResult<void>>;
};

export type ProfileService = {
  get: () => LocalProfile | null;
  update: (patch: Partial<Omit<LocalProfile, 'id' | 'adultSelfAttested'>>) => Promise<ServiceResult<LocalProfile>>;
};

/** Everything the app shows that lives on the server, fetched in one go. */
export type Snapshot = {
  activities: Activity[];
  memberships: ActivityMembership[];
  chats: Chat[];
  blockedUsers: BlockedUser[];
};

export type BackendServices = {
  activities: ActivityService;
  memberships: MembershipService;
  chats: ChatService;
  moderation: ModerationService;
  snapshot: () => Promise<ServiceResult<Snapshot>>;
};
