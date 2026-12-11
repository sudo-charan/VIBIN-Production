# VIBIN activities and memberships test specification

## Status and test harness

This is the concrete pre-implementation test specification. It is not a claim that pgTAP has run. After the migration exists, implement each named case as one or more pgTAP assertions in a transaction, declare an exact `plan(n)` derived from assertion count, call `finish()`, and end with `ROLLBACK`. Preserve the existing identity test file and its assertions unchanged. Run against PostgreSQL 17 with Supabase roles/Auth fixtures. The separate two-session tests below are required because pgTAP within one transaction cannot prove locking under concurrent connections.

Use three or more Auth users onboarded through `complete_onboarding`: eligible host H, eligible member A/B, plus onboarding, under-18, suspended and deletion-pending users. Seed active/inactive categories and exact-operation scheduler principal through reviewed Phase 3 fixtures. Execute read/write tests under `anon` and `authenticated` with the existing `request.jwt.claim.sub` setup convention. Do not insert directly into profiles or set age eligibility in test fixtures.

## Concrete pgTAP cases

Assertions may use `ok/is/isnt/is_empty/throws_ok`, catalog queries and `set_config`; use `throws_ok(sql,sqlstate,message,description)` for domain errors. The final test SQL must enumerate exact assertions and an exact plan. Case IDs below become assertion descriptions.

Illustrative assertions after fixture IDs are loaded (the executable suite will use its fixture variables/helpers and still declare the counted plan):

```sql
SELECT throws_ok(
  $$ SELECT public.join_activity('<full-activity-uuid>'::uuid, '<key-uuid>'::uuid) $$,
  'P0001', 'ACTIVITY_FULL', 'join.full_new_user'
);

SELECT is(
  (SELECT count(*)::integer FROM public.activity_members
   WHERE activity_id = '<activity-uuid>'::uuid AND status = 'approved'),
  1,
  'join.host_excluded_count: exactly one approved seat is consumed'
);

SELECT ok(
  NOT pg_catalog.has_table_privilege('authenticated','public.activity_locations','SELECT'),
  'venue.no_direct_select'
);
```

### Schema, migration integration, grants and policies

1. `schema.pg17`: server version number is in PostgreSQL 17 range.
2. `schema.expected_tables`: all Phase 2 activity/member tables, key constraints and FK delete actions exist. Do not assert that later Phase 5/Storage tables remain absent when the full migration chain is tested.
3. `schema.activity_rls_enabled`: RLS is enabled on categories, activities, locations, memberships and both audit tables.
4. `schema.no_force_owner_bypass`: activity function owners are non-login, no-inherit, no-bypass-RLS, not table owners, and not members of API roles.
5. `schema.identity_migrations_unchanged_contract`: expected profile/private columns and identity helper owners/search paths remain compatible.
6. `acl.request_user_id_scope`: only the documented onboarding/policy/activity-owner roles can execute `request_user_id()`; no PUBLIC/anon/authenticated/service_role/direct auth grant expansion.
7. `acl.eligibility_helper_scope`: authenticated and the four approved command/read owners can execute `is_eligible_active_user()`; anon/PUBLIC/unrelated roles cannot. `can_read_activity_profile(uuid)` is executable only by `vibin_activity_read_owner`, not by authenticated/anon/service_role.
8. `acl.no_auth_schema_access`: activity owners have no `USAGE` on `auth` and no `EXECUTE` on `auth.uid()`.
9. `acl.client_no_mutation`: anon/authenticated have no INSERT/UPDATE/DELETE on activity/location/member/audit/idempotency/outbox tables.
10. `acl.exact_location_no_direct_read`: authenticated has no SELECT on `activity_locations`.
11. `acl.audit_immutable`: command owners have no UPDATE/DELETE on audit rows; retention role only has whole-row DELETE and dependency SELECT.
12. `acl.rpc_execute_matrix`: each RPC has only its documented authenticated or registered-worker EXECUTE grant; all helpers are denied to PUBLIC/anon.
13. `rls.policy_inventory`: catalog assertions match each policy's relation, command, role, USING and WITH CHECK contract in `ACTIVITIES_SECURITY_AND_RLS.md`.
14. `rls.no_client_true_policy`: no permissive `USING (true)`/`WITH CHECK (true)` policy applies to anon, authenticated or service_role.
15. `rls.helper_search_paths`: exposed SECURITY DEFINER RPCs have approved non-login owner and fixed search path.

### Input validation, draft management and lifecycle

16. `auth.create_eligible_host`: eligible onboarded host creates a draft and is both host and creator.
17. `auth.no_identity_spoof`: caller cannot supply actor/host/creator/age/eligibility/moderation actor or `featured_at`; client/command-owner write grants exclude the editorial field.
18. `auth.reject_onboarding`: onboarding host create/publish returns `PROFILE_NOT_ELIGIBLE` / SQLSTATE `42501`.
19. `auth.reject_underage`: under-18 user cannot create/join; no activity/member row is written.
20. `auth.reject_suspended_deletion_pending`: suspended and deletion-pending users cannot access protected reads or mutate.
21. `input.title_bounds`: blank, too short and over-limit title rejected; boundary lengths accepted.
22. `input.description_bounds`: blank and over-limit description rejected; allowed boundaries accepted.
23. `input.instructions_bounds`: oversized instructions rejected.
24. `input.date_interval`: past create start, end <= start, and invalid reschedule interval rejected.
25. `input.timezone`: invalid timezone rejected; valid IANA timezone accepted.
26. `input.capacity_bounds`: zero/negative/over-approved maximum rejected; valid bounds accepted.
27. `input.join_policy`: unsupported/null policy rejected; automatic/manual accepted.
28. `input.location_coordinates`: invalid latitude/longitude or unpaired coordinate rejected.
29. `input.category_active`: inactive/nonexistent category rejected; active category accepted.
30. `draft.host_only`: unrelated eligible user cannot read, edit, publish or delete a draft.
31. `draft.edit_allowed_fields`: host changes allowed draft fields; actor/ownership/status cannot be patched.
32. `draft.delete_preserves_audit`: host deletes draft; activity/location removed; detached `draft_deleted` event and outbox survive; no member existed.
33. `publish.valid`: host publishes valid draft; timestamps and join policy persist; one activity event/outbox row.
34. `publish.nonhost_denied`: non-host publish is forbidden without disclosing private draft fields.
35. `publish.invalid_transition`: published/cancelled/completed row cannot be published again except same-state no-op behavior.
36. `publish.policy_frozen`: host cannot change join policy after publish.
37. `lifecycle.cancel_draft`: host may cancel draft with reason; unauthorized caller denied.
38. `lifecycle.cancel_published`: host cancels published event; all pending/approved rows become cancelled atomically and access revokes.
39. `lifecycle.cancel_noop`: already-cancelled same-key and new-key retry return current result without duplicate audit/outbox.
40. `lifecycle.complete_time_gate`: completion before end returns `ACTIVITY_NOT_ENDED` / SQLSTATE `55000`.
41. `lifecycle.complete_pending`: completion at/after end transitions pending to rejected with `activity_completed`; approved rows stay approved but exact venue is revoked.
42. `lifecycle.terminal_immutable`: cancelled/completed cannot return to published or transition to another terminal state.
43. `lifecycle.start_cleanup_principal`: wrong/generic service principal cannot run start cleanup; scoped scheduler before start gets `ACTIVITY_NOT_STARTED`.
44. `lifecycle.start_cleanup_pending`: at/after start, scheduler rejects every pending row with `activity_started`, records one member event/outbox per row, leaves approved rows and activity status unchanged.
45. `lifecycle.start_cleanup_idempotent`: repeated run produces no duplicate events/outbox; zero pending result is stable.
46. `lifecycle.reschedule_boundary`: host reschedules only before prior start, new start future, preserves memberships, emits one audit/outbox; at/after old start denied.
47. `lifecycle.capacity_change`: host changes capacity only before start and not below approved count; no member is demoted.

### Membership policy, history and capacity rules

48. `join.automatic_approved`: eligible non-host joins automatic activity and becomes approved.
49. `join.manual_pending`: eligible non-host joins manual activity and becomes pending.
50. `join.host_denied`: host cannot self-join and consumes no seat.
51. `join.host_excluded_count`: approved count and availability count approved participants only.
52. `join.pending_does_not_reserve`: manual pending member does not change approved count/availability.
53. `join.full_new_user`: full new join returns `ACTIVITY_FULL` / `P0001` with no partial rows/events.
54. `join.full_rejoin`: full cancelled-member rejoin returns `ACTIVITY_FULL`.
55. `join.repeat_pending_approved`: repeated join is no-op with current result and no duplicate event/outbox.
56. `join.rejected_needs_reopen`: member retry of rejected row returns `EXPLICIT_REOPEN_REQUIRED`.
57. `join.cancelled_reuses_row`: rejoin reuses same `(activity_id,user_id)` row and follows current policy.
58. `membership.leave_before_start`: pending/approved member may leave before start; seat frees and history preserves prior approval.
59. `membership.leave_at_start`: leave at/after start denied.
60. `membership.leave_noop`: already-cancelled leave is no-op; rejected/no-row leave returns `MEMBERSHIP_NOT_ACTIVE`.
61. `review.host_only_manual`: only current host reviews pending row and only for manual policy.
62. `review.self_approval_denied`: host cannot approve self.
63. `review.wrong_state`: non-pending target returns `REQUEST_NOT_PENDING`.
64. `review.capacity_recheck`: approval rechecks capacity under activity lock; full returns `ACTIVITY_FULL`.
65. `review.repeat_decision`: same final host decision is no-op, no duplicate event/outbox.
66. `reopen.host_reason`: only host with allowlisted reason can explicitly reopen rejected member.
67. `reopen.policy`: manual reopens to pending, automatic to approved; repeat a just-completed reopen with a new key is a no-op without a duplicate transition/outbox row, while other non-rejected state returns `REQUEST_NOT_REJECTED`.
68. `reopen.capacity_time`: full/cancelled/started activity rejects reopen.
69. `membership.transition_guard`: direct invalid member state changes are rejected, including bypass attempts from client roles.
70. `history.one_event_per_transition`: each actual membership transition has one event with exact from/to, actor type/ID, reason and timestamp.
71. `history.activity_event_per_command`: each state-changing activity command creates one event linked to one successful idempotency row; lifecycle from/to statuses are exact and status-neutral edit/reschedule/capacity rows have both status fields NULL.
72. `history.no_failure_event`: failed command has no committed idempotency success, audit or outbox side effect.

### Idempotency and outbox

73. `idempotency.same_key_same_hash`: saved successful response is returned; state/events/outbox unchanged.
74. `idempotency.same_key_changed_hash`: returns `IDEMPOTENCY_CONFLICT` / `23505`; no second side effect.
75. `idempotency.concurrent_claim`: concurrent same key waits, then returns the committed result; winner rollback lets waiter claim.
76. `idempotency.failure_not_cached`: validation/capacity failure rolls back claim and later retry re-evaluates.
77. `idempotency.actor_server_derived`: caller cannot spoof user/system/service actor or operation.
78. `outbox.unique_command_event`: command/type/aggregate/ordinal uniqueness prevents duplicate outbox record.
79. `outbox_payload.no_pii`: payloads exclude exact location, DOB, profile contact, report details and message body.
80. `outbox.delivery_worker_scope`: only mapped trusted worker can lease/ack; stable UUID supports at-least-once dedupe.
81. `outbox.pending_not_purged`: pending/leased/unresolved rows cannot be purged by retention principal.

### Read visibility, profiles and exact venue

82. `read.anon_denied`: anonymous cannot read categories/activity/member/history/exact data or call user RPCs.
83. `read.ineligible_denied`: onboarding/under-18/suspended/deletion-pending user cannot read protected projections.
84. `read.published_public_projection`: eligible user reads public fields for published activity; exact fields absent.
85. `read.terminal_visibility`: eligible user reads public fields by ID for cancelled/completed, but neither appears in discovery. This is conditional on product-owner approval.
86. `read.discovery_only_published`: keyset discovery excludes drafts, cancelled/completed and ended activities.
87. `read.draft_host_only`: host sees own draft; unrelated user receives not-found result.
88. `read.host_roster`: host sees pending queue and approved roster with only username/display_name/avatar_path.
89. `read.approved_roster`: currently approved participant sees approved roster only with the approved fields.
90. `read.applicant_privacy`: pending/rejected/left user cannot see other applicants or host moderation data.
91. `venue.draft_host_read_write`: draft host can read/update exact venue only through RPC.
92. `venue.published_host_read`: host reads exact venue; cannot update after publish.
93. `venue.published_approved_read`: current approved member reads exact venue.
94. `venue.pending_rejected_denied`: pending and rejected applicants cannot read exact venue.
95. `venue.leave_revokes`: leave/cancel revokes exact access immediately.
96. `venue.rejoin_restores_only_approved`: rejoin under manual pending has no access until approved.
97. `venue.cancel_complete_revokes`: cancellation/completion revoke participant access while host retains it. Conditional on owner approval.
98. `venue.no_direct_select`: PostgREST direct SELECT on `activity_locations` is denied.
99. `projection.no_private_columns`: public/detail output omits DOB, exact coordinates unless allowed, actor IDs, moderation and unapproved profile fields.
100.  `profile.roster_columns_only`: activity read owner can select only id/username/display_name/avatar_path from profiles and no private profile data.

### Retention

101. `retention.required_metadata`: every event/idempotency/outbox row has retention class/deadline, hold and review fields.
102. `retention.hold_blocks_purge`: active hold prevents purge.
103. `retention.order`: audit expiry precedes idempotency deletion; outbox must resolve and expire first; FK references are checked.
104. `retention.no_actor_rewrite`: no role/function can update actor IDs; purger deletes whole expired rows only.
105. `retention.duration_not_hardcoded`: no unapproved duration default is embedded in migration/function.

The exact `plan(n)` is set when these cases are translated into SQL assertions; a case may require multiple assertions, so do not claim `plan(105)` until counted in the executable suite.

## Separate two-session concurrency plan

Use two independent `psql` sessions against the same PostgreSQL 17 development database after fixtures are committed. Create a published automatic activity with capacity one and two eligible members. Configure each session's authenticated role and subject using the existing test convention. Do not use a single pgTAP transaction for this proof.

**Last-seat join:**

```sql
-- Session A
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '<member-A-uuid>', true);
SELECT public.join_activity('<activity-uuid>', '<key-A-uuid>');
-- Keep transaction open; the activity row lock remains held.
```

```sql
-- Session B, while A remains open
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '<member-B-uuid>', true);
SELECT public.join_activity('<activity-uuid>', '<key-B-uuid>');
-- This call must wait on the activity row lock.
```

Commit Session A. Session B then returns `ACTIVITY_FULL`; roll back its failed transaction. Verify exactly one approved member and count does not exceed capacity. Repeat with manual activity, two pending rows and the host concurrently approving both; at most one approval succeeds. Repeat races against capacity reduction and cancellation; every operation must serialize on activity first, member second. Capture `pg_stat_activity`/lock wait evidence and SQLSTATEs. Also run same-key/same-hash calls in two sessions: one committed effect/outbox event, identical saved result to both callers.

## Execution and reporting

Run the existing identity suite unchanged and the activity pgTAP suite on PostgreSQL 17. Separately run the two-session suite. Report parser/static checks, pgTAP runtime, concurrency runtime, remote dry run and target reference separately. A dry run does not prove SQL execution, RLS correctness or concurrency safety. Do not apply a migration during architecture remediation.
