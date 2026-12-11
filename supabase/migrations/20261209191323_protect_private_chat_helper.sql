BEGIN;
GRANT vibin_activity_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
SET ROLE vibin_activity_owner;
REVOKE EXECUTE ON FUNCTION vibin_internal.can_receive_chat_message(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION vibin_internal.can_receive_chat_message(uuid) TO authenticated;
RESET ROLE;
REVOKE vibin_activity_owner FROM postgres GRANTED BY postgres;
COMMIT;
