import { formatSchedule } from '@/constants/dateTime';
import type { Activity, ActivityStatus, JoinPolicy } from '@/types/activity';
import type { Chat, ConversationStatus, Message } from '@/types/chat';
import type { ActivityMembership, MembershipStatus } from '@/types/membership';
import type { ActivityPerson, BlockedUser } from '@/types/moderation';

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);
const optionalText = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

const ACTIVITY_STATUSES = ['draft', 'published', 'cancelled', 'completed'] as const satisfies readonly ActivityStatus[];
const JOIN_POLICIES = ['automatic', 'manual'] as const satisfies readonly JoinPolicy[];
const MEMBERSHIP_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'left',
  'cancelled',
] as const satisfies readonly MembershipStatus[];
const CHAT_STATUSES = ['open', 'read_only', 'closed'] as const satisfies readonly ConversationStatus[];

function asArray(value: unknown): Raw[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

export function toActivity(raw: unknown): Activity | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.startsAt !== 'string') return null;
  const start = new Date(raw.startsAt);
  const end = new Date(text(raw.endsAt, raw.startsAt));
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return null;
  const startsAt = start.toISOString();
  const endsAt = end.toISOString();
  return {
    id: raw.id,
    title: text(raw.title),
    description: text(raw.description),
    category: text(raw.category),
    location: text(raw.location),
    exactVenue: optionalText(raw.exactVenue),
    instructions: optionalText(raw.instructions),
    startsAt,
    endsAt,
    ...formatSchedule(startsAt, endsAt),
    participantCount: count(raw.participantCount),
    maxParticipants: count(raw.maxParticipants),
    hostId: text(raw.hostId),
    hostName: text(raw.hostName, 'VIBIN member'),
    status: oneOf(raw.status, ACTIVITY_STATUSES, 'draft'),
    joinPolicy: oneOf(raw.joinPolicy, JOIN_POLICIES, 'automatic'),
    createdAt: text(raw.createdAt, startsAt),
  };
}

export const toActivities = (raw: unknown) =>
  asArray(raw)
    .map(toActivity)
    .filter((item): item is Activity => item !== null);

export function toMembership(raw: unknown): ActivityMembership | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.activityId !== 'string') return null;
  const reason = raw.rejectionReason;
  return {
    id: raw.id,
    activityId: raw.activityId,
    userId: text(raw.userId),
    username: text(raw.username),
    displayName: text(raw.displayName, 'VIBIN member'),
    status: oneOf(raw.status, MEMBERSHIP_STATUSES, 'cancelled'),
    requestedAt: text(raw.requestedAt),
    decidedAt: optionalText(raw.decidedAt),
    decidedBy: raw.decidedBy === 'host' || raw.decidedBy === 'system' ? raw.decidedBy : undefined,
    wasApprovedBeforeCancellation: raw.wasApprovedBeforeCancellation === true,
    leftActivity: raw.leftActivity === true,
    rejectionReason:
      reason === 'activity_started' || reason === 'activity_completed' || reason === 'host_rejected'
        ? reason
        : undefined,
  };
}

export const toMemberships = (raw: unknown) =>
  asArray(raw)
    .map(toMembership)
    .filter((item): item is ActivityMembership => item !== null);

export function toChat(raw: Raw): Chat | null {
  if (typeof raw.activityId !== 'string') return null;
  return {
    id: raw.activityId,
    activityId: raw.activityId,
    name: text(raw.name, 'Activity chat'),
    category: text(raw.category),
    lastMessage: text(raw.lastMessage),
    lastMessageAt: optionalText(raw.lastMessageAt),
    unread: count(raw.unread),
    status: oneOf(raw.status, CHAT_STATUSES, 'closed'),
    readOnlyUntil: optionalText(raw.readOnlyUntil),
  };
}

export const toChats = (raw: unknown) =>
  asArray(raw)
    .map(toChat)
    .filter((item): item is Chat => item !== null);

export function toMessage(raw: unknown): Message | null {
  if (!isRecord(raw) || typeof raw.id !== 'string') return null;
  return {
    id: raw.id,
    sender: raw.mine === true ? 'me' : 'other',
    senderName: text(raw.senderName, 'VIBIN member'),
    text: text(raw.text),
    createdAt: text(raw.createdAt),
  };
}

export const toMessages = (raw: unknown) =>
  (Array.isArray(raw) ? raw : []).map(toMessage).filter((item): item is Message => item !== null);

export function toPerson(raw: unknown): ActivityPerson | null {
  if (!isRecord(raw) || typeof raw.id !== 'string') return null;
  return { id: raw.id, username: text(raw.username), displayName: text(raw.displayName, 'VIBIN member') };
}

export const toBlockedUsers = (raw: unknown): BlockedUser[] =>
  asArray(raw)
    .map(toPerson)
    .filter((item): item is BlockedUser => item !== null);
