# VIBIN repository, Expo and Supabase cleanup audit

Audit date: 13 December 2026. Scope: the **main** branch of `sudo-charan/VIBIN-Production`, Expo EAS project `0ca29e1f-9b87-4ba3-9705-01a4f8a7f313`, and Supabase production project `neuicyvxcsntpiazbjlr`.

This is a **conservative source/configuration cleanup**, not a production data-deletion exercise. No user records, storage objects, deployed Edge Functions, Supabase tables, policies or cloud migration records were deleted.

## Repository inventory and findings

- GitHub's recursive tree was readable and not truncated: **218 tracked entries before cleanup**. The source includes Expo Router screens, React Native components, helpers, unit tests, three maintained Edge Functions, database migrations, CI workflows, and extensive design/security documentation.
- Main screens and shared app services are actively used. Tests and migration history are not dead code merely because the Android APK does not package them.
- Earlier import-era README instructions incorrectly said the app source was absent, despite a fully imported and built Expo app.
- The one-time ZIP importer and its `imports/.gitkeep` placeholder are obsolete now that the repository is the source of truth.
- Two EAS helper scripts are no longer used by current workflows or package scripts: `scripts/eas-apk-url.cjs` and `scripts/validate-eas-project.cjs`.
- The app and unit-test import audit found no direct use of `expo-symbols`, `@testing-library/react-native`, or `@react-native/jest-preset`; these declarations were removed. Expo Router and React Native peer dependencies (including `expo-linking`, `expo-font`, `react-native-worklets` and web packages) were preserved to avoid breaking platform compatibility.
- The native-build workflow previously regenerated and committed a lockfile, conditionally ran `eas init`, rewrote `app.json` and `eas.json`, and pushed to `main` during builds. Its behavior has been replaced with read-only configuration checks, `npm ci`, standard CI tests and EAS build execution. The workflow now uses the triggering commit and a prelinked Expo EAS project rather than modifying the repository while building.
- `.easignore` now keeps repository-only docs, tests, scripts, migrations, and editor files out of EAS Android source uploads; these files **remain in GitHub**. Git ignores APKs, AABs and coverage output.
- Expo's dependency checker required newer compatible versions: `expo ~58.1.3`, `expo-router ~58.1.0`, `expo-sqlite ~58.0.19`. The package manifest and lockfile were updated accordingly.
- The embedded OpenStreetMap navigation now restricts URLs to HTTPS on the exact `openstreetmap.org` domain or a genuine subdomain, rather than relying on a loose suffix check.

## Supabase comparison

- Project status: `ACTIVE_HEALTHY`; region `ap-south-1`; Postgres 17.
- All **22** ordinary tables in the `public` schema have row-level security enabled. This is a catalog-level check; RLS policy effectiveness still requires multi-user authorization tests.
- All three deployed Edge Functions—`delete-account`, `dispatch-push`, and `member-avatar`—match their corresponding tracked `index.ts` source exactly. Deployment flags were preserved (push dispatch uses a separate secret, not public JWT).
- Production had **25 applied migrations**. Before cleanup, five local migration filenames used different version numbers from Supabase's recorded history, which could cause a later `db push` to replay already-applied work. They were renamed to their **actual production versions** and their SQL content was matched to the recorded applied statements. Repository and Supabase now contain matching sets of **25 migration version IDs**.
- The local Supabase CLI config referred to a missing `seed.sql`. Seed loading has been disabled until a real fixture file is intentionally added.
- Database migration, RLS policy and Edge Function changes were **not deployed** during this cleanup; no live database schema or account records were mutated.

## Risk register: not safe to delete automatically

1. **38 authenticated-executable SECURITY DEFINER functions** are flagged by the Supabase security advisor. Some are intentionally privileged APIs with authorization checks; blindly revoking them would break the app. Review function-by-function with role-based and two-account tests.
2. Supabase Auth **leaked-password protection is disabled**. Review and enable through supported Auth settings when available.
3. Confirmation/reset email delivery still needs verified custom SMTP and redirect settings. No SMTP credentials are stored in the repo.
4. Account deletion currently creates a verified request and disables access, **not final permanent erasure**. Retention and deletion policies must be approved before writing destructive cleanup.
5. The Android `preview` EAS environment points to the **production Supabase project**. Before testing sensitive workflows at scale, create and verify a separate staging backend/environment.
6. App map browsing is approximate area search, not accurate per-activity pins. Saved-item listing depends on the activities loaded in the client snapshot. These are product limitations, not unused code.
7. Polls, host announcements, bookmarks, reactions and reminder lifecycle should be tested on two real accounts and devices, including membership loss, deletion and offline recovery. The new message reaction table cannot reference the protected chat table via a foreign key; orphan lifecycle needs an approved cleanup design.

## Validation record

- An intermediate cleanup run passed TypeScript, ESLint and **64/64 Jest tests**, but stopped because Expo required the three version updates above.
- After updating Expo versions, the next GitHub validation job passed and regenerated/committed the npm lockfile. The workflow was then simplified to **never commit during CI**.
- The final cleaned workflow and app-source revision **passed validation** in [run #49080410783](https://github.com/sudo-charan/VIBIN-Production/actions/runs/49080410783): 95 TypeScript files parsed without syntax errors, 242 imports resolved, TypeScript and ESLint passed, 11/11 Jest suites and **64/64 tests passed**, and Expo dependencies were compatible. The APK build job was still in progress at the last audit check. A previous APK is not proof the cleanup changes have been compiled into a new APK.
- Existing production Supabase migration history and Edge Function sources were verified read-only. No signed-in two-account end-to-end test was performed in this audit.

## Cleaned / removed paths

- `.github/workflows/import-vibin-source.yml` (obsolete one-time source importer)
- `imports/.gitkeep` (placeholder no longer needed)
- `scripts/eas-apk-url.cjs` and `scripts/validate-eas-project.cjs` (unused EAS helper scripts)
- Five incorrectly versioned local migration filenames were **replaced by files named for the same migrations actually applied in production**; the migration SQL was preserved/matched.
- Unused direct dependency declarations listed above were removed; npm's lockfile is committed.
- Non-build files were excluded from EAS uploads rather than deleted from source control.
- Four obsolete root-level 10 December handoff reports were moved into `docs/archive/` with historical warnings, preserving provenance while removing outdated status claims from the repository root.

## Retained intentionally

All app screens/components, tests, modern build helper scripts, public configuration examples, release/security documentation, `supabase/functions/`, and **every applied database migration** remain in the repository. These provide feature behavior, reproducibility, privacy evidence, or developer handoff history.

## Next actions

1. Verify the final Android CI job and download a new preview APK after a confirmed successful EAS build.
2. Device-test sign-in, Explore, maps, bookmarks, polls, chat reactions, group announcements and notification reminders.
3. Configure authenticated test identities for privilege and RLS regression tests before changing any security-definer permissions.
4. Resolve production email and final-erasure policy blockers before a public release.

