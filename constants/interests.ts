export const interestGroups = [
  { category: 'Sports', items: ['Football', 'Cricket', 'Badminton', 'Basketball'] },
  { category: 'Fitness', items: ['Running', 'Gym', 'Yoga', 'Cycling'] },
  { category: 'Outdoors', items: ['Trekking', 'Hiking', 'Camping'] },
  { category: 'Food', items: ['Coffee', 'Café hopping', 'Food exploration'] },
  { category: 'Entertainment', items: ['Movies', 'Music', 'Gaming'] },
  { category: 'Creative', items: ['Photography', 'Painting', 'Dance'] },
  { category: 'Learning', items: ['Coding', 'Reading', 'Languages'] },
  { category: 'Social', items: ['Board games', 'Meetups', 'Conversations'] },
  { category: 'Travel', items: ['Road trips', 'Exploring cities'] },
] as const;

export const allInterests = interestGroups.flatMap((group) => group.items);
export const commonLanguages = ['English', 'Kannada', 'Hindi', 'Tulu', 'Malayalam', 'Tamil', 'Telugu', 'Other'];
