-- Like occurrence IDs, a Pose result stays reserved after soft deletion.
-- Keep all historical logs, even when several already use one result.
LOCK TABLE workout_logs IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE IF NOT EXISTS progress_pose_claims (
  owner_user_id uuid NOT NULL, result_id uuid NOT NULL,
  PRIMARY KEY (owner_user_id,result_id)
);
CREATE OR REPLACE FUNCTION progress_pose_ids(entry workout_logs)
RETURNS SETOF uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT DISTINCT value::uuid FROM (
    SELECT entry.pose_result_id::text AS value
    UNION ALL SELECT entry.source_snapshot #>> '{aiSummary,poseResultId}'
    UNION ALL SELECT item #>> '{summary,poseResultId}'
      FROM jsonb_array_elements(coalesce(entry.source_snapshot->'aiResults','[]')) item
  ) ids WHERE value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;
INSERT INTO progress_pose_claims
SELECT l.owner_user_id, id_value FROM workout_logs l CROSS JOIN LATERAL progress_pose_ids(l) id_value
ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION progress_claim_pose() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id THEN
    RAISE EXCEPTION 'Log owner is immutable';
  END IF;
  INSERT INTO progress_pose_claims
    SELECT NEW.owner_user_id,rid FROM progress_pose_ids(NEW) rid
    WHERE TG_OP='INSERT' OR NOT EXISTS (SELECT 1 FROM progress_pose_ids(OLD) prev WHERE prev=rid)
    ORDER BY rid;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS progress_reserve_pose ON workout_logs;
CREATE TRIGGER progress_reserve_pose AFTER INSERT OR UPDATE OF owner_user_id,pose_result_id,source_snapshot
ON workout_logs FOR EACH ROW EXECUTE FUNCTION progress_claim_pose();
