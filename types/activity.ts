export type ActivityStatus = 'draft' | 'published' | 'cancelled' | 'completed';
export type JoinPolicy = 'automatic' | 'manual';

export type Activity = {
  id: string;
  title: string;
  description: string;
  category: string;
  /** Public coarse area. The exact venue is only present when the viewer is allowed to see it. */
  location: string;
  exactVenue?: string;
  instructions?: string;
  startsAt: string;
  endsAt: string;
  date: string;
  startTime: string;
  endTime: string;
  participantCount: number;
  maxParticipants: number;
  hostId: string;
  hostName: string;
  status: ActivityStatus;
  joinPolicy: JoinPolicy;
  createdAt: string;
};

/** Everything a host provides when creating an activity. */
export type ActivityInput = {
  title: string;
  description: string;
  category: string;
  location: string;
  exactVenue: string;
  instructions?: string;
  startsAt: string;
  endsAt: string;
  maxParticipants: number;
  joinPolicy: JoinPolicy;
};
