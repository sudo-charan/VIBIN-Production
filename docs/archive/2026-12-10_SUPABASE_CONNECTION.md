> **Historical snapshot (10 December 2026).** This document is retained for traceability, not as current VIBIN setup or verification instructions. See the root README and `docs/REPOSITORY_EXPO_SUPABASE_AUDIT_2026-12-13.md` for current status.

# VIBIN — Supabase connection (verified 2026-12-10)

## Connected project

- Name: `vibin-production`
- Project ref: `neuicyvxcsntpiazbjlr`
- API URL: `https://neuicyvxcsntpiazbjlr.supabase.co`
- Region: `ap-south-1`
- Auth: Supabase Auth, with Expo SecureStore on native
- Key: **publishable only**, configured in `.env.production.example`
- RLS: enforced for app-owned tables
- Database schema: contains the original four migrations plus live remediation migrations.

## Run locally

1. `cp .env.production.example .env` (on Windows PowerShell: `Copy-Item .env.production.example .env`).
2. `npm ci` (requires npm registry connectivity).
3. `npm run typecheck && npm run lint && npm test`.
4. `npx expo start -c`; authenticate with a test account.

**This example connects to the actual production backend.** Create a separate development project for realistic CRUD tests before inviting testers. Never paste a service-role key into this app.

## Database note

The connected production migration history uses Supabase's deployment-time versions rather than matching every timestamp in this archived ZIP; do not blindly reapply already-deployed migrations. Review `supabase migration list` and schema history before linking the CLI.

## Live verification limits

Connector checks verified the project exists, key is active, tables and RPCs exist, and RLS is enabled. They do not replace an authenticated multi-user integration test on Android, iOS and web. Chat Realtime, push notification delivery, cloud avatars, account deletion and dark mode are not established working by these checks.
