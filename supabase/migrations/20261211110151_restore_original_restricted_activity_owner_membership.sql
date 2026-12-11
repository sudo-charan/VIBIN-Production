-- Applied to production on 2026-12-11.
-- Remove the extra grant made by the previous migration's temporary
-- role switch while preserving supabase_admin's original restricted grant.
REVOKE vibin_activity_owner FROM postgres GRANTED BY postgres;
