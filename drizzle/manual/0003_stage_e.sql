-- Stage E manual constraints. Idempotent — every statement uses
-- IF NOT EXISTS / DROP IF EXISTS / ON CONFLICT so re-runs are safe.

-- 1) Partial index on diagnostic_anchor=true. Typically <20 rows total;
--    queries that fetch anchors filter on this, others ignore it.
CREATE INDEX IF NOT EXISTS content_item_diagnostic_anchor_idx
  ON content_item (diagnostic_anchor)
  WHERE diagnostic_anchor = true;

-- 2) Sentinel system user. Anonymous diagnostic ContentSessions need a
--    user_id (the column is NOT NULL). Cleaner than relaxing the FK.
--    Display email/hash/cipher use the literal string 'system' so any
--    accidental decrypt sees an obvious sentinel value rather than nonsense.
INSERT INTO "user" (
  id, email_hash, email_encrypted, password_hash, display_name,
  role, status, marketing_consent, privacy_policy_accepted_at,
  created_at, updated_at
) VALUES (
  '00000000-0000-0000-0000-000000000000',
  'sentinel-system-user-do-not-match',
  'sentinel',
  'sentinel-no-login',
  'system',
  'admin',
  'suspended',
  false,
  '1970-01-01T00:00:00Z',
  '1970-01-01T00:00:00Z',
  '1970-01-01T00:00:00Z'
) ON CONFLICT (id) DO NOTHING;

-- 3) Protect the sentinel from UPDATE/DELETE. Defense-in-depth: a future
--    migration that cascades through "user" without thinking would otherwise
--    orphan every historical diagnostic session. RAISE EXCEPTION on touch.
CREATE OR REPLACE FUNCTION user_sentinel_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (TG_OP = 'DELETE' AND OLD.id = '00000000-0000-0000-0000-000000000000')
     OR (TG_OP = 'UPDATE' AND OLD.id = '00000000-0000-0000-0000-000000000000') THEN
    RAISE EXCEPTION 'sentinel system user (id=00000000-...) is immutable; see drizzle/manual/0003_stage_e.sql';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS user_sentinel_no_update ON "user";
CREATE TRIGGER user_sentinel_no_update
  BEFORE UPDATE ON "user"
  FOR EACH ROW EXECUTE FUNCTION user_sentinel_immutable();

DROP TRIGGER IF EXISTS user_sentinel_no_delete ON "user";
CREATE TRIGGER user_sentinel_no_delete
  BEFORE DELETE ON "user"
  FOR EACH ROW EXECUTE FUNCTION user_sentinel_immutable();
