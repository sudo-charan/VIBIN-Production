# VIBIN signup, login, data-loading and privacy hardening — 11 December 2026

This document tracks verified production facts separately from source-code changes and unresolved release tasks. All code changes are confined to `sudo-charan/VIBIN-Production`.

## Verified live service health

Supabase project: `neuicyvxcsntpiazbjlr`.

- Live Android `okhttp/4.9.2` requests on 11 December 2026 (13:39–13:41 UTC) returned HTTP 200 for `/auth/v1/token`, `is_eligible_active_user`, `get_app_snapshot`, `get_chat_messages_page`, `mark_chat_read` and `get_activity_person`. These logs confirm that the prior activity-data HTTP 403 bug was repaired for those requests, not that every device is guaranteed to work.
- Three Expo Android preview builds finished; latest verified earlier today was `59e97dae-194f-4711-95e1-70dc4f29f872`.
- RLS is enabled on all 17 ordinary tables in the public schema.
- `get_app_snapshot` and `submit_verified_account_deletion` are not executable by `anon`; the privileged deletion submission is not callable by the normal `authenticated` role. Backend identity and RLS must remain authoritative.
- No account deletion requests were pending at the time of the read-only audit.
- Supabase's security advisor still flags 30 authenticated-executable SECURITY DEFINER functions for deliberate review and leaked-password protection being disabled.

## Source-code improvements committed after previous APK

- `components/AppState.tsx`: error recovery for optional profile hydration, initial feed refresh and pagination, preserving previously loaded data on refresh failures and ensuring the loading state eventually clears.
- `components/AuthState.tsx`: stale asynchronous eligibility results cannot overwrite state after sign-out or switching accounts.
- `components/LoadStatus.tsx`: visibly busy Retry action and duplicate-tap prevention.
- `app/(tabs)/index.tsx`: native pull-to-refresh for the Explore feed.
- `__tests__/backendServices.test.ts`: error mapping regression for HTTP 403/database permission failures.

**Validation verified:** GitHub Actions [run #48837178907](https://github.com/sudo-charan/VIBIN-Production/actions/runs/48837178907) passed npm installation, 89 TypeScript syntax checks, 224 local imports, TypeScript typecheck, ESLint, all 59 Jest tests, and Expo dependency compatibility. The Android APK job was still running at the time of this review. Previously finished APKs do not automatically contain the latest source changes.

## Signup confirmation email: still blocked by external SMTP setup

Supabase accepted observed signup/resend requests earlier in this incident, but did not verify that messages reached recipients. Supabase's built-in SMTP is limited to authorized organization-member addresses and unsuitable for public signups.

To release public signup:
1. Select a transactional SMTP provider and verify an owned sending domain.
2. Configure SMTP host, port, username, password and sender address **privately** in [Supabase Auth settings](https://supabase.com/dashboard/project/neuicyvxcsntpiazbjlr/auth/settings).
3. Configure an appropriate production Site URL and authorized redirect URLs. Never leave a production confirmation flow aimed at a development localhost address; implementing native deep links requires a separate verified client flow.
4. Confirm a new, non-member test mailbox receives signup, resend and password-reset emails; validate provider delivery/bounce logs and spam folder.
5. Keep email confirmation enabled and protect email abuse/rate limits.

No SMTP secrets have been acquired or committed, and delivery is **not** verified. Track this in [issue #4](https://github.com/sudo-charan/VIBIN-Production/issues/4).

## Account deletion: request only, not final erasure

The existing password-verified deletion endpoint disables the account and creates a deletion request. It does not yet erase all personal data. This is an intentionally unresolved privacy requirement rather than a safe place for automatic cascade deletes.

Approval is required for retention/cleanup of shared activities, chat messages, safety reports, moderation records, audit logs, private avatars, device push tokens, auth identity and any legal holds. See `docs/backend/OPEN_PRODUCT_DECISIONS.md` R-01–R-05 and [issue #3](https://github.com/sudo-charan/VIBIN-Production/issues/3).

**Never** promote a preview build as a production privacy-complete release until a deletion worker, retention policy, authenticated RLS tests and real-device tests pass.

## Verification remaining

- [x] GitHub Actions validation after final stability fixes — run #48837178907 passed, 59/59 Jest tests.
- [ ] Fresh APK produced from tested source (preview only).
- [ ] Real Android device: cold start, wrong-password sign-in, correct sign-in, offline recovery, feed retry, pull-to-refresh, sign-out/sign-in as another user.
- [ ] Custom SMTP successfully delivers signup and password-reset mail.
- [ ] Two-account RLS tests for exact venues, avatars, memberships, chat, deletion pending status. The unauthenticated [security smoke test](https://github.com/sudo-charan/VIBIN-Production/actions/runs/48837266191) did pass, but does not substitute for authenticated two-account testing.
- [ ] Retention decision and completed final-erasure workflow.
