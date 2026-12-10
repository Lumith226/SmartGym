CREATE TABLE pose_reps(
  id uuid PRIMARY KEY,
  result_id uuid NOT NULL REFERENCES pose_results(id) ON DELETE CASCADE,
  rep_seq integer NOT NULL CHECK(rep_seq > 0),
  ended_at_ms integer,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE(result_id, rep_seq)
);
CREATE INDEX IF NOT EXISTS pose_jobs_owner_expires ON pose_jobs(owner_id, expires_at);
CREATE INDEX IF NOT EXISTS pose_results_expires ON pose_results(expires_at);
