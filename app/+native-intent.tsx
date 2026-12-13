// The active WebBrowser session consumes the authorization response. Never put
// the temporary code in Expo Router history or navigate on an unsolicited link.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return /^vibin:\/\/google-callback(?:[/?#]|$)/i.test(path) ? null : path;
}
