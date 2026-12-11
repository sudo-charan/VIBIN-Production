# VIBIN Phase 2 Architecture Review — Activities and Memberships

## Verdict: NOT APPROVED

The documents capture the core product rules for public, free, individually hosted activities, per-activity automatic/manual approval, host-excluded capacity, and shared-group block behavior. The row-locking strategy can protect capacity when every seat-changing operation follows the same lock order. The design is not yet implementation-ready: required Phase 3 relations do not exist, the proposed function owners cannot call the existing identity helpers under the current ACLs, and security/API behavior is still ambiguous in key places. The test document is a plan, not executable evidence.

No product decision is changed by this review. No SQL has been created or run for this review, and no frontend or database changes were made.

## Critical issues

1. **Activity commands depend on missing common primitives.** `activity_events` and `activity_member_events` require `idempotency_records`, while the RPC contracts require idempotency keys, canonical hashes, saved results and transactional replay. Security also requires actor-principal attribution and outbox writes. The repository has no Phase 3 schema yet. The four documents acknowledge the dependency but still describe the activity RPCs as implementable without defining exact FK/claim/commit behavior or a single deployable prerequisite. Creating the activity schema first would leave its audit contract unsatisfiable.
   - Affected: `ACTIVITIES_DATABASE_DESIGN.md` — “Status”, “Tables and invariants”, “Migration dependencies and rollout”; `ACTIVITIES_API.md` — “Common contract”, “Idempotency dependency”; `ACTIVITIES_SECURITY_AND_RLS.md` — “Function-owner privilege boundaries”, “Capacity transaction and concurrency”; `ACTIVITIES_TEST_PLAN.md` — “History and retries”.

2. **The function-owner roles conflict with the applied identity helper ACLs.** Migration `20261206140000_fix_internal_auth_uid_access.sql` grants `public.request_user_id()` only to `vibin_onboarding_owner` and `vibin_policy_owner`; migration `20261206130954_identity_and_profiles.sql` grants `public.is_eligible_active_user()` only to `authenticated`. The proposed `vibin_activity_owner`, `vibin_membership_owner`, and `vibin_lifecycle_owner` routines are expected to use those helpers, but have no execute permission. They also must not bypass the earlier decision by reaching directly into `auth.uid()`/the managed `auth` schema. Without an explicit narrow ACL extension and postflight tests in a forward migration, those RPCs will fail at runtime. The three identity migrations should remain unchanged.
   - Affected: `ACTIVITIES_SECURITY_AND_RLS.md` — “Function-owner privilege boundaries”, “RLS policy rules”; `ACTIVITIES_API.md` — “Common contract”; `ACTIVITIES_TEST_PLAN.md` — “Schema and privilege assertions”.

3. **Exact-location authorization and activity visibility are not settled consistently.** The database design says a draft host can manage/read exact location. The security matrix says the host can read/manage it, then says exact access ends on cancellation; its RLS section says the host's draft access may be added later and only requires a published activity. The API grants exact detail only while published and does not state the host-draft exception or cancellation behavior for the host. Separately, the security document defers whether cancelled/completed public activity rows are visible, despite the brief requiring a defined rule. These decisions determine direct RLS and RPC behavior and can expose venue data or hide activity records unexpectedly.
   - Affected: `ACTIVITIES_DATABASE_DESIGN.md` — “Tables and invariants”, “Migration dependencies and rollout”; `ACTIVITIES_SECURITY_AND_RLS.md` — “Access matrix”, “RLS policy rules”; `ACTIVITIES_API.md` — “get_activity_details”, “Exact venue contract”; `ACTIVITIES_TEST_PLAN.md` — “RLS and exact-location privacy”.

## High-priority issues

1. **Lifecycle behavior at and after start is incomplete.** The design blocks joins, approvals, reopens and member leave at `start_at`, but does not define the operation that transitions outstanding pending requests at start. The repository's approved architecture calls for `close_started_activity_requests`. Waiting until completion can leave requests pending for the full duration. The membership matrix also omits the system transition `pending -> rejected` at start/completion and its actor/reason rules.
   - Affected: `ACTIVITIES_DATABASE_DESIGN.md` — “Membership transitions and capacity”; `ACTIVITIES_API.md` — “RPC catalog”; `ACTIVITIES_SECURITY_AND_RLS.md` — command matrix; `ACTIVITIES_TEST_PLAN.md` — “Concurrency and lifecycle”.

2. **The RPC set does not cover the full approved contract.** `update_activity` does not define an allowlist of editable fields or exact input/result shape; `get_activity_details` lacks a defined output shape and owner/approved-member location branch; the security matrix has no matching `get_activity_details` function-owner row. Draft deletion is missing even though the phase brief allows a host to delete an unpublished draft. `reschedule_activity` is only “if enabled” in the database design and is absent from the RPC list, although the existing `DATABASE_DESIGN.md` and `API_ARCHITECTURE.md` describe it as allowed before start. Either specify it consistently or explicitly retain the already-approved rule; do not silently drop it.
   - Affected: `ACTIVITIES_DATABASE_DESIGN.md` — “Activity lifecycle”; `ACTIVITIES_SECURITY_AND_RLS.md` — function-owner table; `ACTIVITIES_API.md` — “RPC catalog”; `ACTIVITIES_TEST_PLAN.md` — “Create/edit/publish”.

3. **Function/RLS privilege contracts remain descriptive rather than executable.** The proposed owner roles are appropriately `NOLOGIN`, `NOINHERIT`, and `NOBYPASSRLS`, but the documents do not specify exact per-table grants, policy roles/commands/USING/WITH CHECK conditions, trigger ownership, or the PostgreSQL 17 managed-role transfer and temporary `SET` membership cleanup pattern used by the identity migrations. Several policies need cross-table reads; those need a recursion/grant review or narrow helper/projection design. Do not use broad client policies to make a definer function work.
   - Affected: `ACTIVITIES_SECURITY_AND_RLS.md` — “Function-owner privilege boundaries”, “RLS policy rules”; `ACTIVITIES_TEST_PLAN.md` — “Schema and privilege assertions”; `ACTIVITIES_DATABASE_DESIGN.md` — “Migration dependencies and rollout”.

4. **Public profile fields in approved rosters need an explicit projection contract.** `activity_members` has a user FK, but the access matrix only says “approved participant fields”. Define which fields (for example, username/display name/avatar) an approved member or host can see and how the existing `profiles` RLS/column grants support that read. Avoid granting broader profile table access to solve roster lookup.
   - Affected: `ACTIVITIES_SECURITY_AND_RLS.md` — “Access matrix”, “RLS policy rules”; `ACTIVITIES_API.md` — “get_activity_details”; `ACTIVITIES_TEST_PLAN.md` — “RLS and exact-location privacy”.

5. **Audit retention is not actionable yet.** The docs require actor UUIDs to remain restricted pseudonymous data and reference later whole-record expiry, but the activity audit table contract does not specify `retention_class`, deadline, legal-hold/review metadata, or the restricted purge relation/function. Phase 0 requires class-specific retention periods and expiry outcomes to be approved before migration approval. Do not invent a duration in SQL.
   - Affected: `ACTIVITIES_DATABASE_DESIGN.md` — `activity_events` and `activity_member_events` rows, “Migration dependencies and rollout”; `ACTIVITIES_SECURITY_AND_RLS.md` — audit paragraph; `ACTIVITIES_TEST_PLAN.md` — “History and retries”.

6. **The error contract is not normalized.** `ACTIVITIES_API.md` lists `REQUEST_PENDING` and `REQUEST_ALREADY_APPROVED` without defining which RPC returns them, while its RPC table additionally uses `INVALID_CATEGORY`, `INVALID_ACTIVITY_TRANSITION`, and `ACTIVITY_NOT_ENDED`, which are absent from its common list. It omits errors implied by the security contract such as `MEMBERSHIP_NOT_ACTIVE` and `CAPACITY_BELOW_APPROVED` from some RPC rows. Define the complete machine-code catalog, SQLSTATE mapping and not-found-versus-forbidden behavior before coding.
   - Affected: `ACTIVITIES_API.md` — “Common contract”, “RPC catalog”; `ACTIVITIES_TEST_PLAN.md` — all negative-command tests.

## Minor issues

- The test plan is a useful coverage outline but is not a pgTAP suite, has no fixtures/assertion plan, and cannot run true concurrent transactions by itself. Keep the documented two-session test and later record runtime versus static results separately. (`ACTIVITIES_TEST_PLAN.md` — “Status and test setup”, “Concurrency and lifecycle”, “Runtime limits”.)
- `activity_images` is in the ERD/table list, but there is no Phase 2 Storage bucket/path, MIME/size, upload authorization, or cleanup contract in the four docs. Either include the minimal image metadata/Storage design and tests or defer images to the Storage phase without implying an upload API. (`ACTIVITIES_DATABASE_DESIGN.md` — “Tables and invariants”; `ACTIVITIES_SECURITY_AND_RLS.md` — “RLS policy rules”; `ACTIVITIES_TEST_PLAN.md` — “Schema and privilege assertions”.)
- The database design says “same-state retries return current state”; the API only specifies that for repeated join. Define no-op/retry behavior for leave, review, reopen, publish, cancel and complete, including whether a new idempotency key creates any audit row. (`ACTIVITIES_DATABASE_DESIGN.md` — “Activity lifecycle”; `ACTIVITIES_API.md` — “Common contract”, “RPC catalog”.)
- The activity design should explicitly repeat that blocks do not remove users from shared activities and do not filter shared-group messages, to keep this Phase 2 contract aligned with the approved product rule. (`ACTIVITIES_DATABASE_DESIGN.md` — “Membership transitions and capacity”; `ACTIVITIES_SECURITY_AND_RLS.md` — “Explicit non-scope”.)

## Missing dependencies

- **Phase 3 schema:** `actor_principals`, `idempotency_records`, `event_outbox`, the curated `activity_categories` catalogue, blocks and report taxonomy. The existing repo contains none of these tables.
- **Identity helper grants:** a narrowly scoped, reviewable forward-migration ACL for the activity command-owner roles to call `request_user_id()` and `is_eligible_active_user()`; no direct new grants on `auth.uid()` or broad `auth` schema access.
- **Retention contract:** approved retention classes, durations, legal-hold/review policy and whole-record expiry path for activity/member audit, idempotency and outbox records.
- **Storage contract if images ship in this phase:** private/public bucket decision, object key rules, MIME/size limits, RLS, signed-read policy and external cleanup behavior.
- **Database verification environment:** actual PostgreSQL 17 version and `security_invoker` support verified against the intended development project before migration approval.

## Conflicts with the three identity migrations

No table or column naming conflict is apparent: the activity design references `public.profiles(id)` and the existing `profile_private`-backed eligibility helper. All three migrations remain the source of truth for onboarding and must not be edited. The concrete integration conflict is helper EXECUTE ACL: activity-specific function owners are not currently allowed to call the two public helpers. The activity migration must add only reviewed role-specific grants and test that `anon`, `PUBLIC`, and unrelated application roles remain denied. It must not grant activity owners direct access to DOB, age decision fields, `auth.uid()`, or the managed `auth` schema.

The existing identity model admits `onboarding`, `active`, `suspended`, and `deletion_pending`; the proposed eligibility gate correctly requires active status plus server-established age eligibility. Account deletion later needs the documented activity FKs to be nullable or resolved before profile deletion, without deleting other members' audit history. This is a dependency to test in the later deletion phase, not a reason to weaken identity constraints.

## Required document changes

1. Freeze one rule for public activity reads in `published`, `cancelled`, and `completed` states; specify whether past/terminal records remain discoverable and which details remain public.
2. Make exact-location reads/writes consistent across the access matrix, RLS rules and API: draft host, published host, approved member, cancellation, completion and member leave. Specify one authorized mechanism and exact returned fields.
3. Add the Phase 3 dependency objects, FK contract, idempotency claim/hash/replay behavior, outbox uniqueness/delivery boundary, actor source and transaction boundaries to the migration plan.
4. Add start-time pending-request closure and explicit system/service transitions with actor principal and reason; include transition guards and tests.
5. Complete the RPC inventory with exact parameter/result shapes and privilege rows, including draft deletion, reschedule, activity detail projection, capacity update and start cleanup. Preserve already-approved lifecycle behavior.
6. Add executable role/table grant and RLS policy matrices, helper ACL extension requirements, owner transfer/revoke procedure, column projections, and non-recursive policy strategy.
7. Complete error-code catalog and idempotent no-op semantics.
8. Add retention metadata/purge dependencies and test assertions, with periods left as explicit pre-migration approvals.
9. Decide whether activity images are in scope now; if yes, document and test Storage controls, otherwise move them to their approved later phase.
10. Turn the test plan into pgTAP test cases with exact plan count after SQL is implemented, plus a reproducible two-session integration recipe.

## Implementation prerequisites

- Review and freeze the master architecture baseline; resolve the open terminal visibility and exact-location rules above.
- Complete Phase 0 product/privacy approvals already required by `IMPLEMENTATION_SEQUENCE.md`: explicit acceptance of DOB self-attestation as not independent identity/DOB verification, and approved class-specific retention/hold/expiry decisions. Keep collection of identity documents/additional personal data out of scope unless separately approved.
- Implement and test Phase 3 common primitives before activity tables/functions.
- Verify exact target identity, PostgreSQL 17, `security_invoker`, role privileges and migration history on the intended Mumbai development reference. A CLI environment label is not sufficient to establish the environment.
- Keep all existing identity migrations unchanged. Add new ACLs only in forward migrations with postflight catalog checks and pgTAP assertions.
- Keep conversation/chat, notifications, payment, waitlist, business hosting, friends, attendance and no-show out of this Phase 2 scope. Group chat remains a later MVP phase under the already approved sequence.

## Exact recommended implementation sequence

1. **Architecture decisions:** revise the four Phase 2 documents to close every critical/high ambiguity; review them alongside `DATABASE_DESIGN.md`, `SECURITY_AND_RLS.md`, `API_ARCHITECTURE.md`, and `IMPLEMENTATION_SEQUENCE.md`; record baseline approval. Do not change fixed MVP decisions.
2. **Phase 0 gates:** record DOB self-attestation acceptance, approve retention classes/durations/holds/expiry outcomes, verify PostgreSQL 17 and required database features, and confirm the exact development project.
3. **Phase 3 common primitives:** implement forward migration and tests for actor principals, idempotency, transactional outbox, categories, blocks and report taxonomy; verify role scopes and retention metadata before dependent activity FKs are added.
4. **Identity integration preflight:** specify and test the narrow helper EXECUTE ACL extension for activity owners while retaining the applied migrations' direct-auth restrictions; do not modify the three applied migrations.
5. **Activity schema:** implement tables, constraints, indexes and transition guards for activities, exact locations, memberships and histories; add RLS/grants before exposing any relation. Include images only if their Storage contract is ready.
6. **Transactional RPCs:** implement create/edit/delete-draft/publish/reschedule/capacity/join/leave/review/reopen/start-cleanup/cancel/complete/details projections with row-lock ordering, capacity checks, idempotency, audit and outbox writes in one transaction.
7. **Verification:** complete pgTAP (exact plan count), static SQL parsing, function/grant/policy catalog checks, two-session last-seat and approval races, identity regression suite, location/privacy tests, and deletion-FK review. Record actual runtime limitations without claiming unrun tests.
8. **Pinned dry run:** inspect remote migration history and run only a dry run explicitly pinned to `szpdrljduokiusrxsmnt`; verify its environment out-of-band and do not apply changes in this approval review.
9. **Human development approval:** present the concrete migration and test results for explicit approval before applying it to development. Only after development validation proceed to staging/production through the separately approved rollout.
