# Credential exposure response — 13 December 2026

## What happened

Real production Supabase configuration values were committed to a **public** VIBIN GitHub repository. Three paths were confirmed to contain a live `sb_publishable_...` key:

1. `.env.production.example`
2. `eas.json`
3. `.github/workflows/supabase-security-smoke.yml`

The Expo project URL and project reference were also committed to some of those paths. These values are public identifiers; the key is a **client-side publishable key**, not a privileged service-role credential. That distinction does not excuse committing live values in template or build configuration files without explaining it.

## Changes completed

- Converted `.env.production.example` to placeholders.
- Removed the entire embedded `preview.env` credentials map from `eas.json` and selected the Expo-managed `preview` environment.
- Replaced the key embedded in the GitHub security-smoke workflow with `secrets.SUPABASE_PUBLISHABLE_KEY`, and the project URL with `vars.SUPABASE_URL`.
- Changed Android CI to require externally configured EAS preview environment variables, without echoing their values.
- Added `npm run check:secrets` and the CI credential scanner to block keys or private key material being committed again.
- Checked key-shaped literals across the repository configuration, app source, and documentation reviewed. No `sb_secret_` or service-role token was identified in the affected configuration files.

## Remaining account-owner actions

1. In the Expo dashboard, open **VIBIN → Environment variables → Preview**. Add the real values under these names:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `EXPO_PUBLIC_VIBIN_BACKEND_ENV` (value: `production` for this linked backend)
   - `EXPO_PUBLIC_VIBIN_APPROVED_PROJECT_REF`
   Use `Sensitive` visibility for the publishable key if you want it obscured in EAS logs. Do not mark client-side EXPO_PUBLIC variables as unbundled server-only secrets; all EXPO_PUBLIC values end up readable within the installed APK.
2. In the GitHub repository **Settings → Secrets and variables → Actions**, add the same publishable key as an Actions **Secret** named `SUPABASE_PUBLISHABLE_KEY` and the Supabase API URL as an Actions **Variable** named `SUPABASE_URL` so the anonymous-access security smoke test continues to run.
3. Consider issuing a **new Supabase publishable key** in the Supabase dashboard, updating both managed environments and all client builds, then revoking the previously committed key. **Caution:** revoking the old key can break previously distributed APKs; schedule rotation and testing accordingly. Check that Auth, Storage and RPC authorization use user sessions and RLS rather than assuming the publishable key is privileged.
4. Consider making the repo private while evaluating exposure. That limits future public access but does not erase earlier copies.
5. **Git history:** the key remains in historical commits. These normal GitHub file updates do not purge Git history. After key rotation, an owner can coordinate a carefully reviewed history rewrite (for example with `git filter-repo`), force-push and synchronize forks/clones. Rotation is the necessary protection; rewriting history alone cannot revoke a leaked key.
6. If a real `service_role`, `sb_secret_`, SMTP, GitHub, Expo access or signing secret is discovered anywhere, treat it as compromised, rotate it immediately in its provider dashboard, and inspect logs for abuse.

## Verification and known consequences

- Current copies of `.env.production.example`, `eas.json`, and security smoke workflow no longer contain the literal Supabase publishable key.
- The account's Supabase privileged secret keys were not fetched or changed during this repair.
- The current branch's Android build **requires EAS Preview environment variables** configured by the owner. Builds may fail until they are set. This is intentional fail-closed behavior and should not be bypassed by recommitting credentials.
- The GitHub security smoke check requires the Actions secret and variable described above. Without them, it fails rather than silently passing untested.
- A publishable key embedded in a mobile APK must be treated as accessible to app users even if it is not in GitHub; use Supabase Auth, RLS and access controls to protect data.

## Source references

- [Expo EAS environment configuration](https://docs.expo.dev/eas/environment-variables/)
- [GitHub Actions secrets](https://docs.github.com/en/actions/security-guides/using-secrets-in-github-actions)
- [Supabase API keys](https://supabase.com/docs/guides/api/api-keys)
