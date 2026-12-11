# Open items after Supabase integration (2026-12-10)

Verified live: required RPC migrations, profile preferences, recipient-owned membership notification table, publication, function access hardening, client production allowlist configuration.

NOT YET COMPLETE/VERIFIED: app-wide realtime (chat still polls), push provider/worker, complete activity-history pagination, cloud avatars, account deletion, legal retention workflows, dark mode, large component refactoring, authenticated E2E and native device tests.

Supabase Security Advisor warnings: leaked-password protection is off; authenticated-callable SECURITY DEFINER functions need individual authorization audit.

The file `CONNECTION_TEST_RESULTS.md` distinguishes database catalog verification from full runtime testing. Never market this archive as flawless or production-certified.
