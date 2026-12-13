/**
 * Explicit allowlist of the Supabase project to which this build may connect.
 * The declared environment is not a security boundary: Supabase Auth + RLS enforce access.
 * It is a safety guard against accidentally targeting the wrong Supabase project.
 */
export function getSupabaseProjectRef(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port || parsed.pathname !== '/' || parsed.search || parsed.hash) return null;
    const host = parsed.hostname.toLowerCase();
    if (!/^[a-z0-9]{20}\.supabase\.co$/.test(host)) return null;
    return host.split('.')[0];
  } catch {
    return null;
  }
}

export function isApprovedSupabaseTarget(input: {
  url: string | undefined;
  environment: string | undefined;
  approvedProjectRef: string | undefined;
}): boolean {
  const project = getSupabaseProjectRef(input.url);
  const approved = input.approvedProjectRef?.trim().toLowerCase();
  const environment = input.environment?.trim().toLowerCase();
  return Boolean(project && approved && project === approved && (environment === 'development' || environment === 'production'));
}

/** Legacy name retained for existing callers. Production requires an explicit matching ref. */
export const isApprovedDevelopmentTarget = isApprovedSupabaseTarget;
export const isApprovedDevelopmentSupabaseTarget = () =>
  isApprovedSupabaseTarget({
    url: process.env.EXPO_PUBLIC_SUPABASE_URL,
    environment: process.env.EXPO_PUBLIC_VIBIN_BACKEND_ENV,
    approvedProjectRef: process.env.EXPO_PUBLIC_VIBIN_APPROVED_PROJECT_REF,
  });
