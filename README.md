# VIBIN

VIBIN is an India-first, 18+ Expo / React Native app for discovering and hosting public, free group activities. The app includes profile onboarding, activity discovery and membership, activity group chat, bookmarks, a monthly activity calendar, polls, host announcements, reports, push notifications and opt-in activity reminders.

**Status:** Active preview development. Android preview APK builds have completed successfully, but **VIBIN is not approved for a public production launch**. Email delivery, full account erasure, on-device regression testing and two-account authorization tests remain open.

## Source of truth

- GitHub: [sudo-charan/VIBIN-Production](https://github.com/sudo-charan/VIBIN-Production)
- Expo EAS owner: `charannaik2003`; project ID: `0ca29e1f-9b87-4ba3-9705-01a4f8a7f313`
- Android package: `com.sudocharan.vibin`
- Supabase project: `neuicyvxcsntpiazbjlr`, region `ap-south-1`
- CI: [Android APK](.github/workflows/android-apk.yml), [security smoke tests](.github/workflows/supabase-security-smoke.yml), [push dispatcher](.github/workflows/dispatch-push.yml)

The original ZIP source import is complete. The `app/`, `components/`, `lib/`, `supabase/` and supporting directories in this repo are now the current maintained source. Do **not** re-import an old ZIP over them.

## Development

Use Node.js 22 and npm:

```bash
npm ci
npm run check:syntax
npm run check:imports
npm run check:secrets
npm run typecheck
npm run lint
npm test -- --ci
npx expo install --check
npm start
```

`package-lock.json` is committed. When changing dependencies, update and commit it locally with `npm install`; CI should use `npm ci` and **must not rewrite source or push generated commits**.

Environment examples: `.env.example`, `.env.development.example`, `.env.production.example` contain **placeholders only**. Configure the `preview` environment on your [Expo EAS project](https://expo.dev/) with `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_VIBIN_BACKEND_ENV`, and `EXPO_PUBLIC_VIBIN_APPROVED_PROJECT_REF`. The standalone GitHub test build uses the public client configuration described below. The security smoke workflow separately requires a GitHub Actions `SUPABASE_PUBLISHABLE_KEY` secret and `SUPABASE_URL` repository variable. See [credential exposure response](docs/CREDENTIAL_EXPOSURE_RESPONSE_2026-12-13.md).

Run `npm run check:secrets` before committing. The check rejects key-shaped literals. **Never** put service-role credentials, Expo access tokens, SMTP passwords, signing keys or private keys in the mobile app or git. `EXPO_PUBLIC_*` variables are bundled into the app, so they are **not secret** even when managed outside source control.

## Android test APK

1. Configure the GitHub Actions secret `SUPABASE_PUBLISHABLE_KEY` with the same public client key used by the Supabase smoke checks. The test APK connects to the live VIBIN backend. Use test accounts and avoid real user data.
2. Run [VIBIN Android test APK](https://github.com/sudo-charan/VIBIN-Production/actions/workflows/android-apk.yml) on `main`. Merging app or workflow changes into main also starts the build.
3. Download **VIBIN-test-APK** from the successful run's Artifacts section within 14 days. Unzip it and install `VIBIN-test.apk`. It includes the JS bundle and runs without Metro.
4. The test app uses `com.sudocharan.vibin.preview` and a fresh signing key each run. It installs alongside VIBIN. To replace a previous **VIBIN Test** build, uninstall only that test app first. Its local data will be cleared. If Android asks which app should open a GitHub login callback, choose VIBIN Test.

Compilation runs on a standard GitHub Linux runner without Expo cloud build credits, an Expo token or the release signing key. The workflow verifies the signature, package name and APK contents. This build has no Firebase client configuration for the test package. Use the original EAS preview profile for push delivery tests and for updates signed with the existing VIBIN key.

Preview APKs are not Google Play production releases. The `production` EAS profile is separate and requires an explicit release decision.

## Supabase

- Database migrations: `supabase/migrations/` — **retain all applied migration history**.
- Database authorization tests: `supabase/tests/database/`.
- Edge Functions: `supabase/functions/delete-account`, `member-avatar` and `dispatch-push`.
- App access is via narrowly scoped Supabase RPCs. Many `public` tables deliberately do **not** expose direct SELECT to authenticated clients; do not grant broad access as a workaround.
- Security smoke tests check that anonymous callers cannot access private data, social RPCs or privileged Edge Functions.

The [push dispatcher](.github/workflows/dispatch-push.yml) runs on a schedule and requires matching private `VIBIN_PUSH_DISPATCH_SECRET` in GitHub Actions and Supabase Edge Function secrets. No hardcoded server secret is permitted.

## Remaining launch blockers

- **Signup email:** configure a real custom SMTP provider, verified sender domain and Auth URL/redirect settings in Supabase; test confirmation, resend and password-reset mail. [Issue #4](https://github.com/sudo-charan/VIBIN-Production/issues/4).
- **Account deletion:** the verified deletion request disables access, but permanent data removal and approved retention policies are unfinished. [Issue #3](https://github.com/sudo-charan/VIBIN-Production/issues/3).
- **Security and functionality:** test as a host and unrelated user/approved member, including activity membership, group polls, reactions, location privacy, unread chat, push and reminders.
- **Release:** review Android signing, store listing, privacy disclosures and production builds before distributing publicly.

See [feature scope and known limitations](docs/FEATURES_1_2_3_4_5_7_8_13_2026-12-11.md) and [stability/privacy review](docs/STABILITY_AND_PRIVACY_REVIEW_2026-12-11.md).

For current architecture, unused-dependency decisions, production access controls and credential findings, see the [deep repository, Expo and Supabase audit](docs/DEEP_CODE_SECURITY_AUDIT_2026-12-13.md).

## Repository safety

This is a public repo. Never commit production user exports, real `.env` files, Supabase service-role tokens, SMTP passwords, signing credentials or APKs. Keep historical migrations and security tests. Any removal of production data, deployed Edge Functions, or previously applied database objects needs a separate, reviewed migration and privacy impact assessment.

## Android release checks

Run `npm run check:release` with the production variables exported in the shell. The script reads the process environment directly. The Android production EAS pre-install hook runs the same check before dependency installation. It validates the project, package, production profile, backend origin and publishable key format. It cannot verify that the key is active or that sign-in works.

- Configure the four public variables listed above in the EAS **production** environment separately from preview. Use the production project reference and set `EXPO_PUBLIC_VIBIN_BACKEND_ENV` to `production`.
- For Android push, configure `GOOGLE_SERVICES_JSON` as an EAS file variable containing the Firebase Android client configuration for `com.sudocharan.vibin`. Configure it separately for every build environment that needs push. Keep the private FCM service account in EAS credentials. Never put it in the client file or in public variables.
- A missing Firebase file produces a warning so builds can still exercise other features. An unreadable or mismatched file fails the production check. Test push delivery on a physical device before launch.
- Record the exact commit, build ID, Android version code and test results. Test email confirmation and password reset, account isolation with two test accounts, profile photo selection, chat recovery, notification removal after logout and the account deletion lifecycle with disposable accounts.
- Verify the signed production Android App Bundle in internal testing before public rollout. A local JavaScript export or preview APK alone cannot demonstrate production readiness.

## Password recovery rollout

The app accepts a numeric recovery code in **Forgot password** and **Settings → Change password**. The existing reset email request remains in place. In Supabase Auth, add this paragraph to the **Reset password** email template and keep any working reset link for older clients.

```html
<p>In VIBIN, choose “I have a reset code” and enter <strong>{{ .Token }}</strong>. Never share this code. If you did not request a reset, ignore this email.</p>
```

Use the code or the link once. Verify delivery with a disposable account before rollout. Test a wrong code, an expired code, a successful reset, and signing in with the new password. Check that the signed-out app stays signed out after recovery. Never include real codes or passwords in logs, screenshots or test fixtures.

## GitHub sign-in for native builds

The login and signup screens offer GitHub when the configured Supabase project reports GitHub enabled. Existing email forms remain available. No new email sender or custom domain is required for GitHub authentication.

1. Register a [GitHub OAuth App](https://github.com/settings/applications/new). Use VIBIN as its name and the public project page as its homepage if you do not have a website.
2. Set GitHub's authorization callback URL to `https://neuicyvxcsntpiazbjlr.supabase.co/auth/v1/callback` for this project.
3. In Supabase Auth → URL Configuration, add exactly `vibin://github-callback` to Redirect URLs. Keep the existing site URL.
4. In Supabase Auth → Providers → GitHub, enter the OAuth client ID and secret, enable GitHub and save. Keep the secret exclusively in provider settings. Do not commit it or put it in Expo variables.
5. Install a new native build and reopen Log in. Test cancellation, a new account, a returning account and sign-out. Existing onboarding and eligibility checks still apply. Expo Go and browser login are outside this flow.
6. For a GitHub-only account, open Settings → Change password, choose a separate VIBIN password and verify with the same GitHub identity. Verify that a different identity cannot change the password. Use a disposable account to test deletion with the VIBIN password.

The browser must return to the running app. If the operating system closes the app before authorization finishes, restart login. The app discards the pending verifier on restart.
