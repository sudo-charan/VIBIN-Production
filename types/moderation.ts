export type ReportTargetType = 'user' | 'activity' | 'message';

export type ReportReason =
  | 'inappropriate_behaviour'
  | 'harassment'
  | 'fake_profile'
  | 'spam'
  | 'unsafe_activity'
  | 'misleading_information'
  | 'other';

export type BlockedUser = { id: string; username: string; displayName: string; };

export type ActivityPerson = { id: string; username: string; displayName: string; };
