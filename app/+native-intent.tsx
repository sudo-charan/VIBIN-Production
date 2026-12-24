import { captureRecoveryCallback } from '@/lib/authCallback';

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  if (captureRecoveryCallback(path)) return '/password-recovery';
  // The active WebBrowser session consumes Google's callback.
  if (/^vibin(?:-test)?:\/\/google-callback(?:[/?#]|$)/i.test(path)) return null;
  return path;
}
