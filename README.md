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
