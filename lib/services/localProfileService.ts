import type { LocalProfile } from '@/types/profile';
import { normalizeUserText } from '@/constants/text';

const profileKey = (userId: string) => `vibin.local-profile.v1:${userId}`;

export const localProfileService = {
  get(userId: string): LocalProfile | null {
    try {
      const raw = globalThis.localStorage?.getItem(profileKey(userId));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as LocalProfile;
      if (parsed.id !== userId || typeof parsed.adultSelfAttested !== 'boolean') return null;
      return parsed;
    } catch {
      return null;
    }
  },

  save(profile: LocalProfile) {
    try {
      const normalized = {
        ...profile,
        displayName: normalizeUserText(profile.displayName),
        bio: normalizeUserText(profile.bio),
        city: normalizeUserText(profile.city),
        occupation: profile.occupation ? normalizeUserText(profile.occupation) : undefined,
        languages: profile.languages?.map(normalizeUserText),
        interests: profile.interests.map(normalizeUserText),
      };
      globalThis.localStorage?.setItem(profileKey(profile.id), JSON.stringify(normalized));
      return true;
    } catch {
      return false;
    }
  },

  remove(userId: string) {
    try {
      globalThis.localStorage?.removeItem(profileKey(userId));
      return true;
    } catch {
      return false;
    }
  },
};
