# VIBIN open product, privacy, security and infrastructure decisions

Status: decision register for product-owner and designated security/privacy/infrastructure review. Nothing in the recommendation column is approved by being written here. No migration or Supabase configuration change is authorized by this document.

## Already-settled MVP constraints

Preserve the approved scope: India-first, 18+; public, free activities hosted by individuals; automatic/manual membership approval; host excluded from capacity; approved members alone consume capacity; no waitlists; no friends-only activities; no business hosting, payments, attendance/no-show tracking, friendship/follow features or direct messages; activity group chats only; blocks do not remove people from shared activities or hide shared-group messages. The product owner previously explicitly approved DOB self-attestation. Record that approval in the launch decision record; it is not independent identity/DOB verification. No stronger verification or collection of identity documents is implied.

The options below are alternatives for decisions that remain open. Recommendations are not defaults and must not be implemented until the required approver records a choice.

## Product and privacy decisions

### P-01 — Public visibility after cancellation or completion

- **Unresolved question:** May any eligible user open a cancelled/completed activity by ID and see its public fields, and for how long? Should those records disappear immediately, remain available only to participants/host, or remain publicly readable while excluded from discovery?
- **Why it matters:** Controls activity RLS/detail RPCs, cached links, post-event privacy and retention. The activity documents propose public-by-ID access but explicitly await owner confirmation.
- **Options and consequences:**
  1. **Public by ID indefinitely (recommended):** simple shared-link/history behavior; leaves activity text and coarse location available longer.
  2. **Public by ID for a configured period:** supports short-term follow-up; needs a duration, cleanup and consistent treatment of cached/client-held copies.
  3. **Host/participants only after termination:** reduces public exposure; external links stop working for unrelated users and requires participant authorization for historical detail.
  4. **Hide terminal records from all ordinary clients:** strongest minimization; users lose normal cancellation/completion context and support needs another route.
- **Approval:** Explicit product-owner approval required; if time-bounded, specify the period.
- **References:** `ACTIVITIES_DATABASE_DESIGN.md` §Visibility and projections; `ACTIVITIES_API.md` §Exact-location and visibility API behavior; `ACTIVITIES_TEST_PLAN.md` case `read.terminal_visibility`; remediation §Explicit decisions.

### P-02 — Exact venue lifecycle access

- **Unresolved question:** Confirm exact-address/coordinate access for the host and approved participants during draft, published, cancelled, completed, after leaving, and after rejoining. Existing Phase 2 documents propose host access in all states, participant access only while published and approved, and immediate loss on cancellation/completion/leave.
- **Why it matters:** A backend read-policy decision; frontend hiding cannot protect venue data already returned.
- **Options and consequences:**
  1. **Adopt the Phase 2 matrix as written (recommended):** host reads own draft/published/terminal venue; approved participant reads only while published; leave/cancel/complete revokes participant reads immediately; rejoin restores only after approval. Limits exposure but may make post-event directions unavailable to participants.
  2. **Allow approved participants a post-event access window:** preserves follow-up access; requires a precise duration, terminal-state policy and tests, and extends sensitive-location exposure.
  3. **Allow participants access after completion but not cancellation/leave:** distinguishes expected events from cancelled/left membership; has more states and operational complexity.
  4. **Revoke host access at terminal state:** minimizes retained venue exposure; host loses their own event details after cancellation/completion.
- **Approval:** Explicit product-owner and privacy/security approval required.
- **References:** `ACTIVITIES_DATABASE_DESIGN.md` §Exact venue access; `ACTIVITIES_SECURITY_AND_RLS.md` §Exact venue authorization matrix; `ACTIVITIES_API.md` §Exact-location and visibility API behavior; test cases `venue.*`.

### P-03 — Public location precision and venue-name handling

- **Unresolved question:** Which location fields are safe for public discovery? The general database design lists `venue_name` among public location-summary fields, while the product rule restricts exact venue details to host/approved participants. A named venue can itself reveal the exact location.
- **Why it matters:** Avoids an exact-location leak through activity cards, search, share links, image metadata or Realtime payloads.
- **Options and consequences:**
  1. **Public locality/city/region only; venue name/address/precise coordinates private (recommended):** strongest consistent default; less specific discovery.
  2. **Host chooses whether to publish a venue name:** more useful detail; requires clear warning, per-activity flag and distinction between venue name and address.
  3. **Publish venue names from an approved public-place catalogue:** supports discovery without arbitrary home/private addresses; requires catalogue/provider and content-review operation.
- **Approval:** Explicit product-owner/privacy approval required. Until approved, use coarse public areas only in all projections.
- **References:** `DATABASE_DESIGN.md` §Activities; `ACTIVITIES_DATABASE_DESIGN.md` §Visibility and projections / §Exact venue access; `ACTIVITIES_SECURITY_AND_RLS.md` §Client projection matrix.

### P-04 — Activity input limits

- **Unresolved question:** Approve or revise title 3–100 characters, description 1–5,000, instructions up to 3,000, and capacity 1–500. Other public strings and image counts also need explicit maxima before schema/API freeze.
- **Why it matters:** Database constraints, UI validation, abuse controls, storage/query sizing and test boundaries must agree.
- **Options and consequences:**
  1. **Adopt proposed bounds (recommended):** avoids more architecture work; accepted values become product constraints.
  2. **Set tighter/looser explicit bounds:** tailor mobile content and event scale; every DB/RPC/UI/test/client schema must change together.
  3. **Leave one or more fields unbounded:** not recommended; raises storage, abuse and performance risk and is not implementation-ready.
- **Approval:** Explicit product-owner approval required for user-visible limits, especially capacity.
- **References:** `ACTIVITIES_DATABASE_DESIGN.md` §Tables and invariants; `ACTIVITIES_API.md` §RPC inventory; remediation §Explicit decisions.

### P-05 — Curated activity-category catalogue

- **Unresolved question:** Approve the initial category names, grouping, stable slugs, sort order, icon keys, locale behavior, and process for deactivating/merging a category already used by activities. The brief contains suggested groups; the Phase 2 remediation intentionally did not seed them.
- **Why it matters:** Categories are stored data, affect activity creation/discovery/filtering, and should not be hardcoded differently across clients.
- **Options and consequences:**
  1. **Approve one curated launch list from the brief (recommended):** consistent browse/create experience; requires an owner for catalogue changes and migration seed review.
  2. **Launch with a smaller list and add categories later:** simpler curation; some valid activities may lack a suitable category.
  3. **Allow user-defined categories:** not recommended and changes the curated taxonomy/moderation/search model.
- **Approval:** Explicit product-owner approval required for seed values and taxonomy owner.
- **References:** `DATABASE_DESIGN.md` §Activities; `ACTIVITIES_DATABASE_DESIGN.md` §Phase 3 dependencies; `IMPLEMENTATION_SEQUENCE.md` Phase 3.

### P-06 — Interest catalogue and profile interest rules

- **Unresolved question:** Approve the interest values/localization, selection minimum/maximum, whether interests are optional, and how inactive interests are represented on existing profiles. The schema calls for curated interests but does not define the catalogue or selection limits.
- **Why it matters:** Onboarding/profile UX, data quality and profile privacy depend on these rules.
- **Options and consequences:**
  1. **Curated, optional interests with owner-controlled catalogue (recommended):** lower onboarding friction; users may have no interests and catalogue maintenance remains needed.
  2. **Require a bounded number:** improves discovery signal; adds signup friction and requires an explicit bound.
  3. **Defer interests from first release:** simplifies launch; profile specification is incomplete until a later release.
- **Approval:** Explicit product-owner approval required for requirement and bounds; taxonomy owner approval for seed values.
- **References:** `DATABASE_DESIGN.md` §Identity and interests; product brief §Authentication/onboarding and §User profiles.

### P-07 — Public profile visibility and fields

- **Unresolved question:** Which profile fields may any eligible user view, which are visible only to an activity host/approved roster, and whether profile lookup/search is supported outside an activity? The roster projection is defined, but full public-profile discovery and interests visibility are not.
- **Why it matters:** Profiles include personal and location context; broad profile RLS can expose data beyond the activity relationship.
- **Options and consequences:**
  1. **No public directory; expose minimal profile only in authorized activity contexts (recommended):** least exposure; users cannot browse profiles independently.
  2. **Eligible-user profile lookup with an explicit allowlist:** supports social context; increases profile discoverability and requires abuse/report/block controls.
  3. **Public profiles to all visitors:** widest reach; materially increases privacy and scraping risk and conflicts with protected-projection assumptions unless separately approved.
- **Approval:** Explicit product-owner and privacy/security approval required. The already documented roster allowlist (`username`, `display_name`, `avatar_path`) remains the ceiling for roster queries until a different projection is approved.
- **References:** `DATABASE_DESIGN.md` §Identity and interests; `ACTIVITIES_SECURITY_AND_RLS.md` §Client projection matrix; `SECURITY_AND_RLS.md` §Profiles and personal data.

### P-08 — Nearby discovery and location permissions

- **Unresolved question:** Does “nearby” mean city/locality filtering only, opt-in one-time coarse device location, or radius-based search on approximate activity coordinates? Define default city source, radius bounds and fallback. Continuous tracking is excluded from MVP.
- **Why it matters:** Determines permission prompts, location data collection, query/index needs, privacy notices and whether approximate coordinates are stored.
- **Options and consequences:**
  1. **City/locality selection only (recommended for first release):** no device-location permission or location history; less precise “nearby” ranking.
  2. **Optional one-time coarse location used only for a query:** improves nearby results; requires explicit permission UX and guarantees that the user’s coordinate is not retained in logs.
  3. **Store approximate activity coordinates and search within an approved radius:** useful distance results; requires coordinate precision, radius, public projection and disclosure choices.
- **Approval:** Product-owner/privacy approval required for data collection, defaults and radius. No continuous tracking without a new approval.
- **References:** `DATABASE_DESIGN.md` §Internationalization and discovery; `ACTIVITIES_DATABASE_DESIGN.md` §Tables and invariants; product brief §Activity discovery / §Explicit MVP exclusions.

### P-09 — Block behavior where MVP has no direct-contact feature

- **Unresolved question:** Blocks are defined not to affect shared activities or group messages, while the MVP excludes direct messages and friendships. Identify the MVP action a block actually prevents (for example, future invitation/contact affordances) and decide whether it affects new activity join requests or host review.
- **Why it matters:** An inert block button would mislead users; making blocks prevent joins or reveal block state changes the existing shared-activity product rule.
- **Options and consequences:**
  1. **Implement block storage/manage/unblock and apply only to explicitly enumerated future direct-contact actions; disclose no effect on activity join or shared chat (recommended):** preserves approved rule but offers limited immediate protection in MVP.
  2. **Defer the user-facing block control until an affected contact action exists:** avoids a misleading control; delays the safety feature named in the MVP list.
  3. **Make block prevent new shared-activity participation:** stronger separation; changes the current “shared activity unaffected” rule and needs explicit reapproval and moderator/host behavior.
- **Approval:** Explicit product-owner approval required for MVP behavior. Do not alter shared membership/chat behavior without a separate approval.
- **References:** `DATABASE_DESIGN.md` §Safety; `REALTIME_ARCHITECTURE.md` §Revocation, blocks, and privacy; product brief §Safety and moderation.

### P-10 — Reportable targets, reasons and reporter feedback

- **Unresolved question:** The database design allows reports of users or activities, but the brief also requires reporting inappropriate content; there is no direct-message feature, but group messages are content. Approve target types (user, activity, group message, profile/media, other), reason codes, details limits, duplicate-report behavior, and what status/response the reporter sees.
- **Why it matters:** A message report needs a stable target and authorized moderator projection without exposing message content to unrelated users; taxonomy drives schema, RLS, moderation and retention.
- **Options and consequences:**
  1. **Report users, activities and activity-group messages with curated reasons (recommended):** covers stated safety scope; requires message-target lifecycle and moderation access rules.
  2. **Users and activities only:** simpler schema; does not fulfill the “inappropriate content” use case for a specific message.
  3. **Generic content target registry:** extensible; more complex and risks overbroad target authorization.
- **Approval:** Explicit product-owner and safety/moderation approval required for target taxonomy, reason list and reporter-visible status. Legal/privacy review required for report content handling.
- **References:** `DATABASE_DESIGN.md` §Safety; `SECURITY_AND_RLS.md` §Reports, blocks, and notifications; product brief §Safety and moderation.

### P-11 — Activity media launch timing and public/private delivery

- **Unresolved question:** The product brief includes optional activity images, while the Phase 2 docs defer Storage. Confirm whether image upload is required at first MVP launch or may follow the initial database-backed activity flow. Approve activity-image public access, avatar read authorization, allowed formats/sizes/count, transformation/metadata removal and deletion behavior.
- **Why it matters:** Public buckets are readable by anyone; private buckets need signed reads and authorization. Account deletion and activity deletion must clean Storage outside SQL.
- **Options and consequences:**
  1. **Defer uploads until the Storage contract is implemented, but include images before claiming full MVP completion (recommended):** keeps initial activity schema/security smaller; image capability arrives later in sequence.
  2. **Implement full Storage contract before activity launch:** complete visual product; increases migration/policy/worker/test dependencies.
  3. **Use public activity objects and private profile objects with signed reads:** simplest public activity delivery; public activity images cannot be made secret after their URL is known.
  4. **Keep all objects private with authorized signed reads:** stronger access control; more URL refresh/expiry and cache behavior.
- **Approval:** Explicit product-owner/privacy/security approval required for launch timing and visibility. Storage contract review is required before bucket creation.
- **References:** `ACTIVITIES_SECURITY_AND_RLS.md` §Activity images and Storage: deferred; `SECURITY_AND_RLS.md` §Storage authorization; `IMPLEMENTATION_SEQUENCE.md` Phase 9.

### P-12 — Featured activity authority and public-content controls

- **Unresolved question:** Define whether `featured_at` is used at launch, who may set it, and what content review/report response applies to public titles, descriptions, venue names and uploaded media.
- **Why it matters:** `featured_at` is editorial-controlled and public user content has safety implications; the current docs do not define a launch content-moderation gate.
- **Options and consequences:**
  1. **No featured ordering at first launch; chronological/category discovery plus user reporting (recommended):** removes an undefined privileged write and ranking system; gives less editorial curation.
  2. **Trusted editorial role sets `featured_at`:** supports curation; requires a named role, process and audit.
  3. **Automated ranking/moderation:** may scale later; adds vendor/privacy/appeal and false-positive handling and conflicts with deferred recommendation ranking unless separately approved.
- **Approval:** Product-owner approval for curation; security/moderation owner approval for privileged role and workflow.
- **References:** `ACTIVITIES_SECURITY_AND_RLS.md` §Client projection matrix; `DATABASE_DESIGN.md` §Activities; product brief §Explore and §MVP exclusions.

## Retention, legal and account decisions

### R-01 — Retention schedule and end-of-life outcomes

- **Unresolved question:** Approve a duration, retention purpose, access level and expiry disposition for every row class below. Define whether each class is deleted, irreversibly anonymized, archived under restricted access, or retained under a documented exception. Do not infer periods from chat-read access or retry windows.
- **Why it matters:** Stable actor UUIDs remain pseudonymous personal/operational data while linkable; outbox and FK dependencies prevent safe deletion until resolved. The schemas deliberately require `retain_until` without inventing dates.
- **Required schedule entries:** activity and membership audit events; idempotency full results, retry window and tombstones; delivered/terminal and unresolved outbox rows; reports and report moderation/retention events by ordinary/serious class; account-deletion requests/events; message bodies and message metadata/conversation rows; Auth/security/Realtime and application logs; profile/activity Storage objects and deletion-failure metadata.
- **Options and consequences:**
  1. **Class-specific minimum periods tied to a documented purpose, with whole-row deletion when no legal hold/dependency remains (recommended):** minimizes data while preserving required evidence; requires owner-maintained schedules and dependency-aware jobs.
  2. **Long uniform retention:** operationally simpler; increases privacy exposure and is not justified for every class.
  3. **Indefinite retention:** easiest for audit replay; not recommended because linkable records accumulate and the existing architecture rejects assuming indefinite retention.
  4. **Archive then source purge:** supports restricted historical investigation; requires an archive system, access control, encryption, audit and independent expiry workflow.
- **Approval:** Explicit product/privacy owner approval required for each class and period; legal counsel approval where applicable. No durations are proposed here.
- **References:** `DATABASE_DESIGN.md` §§Deletion and retention / Audit identifiers, privacy classification, and retention; `ACTIVITIES_DATABASE_DESIGN.md` §Retention and expiry; `SECURITY_AND_RLS.md` retention policies; `IMPLEMENTATION_SEQUENCE.md` Phase 0.

### R-02 — Legal-hold authority and review

- **Unresolved question:** Which roles may place/release a hold; qualifying reasons; minimum recorded justification; reviewer independence; review frequency/deadline; escalation on overdue review; and behavior when a hold has no end date.
- **Why it matters:** Holds block deletion and can extend retention of reports, identifiers, messages, outbox references and deletion records. An unrestricted hold becomes indefinite retention.
- **Options and consequences:**
  1. **Named moderator/privacy roles, mandatory reason, review due date and audited set/release with periodic review (recommended):** accountable and testable; needs staffing and operational process.
  2. **Legal/privacy-only holds:** narrower authority; may delay urgent safety preservation.
  3. **Moderator self-service without scheduled review:** faster; risks unnecessary or permanent holds.
- **Approval:** Explicit privacy/legal/security owner approval required; product owner records policy but must not substitute for legal advice.
- **References:** `DATABASE_DESIGN.md` §Safety and §Audit identifiers; `ACTIVITIES_DATABASE_DESIGN.md` §Retention and expiry; `SECURITY_AND_RLS.md` §§Reports, blocks, and notifications / retention.

### R-03 — Ordinary and serious-incident report handling

- **Unresolved question:** Define incident classification criteria, who can classify/reclassify, access escalation, required justification, review frequency, reporter communication, appeals/corrections, and serious-incident extension process. Retention periods are covered by R-01.
- **Why it matters:** The current design allows serious reports to be held longer but does not define who decides or what qualifies; report contents may include sensitive allegations and personal data.
- **Options and consequences:**
  1. **Role-separated triage with a second-person review for serious classification/extension (recommended):** stronger oversight; slower response and requires staffing.
  2. **Single authorized moderator classification with audit and later review:** quicker; weaker check against over-retention.
  3. **No separate serious class at launch:** simpler; may be insufficient for incident preservation and would require changing the retention model.
- **Approval:** Product/safety owner and privacy/legal review required.
- **References:** `DATABASE_DESIGN.md` §Safety; `SECURITY_AND_RLS.md` §Reports, blocks, and notifications; `IMPLEMENTATION_SEQUENCE.md` Phase 8.

### R-04 — Account-deletion reauthentication and request throttling

- **Unresolved question:** Define the recency/authentication strength required before Stage A deletion request, user-facing cancellation/withdrawal window if any, request throttling values, failed-cleanup escalation and user support path. Existing docs require “recent reauthentication” but set no policy or numeric values.
- **Why it matters:** Prevents account takeover deletion and request abuse; after `deletion_pending`, access is gated and external cleanup may be irreversible.
- **Options and consequences:**
  1. **Require recent email/password reauthentication, no withdrawal after processing begins, explicit confirmation and endpoint rate limit (recommended):** clear security boundary; users need password access and support for lost access.
  2. **Email re-verification/one-time link:** works without password re-entry; depends on secure email delivery and link expiry/replay controls.
  3. **Allow a short, defined cancellation window before Stage B:** reduces mistaken requests; delays deletion and needs a race-safe cancellation rule.
- **Approval:** Explicit product-owner and security/privacy approval required; set actual time/rate values during security configuration review, not by guess.
- **References:** `DATABASE_DESIGN.md` §Deletion and retention; `SECURITY_AND_RLS.md` §Per-function privilege contract and account deletion rules.

### R-05 — Actor identifier and pseudonymous audit retention

- **Unresolved question:** Confirm product/privacy acceptance that retained user Auth UUIDs in audit/idempotency references remain restricted pseudonymous data (not anonymous) until whole-record expiry, and that support/host views never expose actor UUIDs. The architecture has selected raw Auth UUID attribution, but duration and post-deletion linkability remain open under R-01.
- **Why it matters:** Drives deletion promises, database FKs, evidence retention and access logging.
- **Options and consequences:**
  1. **Keep restricted UUID attribution through the approved minimum audit period, then purge whole dependent records (recommended):** supports accountability and exact actor checks; requires strict access and retention controls.
  2. **Use keyed pseudonymous actor references:** reduces direct Auth UUID reuse; adds mapping/key rotation and complicates identity checks, audit correlation and incident response.
  3. **Remove actor attribution during account deletion:** simplifies linkability but conflicts with immutable audit design and may impair accountability; requires redesign, not an update to existing rows.
- **Approval:** Explicit privacy/security owner approval; architecture review required before changing actor representation.
- **References:** `DATABASE_DESIGN.md` §Audit identifiers, privacy classification, and retention; `ACTIVITIES_DATABASE_DESIGN.md` §Phase 3 dependencies / §Retention and expiry.

## Security and infrastructure decisions

### S-00 — India user-data processing in Tokyo production

- **Unresolved question:** Confirm with qualified privacy/legal review whether the mandated Tokyo production region and any cross-region support/backup/log processing are acceptable for the India-first MVP's profile, activity, message, report and audit data, and document applicable notice/transfer safeguards. Preserve the instructed Mumbai development and Tokyo production separation unless the owner separately changes it.
- **Why it matters:** Region affects data access, backup/replication and incident response. A cloud region name alone does not determine legal compliance or data-residency obligations.
- **Options and consequences:**
  1. **Keep Tokyo production after documented privacy/legal assessment and approved safeguards (recommended under the current fixed product instruction):** preserves the approved environment placement; launch remains blocked if assessment identifies an unresolved requirement.
  2. **Do not store real-user data in production until the assessment is complete:** safest interim state; delays production launch.
  3. **Change production region only after an explicit product-owner decision informed by legal review:** may address a requirement; changes the fixed environment decision and requires infrastructure re-provisioning/reverification.
- **Approval:** Privacy/legal and product-owner approval required before production data or launch; no region/configuration changes are authorized here.
- **References:** product brief §Initial market / Database safety; `IMPLEMENTATION_SEQUENCE.md` §Phase 1 / Phase 10; environment checklist.

### S-01 — Development/staging/production identity map

- **Unresolved question:** Record the authoritative project reference, dashboard URL, API URL, region, environment owner, and credentials for Mumbai development and Tokyo production. The product brief assigns ref `szpdrljduokiusrxsmnt` to Mumbai development. A read-only linked migration-list request for that ref returned `target.environment: production`, which the Supabase CLI documents as a separate target field from `project_name` and whose values include `production`, `branch`, and `unverified` ([CLI reference](https://supabase.com/docs/reference/cli/global-flags)). Confirm the intended environment in owner-controlled Dashboard/project records and explain this metadata conflict. Confirm whether staging exists and how its region/access is separated.
- **Why it matters:** Prevents test users, migrations and secrets from crossing environments. Project names and CLI environment metadata are useful signals but can conflict with owner intent; region is deployment metadata, not purpose. The current mapping remains conflicted and unverified, so no further remote request is safe.
- **Options and consequences:**
  1. **Maintain an owner-approved environment registry mapping each immutable ref/URL to dev/staging/prod, independently verified against Supabase organization/dashboard and billing/ownership records (recommended):** auditable; requires maintaining the registry and independent confirmation.
  2. **Use project display names or region as the environment indicator:** convenient but unsafe and explicitly insufficient.
  3. **Use one project for multiple environments:** reduces setup overhead but risks data/identity contamination; conflicts with the approved Mumbai-development/Tokyo-production separation.
- **Approval:** Explicit product-owner/infrastructure-owner confirmation required. Never infer from CLI display name or region.
- **References:** `IMPLEMENTATION_SEQUENCE.md` §Phase 1 and §migration order; product brief §Environment configuration and Database safety; current Supabase environment checklist.

### S-02 — Required environment topology and staging gate

- **Unresolved question:** Is staging a required separate Supabase project before beta/release, or will release readiness use only development and production with an explicitly approved alternative test environment?
- **Why it matters:** `IMPLEMENTATION_SEQUENCE.md` says create separate dev/staging/prod, while the brief explicitly names Mumbai dev and Tokyo prod only.
- **Options and consequences:**
  1. **Separate dev, staging and production (recommended):** strongest release isolation; extra project cost, configuration drift and maintenance.
  2. **Dev and production only, with isolated test data and release checks:** lower operations overhead; weaker pre-production rehearsal and higher release risk.
  3. **Ephemeral local/preview environments for staging:** lower persistent-project overhead; needs reproducible migrations, test identities and secure CI provisioning.
- **Approval:** Product-owner/infrastructure approval required before any new project is provisioned.
- **References:** `IMPLEMENTATION_SEQUENCE.md` §Phase 1; product brief §Database safety.

### S-03 — Cross-document schema contract conflicts

- **Unresolved question:** Freeze one canonical common-primitives contract and reconcile existing documents before implementation. At minimum: (a) `event_outbox` in `DATABASE_DESIGN.md` uses `pending/processing/completed/failed` and job fields, while Phase 2 uses `pending/leased/delivered/terminal_failed`, event/aggregate/ordinal/schema fields and unique idempotency linkage; (b) `activity_events.activity_id` is `ON DELETE RESTRICT` in `DATABASE_DESIGN.md`, while Phase 2 allows a nullable FK for hard-deleted drafts; (c) idempotency expiry fields (`expires_at` vs retention class/deadline/hold/review) and whether draft deletion is hard delete or retained cancelled/scrubbed record differ by document.
- **Why it matters:** These choices affect FK ordering, replay, outbox consumers, audit immutability, account deletion and purge safety.
- **Options and consequences:**
  1. **Use the more complete Phase 2 outbox event contract, retain a deleted-draft audit by nullable activity FK, and centralize retention metadata across all rows (recommended):** supports Phase 2 RPCs; requires updating the master `DATABASE_DESIGN.md` and tests before schema work.
  2. **Use the simpler job queue in `DATABASE_DESIGN.md` and map Phase 2 events onto jobs:** less event-specific schema; needs reworking Phase 2 uniqueness/replay and event consumers.
  3. **Never hard-delete a draft; cancel/scrub it and retain the restrictive FK:** simpler referential history; changes the explicit Phase 2 `delete_activity_draft` contract and user expectation.
- **Approval:** Architecture/security review required; product-owner approval for user-visible draft deletion and retention outcome. No code/migration until documents agree.
- **References:** `DATABASE_DESIGN.md` §§Tables and invariants / Deletion and retention / Database function and audit contract; `ACTIVITIES_DATABASE_DESIGN.md` §§Phase 3 dependencies / Tables and invariants / Retention and expiry; `ACTIVITIES_API.md` §RPC inventory.

### S-04 — Trusted scheduler/worker identity boundary

- **Unresolved question:** Name the trusted issuer/signing key owner and verify how the gateway injects and protects `vibin_principal_id`; define key rotation, revocation, local/dev handling and operation scopes. Select a scheduler/worker runtime for start cleanup, completion/expiry, outbox delivery, Storage/Auth cleanup and retention.
- **Why it matters:** `service_role` alone bypasses RLS and is explicitly insufficient for system authority. A caller-controlled claim or `set_config` would undermine all service-only RPCs.
- **Options and consequences:**
  1. **Server-side worker/Edge Function obtains a short-lived, signed, scope-limited principal token; DB verifies issuer/signature/active principal and operation (recommended if Supabase gateway guarantees validated claims):** no service key in clients; adds secret rotation and worker operations.
  2. **Private database connection per worker role:** clear Postgres identity boundary; adds connection/credential management and network controls.
  3. **Generic service-role credential mapped to actor in request body:** not acceptable; actor spoofing and broad RLS bypass.
  4. **Defer scheduled/service RPCs until a trustworthy identity mechanism is available:** safe but blocks lifecycle cleanup and outbox/deletion execution.
- **Approval:** Security/infrastructure approval required; any provider/hosting spend also requires owner approval. If gateway claim integrity cannot be proven, use option 4.
- **References:** `ACTIVITIES_DATABASE_DESIGN.md` §Phase 3 dependencies; `ACTIVITIES_SECURITY_AND_RLS.md` §Identity-helper ACL integration; `SECURITY_AND_RLS.md` §Functions, grants, transactions, and retries.

### S-05 — Outbox delivery policy and worker operations

- **Unresolved question:** Define event consumers and destinations, retry/backoff schedule, lease duration, attempt/terminal-failure rules, alerting, replay tooling, payload scrub timing and operational SLO. Phase 2 has no consumer and leaves unconsumed events pending; general DB design describes delivery to several future consumers.
- **Why it matters:** A durable outbox without a worker/retry/terminal resolution is not operationally complete; retention cannot remove unresolved work.
- **Options and consequences:**
  1. **Keep Phase 3 outbox as durable event source; add consumers per feature with at-least-once delivery, dedupe by stable event UUID and owner-approved retries/alerts (recommended):** reliable and evolvable; adds worker service, monitoring and retention complexity.
  2. **Create feature-specific job queues:** easier isolated retry contracts; duplicates delivery primitives and complicates transaction/audit links.
  3. **Synchronous external calls from SQL/client:** not acceptable; breaks transaction safety and exposes secrets.
- **Approval:** Infrastructure/security approval required for worker and SLO; product approval required for user-visible notification guarantees.
- **References:** `DATABASE_DESIGN.md` §Tables and invariants (event_outbox); `ACTIVITIES_DATABASE_DESIGN.md` §Idempotency and outbox transaction contract; `ACTIVITIES_SECURITY_AND_RLS.md` §Capacity, idempotency and outbox security.

### S-06 — Messaging, notifications and Realtime delivery scope

- **Unresolved question:** Confirm whether MVP notification delivery means in-app inbox/status only, push notifications, or both; choose provider and supported platforms. Decide initial Postgres Changes versus private Broadcast, and set message size/rate, channel/fan-out/concurrency bounds and reconnect behavior targets.
- **Why it matters:** The architecture puts conversations, notifications and Realtime in later phases; `DATABASE_DESIGN.md` includes notifications/device tokens and implementation sequence names FCM, but MVP feature list does not specify push guarantees. Realtime delivery is not durable.
- **Options and consequences:**
  1. **Persist in-app notification/status; Postgres Changes for initial low fan-out; defer push until provider/worker approval (recommended):** works without device-token collection; users must open app to see updates.
  2. **Add push at initial MVP using an approved provider and outbox worker:** timely updates; adds tokens, consent, provider configuration, failure handling and deletion obligations.
  3. **Use private Broadcast immediately:** may improve fan-out; requires event authorization and durable refetch and adds operations before scale evidence.
- **Approval:** Product-owner approval for user-visible notification scope; security/infrastructure approval for provider, Realtime limits and channel policy.
- **References:** `DATABASE_DESIGN.md` §Conversations and notifications; `REALTIME_ARCHITECTURE.md` §§MVP subscriptions / Operational controls; `IMPLEMENTATION_SEQUENCE.md` Phases 5–7 / Phase 10.

### S-07 — Supabase Auth email and redirect configuration

- **Unresolved question:** Confirm email-confirmation behavior per environment, approved email sender/deliverability setup, site/redirect URL allowlists, password reset path, and whether any additional auth provider is in scope. Do not infer production Auth settings from local config.
- **Why it matters:** Sign-up may return no session until email confirmation; incorrect redirects make onboarding appear broken. Auth email delivery and secrets must remain environment-specific.
- **Options and consequences:**
  1. **Require email confirmation outside local development; use a local inbox/test user in dev and an approved sender in production (recommended):** verifies mailbox and limits abuse; adds signup friction and sender operations.
  2. **Disable confirmation in development only:** fast test loop; must never carry into production by accident.
  3. **Disable confirmation in every environment:** lower friction; weaker mailbox assurance and greater abuse/recovery risk.
- **Approval:** Product-owner approval for signup friction; security/infrastructure approval for sender, redirect allowlist and environment-specific values.
- **References:** `app/sign-in.tsx` current email-confirmation branch; `supabase/config.jsonc` Auth defaults; product brief §Authentication and onboarding.

### S-08 — Local/CI database runtime and test environment

- **Unresolved question:** Choose how to provide disposable PostgreSQL/Supabase for SQL/pgTAP, RLS, two-session concurrency, Realtime and Storage tests when Docker/Podman is absent; define CI secret isolation and where credentials live.
- **Why it matters:** Typecheck/lint/web export cannot validate database correctness; current CLI local status is blocked by missing container runtime.
- **Options and consequences:**
  1. **Install/use Docker Desktop or Podman locally plus CI service containers (recommended):** reproducible tests without remote DB writes; requires local resource/install and CI maintenance.
  2. **Dedicated disposable Supabase development project for runtime tests:** production-like hosted behavior; creates cost, data handling and project reset risks; never use production.
  3. **Static SQL parsing only:** lowest setup; cannot claim RLS/runtime/concurrency validation and is insufficient for release.
- **Approval:** Infrastructure-owner approval required for installs/CI or cloud test project; user explicitly requested no DB apply, so no remote mutation until separately authorized.
- **References:** `ACTIVITIES_TEST_PLAN.md` §§Status and test harness / Separate two-session concurrency plan; `IMPLEMENTATION_SEQUENCE.md` Phases 1 and 9; `IMPLEMENTATION_GAP_ANALYSIS.md` blockers.

### S-09 — SHA-256 implementation and extension ownership

- **Unresolved question:** Select the verified SHA-256 implementation available on the target PostgreSQL/Supabase version and who owns any required extension/schema privileges. Do not install an extension ad hoc.
- **Why it matters:** Idempotency request hashing must be stable and not caller-controlled; managed Supabase extension ownership can affect function-owner privileges.
- **Options and consequences:**
  1. **Use a built-in/core digest function if confirmed on target (recommended):** avoids extra extension surface; requires versioned preflight and deterministic encoding tests.
  2. **Use an already-managed approved extension with explicit schema/owner grants:** portable where core support differs; adds extension dependency and grants.
  3. **Hash in the client only:** not acceptable as the authoritative security hash; client inputs are untrusted.
- **Approval:** Security/database owner approval after target verification.
- **References:** `ACTIVITIES_DATABASE_DESIGN.md` §Phase 3 dependencies; `ACTIVITIES_API.md` §Shared RPC rules; `PHASE2_ARCHITECTURE_REMEDIATION.md` implementation prerequisites.

### S-10 — API boundary and service-side responsibilities

- **Unresolved question:** Confirm direct client-to-PostgREST RPCs as the MVP command path, and identify which operations require Edge Functions/worker versus a future NestJS service. Avoid a generic server proxy unless a specific security or operational need requires it.
- **Why it matters:** The architecture says current client uses Supabase/PostgREST and NestJS is future, but later cleanup, notifications, moderation and Storage operations need trusted server execution.
- **Options and consequences:**
  1. **Direct authenticated PostgREST for user RPCs plus narrow server-side workers for privileged jobs (recommended):** fits existing identity foundation; requires careful RPC ACL/RLS and separate worker secrets.
  2. **NestJS API for all commands:** centralizes app validation/observability; duplicates authorization unless DB functions remain authoritative and adds hosting/maintenance.
  3. **Client-side direct table DML for speed:** not acceptable for sensitive lifecycle, capacity, venue, audit or moderation state.
- **Approval:** Security/architecture approval required; no product-owner change unless user-facing behavior changes.
- **References:** `API_ARCHITECTURE.md` §§Boundary and principles / NestJS responsibilities; `DATABASE_DESIGN.md` §Database function and audit contract.

### S-11 — Storage authorization details and cleanup

- **Unresolved question:** For profile avatars and activity images choose bucket visibility, signed-read expiry, accepted MIME types/max bytes/image counts, overwrite/delete permissions, transformations/EXIF stripping, cache/CDN rules, object key shape and cleanup retry policy.
- **Why it matters:** Public objects are fetchable by anyone; private signed URLs can persist in caches; EXIF can include location; DB deletion does not delete objects.
- **Options and consequences:**
  1. **Private buckets by default; short-lived authorization-checked reads; server-generated paths and explicit cleanup jobs (recommended):** least exposure; requires signing/read refresh and worker availability.
  2. **Public activity-image bucket, private avatar bucket:** efficient activity cards; published images are irrevocably public while URLs are known and need metadata scrubbing.
  3. **No uploads at first launch:** avoids immediate media risk; media capability remains a later MVP milestone.
- **Approval:** Explicit privacy/security and product-owner approval before Storage implementation.
- **References:** `SECURITY_AND_RLS.md` §Storage authorization; `ACTIVITIES_SECURITY_AND_RLS.md` §Activity images and Storage: deferred; `DATABASE_DESIGN.md` §Activities and account-deletion data inventory.

### S-12 — Search/feed policy and abuse bounds

- **Unresolved question:** Specify page size, pagination cursor, maximum query length, category/date filter semantics, default sort, featured ranking authority, approximate location precision and rate limits. Current docs mention keyset paging and indexes but not all product behavior or numeric abuse thresholds.
- **Why it matters:** Results can expose coarse location, impact cost and performance, or be scraped; clients need stable pagination and filter semantics.
- **Options and consequences:**
  1. **Chronological keyset pagination with curated category/date filters and city/locality default (recommended):** predictable and low-complexity; fewer personalized results.
  2. **Editorial featured ordering plus chronological remainder:** supports curation; needs defined authority and audit from P-12.
  3. **Personalized/radius ranking:** more relevant; adds personal data and ranking behavior currently excluded/deferred.
- **Approval:** Product owner approves user-visible ranking/filter semantics; security/infra owner sets rate/page bounds based on tests.
- **References:** `DATABASE_DESIGN.md` §Internationalization and discovery; `ACTIVITIES_DATABASE_DESIGN.md` §Visibility and projections / indexes; product brief §Explore.

### S-13 — Security rate limits and service quotas

- **Unresolved question:** Set reviewed limits for signup/login attempts, activity reads/search, joins/rejoins, host decisions, message size/send rate, report submission, image upload/bytes, account-deletion requests and Realtime channels/connections. Specify edge-level versus database enforcement, user-facing retry behavior, monitoring and exception handling.
- **Why it matters:** Current documents require rate limits but give no thresholds. Values affect abuse exposure, reliability, vendor cost and normal use.
- **Options and consequences:**
  1. **Define per-operation limits from abuse/threat modeling and observed test load; enforce at edge plus database constraints where state correctness matters (recommended):** balances abuse resistance and normal behavior; requires monitoring and tuning.
  2. **Use one global request limit:** easier; can block legitimate bursts while missing expensive/sensitive endpoints.
  3. **No limits until abuse occurs:** lowest setup; leaves public endpoints and messaging vulnerable to automated abuse and cost spikes.
- **Approval:** Security/infrastructure owner approval required; product owner approves any user-visible limits or retry/cooldown experience.
- **References:** `SECURITY_AND_RLS.md` §Security validation checklist; `REALTIME_ARCHITECTURE.md` §Operational controls; product brief §Activity group chats / §Safety.

### S-14 — Availability, backups and recovery objectives

- **Unresolved question:** Set availability expectations, recovery point/time objectives, backup/PITR coverage, restore-test cadence, alert ownership and incident response for the MVP backend, Realtime, email and outbox workers.
- **Why it matters:** Production release sequence requires backups/recovery, but no target or owner is specified; backups also contain personal/audit data and must follow retention/deletion policy.
- **Options and consequences:**
  1. **Set risk-based availability/RPO/RTO targets and prove restores before launch (recommended):** measurable recovery; may increase project tier/operational cost and requires drills.
  2. **Use provider defaults without a tested restore target:** lower setup; recovery capability and deletion/retention behavior remain uncertain.
  3. **Best-effort service with no recovery objective:** cheapest; not appropriate for production-backed account/activity records without explicit acceptance.
- **Approval:** Product-owner and infrastructure/security owner approval required; verify provider features and pricing before commitment.
- **References:** `IMPLEMENTATION_SEQUENCE.md` §Phase 10; `DATABASE_DESIGN.md` §Deletion and retention; `REALTIME_ARCHITECTURE.md` §Operational controls.

## Architecture reconciliation queue

Before any backend implementation, reconcile the discrepancies recorded in S-03 and update the related API, security, database and test documents together. Also verify that the approved lifecycle rules, report targets, category/interest catalogue, media timing, notifications scope and environment map are represented consistently across `DATABASE_DESIGN.md`, `SECURITY_AND_RLS.md`, `API_ARCHITECTURE.md`, `REALTIME_ARCHITECTURE.md`, `IMPLEMENTATION_SEQUENCE.md`, and all four Phase 2 documents.

## Approval and implementation gate

This register is not a migration approval. The user explicitly instructed that backend migrations must stop until product-owner approval. Record each answer with approver, date and scope; revise affected design documents; perform security/privacy review; verify development environment using `SUPABASE_ENVIRONMENT_VERIFICATION.md`; only then prepare a migration for review. Applying any migration still requires separate explicit authorization. The three applied identity migrations remain unchanged.
