export type IdentityRpcError = { code?: string; message?: string; };
export type IdentityRpcClient = {
  rpc: (
    name: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<{
    data: unknown;
    error: IdentityRpcError | null;
  }>;
};

export type OnboardingResult = {
  profile_id: string;
  username: string;
  display_name: string;
  account_status: 'active';
};

export function normalizeUsernameInput(value: string) {
  return value
    .replace(/^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g, '')
    .replace(/[A-Z]/g, (character) => character.toLowerCase());
}

function mapIdentityError(error: IdentityRpcError) {
  const message = error.message ?? '';
  if (message.includes('UNDER_18')) return new Error('VIBIN is for people aged 18 and over.');
  if (message.includes('INVALID_DATE_OF_BIRTH')) return new Error('Enter a valid date of birth.');
  if (message.includes('INVALID_USERNAME'))
    return new Error('Username must be 3–20 lowercase letters, numbers, or underscores.');
  if (message.includes('USERNAME_TAKEN') || error.code === '23505')
    return new Error('That username is already taken. Choose another one.');
  if (message.includes('INVALID_DISPLAY_NAME')) return new Error('Enter a valid display name.');
  if (message.includes('AUTHENTICATION_REQUIRED') || error.code === '28000')
    return new Error('Your sign-in session expired. Sign in again.');
  if (message.includes('PROFILE_NOT_FOUND'))
    return new Error('Your account profile is not ready yet. Sign out and sign in again.');
  if (message.includes('ACCOUNT_NOT_ELIGIBLE')) return new Error('Your account is not eligible to continue.');
  return new Error('Could not verify your account. Please try again.');
}

export function createIdentityService(client: IdentityRpcClient | null, isApprovedDevelopmentTarget: () => boolean) {
  const requireClient = () => {
    if (!client) throw new Error('Supabase is not configured.');
    if (!isApprovedDevelopmentTarget()) {
      throw new Error(
        'Backend requests are disabled until the configured Supabase project reference has been verified.',
      );
    }
    return client;
  };

  return {
    async completeOnboarding(input: { dateOfBirth: string; username: string; displayName: string; }) {
      const backend = requireClient();
      const { data, error } = await backend.rpc('complete_onboarding', {
        date_of_birth: input.dateOfBirth,
        username: input.username,
        display_name: input.displayName,
      });
      if (error) throw mapIdentityError(error);
      if (!data || typeof data !== 'object') throw new Error('The server returned an invalid onboarding response.');
      const result = data as Partial<OnboardingResult>;
      if (result.account_status !== 'active' || !result.profile_id || !result.username || !result.display_name) {
        throw new Error('The server returned an incomplete onboarding response.');
      }
      return result as OnboardingResult;
    },

    async isEligibleActiveUser() {
      const backend = requireClient();
      const { data, error } = await backend.rpc('is_eligible_active_user');
      if (error) throw mapIdentityError(error);
      if (typeof data !== 'boolean') throw new Error('The server returned an invalid eligibility response.');
      return data;
    },
  };
}
