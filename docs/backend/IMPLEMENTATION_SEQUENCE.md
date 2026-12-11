# VIBIN backend implementation sequence

The approved MVP supports public, free activities hosted by individuals; launch currency is INR. The host does not consume capacity. Hosts choose automatic or manual approval per activity. Blocks do not remove users from shared activities or hide group messages, but restrict direct user-to-user contact actions where available. The server validates a self-attested DOB and calculates 18+ eligibility, but does not independently verify identity/DOB; product-owner acceptance is required before launch. Account deletion removes direct profile references/personal content, while retained audit actor UUIDs remain restricted pseudonymous data rather than anonymous. Reports and moderation records use risk-based retention. MVP has activity group chat only; business hosting, payments, waitlists, attendance/no-show tracking, friendship functionality, and direct messages are excluded.

Usernames trim only surrounding ASCII SPACE (`U+0020`), TAB (`U+0009`), LF (`U+000A`), CR (`U+000D`), FORM FEED (`U+000C`), and VERTICAL TAB (`U+000B`); convert uppercase ASCII A–Z to lowercase; accept only 3–20 characters matching `[a-z0-9_]+`; reject all other characters, including non-ASCII whitespace.

## Phase 0 — Architecture baseline

- Apply the finalized host-capacity, join-policy, shared-group block, age-verification, account-deletion, and report-retention decisions consistently across all five documents.
- Verify database function privilege contracts, RLS policy requirements, Realtime authorization, transactional audit/idempotency behavior, and migration dependency order.
- Obtain explicit product-owner acceptance of DOB self-attestation: server-side validation/age calculation is not independent real-world identity/DOB verification. If not accepted, stop launch; any stronger method needs a separately approved provider, privacy policy, evidence-retention policy and security design. Collect no identity documents/additional personal data by default.
- Approve class-specific retention periods, access controls, legal-hold/review rules, and whole-record expiry outcomes for activity/member audit events, account-deletion requests/events, report moderation/retention events, idempotency records, and outbox records. Actor UUIDs are pseudonymous, not anonymous; do not assume indefinite retention.
- Set ordinary-report retention periods before launch; document serious-incident justification, legal holds, review, deletion and anonymization schedules.
- Freeze the reviewed architecture baseline. Do not create or execute migrations before review approval.

## Phase 1 — Supabase foundation

- Create separate development, staging and production Supabase projects with server-side secret management; never put service-role credentials in mobile/web bundles.
- Verify PostgreSQL 17 compatibility using `SHOW server_version;` and `SHOW server_version_num;`. Test `security_invoker` support.
- Test username canonicalization against the exact ASCII whitespace set, uppercase conversion, accepted/rejected length boundaries, invalid and non-ASCII whitespace, and uniqueness collisions.
- Configure Auth, environment separation, migration ownership, default privileges and public-schema `CREATE` restrictions.

## Phase 2 — Identity and profiles

- Create `profiles` and restricted `profile_private`; implement Auth profile bootstrap to `onboarding`, database username canonicalization/uniqueness, profile and interest RLS.
- Implement `complete_onboarding` as a PostgREST RPC callable with the signed-in user's JWT and publishable key. No service-role key or NestJS proxy is required.
- Keep `complete_onboarding` as the only operation allowed to set age eligibility or activate an onboarding profile; no client write or alternate RPC may establish either state.
- Validate DOB and calculate 18+ server-side against the India-launch `Asia/Kolkata` calendar date; never trust a client age/eligibility flag. Set eligibility and activate only in this function, store DOB only in `profile_private`, then clear it before commit.
- Gate all protected reads/writes on active profile plus server-set eligibility. Test under-18/invalid DOB, exact-DOB non-retention, retry behavior, username rules and inaccessible protected resources before onboarding.
- The operation validates a self-attested DOB and calculates eligibility but does not independently verify real-world identity/DOB. Obtain explicit product-owner acceptance before launch; if stronger verification is required, approve its provider, privacy policy, evidence-retention policy and security design separately. Do not collect identity documents/additional personal data by default.

## Phase 3 — Common primitives

- Create the actor-principal registry, idempotency records, transactional event outbox, activity categories, blocks and report taxonomy.
- Define audit, retention-class, retention-deadline, legal-hold and retention-review metadata.
- Enforce bidirectional blocks for direct-contact actions. Keep shared activity membership and group-message visibility unaffected.

## Phase 4 — Activity core

- Create activities, exact locations, images, memberships and append-only membership/activity history with RLS and transition guards.
- Store `join_policy` as `automatic` or `manual`, chosen by the host while draft and immutable after publish.
- Implement transactional join, leave, rejoin, review, reject, reopen, lifecycle and capacity commands. Automatic policy approves eligible joins/rejoins immediately; manual policy creates pending requests only while the activity is not full. Pending requests reserve no seat and approval rechecks capacity. Reject new joins, rejoins and reopens against a full activity with `ACTIVITY_FULL`; `review_activity_member` is only valid for manual activities.
- Count approved activity members only for capacity, participant counts and availability; the host is represented separately and consumes no seat.
- Test legal transitions, retries, audit rows, concurrent last-seat operations, full-activity join/rejoin/reopen rejection, pending approval capacity rechecks and capacity updates.

## Phase 5 — Conversations and messaging

- Create one group conversation per published activity and insert its host member atomically with publishing.
- Synchronize conversation membership transactionally with approved memberships; pending applicants get no group access.
- Implement message authorization, idempotency, rate limits and pagination.
- Cancellation closes the conversation and revokes access immediately. Completion makes it read-only for seven days; enforce the exact expiry through database policies and Realtime authorization, with scheduled closure only as cleanup.

## Phase 6 — Discovery and API projections

- Implement public activity discovery, keyset pagination and authoritative counts based on approved members only.
- Separate public location projections from exact venue data, which is limited to the host and approved members.
- Implement profile/activity detail read models and generate TypeScript database types.

## Phase 7 — Realtime and notifications

- Configure private activity, conversation and user notification topics with RLS-aligned authorization.
- Ensure shared-group block records do not hide messages or remove either member; test that direct-contact actions are denied.
- Enforce member removal, cancellation revocation and completed-chat expiry. Add reconnect/refetch behavior and outbox-backed notifications.

## Phase 8 — Safety and account lifecycle

- Implement report submission and moderator-only workflows with risk-based retention, ordinary retention periods configured before launch, documented longer serious-incident retention, legal holds and scheduled review/deletion/anonymization.
- Implement Stage A `request_account_deletion`: configured reauthentication, unique one-request-per-profile enforcement, API-ingress throttling configured for the chosen endpoint, idempotent request/audit/outbox, `deletion_pending` gate, and explicit status response; no synchronous deletion.
- Implement Stage B `process_account_deletion` as a service-only idempotent transaction after all dependent tables exist: resolve/cancel hosted activities, revoke the user's membership/conversation access, remove direct profile references and redact personal content, remove personal profile/interests/notifications/tokens/blocks, apply report retention, audit processing and enqueue cleanup jobs. These actions do not establish that all related retained records are anonymous; retained audit actor UUIDs remain restricted pseudonymous data under their own schedule.
- Implement Stage C external worker: revoke remaining Auth sessions, delete eligible Storage objects, then delete Auth identity when safe; use stable outbox IDs, retry safely, scrub temporary identifiers/paths, and call `complete_account_deletion_cleanup` to record each outcome and final completion with the worker-only service identity. After authorized manual review, test a separately scoped ops identity requeueing one terminally failed job through that RPC using a new attempt key; verify it appends `cleanup_requeued`, resets only that job, preserves completed work, and returns the request to `external_cleanup_pending`.
- Retain records only for the approved period or documented legal hold. A deleted profile/Auth mapping does not anonymize actor UUIDs retained in audit/idempotency records; classify them as restricted pseudonymous data and purge whole records at approved expiry without rewriting immutable rows.
- Implement `purge_expired_account_deletion_requests` under a dedicated registered retention principal. Require its approved `retain_until` deadline to have passed, no active legal hold, cleanup status `completed` or an authorized terminal `failed` disposition with no outstanding/retryable jobs, and no dependent source `account_deletion_events`; audit events must first be purged or archived through an approved restricted workflow and then removed from the source table. Delete the complete eligible request row without rewriting audit actors.
- Implement restricted expiry processing in FK-safe order: purge expired audit events; resolve linked outbox work, then purge/archive-then-purge linked outbox rows after their approved retention period; purge eligible account-deletion request rows after event and cleanup checks; then scrub permitted idempotency results and delete only after every FK reference—including `account_deletion_requests`—is gone and the retry window has expired. Preserve only non-personal disposition metadata after purge.

## Phase 9 — Security and integration testing

- Test RLS with anon, independent users, hosts, pending/removed members and moderators.
- Test concurrent last-seat joins, host-excluded counts, automatic/manual policy, full-activity error behavior, pending approval capacity rechecks, capacity and membership transitions.
- Test shared-group blocked users retain the same message visibility while direct-contact actions are denied.
- Test DOB privacy/18+ enforcement and verify product-owner self-attestation acceptance is recorded before launch; test no identity documents/additional personal data are collected by default.
- Test deletion of direct profile references/content separately from pseudonymous audit actor retention; verify audit/outbox expiry, legal holds, role-limited access and whole-record purge without actor-ID rewriting.
- Test report retention/legal holds, Storage cleanup, Realtime revocation and seven-day chat expiry.
- Test that request, database processing and external cleanup are separate; simulate retries/failures at each stage, an authorized terminal-failure requeue, and final completion. Verify one completion event, no duplicate side effects, completed jobs are not repeated, and no remaining personal FKs or Storage objects.

## Phase 10 — MVP release preparation

- Configure production Supabase, monitoring, backups and recovery.
- Build the mobile release, configure push notifications and review server-side secret handling.
- Complete privacy/security review and controlled beta testing.

## Proposed migration execution order (after review approval)

This order follows the finalized product rules. Each numbered item is a future migration group, not a migration file created in this phase. Enable RLS and define grants before exposing each table; apply schema, function, policy and tests together before moving on.

1. **Preflight and approval gates:** Record product-owner acceptance that MVP 18+ eligibility relies on DOB self-attestation, not independent identity/DOB verification; do not collect identity documents/additional personal data by default. Approve class-specific actor/audit/request/idempotency/outbox retention schedules and expiry outcomes, including request `retain_until`, hold review, cleanup-dependency resolution, and archive-or-purge decisions. Stop launch/migration approval if either decision is absent. PostgreSQL 17 is the target. On the actual Supabase server run `SHOW server_version;` and `SHOW server_version_num;`; verify the deployed version meets the target. Verify `security_invoker` support and test the database username canonicalization implementation: test trimming each of ASCII SPACE (`U+0020`), TAB (`U+0009`), LF (`U+000A`), CR (`U+000D`), FORM FEED (`U+000C`), and VERTICAL TAB (`U+000B`) at the edges; reject interior whitespace and all non-ASCII whitespace; verify uppercase ASCII conversion, acceptance at lengths 3 and 20, rejection at lengths 2 and 21, invalid-character rejection, and uniqueness collisions. Stop migration approval if any compatibility requirement is unmet. Establish environment separation, migration ownership, default privileges and public-schema `CREATE` restrictions.
2. **Identity foundation:** `profiles`, restricted `profile_private`, ASCII username canonicalization function/trigger/unique index, `bootstrap_profile`, `complete_onboarding`, and `interests`/`profile_interests`; add RLS, `is_eligible_active_user`, and column-level grants. Test signup, username collisions/case/length/invalid and non-ASCII whitespace, server-side 18+ enforcement, DOB non-retention and private-field isolation.
3. **Common safety/catalog primitives:** `actor_principals` (seed stable system/service UUIDs and migration-managed `allowed_operations` scopes; use distinct cleanup-worker and ops identities), `idempotency_records` with unique `(actor_type, actor_id, operation, idempotency_key)`, `event_outbox`, `activity_categories`, `blocks`, and report taxonomy. Verify trusted service credentials/claims map to the correct principal; a generic Supabase `service_role` credential alone must not authorize all operations. Do not add friendship, business-hosting, payment, waitlist, or attendance schema to MVP.
4. **Activity core:** public individual-host `activities` with draft-selected `join_policy`, exact `activity_locations` separated from public fields, `activity_images`, `activity_members`, `activity_member_events`, and `activity_events` (the latter references the already-created idempotency table); add checks, partial/unique indexes, transition guard triggers and RLS. Approved members alone consume capacity; exclude the host from the calculation. Guard triggers validate only; command functions write audit rows. No activity visibility field beyond public is needed.
5. **Conversation schema:** one-per-activity `conversations`, `conversation_members`, and `messages`, with organizer representation, approved-member synchronization model, client-message uniqueness and RLS. Include `open`/`read_only`/`closed` state and `read_only_until` for seven-day completion access. These tables precede commands that mutate conversation membership or messages.
6. **Transactional command layer:** hardened create/edit/publish/reschedule/capacity/join/leave/reopen/start-cleanup/cancel/complete/expire, `send_message` and `mark_conversation_read` functions; `review_activity_member` is restricted to manual-policy activities. Apply explicit per-function execute grants and security modes; test audit/idempotency, conversation synchronization, seven-day time-bound authorization, and concurrent capacity. Every command uses typed actor identity and idempotency contract.
7. **Read projections and discovery:** RLS-backed views with `security_invoker=true` and explicit public columns, or narrowly authorized RPCs if support is absent; keyset paging and activity detail/profile projections. Never expose exact venue data through public views.
8. **Notifications and device tokens:** add owner-private notification/token tables, registration/revocation functions and worker-facing grants; use the outbox from step 3 for durable delivery. Add FCM only in server infrastructure; test retry/deduplication and token revocation.
9. **Storage and Realtime:** create profile/activity buckets with explicit per-operation object policies, MIME/size limits and cleanup; enable only approved Realtime topics and test role isolation. Activity channels exclude applicant outcomes; individual outcomes go only to user-private topics. Conversation authorization enforces the seven-day expiry on every read/event, while cancellation revokes immediately. A bucket or table must not be exposed until its policies are in place.
10. **Safety and account lifecycle:** `reports`, `report_moderation_events`, `report_retention_events`, `account_deletion_requests` (including approved retention deadline/hold fields), `account_deletion_events`, restricted moderation/retention functions, account-deletion processor/cleanup functions, `purge_expired_audit_and_outbox_records`, `purge_expired_account_deletion_requests`, and `purge_expired_idempotency_records`. Implement the Stage A request, Stage B transactional database processing and Stage C external worker only after profiles, activity, conversation, message, notification, token, Storage-reference, outbox and retention dependencies exist. Configure ordinary-report retention periods before launch; longer serious-incident retention requires documented justification. Stage C uses the existing outbox and never runs network calls in SQL. Runtime retention order is dependent audit events, linked outbox rows after their approved retention, eligible request rows after cleanup/hold checks, then idempotency rows after every FK/outbox dependency is gone or resolved. Audit actor UUIDs remain pseudonymous until eligible whole-record expiry; no in-place actor-ID rewrite.

Each migration should be backward-compatible where possible, transactionally deploy schema before clients depend on it, and include positive/negative RLS tests. Production rollout requires backup, rollback/forward-recovery plan and verified restore before enabling writes.

## Initial MVP boundary

Keep the first database-backed release to Auth/profile, interests/categories, public activities, membership/approval, activity media, group chats, notifications and core report/block primitives. Free participation uses INR as the launch currency; no payment fields or workflows are included. Exclude business hosting, waitlists, attendance/no-show tracking, friendship functionality, direct messaging, phone login, location tracking, recommendation ranking, and elaborate analytics. Host-excluded capacity and per-activity approval are finalized requirements. This document describes the migration sequence but does not execute or connect to a Supabase project.

## Remaining architectural risks

- Correctness still depends on reviewed transactional functions/triggers and a complete RLS test matrix; prose cannot prove SQL behavior.
- `complete_onboarding` validates a self-attested DOB and computes age but does not independently verify real-world identity/DOB. Product-owner acceptance is a launch gate; stronger verification requires a separately approved provider, privacy, evidence-retention and security design. Do not collect identity documents/additional personal data by default.
- Retention durations and expiry outcomes for audit actor UUIDs, idempotency tombstones and outbox records require privacy-owner approval before launch. Retained user UUIDs are pseudonymous, not anonymous; expiration must purge whole eligible rows and respect legal holds.
- PostgreSQL 17 is the target, but actual Supabase version verification, `security_invoker` support, and username canonicalization compatibility remain pre-migration gates.
- SQL-level RLS and transaction correctness require implementation tests; these documents do not prove executable security.
- Realtime revocation prevents future authorized reads but cannot recall already delivered messages; stale sockets require explicit reauthorization and clients must refetch.
- Exact location privacy is enforced by separating public and exact venue data. Ordinary-report retention periods must be configured before launch; serious-incident retention and legal holds require documented review and justification.
- Capacity locks serialize joins per activity; very high-demand activities may become a hot row. Measure before considering a different reservation model.
- Service-role/NestJS paths bypass RLS; their authorization, audit and secret handling need independent review.
