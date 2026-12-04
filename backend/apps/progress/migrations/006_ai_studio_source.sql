-- T84 (ADR 0034): the AI studio saves each session it counted as a log of its own, with its summary in source_snapshot.aiSummary.
ALTER TABLE workout_logs DROP CONSTRAINT workout_logs_source_type_check;
ALTER TABLE workout_logs ADD CONSTRAINT workout_logs_source_type_check CHECK(source_type IN ('MANUAL','OCCURRENCE','POSE','AI'));
ALTER TABLE workout_logs DROP CONSTRAINT workout_logs_check;
ALTER TABLE workout_logs ADD CONSTRAINT workout_logs_check CHECK((source_type='MANUAL' AND occurrence_id IS NULL AND pose_result_id IS NULL) OR
  (source_type='OCCURRENCE' AND occurrence_id IS NOT NULL AND pose_result_id IS NULL) OR (source_type='POSE' AND pose_result_id IS NOT NULL) OR
  (source_type='AI' AND occurrence_id IS NULL AND pose_result_id IS NULL AND coalesce(jsonb_typeof(source_snapshot->'aiSummary')='object',false)));
CREATE INDEX progress_ai_logs ON workout_logs(owner_user_id,performed_at DESC,id DESC) WHERE source_type='AI' AND deleted_at IS NULL;
