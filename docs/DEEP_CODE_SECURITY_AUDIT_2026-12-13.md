# VIBIN: in-depth repository, Expo and Supabase security audit
**Audit date:** 13 December 2026  
**Repository:** `sudo-charan/VIBIN-Production` (public, `main`)  
**Expo:** VIBIN EAS Android Preview  
**Supabase:** linked production project (`ap-south-1`)

This is a conservative cleanup, not a destructive rewrite. No production user data, auth users, database rows, active Edge Functions, policies, migrations or storage objects were deleted or changed.

## Scope actually reviewed

1. GitHub recursive tree: **183 tracked files at the initial snapshot**, not truncated. Inspected Expo Router screens, app-state/auth components, app services, shared constants, security configuration, tests, entrypoint and native assets. Traced imports and direct package usage across these modules.
2. Checked `package.json`, committed npm lockfile, `app.json`, `eas.json`, EAS upload ignore list, Metro, TypeScript and GitHub Actions workflows. Looked for obsolete scripts, dead imports and unnecessary native dependencies.
3. Compared **25 local Supabase migration versions** against the **25 applied production versions**; no missing or extra version identifiers. Queried production RLS, public table grants, privileged function exposure, storage bucket policies, and security advisor.
4. Compared the source for all three deployed Supabase Edge Functions with GitHub. Read deployment JWT verification settings; checked for hardcoded privileged keys.
5. Reviewed how client Auth tokens are stored and how native/Expo environment values are provided. Examined the tracked-file secret scanner and extended its checks.
6. Verified CI checks following the latest code cleanup. [GitHub Actions run #49083531669](https://github.com/sudo-charan/VIBIN-Production/actions/runs/49083531669) passed secret scanning (185 tracked paths), 97 TypeScript syntax checks, 244 local imports, TypeScript, ESLint, all 77 Jest tests, and Expo dependency verification. The Android APK build was in progress at the last check.

## Cleanup and hardening implemented

- `.easignore`: removed redundant patterns referring to old top-level handoff files already moved into `docs/archive`. Preserved exclusions for private env files, test and backend code, binaries and signing material.
- Android workflow: replaced obsolete import-era wording with a meaningful required-files check.
- `scripts/check-no-committed-keys.cjs`: expanded secret-pattern coverage beyond Supabase publishable/secret keys and JWTs to GitHub tokens, AWS access key IDs, OpenAI API keys, Stripe live secrets, Resend API keys, password-bearing PostgreSQL URLs and PEM private keys. The check **never prints matching secret values**.
- `lib/security/trustedMapUrl.ts`: extracted the OpenStreetMap HTTPS host allowlist from `app/explore-map.tsx`, disallowing untrusted origins, embedded credentials and nonstandard ports.
- `__tests__/trustedMapUrl.test.ts`: new tests for safe OSM URLs and adversarial URL examples.
- Android workflow: pinned EAS CLI to a specific tested tool version rather than `eas-cli@latest`, reducing unpredictable CI supply-chain changes.

No package or runtime service was deleted in this pass without proof of non-usage. Native and web peer dependencies (Expo Router, React Native, Reanimated/Worklets, React DOM/Web, Expo Linking/Font) are retained intentionally; direct-import-only deletion would break builds. The `supabase` devDependency is kept for local database migration/testing workflows; `prettier` is used by `npm run format`.

## Security findings grounded in live production

| Area | Verified result | Interpretation |
|---|---|---|
| Public tables | **22/22** have RLS enabled | Baseline, not proof that every policy is correct |
| Anonymous SELECT | **0/22** public tables directly SELECTable by `anon` | Public table reads denied |
| Authenticated SELECT | Limited to four intended self-owned/config tables | Other data delivered through guarded RPCs |
| SECURITY DEFINER functions | **48** in `public`; **0** callable by `anon` | Good anonymous boundary; 38 are callable by authenticated users and need a function-by-function authorization audit |
| Storage | `vibin-avatars` has `public=false`, 1 MB limit, JPEG-only | Private bucket, owner-scoped policies |
| Edge Functions | `delete-account`, `member-avatar`, `dispatch-push` match GitHub source | No detected code drift; first two require JWT, dispatch requires a separate header secret |
| Historical migrations | 25 committed / 25 applied matching version IDs | Do not delete old migrations |
| Supabase advisor | Leaked-password protection disabled | Enable in Auth settings when supported and retest |
| Public repo secrets | Current high-confidence key-pattern scan is checked in CI | Historical commits and third-party mirrors are outside a current-tree scan |

**Important:** Supabase's `sb_publishable_` value is *intentionally public client configuration* and will be visible inside Android APKs, even if Expo Dashboard marks it Sensitive. A service-role key, `sb_secret_` key, SMTP password, push dispatch secret, personal access token and signing keys must **never** be bundled in the client or committed to GitHub. Source no longer embeds the actual live Supabase publishable key. The old publishable value remains in Git history, and must be managed through deliberate rotation/rollout rather than pretending a commit removed it.

## Code structure

- `app/`: Expo Router screens and navigation.
- `components/`: shared UI and auth/activity components.
- `constants/`: categories, schedules, input limits and theming.
- `lib/services/`: Supabase-backed app use cases, push/reminders, chat/social and media.
- `lib/security/`: pure, unit-testable app security policy helpers.
- `types/`: typed domain models.
- `__tests__/`: Jest unit and regression tests.
- `supabase/migrations/`, `supabase/functions/`, `supabase/tests/database/`: deployment history and server-side contracts.
- `scripts/`: CI-safe verification scripts.
- `docs/`: active reviews and archived historical evidence.

The larger screens (activity detail, profile, and activity creation) and `AppState` would benefit from gradual hooks/components extraction in future PRs, but doing that blindly in this security cleanup would create needless regression risk.

## Incomplete checks and production blockers

1. **Two-account authorization tests:** Verify direct RPC and Storage access with a host, approved member, unrelated signed-in user, blocked user and deletion-pending user. Anonymous smoke checks alone cannot demonstrate safe access between authenticated users.
2. **38 privileged authenticated RPCs:** Audit each body and its dependency privileges; do not blanket-revoke and break active flows.
3. **Auth:** Leaked-password protection is currently disabled. Production signup SMTP delivery and password reset still need independent verified tests.
4. **Account deletion:** Request/disable is implemented; complete erasure and retention decisions remain open. Do not delete user records without a reviewed, legally appropriate policy.
5. **Git history:** Historic publishable-key values may persist; current source-only secret scanning cannot redact old commits, forks or APKs. No evidence of an exposed privileged server key was found in current tracked source, but that is not a guarantee for all past commits.
6. **Dependencies:** npm's installed dependency security audit and a fresh native run on a physical device are not equivalent to TypeScript/ESLint/Jest and require additional checks. A compiler success is not a privacy certification.
7. **Build rollout:** Source validation passed; the APK build job for the updated code is still running. Old APKs are not a test of this revision.

**Avoid:** removing applied migrations, exposing table grants to fix permission problems, putting service-role secrets in any `EXPO_PUBLIC_*` variable, or force-pushing a Git history rewrite without an explicit migration/rotation plan.
