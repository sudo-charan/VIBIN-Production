# Identity & Profiles Fix — Validation Record

## Status

**NOT READY FOR DEVELOPMENT DATABASE.** The forward migration and test changes are prepared but unapplied. The user confirmed that `szpdrljduokiusrxsmnt` is Mumbai development and the CLI's `vibin-production` / `production` label is stale. The read-only status and dry-run commands were explicitly pinned to that reference. The Tokyo reference was not used. Hosted ACL and pgTAP verification remain pending, and migration application still requires explicit human approval.

## Issues and corrections

| Issue                                                                                                                                                                                                                           | Root cause                                                                                                                                                                                  | Correction                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Auth schema precondition contradicted the applied migration's ACL statements. The forward migration rejected any effective `auth` USAGE but did not clean up direct `GRANT`s that may have been made by the original migration. | The migration files cannot establish whether the prior GRANTs took effect or identify the hosted ACL state. Treating absence as a precondition was not justified.                           | Preflight now rejects PUBLIC auth-schema privileges and direct VIBIN-owner auth privileges granted by an unexpected role. A cleanup block revokes only direct schema privileges and `auth.uid()` EXECUTE grants attributed to `postgres`. Postflight checks all four VIBIN owner roles for remaining direct auth ACLs and effective schema access. The test checks those boundaries. |
| Temporary membership checks used `pg_has_role()` for the `postgres` superuser.                                                                                                                                                  | A superuser can SET ROLE without a corresponding role-membership row, so effective-role checks can falsely report a temporary membership still exists.                                      | Temporary grants and cleanup are verified through explicit `pg_auth_members` rows, grantor and membership-option fields. A targeted pgTAP assertion covers removal of the temporary `SET` rows.                                                                                                                                                                                      |
| The membership-cleanup test counted every `postgres`-granted owner membership as temporary.                                                                                                                                     | PostgreSQL 17 can retain a bootstrap-superuser `ADMIN`-only membership with no `SET` option; if that grantor is named `postgres`, the old assertion could falsely fail.                     | The regression assertion now specifically tests explicit `SET`-option rows for the two temporary memberships. The separate membership assertion permits only the bootstrap `ADMIN`-only rows. The auth ACL assertion remains, and the new policy assertion raises the plan from 93 to 94.                                                                                            |
| Policy postflight required the schema-qualified text `public.request_user_id()` from `pg_get_expr()`.                                                                                                                           | PostgreSQL may deparse a stored function reference without the `public.` qualifier. The five `ALTER POLICY` statements ran, but the strict text check failed and the migration rolled back. | Postflight now validates all five actual stored expressions, commands, roles, and USING/WITH CHECK placement. It normalizes whitespace and accepts both qualified and unqualified helper rendering while rejecting `auth.uid()`. A matching pgTAP regression assertion was added.                                                                                                    |

No finding justifies modifying the applied migration. It remains unchanged.

## Files and database objects

Files prepared:

- `supabase/migrations/20261206140000_fix_internal_auth_uid_access.sql`
- `identity_and_profiles.test.corrected.sql`
- `docs/backend/IDENTITY_AUTH_UID_FIX_REVIEW.md`
- `docs/backend/IDENTITY_AUTH_UID_FIX_VALIDATION.md`

If applied, the forward migration would create `public.request_user_id()`, replace `public.complete_onboarding(date,text,text)` and `public.is_eligible_active_user()`, update the five onboarding-owner RLS policies, and clean up narrowly scoped direct auth ACL grants attributed to `postgres`. No database objects were changed during this task.

## Validation results

| Check                                         | Result                        | Evidence                                                                                                                                                                                                                                                        |
| --------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pgTAP assertion count                         | PASS — static count only      | `plan(94)` matches 94 assertion calls: 18 `ok`, 31 `is`, 7 `is_empty`, and 38 `throws_ok`. `finish()` is not counted as an assertion.                                                                                                                           |
| PostgreSQL SQL parser                         | PASS — static only            | pglast 7.25 / libpg_query PostgreSQL 17.7 parsed 22 migration and 133 test top-level statements. This does not execute SQL or fully parse PL/pgSQL bodies embedded in DO/function strings.                                                                      |
| Superuser membership verification             | PASS — static check           | No `pg_has_role('postgres', ...)` checks remain in the forward migration. Application-role SET ROLE checks remain in place.                                                                                                                                     |
| Temporary grant/revoke                        | PASS — static check           | Both statements specify `GRANTED BY postgres`; the cleanup inspects membership rows and checks `SET`, `ADMIN`, and `INHERIT` options.                                                                                                                           |
| Auth ACL cleanup                              | PASS — static inspection      | Cleanup is limited to direct grants to VIBIN owner roles attributed to `postgres`; PUBLIC and unexpected grantors cause a preflight error.                                                                                                                      |
| Remote migration status                       | PASS — read-only; label noted | The command explicitly targeted `szpdrljduokiusrxsmnt`; it reported `20261206130954` applied and `20261206140000` pending. CLI metadata said `vibin-production` / `production`; the user confirmed this reference is Mumbai development and the label is stale. |
| Remote dry run                                | PASS — no database changes    | Explicitly targeted `szpdrljduokiusrxsmnt`; the CLI listed only `20261206140000_fix_internal_auth_uid_access.sql` and reported `dryRun: true`.                                                                                                                  |
| PostgreSQL 17 runtime / pgTAP                 | BLOCKED                       | `psql` and `pg_prove` are unavailable. No PostgreSQL server was used; parser success is not runtime verification.                                                                                                                                               |
| pgTAP runtime suite                           | BLOCKED                       | No SQL was executed. The migration is pending and must not be applied without human approval.                                                                                                                                                                   |
| Hosted function behavior and ACL verification | BLOCKED                       | No SQL catalog query or pgTAP suite was run against the hosted database.                                                                                                                                                                                        |

The read-only status command reported:

- `20261206130954`: local and remote match.
- `20261206140000`: local only; remote pending.
- CLI target label: `vibin-production` / `production`; the user confirmed the project reference is Mumbai development and the label is stale.

The prior hosted failure was reported as rolled back; the migration remains pending. The dry run confirms only this migration is queued. No SQL test was run in this task, so there are no new failed SQL assertions or runtime retry results to report. The migration is a one-shot forward migration guarded against an existing helper; retry safety depends on the reported rollback and the migration runner's transaction handling. It is not designed to be rerun after a partial commit.

## Security considerations

- The helper accepts no user-supplied identity and calls the qualified `auth.uid()` under a fixed `pg_catalog` search path.
- The helper remains owned by `postgres`; execution is restricted to the onboarding and policy owner roles plus its owner.
- The migration does not grant VIBIN roles access to the managed `auth` schema. It removes only direct grants it can attribute to `postgres`; it aborts on PUBLIC access or unexpected grantors.
- The policy postflight compares each stored expression after normalizing the optional schema qualifier; it also checks the correct policy role, command, and applicable USING/WITH CHECK slots.
- The original migration and migration history were not changed.
- The migration, helper behavior, PostgreSQL 17 syntax, and hosted grantor/revoke behavior remain unverified against the target database.

## Human-controlled verification commands

**The user confirmed that `szpdrljduokiusrxsmnt` is Mumbai development despite the stale CLI environment label. Recheck that exact reference and do not run these commands against any other project.** The current CLI warns that `--project-ref` is deprecated and recommends `--remote=<ref>` for v4; the following uses the requested explicit `--project-ref` form:

```powershell
npx.cmd supabase migration list --remote --project-ref szpdrljduokiusrxsmnt
npx.cmd supabase db push --dry-run --project-ref szpdrljduokiusrxsmnt
```

Only after explicit human approval, and only after verifying the CLI target is Mumbai development:

```powershell
npx.cmd supabase db push --project-ref szpdrljduokiusrxsmnt
```

After applying, configure `PGHOST` from the verified Mumbai development project, then enter the password only at the prompt:

```powershell
$env:PGHOST = '<verified Mumbai development database host>'
$env:PGPORT = '5432'
$env:PGDATABASE = 'postgres'
$env:PGUSER = 'postgres'
psql -X -W -v ON_ERROR_STOP=1 -f ".\identity_and_profiles.test.corrected.sql"
npx.cmd supabase migration list --remote --project-ref szpdrljduokiusrxsmnt
```

Do not put passwords, access tokens, or service-role credentials in command arguments, shell history, or repository files. A successful status/preview command alone does not establish that the database tests pass.
