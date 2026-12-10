-- T87: a workout occurrence that the user already completed (or partly completed) in a session
-- gets no "upcoming workout" reminder. Filled from workout.session.changed.v1.
CREATE TABLE IF NOT EXISTS occurrence_completions (
  occurrence_id uuid PRIMARY KEY,
  owner_user_id uuid NOT NULL,
  session_id uuid NOT NULL,
  completed_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS occurrence_completions_owner ON occurrence_completions(owner_user_id);
