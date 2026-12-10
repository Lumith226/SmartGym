-- Account-deletion saga (T72). Identity owns the saga state; each participant service purges its
-- own rows when called and reports the result. A step is PENDING until its service answers 200.
CREATE TABLE account_deletions(
  user_id uuid PRIMARY KEY REFERENCES users(id),
  requested_by uuid REFERENCES users(id),
  status text NOT NULL DEFAULT 'SCHEDULED' CHECK(status IN('SCHEDULED','RUNNING','COMPLETED','FAILED')),
  steps jsonb NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
  next_attempt_at timestamptz NOT NULL,
  lease_until timestamptz,
  last_error text CHECK(last_error IS NULL OR length(last_error)<=200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX account_deletions_due ON account_deletions(next_attempt_at) WHERE status IN('SCHEDULED','RUNNING');
