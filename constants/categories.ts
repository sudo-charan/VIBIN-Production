/** Activity categories shared by Explore filters and the Create flow. */
export const activityCategories = [
  'Sports',
  'Fitness',
  'Outdoors',
  'Food',
  'Entertainment',
  'Creativity',
  'Learning',
  'Social',
  'Travel',
  'Gaming',
  'Photography',
  'Music',
] as const;

export type ActivityCategory = (typeof activityCategories)[number];
