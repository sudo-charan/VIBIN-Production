# VIBIN Android signup email and post-login loading — incident notes

Verified: 11 December 2026 (Supabase project `neuicyvxcsntpiazbjlr`).

## Post-login content: diagnosed and repaired in Supabase

**Symptoms:** sign-in succeeds, but loading activities and creating activities showed a generic failure.

**Evidence:** Supabase edge logs from the installed Android client showed `POST /rest/v1/rpc/get_app_snapshot` and `create_activity` returning HTTP 403. PostgreSQL logs showed `permission denied for schema auth`. The culprit was `public.app_actor()`, a SECURITY INVOKER helper executed in the restricted `vibin_activity_owner` context. It referenced `auth.uid()` directly, although that role is intentionally denied USAGE on the `auth` schema.

**Fix:** Production migration `20261211110126` replaced its direct `auth.uid()` reference with `public.request_user_id()`, an existing restricted SECURITY DEFINER helper that obtains the authenticated request's UUID. Follow-up migration `20261211110151` cleaned up an extra role grant made while changing function ownership.

**Verification:** `app_actor()` now uses `request_user_id()`; it no longer calls `auth.uid()` directly. `vibin_activity_owner` still has no `USAGE` on `auth`, no `CREATE` in `public`, and the original role membership's limited flags are unchanged. An unauthenticated call to `get_app_snapshot()` now fails with the expected `NOT_ELIGIBLE` guard instead of `permission denied for schema auth`.

**Remaining verification:** Ask a real user to restart the installed app, log in, view Discover and try creating an activity. Successful authentication alone does not verify the content RPCs.

## Signup emails: configuration required

The app correctly makes a `supabase.auth.signUp` request and can invoke `auth.resend({type:'signup'})`. Supabase Auth accepted observed requests, but a successful HTTP response does **not** prove mail delivery. The logs also included `user_repeated_signup` for an address already registered; repeating a signup is not proof a new confirmation message is generated.

Supabase's built-in SMTP sender is restricted to addresses authorized for the Supabase project team and not suited for public registrations. Official documentation: https://supabase.com/docs/guides/auth/auth-smtp .

### Private project-owner setup

1. Choose a transactional email service (for example Resend, Postmark or Amazon SES); verify a sender domain with that provider.
2. In https://supabase.com/dashboard/project/neuicyvxcsntpiazbjlr/auth/settings open the email/SMTP settings and enable custom SMTP with the provider's **private** server, port, SMTP username, password, sender name and email.
3. In Supabase Auth URL Configuration, set the intended Site URL (do not leave a developer localhost redirect) and carefully configure approved confirmation redirect URLs. The app currently asks the user to open their email link and then sign in again; a mobile deep-link confirmation flow is not yet implemented.
4. Retain email confirmation for public accounts. Use a new test mailbox, check inbox/spam and provider delivery logs, send signup and resend, open the confirmation link, then log in. Check sender DNS/SPF/DKIM/DMARC if mail is rejected.
5. Never put SMTP credentials in GitHub source, React Native `EXPO_PUBLIC_*` variables, logs or messages. They belong only in Supabase Auth's private SMTP settings.

Until custom SMTP is installed and delivery tested, public signup emails remain unverified. The email-confirmation screen now avoids claiming an email was delivered merely because the request was accepted.

## Code checks

The app's CI validates TypeScript, lint, unit tests and Expo dependencies. The backend permissions fix is live and does **not** require a new APK; the improved error and email-confirmation messaging does require a newly built APK.

## Safety

Do not grant broad auth-schema permissions to `authenticated` or activity roles to work around this issue. Do not delete or manually confirm users as a generic workaround for broken SMTP. The account-deletion cleanup workflow remains a separate unresolved privacy task.
