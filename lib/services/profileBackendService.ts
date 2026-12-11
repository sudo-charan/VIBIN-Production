export type BackendProfile = {
  id: string;
  username: string;
  display_name: string;
  bio: string | null;
  city: string | null;
};

export type BackendProfilePatch = Partial<Pick<BackendProfile, 'username' | 'display_name' | 'bio' | 'city'>>;
export type ProfileDataError = { code?: string; message?: string; };
type SingleResult = { data: BackendProfile | null; error: ProfileDataError | null; };

export type ProfileDataClient = {
  from: (table: 'profiles') => {
    select: (columns: string) => {
      eq: (column: 'id', value: string) => { maybeSingle: () => PromiseLike<SingleResult>; };
    };
    update: (patch: BackendProfilePatch) => {
      eq: (
        column: 'id',
        value: string,
      ) => {
        select: (columns: string) => { maybeSingle: () => PromiseLike<SingleResult>; };
      };
    };
  };
};

const PROFILE_COLUMNS = 'id,username,display_name,bio,city';

function profileError(error: ProfileDataError) {
  if (error.code === '23505' || error.message?.includes('USERNAME_TAKEN')) {
    return new Error('That username is already taken. Choose another one.');
  }
  if (error.code === '22023' || error.message?.includes('INVALID_USERNAME')) {
    return new Error('Username must be 3–20 lowercase letters, numbers, or underscores.');
  }
  if (error.code === '23514') return new Error('One or more profile fields exceed the allowed length.');
  return new Error('Could not save your profile. Please try again.');
}

export function createProfileBackendService(
  client: ProfileDataClient | null,
  isApprovedDevelopmentTarget: () => boolean,
) {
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
    async getOwnProfile(userId: string) {
      const backend = requireClient();
      const { data, error } = await backend.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle();
      if (error) throw profileError(error);
      return data;
    },

    async updateOwnProfile(userId: string, patch: BackendProfilePatch) {
      if (!Object.keys(patch).length) throw new Error('Choose at least one profile field to update.');
      const backend = requireClient();
      const { data, error } = await backend
        .from('profiles')
        .update(patch)
        .eq('id', userId)
        .select(PROFILE_COLUMNS)
        .maybeSingle();
      if (error) throw profileError(error);
      if (!data) throw new Error('Your profile could not be found or is not available for editing.');
      return data;
    },
  };
}
