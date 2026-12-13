/** Only allow in-app navigation to HTTPS OpenStreetMap pages.
 * Keep this shared security decision independently testable from React Native.
 */
export function isTrustedOpenStreetMapUrl(candidate: string): boolean {
  try {
    const url = new URL(candidate);
    const host = url.hostname.toLowerCase();
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      (url.port === '' || url.port === '443') &&
      (host === 'openstreetmap.org' || host.endsWith('.openstreetmap.org'))
    );
  } catch {
    return false;
  }
}
