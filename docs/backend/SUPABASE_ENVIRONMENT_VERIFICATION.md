# VIBIN Supabase environment verification checklist

Status: verification procedure only. This document does not link a project, change configuration, request project data, or authorize migrations.

## Core distinction

Record these as separate facts:

| Field                    | Meaning                                                                                                                                                     | What it does not prove                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Project display name** | Human-editable label shown by Supabase dashboard/CLI.                                                                                                       | It does not prove dev/staging/production purpose; names can be changed, duplicated or misleading.                                                                                                                                                                                                                                                                                             |
| **Project reference**    | Stable project identifier used in the API host and Supabase CLI link.                                                                                       | It identifies a project but does not, by itself, say whether the project is development or production.                                                                                                                                                                                                                                                                                        |
| **Region**               | Supabase hosting region reported for the project.                                                                                                           | A region is deployment location metadata, not an environment classification. A Mumbai/Tokyo region alone does not prove intended use.                                                                                                                                                                                                                                                         |
| **Environment**          | VIBIN logical purpose, such as development or production, assigned by the owner to a Supabase project. Record separately from Supabase CLI target metadata. | Never infer VIBIN purpose from display name, ref, region, API key, or CLI target branch label. CLI `environment` values (`production`, `branch`, `unverified`) describe the remote target branch/default project database versus a preview branch or an unverified target; they do not classify the project as VIBIN development or production. The exact owner-approved project ref governs. |

## Owner-controlled environment registry

Complete one row per environment using the Supabase dashboard/project owner and the approved environment inventory. Do not fill the environment column from a CLI project name.

| Logical environment | Owner-approved project ref                                                                   | Dashboard organization/owner                                                                   | API URL host                                                     | Dashboard region                                       | Separate Auth users/data?            | Separate Storage/Realtime? | Allowed operations                                                            |
| ------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------ | -------------------------- | ----------------------------------------------------------------------------- |
| Mumbai development  | `neuicyvxcsntpiazbjlr` — new project reference provided by the product owner for development | CLI lists organization slug `qdhdcfbztryjjdxzvtka`; Dashboard owner/organization check pending | Configured locally as `https://neuicyvxcsntpiazbjlr.supabase.co` | CLI reports `ap-south-1`; verify directly in Dashboard | Yes                                  | Yes                        | Development testing only; identity migrations applied after explicit approval |
| Staging             | **Pending decision/verification**                                                            | **Pending**                                                                                    | **Pending**                                                      | **Pending**                                            | Yes                                  | Yes                        | Release-candidate tests only after approval                                   |
| Tokyo production    | **Pending owner-provided ref**                                                               | **Pending owner verification**                                                                 | **Pending**                                                      | **Pending dashboard verification**                     | Yes; never share dev Auth users/data | Yes                        | Production operations only under separate production approval                 |

The names “Mumbai development” and “Tokyo production” are product-owner environment intent. Record the actual Supabase region strings from project settings and have the owner verify they match that intent. Do not infer the project purpose from region. The staging row may be marked “not provisioned” only by an explicit infrastructure decision.

### Current workspace observations (not environment verification)

The Supabase CLI project list reports ref `neuicyvxcsntpiazbjlr`, display name `vibin-production`, organization slug `qdhdcfbztryjjdxzvtka`, region `ap-south-1`, and status `ACTIVE_HEALTHY`. The owner designated this project as Mumbai development and explicitly approved applying the three existing identity migrations to this ref. CLI target output labels its default database target `production`; this is the Supabase branch classification, not the VIBIN logical environment. The local `.env` and app development guard point to this ref. The previous project ref `szpdrljduokiusrxsmnt` is no longer configured, and this repository remains unlinked. A read-only migration list showed all three local identity migrations absent before apply; a dry run listed exactly those three. `supabase db push --remote=neuicyvxcsntpiazbjlr --yes` then applied `20261206130954_identity_and_profiles.sql`, `20261206140000_fix_internal_auth_uid_access.sql`, and `20261206235500_fix_india_age_boundary.sql`. A subsequent read-only migration list confirmed all three remote versions match local. No user was created or authenticated. No manual SQL, REST/RPC, Storage, or Realtime request was made in this verification. The prior Auth settings GET returned HTTP 200. Tokyo production ref remains unknown. The database password was not stored or passed to the CLI; the CLI used its authenticated temporary login role.

The local tools `docker`, `podman`, `psql`, `postgres` and `pg_ctl` were unavailable on 2026-12-07. A local Supabase database cannot currently be started or queried in this workspace. No software installation was attempted.

## Verification checklist

### A. Establish identity without making project/database requests

- [ ] Obtain the environment registry above from the VIBIN owner/infrastructure owner.
- [ ] In Supabase Dashboard, select the project and record organization, project reference and region directly from project settings. Confirm the logged-in organization/owner is the expected one.
- [ ] Match the API URL host to the project reference exactly: `<project-ref>.supabase.co`. Record the full URL privately; do not paste keys or secrets into this checklist.
- [ ] Compare the dashboard project reference with the owner-approved registry. A matching display name is insufficient.
- [ ] Compare the reported region with the owner's approved Mumbai/Tokyo placement. A region match is necessary for placement verification but insufficient to classify environment.
- [ ] Confirm which reference is development and which is production through project ownership/control records and the owner-approved registry. If any conflict remains, stop. Do not query Auth, REST, Storage, Realtime or Postgres to “see what is there.”
- [ ] Confirm no local/CI credential for one environment is reused in another. Keep development and production projects, Auth users, data, Storage buckets, Realtime configuration, redirect allowlists and worker secrets separate.

### B. Confirm the Supabase CLI view safely

- [ ] Treat `supabase projects list` as metadata discovery only. Record the returned reference, display name and region as reported; do not use the display name or region as the environment value.
- [ ] Do not run `supabase link` or change `supabase/.temp/project-ref` as part of verification. Any link change requires an explicitly approved, separately reviewed action.
- [ ] Do not run `supabase status` if it would inspect/start an unapproved remote or local project. A local status check may require Docker/Podman and is not evidence of a remote environment's purpose.
- [ ] Do not run remote migration list, `db pull`, `db diff`, `db push`, dry-run, SQL, Auth, REST, Storage or Realtime calls until the owner confirms the exact target and authorizes the specific read or write operation.

### C. Check application configuration without leaking credentials

- [ ] Set only the target environment's `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in its local/CI environment. These values are public client configuration, but must still be environment-specific.
- [ ] Verify the URL host/reference against the owner-approved row. Do not trust a project display name in `.env` comments.
- [ ] Verify the key is a publishable/anon client key for the same project; never use `service_role`, secret, database password, JWT signing key or worker credential in `EXPO_PUBLIC_*` variables.
- [ ] Keep `.env` untracked/local and use separate CI secret sets. Never print a key, full `.env`, access token, database URL/password or JWT secret to a terminal/chat log.
- [ ] Restart Expo after changing public environment values; Metro inlines them into the JavaScript bundle at startup. Confirm the app bundle points to the expected environment without making an auth request.
- [ ] Configure separate Auth site/redirect URLs, email sender, Storage policies/buckets, Realtime channels, Edge Function secrets, worker signing keys and monitoring per environment.

### D. Read-only database identity verification (only after explicit target/read approval)

Perform these checks only after the project reference and environment mapping are owner-confirmed and the owner has authorized a read-only connection to that exact development target:

- [ ] Connect using a read-only database credential through an approved secure channel; never put the password in shell history, mobile config or chat.
- [ ] Record `current_database()`, `current_user`, `inet_server_addr()` where available, `SHOW server_version`, and `SHOW server_version_num` in a restricted verification record.
- [ ] Compare the database/project metadata to the owner-approved project ref and region. Database contents and schema are supporting checks, not proof of environment by themselves.
- [ ] Confirm PostgreSQL 17 compatibility and `security_invoker` support as required by the architecture documents.
- [ ] Check migration history read-only; do not repair, mark, apply, revert or reorder migrations as part of verification.
- [ ] Run approved identity-regression and policy checks only after the test plan and fixture data are confirmed to be safe for development.

## Stop conditions

Stop and report the mismatch without attempting a fix if:

- the dashboard, registry, API URL host, CLI ref or database identity disagree;
- development and production cannot be independently distinguished by an owner-controlled record;
- the only available key or connection credential is production-scoped;
- the requested command could mutate data, Auth, Storage, Realtime, project links or migration history without separate approval;
- a CLI display name or region is being used as the sole evidence of environment.

## Separate migration authorization

Successful environment verification is not migration authorization. Before a migration can be applied, require: (1) owner approval of the exact project reference classified as development, (2) explicit approval of the reviewed migration set and test evidence, and (3) a separate explicit instruction to apply those migrations to that development project. Production remains untouched unless a different, explicit production release approval is issued.
