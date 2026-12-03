CREATE TABLE workout_sessions(
  id uuid PRIMARY KEY,
  owner_user_id uuid NOT NULL,
  occurrence_id uuid REFERENCES workout_occurrences(id),
  plan_id uuid REFERENCES workout_plans(id),
  status text NOT NULL CHECK(status IN ('SCHEDULED','STARTED','PAUSED','COMPLETED','PARTIALLY_COMPLETED','SKIPPED','ABANDONED')),
  time_zone text NOT NULL,
  planned_snapshot jsonb NOT NULL,
  observation_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  review_snapshot jsonb,
  started_at timestamptz,
  paused_at timestamptz,
  completed_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(occurrence_id IS NOT NULL OR plan_id IS NOT NULL),
  CHECK((status='SCHEDULED' AND started_at IS NULL AND completed_at IS NULL) OR status<>'SCHEDULED'),
  CHECK(completed_at IS NULL OR started_at IS NOT NULL)
);
CREATE UNIQUE INDEX workout_session_active_occurrence ON workout_sessions(owner_user_id,occurrence_id)
  WHERE occurrence_id IS NOT NULL AND status IN ('SCHEDULED','STARTED','PAUSED','COMPLETED','PARTIALLY_COMPLETED');
CREATE INDEX workout_session_owner_time ON workout_sessions(owner_user_id,created_at DESC,id DESC);
