-- A scheduled or program session counted partly by the AI studio is one log: it keeps its occurrence and carries the AI summary.
ALTER TABLE workout_logs DROP CONSTRAINT workout_logs_check;
ALTER TABLE workout_logs ADD CONSTRAINT workout_logs_check CHECK((source_type='MANUAL' AND occurrence_id IS NULL AND pose_result_id IS NULL) OR
  (source_type='OCCURRENCE' AND occurrence_id IS NOT NULL AND pose_result_id IS NULL) OR (source_type='POSE' AND pose_result_id IS NOT NULL) OR
  (source_type='AI' AND pose_result_id IS NULL AND coalesce(jsonb_typeof(source_snapshot->'aiSummary')='object',false)));
