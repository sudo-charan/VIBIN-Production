export type MembershipStatus = 'pending' | 'approved' | 'rejected' | 'left' | 'cancelled';

export type ActivityMembership = {
  id: string;
  activityId: string;
  userId: string;
  username: string;
  displayName: string;
  status: MembershipStatus;
  requestedAt: string;
  decidedAt?: string;
  decidedBy?: 'host' | 'system';
  wasApprovedBeforeCancellation: boolean;
  leftActivity: boolean;
  rejectionReason?: 'activity_started' | 'activity_completed' | 'host_rejected';
};
