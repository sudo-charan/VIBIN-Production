import 'react-native-url-polyfill/auto';
import Constants from 'expo-constants';

// Preview and production installs must not compete for the same auth links.
export const authScheme = Constants.expoConfig?.scheme === 'vibin-test' ? 'vibin-test' : 'vibin';
export const googleCallback = authScheme + '://google-callback';
export const recoveryCallback = authScheme + '://password-recovery';

let pendingCode: string | null = null;

export function captureRecoveryCallback(path: string): boolean {
  if (!/^vibin(?:-test)?:\/\/password-recovery(?:[/?#]|$)/i.test(path)) return false;
  pendingCode = null;
  if (!path.startsWith(recoveryCallback + '?') || path.includes('#')) return true;
  const params = new URLSearchParams(path.slice(recoveryCallback.length + 1));
  const codes = params.getAll('code');
  // Accept only an authorization code, not implicit-flow tokens or other
  // credentials. Never put the callback URL in router history or logs.
  const keys = Array.from(params.keys());
  if (keys.length === 1 && keys[0] === 'code' && codes.length === 1 &&
      /^[A-Za-z0-9_-]{1,512}$/.test(codes[0])) pendingCode = codes[0];
  return true;
}

export function takeRecoveryCode(): string | null {
  const code = pendingCode;
  pendingCode = null;
  return code;
}
