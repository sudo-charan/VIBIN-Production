> **Historical snapshot (10 December 2026).** This document is retained for traceability, not as current VIBIN setup or verification instructions. See the root README and `docs/REPOSITORY_EXPO_SUPABASE_AUDIT_2026-12-13.md` for current status.

# VIBIN — Features 1–5 and UI/UX pass

Build date: 2026-12-10. Source: `VIBIN-push-avatar-deletion-update.zip`.

## Changes in this archive

1. **Smart discovery**: interest-aware “For you” ranking using the signed-in user's saved interests, available spaces and upcoming start time. Existing category, date, approval, space and location-name filters preserved. Discovery ranking is deterministic and local: no external AI service.
2. **Explore places** (`/explore-map`): new area discovery screen listing *public approximate locality names* for upcoming activities; each area links to an OpenStreetMap search. Exact venues are never shown here. **Limitation:** this is *not* an embedded interactive pin map or real distance/radius search. The database currently lacks approved, approximate latitude/longitude coordinates. Do not fabricate geocoordinates or expose exact locations to work around this.
3. **Profile polish**: visible profile-completion progress and direct edit shortcut; existing hosted/joined stats, bio, interests, verified member-photo access and visibility rules retained.
4. **Chat polish**: per-message reply interaction, reply preview and cancel control, clear reply context attached to message text through existing send RPC, and message-length checks. Existing authorized group chat, Realtime subscription, reconnect polling, pagination, reporting and timestamps retained. **Limitation:** replies are *plain-text quotations*, not first-class reply records. Typing presence, reactions and pinned messages need a compatible schema and RLS design.
5. **Activity reminders**: *opt-in, on-device* local notifications for approved/hosted activities at 24 hours, 2 hours, and 30 minutes before start. Resyncs schedules when authorized activity data changes, removes stale reminders, and can be disabled in Settings > Notifications. Uses existing `expo-notifications` dependency. **Limitation:** on-device scheduling needs a signed native build and OS permission; server-triggered push delivery remains dependent on the separate worker/credentials and must not be represented as verified.

### UI/UX improvements

- Two prominent discovery entry points (interest recommendations and explore places).
- Interest quick-search chips, better notification unread highlighting.
- Activity cards include availability counts and adapt to content height.
- Profile completion indicator, prominent next-step affordance.
- Chat reply previews and accessible reply/cancel controls.
- Approximate-location safety information on the places screen.

## Not changed

The Supabase backend URL, authentication rules, RPC contracts, RLS and private-venue policy remain unchanged. No database migrations or destructive remote operations were needed for this pass. The existing pending-account-deletion and push-delivery limitations still apply.

## Verification performed

- `node scripts/check-syntax.cjs`: **PASS** (89 TypeScript/TSX files, 0 syntax errors).
- `node scripts/check-imports.cjs`: **PASS** (224 local imports, 0 unresolved).
- `npm ci --offline`: **BLOCKED** (`ENOTCACHED` for expo-notifications).
- `tsc --noEmit`: **BLOCKED** (missing `expo/tsconfig.base`, Jest type definitions).
- Jest, ESLint, Android/iOS build, emulator and device validation: **NOT RUN** (dependencies/native tooling unavailable).

**Lockfile caveat:** the existing `package-lock.json` does not contain `expo-notifications` even though `package.json` declares it. On a network-connected development machine run `npm install`, commit the updated lockfile, and run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test -- --ci` and `npx expo-doctor` before producing a native build.

## Privacy and next steps

To implement a full map with distance filters, add user-consented, coarse geocoded area coordinates via a migration, then verify geospatial access control and caching. For reminders that work independently of a device's locally scheduled notifications, finish the authenticated dispatch worker and receipt handling. Account deletion is still not a complete automatic erasure workflow.
