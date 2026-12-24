# Phase 2 backend and production stability

## Account deletion policy

Password re-verification only submits a deletion request and disables the account.
A separate operator must individually review the request before the server may
permanently delete it. The previously outstanding request is not approved,
claimed, or processed by the migration.

The approved retention policy is `retain_anonymized_safety`:
- Hard-delete the Auth identity and cascade its profile, private preferences,
  memberships, push tokens, hosted activities, polls, announcements, and other
  associated account data.
- In other hosts' chats, replace the deleted user's message body with
  `[Deleted account]` and clear the sender reference.
- Preserve only relevant structured safety report information; detach the
  deleted user's reporter identity and replace target IDs referring to the
  deleted account or its deleted content. Clear associated free-text details.
- Remove the canonical avatar through the Storage API before deleting Auth.
  Unexpected legacy objects require operator review; fail closed.
- Review free-text copied by other users and data held outside the app database
  separately. Backups/logs and provider retention follow their own lifecycle.

The worker is service-only, requires an explicit request ID, and checks
operator approval and an exclusive lease. Never expose its credential to
clients or automate approval of pending requests. If cleanup fails, leave the
account disabled, review the safe error code, and retry the approved request
after the lease expires. No scheduled or bulk deletion job is introduced.

## Validation gates

- Local syntax, imports, TypeScript, lint, Jest, dependency compatibility and
  credential checks.
- A disposable database replay of migrations and synthetic transaction-rollback
  authorization and deletion tests.
- Trusted same-repository PRs build a standalone test APK using the repository's
  publishable client key and the exact approved backend. Fork PRs stay offline.
  The workflow verifies the packaged JavaScript contains the expected public client
  configuration without printing it, then checks the APK signature and container.
- Live anonymous-boundary smoke checks run against the deployed backend for trusted PRs
  (no real account is accessed or processed). Native device testing remains a separate
  release gate. The test APK uses a disposable signing key and must not replace the
  production app. Uninstall the previous test build before installing another.
- Supabase hosted default email sending is restricted to project-team addresses;
  public signup and password reset require an authorized SMTP sender or other
  supported authentication configuration. Keep email verification enabled. Google OAuth
  requires the project owner's Google client credentials configured in Supabase.
  Never commit provider credentials. No paid service is required for this test lane.
- Supabase production password requirements now match the app's minimum eight
  characters, including letters and digits. Logged-in users can verify their
  existing VIBIN password and change it using an isolated, memory-only Auth session,
  without email delivery. Forgotten passwords still require a functioning email
  recovery provider/template. The isolated CI Auth test exercises real signup,
  wrong-password rejection and successful password replacement using synthetic
  local users only; the entire local stack is discarded after the run.
- Verify the matching Supabase migration and Edge Functions before merging.
- Existing production dependency audit found three moderate and two high
  remaining advisories from the SVG dependency chain without a compatible npm
  fix. Do not force a breaking SDK downgrade.

Never send private credentials, user records or device tokens to public CI.
