-- Custom constraints not expressible (or not cleanly expressible) via drizzle-kit.
-- Idempotent: every statement uses IF NOT EXISTS / DROP IF EXISTS so re-running is safe.

-- 1) Exactly one current ContentItemVersion per content_item (spec §2.7).
--    Partial unique index on is_current = true.
CREATE UNIQUE INDEX IF NOT EXISTS civ_one_current_per_item_uq
  ON content_item_version (content_item_id)
  WHERE is_current = true;

-- 2) Action log is append-only (spec §2.12).
--    Block UPDATE and DELETE at the table level via a trigger.
--    We use a trigger rather than role REVOKE because the local dev role is the
--    superuser/owner and would bypass GRANT/REVOKE. The trigger fires for all
--    roles regardless. To bypass for legitimate ops (none expected), drop the
--    trigger temporarily within a transaction.
CREATE OR REPLACE FUNCTION action_no_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'action table is append-only (spec §2.12); use INSERT with context=''review'' for corrections';
END;
$$;

DROP TRIGGER IF EXISTS action_no_update ON action;
CREATE TRIGGER action_no_update
  BEFORE UPDATE ON action
  FOR EACH ROW EXECUTE FUNCTION action_no_mutation();

DROP TRIGGER IF EXISTS action_no_delete ON action;
CREATE TRIGGER action_no_delete
  BEFORE DELETE ON action
  FOR EACH ROW EXECUTE FUNCTION action_no_mutation();

-- 3) ContentItem.correct_option_index sanity is enforced in Zod at insert time
--    (spec §5.2: must equal index of the option with trap_classification='correct').
--    Not a DB constraint because options live in jsonb and the cross-check is
--    expressive in TS, opaque in SQL.
