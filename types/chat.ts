export type ConversationStatus = 'open' | 'read_only' | 'closed';

/** A group chat. There is one per activity, so its id is the activity id. */
export type Chat = {
  id: string;
  activityId: string;
  name: string;
  category: string;
  lastMessage: string;
  lastMessageAt?: string;
  unread: number;
  status: ConversationStatus;
  readOnlyUntil?: string;
};

export type Message = {
  id: string;
  sender: 'me' | 'other';
  senderName: string;
  text: string;
  createdAt: string;
  /** True while a message is being sent and has not been confirmed by the server yet. */
  pending?: boolean;
};
