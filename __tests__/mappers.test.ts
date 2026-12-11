import { toActivities, toActivity, toChats, toMembership, toMessages, toPerson } from '@/lib/services/mappers';

const activity = {
  id: 'a1',
  title: 'Sunday walk',
  description: 'Easy walk',
  category: 'Outdoors',
  location: 'Puttur',
  startsAt: '2026-12-13T04:00:00Z',
  endsAt: '2026-12-13T06:00:00Z',
  maxParticipants: 8,
  participantCount: 2,
  hostId: 'h1',
  hostName: 'Asha',
  status: 'published',
  joinPolicy: 'manual',
  createdAt: '2026-12-01T00:00:00Z',
};

describe('toActivity', () => {
  it('maps a server row and adds display strings', () => {
    const result = toActivity(activity);
    expect(result).toMatchObject({ id: 'a1', status: 'published', joinPolicy: 'manual', participantCount: 2 });
    expect(result?.date).toBeTruthy();
    expect(result?.exactVenue).toBeUndefined();
  });
  it('keeps the exact venue only when the server sent it', () => {
    expect(toActivity({ ...activity, exactVenue: 'Gate 2' })?.exactVenue).toBe('Gate 2');
  });
  it('falls back safely for unknown enum values', () => {
    expect(toActivity({ ...activity, status: 'weird', joinPolicy: 'x' })).toMatchObject({
      status: 'draft',
      joinPolicy: 'automatic',
    });
  });
  it('rejects rows without an id or start time and skips them in lists', () => {
    expect(toActivity({ title: 'x' })).toBeNull();
    expect(toActivity(null)).toBeNull();
    expect(toActivities([activity, { nope: true }, 5])).toHaveLength(1);
    expect(toActivities('not an array')).toEqual([]);
  });
});

describe('toMembership', () => {
  it('maps booleans strictly and drops unknown rejection reasons', () => {
    const result = toMembership({
      id: 'm1',
      activityId: 'a1',
      userId: 'u1',
      username: 'sam',
      displayName: 'Sam',
      status: 'rejected',
      rejectionReason: 'made_up',
      leftActivity: 'yes',
    });
    expect(result).toMatchObject({ status: 'rejected', leftActivity: false, rejectionReason: undefined });
  });
});

describe('chat mappers', () => {
  it('maps chats and messages', () => {
    const chats = toChats([
      {
        activityId: 'a1',
        name: 'Sunday walk',
        category: 'Outdoors',
        status: 'read_only',
        unread: 3,
        lastMessage: 'hi',
      },
    ]);
    expect(chats[0]).toMatchObject({ id: 'a1', activityId: 'a1', status: 'read_only', unread: 3 });
    const messages = toMessages([
      { id: 'x', senderName: 'Sam', mine: true, text: 'hello', createdAt: '2026-12-09T10:00:00Z' },
      { id: 'y', senderName: 'Asha', mine: false, text: 'hey', createdAt: '2026-12-09T10:01:00Z' },
    ]);
    expect(messages.map((m) => m.sender)).toEqual(['me', 'other']);
  });
});

describe('toPerson', () => {
  it('returns null for malformed data', () => {
    expect(toPerson(undefined)).toBeNull();
  });
});
