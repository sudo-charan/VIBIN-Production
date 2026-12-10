# VIBIN Production

This repository is the **sole GitHub source-of-truth** for the VIBIN mobile application going forward.

> **Repository status (10 December 2026):** Repository initialization is in progress. The mobile application source code has **not yet been imported** here; this README and CI setup do not constitute a working Android build. Do not release or submit an app until the source import, dependency lockfile, tests, and EAS build pass.

## Application

VIBIN is an 18+ activity-based social application built with Expo / React Native, TypeScript, Supabase Auth/Postgres/Storage/Realtime, and Expo Router.

The latest source snapshot is `VIBIN-Expo-GitHub-build-prepared.zip` from the previous ChatGPT handoff. It should be imported **into the repository root**, not into a nested `vibin_src` directory, preserving existing files when the repository has newer changes.

## Build checklist

1. Import and review the mobile app source into the repository root, excluding local `.env` files, service-role credentials and signing keys.
2. Repair and commit `package-lock.json` to match `package.json` (including `expo-notifications`) and verify Expo SDK package compatibility.
3. Configure an Expo EAS project and commit the actual project ID in `app.json` (`expo.extra.eas.projectId`). Never invent the ID.
4. In GitHub, configure the `EXPO_TOKEN` Actions secret. Configure non-secret Actions variables `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Never store Supabase service-role keys in source or app environment variables.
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
3. Open [Import VIBIN source archive](https://github.com/sudo-charan/VIBIN-Production/actions/workflows/import-vibin-source.yml) and select **Run workflow** on `main`.
4. The importer checks archive paths/credential exclusions, extracts files to the repository root, regenerates the npm lockfile online, verifies `npm ci`, deletes the uploaded ZIP, and commits the imported project. The workflow will report installation/version errors; those must be fixed before proceeding.
5. Check that `package.json`, `app.json`, `app/(tabs)/index.tsx`, and `package-lock.json` appear at the repository root. Then run the code checks. Do not assume the import succeeded merely because the ZIP uploaded.

## Connecting Expo and producing an APK

- Link this exact source repository to your Expo EAS project, and run `eas init` once in the app directory to obtain the real `expo.extra.eas.projectId`. Commit the ID into `app.json`. The GitHub/Expo plugins currently cannot create that project for you.
- Configure `EXPO_TOKEN` as a protected repository Actions secret and `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as Actions variables. Avoid committing private keys.
- When the import and project link are verified, run [VIBIN Android APK (EAS)](https://github.com/sudo-charan/VIBIN-Production/actions/workflows/android-apk.yml) from `main`.
- A successful action validates the APK container and uploads it to Actions as `VIBIN-preview-APK`. It is not an app store submission.

## Push dispatch

This repository includes [Dispatch VIBIN push notifications](https://github.com/sudo-charan/VIBIN-Production/actions/workflows/dispatch-push.yml). It requires the **same** high-entropy `VIBIN_PUSH_DISPATCH_SECRET` configured securely as both a repository Actions secret and a Supabase Edge Function secret. Until configured, scheduled dispatch fails closed. Push delivery also needs a correctly signed device build and Expo push credentials.

## Security

This repository is currently **public**. Treat all uploaded app code, migrations, documentation and binary assets as public information. Never include production user exports, private credentials, service-role keys or real `.env` files. Before a public launch, finish retention-aware account erasure, privileged RPC review, and device testing.
