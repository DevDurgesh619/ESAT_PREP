-- Stage B: at most one unconsumed auth_token per (user_id, purpose).
-- Reissuing a token consumes/expires the prior one in the same transaction;
-- this index guards against accidental double-issuance.
CREATE UNIQUE INDEX IF NOT EXISTS auth_token_one_active_per_user_purpose_uq
  ON auth_token (user_id, purpose)
  WHERE consumed_at IS NULL;
