-- ADR 0029: rotating refresh tokens replace opaque sessions. Rotation revokes the old row and
-- links it to the new one; replaying a revoked token revokes the whole family.
CREATE TABLE refresh_tokens(
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  credential_version integer NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL,
  revoked_at timestamptz,
  replaced_by uuid REFERENCES refresh_tokens(id) ON DELETE SET NULL,
  CHECK(expires_at>created_at),
  CHECK(replaced_by IS NULL OR revoked_at IS NOT NULL)
);
CREATE INDEX refresh_tokens_user_active ON refresh_tokens(user_id) WHERE revoked_at IS NULL;
CREATE INDEX refresh_tokens_family ON refresh_tokens(family_id);
CREATE INDEX refresh_tokens_expiry ON refresh_tokens(expires_at);
-- Opaque sessions are no longer accepted; everyone signs in again once.
UPDATE sessions SET revoked_at=now() WHERE revoked_at IS NULL;
