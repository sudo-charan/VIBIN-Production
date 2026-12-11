# Supabase live connection verification — 2026-12-10

## Connected project

- `vibin-production` (`neuicyvxcsntpiazbjlr`) returned `ACTIVE_HEALTHY`.
- Project URL returned `https://neuicyvxcsntpiazbjlr.supabase.co`.
- Active modern publishable key returned and used in `.env` / `.env.production.example`.
- Live migrations applied: `snapshot_and_chat_pages`, `private_profile_and_discovery`, `membership_inbox`, `atomic_profile_preferences`, plus owner-executed privileged function permission fix. See the Supabase project migration history for server-issued versions.

## Verified through database introspection

- App snapshot, chat page, discovery page and atomic profile preference RPCs exist.
- `membership_notifications` is included in the `supabase_realtime` publication.
- RLS enabled for all ordinary tables in `public`.
- 34 public SECURITY DEFINER functions are not executable by `anon`, with 0 still exposed to `anon`.
- Required authenticated app RPCs retain execute grants.
- No existing production activity/message data available for end-to-end conversation test.

## Failed or unavailable verification

- `npm ci --offline` failed: missing cached npm package `test-renderer` (`ENOTCACHED`).
- Full `tsc --noEmit` failed before checking source: missing `expo/tsconfig.base` and Jest types because dependencies were unavailable.
- Standalone TypeScript transpilation checked 80 files: zero syntax errors; **not a typecheck**.
- React Native/Expo device boot, authenticated CRUD, Realtime delivery, storage, pushes and account deletion were not tested.

## Remaining live security-advisor warnings

- Leaked-password protection disabled: configure under Supabase Authentication settings.
- 29 authenticated-callable SECURITY DEFINER RPCs: review each function for correct role/row authorization; some are expected by VIBIN's service design.
- Query planner warnings may exist and need workload-based prioritization.

## Deployment warning

This is an integrated development candidate, **not certified production-ready**. Test all workflows against an isolated Supabase project before distributing the app to real users.
