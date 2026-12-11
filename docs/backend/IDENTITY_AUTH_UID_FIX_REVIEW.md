# Internal Auth UID Access Fix

## Status

Prepared for review only. The migration has not been applied, and the SQL test suite has not been executed.

## Root cause

`complete_onboarding()` and `is_eligible_active_user()` are `SECURITY DEFINER` functions owned by restricted VIBIN roles. When they run, `current_user` becomes the function owner, so that role needs schema `USAGE` as well as function `EXECUTE` to resolve `auth.uid()`. The reported hosted diagnostics showed the internal roles lacked `USAGE`; the applied migration also contains GRANT statements, so the exact remaining ACL state must be established from the target database rather than inferred from the migration file.

The failed follow-up migration already contained all five `ALTER POLICY` conversions. Its postflight rejected the converted policies because `pg_get_expr()` may render the helper as unqualified `request_user_id()` rather than `public.request_user_id()`. The migration transaction then rolled back, leaving the original `auth.uid()` expressions in place.

The applied migration contains direct `GRANT USAGE ON SCHEMA auth` and `GRANT EXECUTE ON FUNCTION auth.uid()` statements for the onboarding and policy owners. The migration file alone cannot establish whether those grants took effect on the hosted database or which ACL entries remain. The forward migration therefore checks grantors, removes only matching grants attributed to `postgres`, and fails for privileges granted by another role or to `PUBLIC` rather than broadening access or modifying managed-schema ownership.

## Proposed change

The forward-only migration creates `public.request_user_id()` as a zero-argument, stable SQL `SECURITY DEFINER` function owned by `postgres`. It has only `pg_catalog` in its fixed `search_path`, fully qualifies `auth.uid()`, and returns only the current request's UUID. It accepts no identity input and uses no dynamic SQL.

Execution is granted only to `vibin_onboarding_owner` and `vibin_policy_owner`; execution is revoked from `PUBLIC`, client-facing roles, `authenticator`, and the other VIBIN owner roles. It does not grant internal roles access to schema `auth`. Before installing the helper, the forward migration removes any direct `auth` schema privileges and `auth.uid()` EXECUTE grants to VIBIN owner roles when those ACL entries were granted by `postgres`; unexpected grantors and PUBLIC access fail preflight. Postflight verifies that all four owner roles have no direct auth ACL entries or effective schema USAGE.

The migration updates:

- `complete_onboarding()` to get the caller UUID through the helper.
- `is_eligible_active_user()` to get the caller UUID through the helper.
- The five onboarding-owner policies on `profiles` and `profile_private` to use the helper.

Postflight now checks each stored `pg_policy` expression through `pg_get_expr()`, normalizes whitespace and the optional `public.` qualifier, and verifies the exact expected comparison, policy command, role, and presence/absence of USING and WITH CHECK expressions.

Authenticated-user policies that use `auth.uid()` remain unchanged. The onboarding validation, age calculation, username validation, DOB clearing, ownership, and client RPC grants remain unchanged.

Temporary `SET ROLE` memberships and `public.CREATE` grants are limited to the two function-owner roles while their functions are replaced. Both are explicitly revoked before postflight checks. The migration verifies the temporary grant and its cleanup using the specific `pg_auth_members` rows, grantor, and membership options; it does not use `pg_has_role()` for the `postgres` superuser because superusers can SET ROLE without a membership row. The postflight also verifies helper ACLs, function ownership and search paths, policy expressions, and application-role `SET ROLE` boundaries.

## Target protection

SQL catalogs do not expose a reliable Supabase project reference to an ordinary migration. The migration checks the expected database name, PostgreSQL major version, migration history, roles, owners, privileges, and required objects, but those checks alone cannot distinguish two Supabase projects with identical schemas.

A read-only migration-list command explicitly pinned to `szpdrljduokiusrxsmnt` returned that reference, but the CLI labeled it `vibin-production` / `production`. The user confirmed that the reference is Mumbai development and the CLI label is stale. After that confirmation, a dry run explicitly pinned to the same reference listed only `20261206140000_fix_internal_auth_uid_access.sql`; it did not apply the migration. The Tokyo reference `nyhtauhrxqnxxjiwbckg` was not used. This deployment-target check is necessary in addition to the SQL preflight. Do not apply without separate human approval.

## Review and verification sequence

The read-only status and preview commands were pinned to Mumbai development:

```powershell
npx.cmd supabase migration list --remote --project-ref szpdrljduokiusrxsmnt
npx.cmd supabase db push --dry-run --project-ref szpdrljduokiusrxsmnt
```

The installed CLI accepted `--project-ref` but emitted a deprecation warning recommending `--remote=<ref>` for v4. Confirm the dry run includes only `20261206140000_fix_internal_auth_uid_access.sql`. Applying it requires separate human approval; if approved, the only permitted apply command is:

```powershell
npx.cmd supabase db push --project-ref szpdrljduokiusrxsmnt
```

For the SQL test, obtain the database host and username from the Mumbai development project's trusted configuration, set connection fields without putting the password in the command, and run in one `psql` session. `-W` prompts securely for the password:

```powershell
$env:PGHOST = '<verified Mumbai development database host>'
$env:PGPORT = '5432'
$env:PGDATABASE = 'postgres'
$env:PGUSER = 'postgres'
psql -X -W -v ON_ERROR_STOP=1 -f ".\identity_and_profiles.test.corrected.sql"
```

The suite declares 94 assertions and ends with `ROLLBACK`. Afterward, verify the migration list again and inspect the helper catalog properties and privileges:

```sql
SELECT p.proowner::regrole AS owner, p.prosecdef, p.proconfig,
       pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_exec,
       pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_exec,
       pg_catalog.has_function_privilege('vibin_onboarding_owner', p.oid, 'EXECUTE') AS onboarding_exec,
       pg_catalog.has_function_privilege('vibin_policy_owner', p.oid, 'EXECUTE') AS policy_exec
FROM pg_catalog.pg_proc AS p
WHERE p.oid = 'public.request_user_id()'::regprocedure;
```

Expected results: owner `postgres`, `prosecdef = true`, `proconfig = {search_path=pg_catalog}`, client-facing execute columns false, and both internal execute columns true.

## Remaining risks

- The forward migration can remove only direct auth ACL grants attributed to `postgres`. If hosted ACL inspection finds a PUBLIC grant or a grant from another role, the migration stops and administrator review is required; that state has not been queried.
- The migration cannot independently identify the Supabase project from SQL. Explicit CLI project-ref targeting and operator confirmation remain required.
- The migration and pgTAP suite require execution against the actual PostgreSQL 17 development project to validate hosted-role behavior. The migration is still pending, and no SQL test has been executed.
