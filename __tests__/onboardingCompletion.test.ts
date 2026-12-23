import { finishOnboarding } from '@/lib/services/onboardingCompletion';
import type { LocalProfile } from '@/types/profile';

const profile: LocalProfile = {
  id: 'a',
  username: 'test',
  displayName: 'Test',
  city: 'Nitte',
  bio: '',
  interests: ['Music'],
  avatarUri: 'data:image/jpeg;base64,/9gBA//Z',
  adultSelfAttested: true,
  updatedAt: '2026-12-24',
};
const setup = () => ({
  activate: jest
    .fn()
    .mockResolvedValue({ profile_id: 'a', username: 'test', display_name: 'Test', account_status: 'active' }),
  saveDetails: jest.fn().mockResolvedValue(undefined),
  uploadAvatar: jest.fn().mockResolvedValue('https://example.com/signed'),
  isCurrentUser: jest.fn().mockReturnValue(true),
});

test('onboarding persists selected interests and profile photo after server activation', async () => {
  const deps = setup();
  const result = await finishOnboarding(profile, '2000-01-01', deps);
  expect(deps.saveDetails).toHaveBeenCalledWith(expect.objectContaining({ interests: ['Music'] }));
  expect(deps.uploadAvatar).toHaveBeenCalledWith('a', profile.avatarUri);
  expect(result.avatarUri).toBe('https://example.com/signed');
});

test('wrong identity never writes profile details or uploads a photo', async () => {
  const deps = setup();
  deps.activate.mockResolvedValueOnce({ profile_id: 'b' });
  await expect(finishOnboarding(profile, '2000-01-01', deps)).rejects.toThrow('different profile');
  expect(deps.saveDetails).not.toHaveBeenCalled();
  expect(deps.uploadAvatar).not.toHaveBeenCalled();
});

test('a session switch during activation prevents subsequent writes', async () => {
  const deps = setup();
  deps.isCurrentUser.mockReturnValueOnce(true).mockReturnValue(false);
  await expect(finishOnboarding(profile, '2000-01-01', deps)).rejects.toThrow('session changed');
  expect(deps.saveDetails).not.toHaveBeenCalled();
});

test('a detail write failure leaves the operation retryable and avoids uploading the avatar', async () => {
  const deps = setup();
  deps.saveDetails.mockRejectedValueOnce(new Error('offline'));
  await expect(finishOnboarding(profile, '2000-01-01', deps)).rejects.toThrow('offline');
  expect(deps.uploadAvatar).not.toHaveBeenCalled();
  await expect(finishOnboarding(profile, '2000-01-01', deps)).resolves.toMatchObject({ interests: ['Music'] });
});
