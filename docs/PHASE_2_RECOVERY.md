# Phase 2 follow-up: native password recovery

The hosted Supabase default email contains a reset link, not a numeric OTP.
Customizing the hosted template requires custom SMTP or a paid plan. VIBIN
therefore uses the default link on native, with S256 PKCE and a short-lived
device verifier in SecureStore. A separate transient Auth client verifies the
identity and updates the password only after explicit submission. The link
cannot replace the main session. The numeric-code recovery option remains for
projects with a custom OTP template.

The preview package uses the `vibin-test` URL scheme, separate from production's
`vibin`. Before testing a connected APK, on Supabase **Authentication → URL
Configuration**, add the following exact redirects; do not add wildcard URLs:

- `vibin://password-recovery`
- `vibin-test://password-recovery`
- `vibin-test://google-callback` (Google remains optional, only when enabled)

Keep the existing production Google callback and email confirmation settings.
No live account should be reset as part of CI. The database workflow captures a
synthetic account's actual default email in local Mailpit, redeems the link,
checks that the PKCE authorization code cannot be replayed, and confirms the
replacement password against disposable Auth. The Android workflow checks APK
signature, package, bundled backend configuration and native scheme.

The hosted default SMTP is not suitable for public signup/reset mail; it only
sends to approved project-team addresses and has delivery/rate limitations. No
paid plan, paid build service, custom SMTP or domain is introduced here. Google
still requires provider configuration. The native link flow is not a web
recovery landing page. Test the connected APK on a physical Android device
before considering the email-link flow launch-ready. Do not approve or process
any existing deletion requests as part of this work.
