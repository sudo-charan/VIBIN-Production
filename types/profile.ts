export type LocalProfile = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  city: string;
  occupation?: string;
  languages?: string[];
  interests: string[];
  avatarUri: string | null;
  adultSelfAttested: boolean;
  updatedAt: string;
};
