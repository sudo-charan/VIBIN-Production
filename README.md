# VIBIN Production

This repository is the **sole GitHub source-of-truth** for the VIBIN mobile application going forward.

> **Repository status (10 December 2026):** Repository initialization is in progress. The mobile application source code has **not yet been imported** here; this README and CI setup do not constitute a working Android build. Do not release or submit an app until the source import, dependency lockfile, tests, and EAS build pass.

## Application

VIBIN is an 18+ activity-based social application built with Expo / React Native, TypeScript, Supabase Auth/Postgres/Storage/Realtime, and Expo Router.

The latest source snapshot is `VIBIN-Expo-GitHub-build-prepared.zip` from the previous ChatGPT handoff. It should be imported **into the repository root**, not into a nested `vibin_src` directory, preserving existing files when the repository has newer changes.

## Build checklist

1. Import and review the mobile app source into the repository root, excluding local `.env` files, service-role credentials and signing keys.
2. Repair and commit `package-lock.json` to match `package.json` (including `expo-notifications`) and verify Expo SDK package compatibility.
3. The APK workflow initializes or links Expo EAS using the GitHub `EXPO_TOKEN` secret if `expo.extra.eas.projectId` is missing, then commits the returned project ID. Never invent the ID.
4. In GitHub, configure the `EXPO_TOKEN` Actions secret. The workflow copies only verified public Supabase configuration from `.env.production.example` into the EAS preview build environment; it does **not** require GitHub Supabase Actions variables. Never store Supabase service-role keys in source or app environments.
5. Run the [Android APK workflow](.github/workflows/android-apk.yml) manually, then inspect the logs and download its `VIBIN-preview-APK` artifact after a verified successful build.
6. Test sign-in, hosting, membership approval, chat, private avatars, reminders and push on real Android devices. Account deletion currently stages a request; complete erasure is not yet implemented.

## Production caveats

- Public Play Store deployment is **not authorized** by APK build setup.
- Expo push delivery requires authenticated device registration, a working dispatch scheduler and Expo-managed credentials; code alone is insufficient.
- The Supabase project previously verified for this app is `vibin-production` in Mumbai. Deploy and security-review changes before production use.
- Keep all future VIBIN branches, pull requests, releases and workflow artifacts **in this repository only**.


## Importing the app into this repository

The full VIBIN application archive has **not yet been uploaded to GitHub**. Use the source ZIP in the ChatGPT handoff, not an unrelated repository.

1. Download the verified `VIBIN-Expo-GitHub-build-prepared.zip` artifact provided in the project conversation.
2. Open [Upload files](https://github.com/sudo-charan/VIBIN-Production/upload/main), choose or create an `imports` directory, and commit the ZIP to **exactly** `imports/VIBIN-Expo-GitHub-build-prepared.zip`. GitHub's browser uploader may not let you create folders directly; if so, first create a harmless `imports/.gitkeep` file.
3. The ZIP upload on `main` automatically triggers [Import VIBIN source archive](https://github.com/sudo-charan/VIBIN-Production/actions/workflows/import-vibin-source.yml). If the push does not trigger it, open the link and select **Run workflow**.
4. The importer checks archive paths/credential exclusions, extracts files to the repository root, regenerates the npm lockfile online, verifies `npm ci`, deletes the uploaded ZIP, and commits the imported project. The workflow will report installation/version errors; those must be fixed before proceeding.
5. Check that `package.json`, `app.json`, `app/(tabs)/index.tsx`, and `package-lock.json` appear at the repository root. Then run the code checks. Do not assume the import succeeded merely because the ZIP uploaded.

## Connecting Expo and producing an APK

- After source import, the APK GitHub workflow uses `EXPO_TOKEN` to run `eas init --force --non-interactive` if needed and commits the real `expo.extra.eas.projectId` and a preview-only Android application ID (`com.sudocharan.vibin`). This requires permission to create projects under the Expo account associated with the token. The Android ID must be reviewed before any store release.
- Configure `EXPO_TOKEN` as a protected repository Actions secret. The source archive's `.env.production.example` provides the required public Supabase configuration for the EAS preview profile. No Supabase service-role key is needed or allowed in this workflow.
- When the import and project link are verified, run [VIBIN Android APK (EAS)](https://github.com/sudo-charan/VIBIN-Production/actions/workflows/android-apk.yml) from `main`.
- A successful action validates the APK container and uploads it to Actions as `VIBIN-preview-APK`. It is not an app store submission.

## Push dispatch

This repository includes [Dispatch VIBIN push notifications](https://github.com/sudo-charan/VIBIN-Production/actions/workflows/dispatch-push.yml). It requires the **same** high-entropy `VIBIN_PUSH_DISPATCH_SECRET` configured securely as both a repository Actions secret and a Supabase Edge Function secret. Until configured, scheduled dispatch fails closed. Push delivery also needs a correctly signed device build and Expo push credentials.

## Security

This repository is currently **public**. Treat all uploaded app code, migrations, documentation and binary assets as public information. Never include production user exports, private credentials, service-role keys or real `.env` files. Before a public launch, finish retention-aware account erasure, privileged RPC review, and device testing.

## Backend source and security checks (verified)

The **mobile application source** is not imported yet, but current production Supabase Edge Function sources are tracked in this repository:

- `supabase/functions/delete-account/index.ts` — password-confirmed deletion *request* only; final account erasure is not implemented.
- `supabase/functions/member-avatar/index.ts` — private member photo access through authorized activity context.
- `supabase/functions/dispatch-push/index.ts` — deployed as live version 2; stops dispatch for inactive accounts, removes invalid Expo device addresses, and retries failed push provider tickets.

The [weekly anonymous security smoke workflow](https://github.com/sudo-charan/VIBIN-Production/actions/workflows/supabase-security-smoke.yml) checks fail-closed behavior without server secrets. **It is committed but has not been demonstrated passing in a GitHub Actions run.**

Supabase API URL and `sb_publishable_...` key are public client configuration and were checked against the connected production project. Never obtain or commit a secret/service-role key for mobile use. Service-role credentials stay in the protected Supabase Edge Function environment.

The source import workflow preserves the three committed Edge Function files rather than overwriting them with older ZIP versions.
