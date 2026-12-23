import type { LocalProfile } from '@/types/profile';
import type { OnboardingResult } from './identityService';

/** The identity RPC is idempotent. Optional details are saved only after activation. */
export async function finishOnboarding(
  profile: LocalProfile,
  dateOfBirth: string,
  dependencies: {
    activate: (input: { dateOfBirth: string; username: string; displayName: string }) => Promise<OnboardingResult>;
    saveDetails: (profile: LocalProfile) => Promise<void>;
    uploadAvatar: (userId: string, dataUri: string) => Promise<string>;
    isCurrentUser: () => boolean;
  },
): Promise<LocalProfile> {
  const assertCurrent = () => {
    if (!dependencies.isCurrentUser()) throw new Error('Your sign-in session changed. Sign in again to finish setup.');
  };
  assertCurrent();
  const identity = await dependencies.activate({
    dateOfBirth,
    username: profile.username,
    displayName: profile.displayName,
  });
  assertCurrent();
  if (identity.profile_id !== profile.id) throw new Error('The server returned a different profile. Sign in again.');
  const result = { ...profile, username: identity.username, displayName: identity.display_name };
  await dependencies.saveDetails(result);
  assertCurrent();
  if (result.avatarUri) {
    result.avatarUri = await dependencies.uploadAvatar(result.id, result.avatarUri);
    assertCurrent();
  }
  return result;
}
