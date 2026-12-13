> **Historical snapshot (10 December 2026).** This document is retained for traceability, not as current VIBIN setup or verification instructions. See the root README and `docs/REPOSITORY_EXPO_SUPABASE_AUDIT_2026-12-13.md` for current status.

# VIBIN release-readiness report — 10 December 2026

## Verdict: NOT ready for public deployment

This project has been modified and a connected live Supabase production project has received migrations.
The release has NOT passed a complete dependency install, typecheck, automated test run,
native build, authenticated end-to-end test, device test, or account deletion test.

### Verified production project
- Supabase project `vibin-production`: `neuicyvxcsntpiazbjlr` (Mumbai, ap-south-1).
- All ordinary public tables have row-level security enabled (SQL catalog check).
- No public `SECURITY DEFINER` functions executable by the `anon` role (catalog check).
- Chat message Realtime publication exists; member-only SELECT RLS is in place.
- A read without an authenticated session was denied by the private chat access helper.
- Private `vibin-avatars` bucket exists: JPEG, 1MB limit, owner-only policies.
- Four former Auth RLS initialization-plan warnings cleared; performance warning count returned zero.
- No login-based chat subscription, upload, cross-user RLS or Storage test was performed.

### Source changes in this archive
- Activity-scoped Chat Realtime subscription, 60-second recovery poll, app-foreground refresh.
- Backend-hydrated account profile and preferences, with local cache no longer treated as authoritative.
- Private signed avatar photo upload/read/delete (only the owner can fetch their own image).
- Local profile cache removed on explicit sign-out.
- Misleading no-op deletion confirmation replaced with an honest unavailable notice.
- EAS build-profile file, staging template, static code checks and migration history reconciliation.
- Added local SQL migration files with server-issued migration version names.

### Checks performed
- `npm ci --offline`: FAILED, npm test-renderer dependency unavailable in cache (`ENOTCACHED`).
- `npm ci`: FAILED, environment DNS could not resolve registry.npmjs.org (`EAI_AGAIN`).
- TypeScript parsing: PASSED, 80 TS/TSX files, zero parse diagnostics. This is NOT typechecking.
- JPEG byte decoder: PASSED four source-level assertions. Full image upload was NOT tested.
- ZIP integrity: check against the final archive before delivery.
- `tsc --noEmit`, lint, Jest, Expo web build, EAS native build: NOT EXECUTED because dependencies could not be installed.
- Android emulator, physical Android, iPhone, iOS simulator: NOT AVAILABLE in this runtime.

### Security warnings still unresolved
- Supabase Auth leaked-password protection is disabled. Enable via Dashboard > Authentication settings
  (not supported by the connected Supabase app tools in this session).
- 29 authenticated-callable SECURITY DEFINER functions remain listed by Security Advisor. Many
  intentionally provide authenticated RPC APIs and call app_actor; a complete cross-user
  authorization review and positive/negative authenticated tests remain necessary.

### Mandatory blockers before Google Play / App Store launch
1. Account deletion: document reauthentication, retention, safety-event legal holds, storage/auth
   cleanup, retries, support escalation and a functional in-app/website deletion flow. See
   `docs/backend/OPEN_PRODUCT_DECISIONS.md` (R-01 through R-05, R-04 in particular).
   An unapproved irreversible deletion workflow was NOT deployed.
2. Push notifications: provider, device-token consent and retention, delivery worker, credentials,
   retries, and test devices still need product approval. In-app notifications are available;
   **push delivery is not implemented**.
3. Private avatars are owner-only until other-user visibility is approved. A user's own avatar
   can be uploaded; roster members cannot yet see one another's private avatar photos.
4. Authenticated end-to-end tests (two+ distinct users) must cover registration, onboarding,
   activity creation/approval, chat Realtime, block/report, profile and privacy isolation.
5. Configure a new staging Supabase project; never use live production user records for test flows.
6. Restore npm access, run all CI checks, run Android/iOS cloud builds, test on physical devices.
7. Initialize Expo EAS project and choose ownership-appropriate Android package name and iOS
   bundle identifier; connect Apple/Google developer credentials; set privacy policy, support,
   and account deletion URLs; complete app store declarations.
8. Monitor errors/crashes, test network recovery, recovery drills, and backup retention.

### Next commands on an unrestricted developer workstation
```bash
npm ci
npm run typecheck
npm run lint
npm test -- --ci
npx expo export --platform web
npx eas-cli login
npx eas-cli init
npx eas-cli build:configure
npx eas-cli build --platform android --profile preview
```

Configure `.env` from `.env.development.example` using a **separate staging project** before
QA. For a production release, configure the EAS environment with the same public Expo settings
as `.env.production.example`. Never set or ship `service_role` / secret keys in Expo.

### Migration precautions
The local Supabase migration files now use the live database's server-issued migration
version IDs. Their SQL was reconstructed from the verified preceding patch history, but a
fresh database replay / `supabase db reset` was not tested. Do not run `supabase db push` against
production until migration history is reconciled with `supabase migration list` and the
migrations have been replayed on a clean staging database.

### Product references
- https://docs.expo.dev/build/setup/
- https://support.google.com/googleplay/android-developer/answer/13327111
- https://developer.apple.com/design/human-interface-guidelines/managing-accounts
