/** Input length limits. Keep these at or below the database CHECK constraints. */
export const limits = {
  displayName: 80,
  username: 20,
  bio: 300,
  city: 100,
  occupation: 80,
  activityTitle: 100,
  activityDescription: 5000,
  activityArea: 100,
  // Stored as "area, city".
  activityLocation: 202,
  activityVenue: 200,
  activityInstructions: 3000,
  capacityDigits: 3,
  chatMessage: 1000,
  reportDetails: 1000,
} as const;
