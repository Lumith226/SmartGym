-- 021 may run before bootstrap taxonomy. Repair only initial public seed revisions.
CREATE OR REPLACE FUNCTION catalog_link_seed_revisions() RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  exercise record;
BEGIN
  FOR exercise IN SELECT r.exercise_id,r.version,r.document FROM exercise_revisions r
    JOIN exercises e ON e.id=r.exercise_id AND e.current_published_version=r.version
    WHERE e.lifecycle='PUBLISHED' AND r.version=1 AND e.id IN (
      'dumbbell_bicep_curl',
      'dumbbell_hammer_curl',
      'barbell_bicep_curl',
      'cable_tricep_pushdown',
      'overhead_dumbbell_tricep_ext',
      'bench_tricep_dip',
      'wrist_curl_dumbbell',
      'lat_pulldown',
      'seated_cable_row',
      'one_arm_dumbbell_row',
      'barbell_bent_over_row',
      'cable_face_pull',
      'dumbbell_shoulder_press',
      'dumbbell_lateral_raise',
      'dumbbell_rear_delt_fly',
      'incline_dumbbell_press',
      'dumbbell_chest_fly',
      'cable_chest_crossover',
      'barbell_back_squat',
      'romanian_deadlift',
      'leg_press_machine',
      'bulgarian_split_squat',
      'leg_extension_machine',
      'lying_leg_curl_machine',
      'dumbbell_goblet_squat',
      'standing_calf_raise',
      'hanging_leg_raise',
      'russian_twist',
      'mountain_climbers',
      'resistance_band_pull_apart'
    )
  LOOP
    INSERT INTO revision_muscle_groups(exercise_id,version,group_id,rank,support_version)
    SELECT exercise.exercise_id,exercise.version,g.id,t.role,g.current_published_version
    FROM (VALUES ('primaryMuscleIds','PRIMARY'),('secondaryMuscleIds','SECONDARY')) t(field,role)
    CROSS JOIN LATERAL jsonb_array_elements_text(exercise.document->t.field) k(id)
    JOIN muscle_groups g ON g.id=k.id AND g.lifecycle='PUBLISHED' AND g.current_published_version IS NOT NULL
    ON CONFLICT DO NOTHING;
    INSERT INTO revision_equipment(exercise_id,version,equipment_id,support_version)
    SELECT exercise.exercise_id,exercise.version,q.id,q.current_published_version
    FROM jsonb_array_elements_text(exercise.document->'equipmentIds') k(id)
    JOIN equipment q ON q.id=k.id AND q.lifecycle='PUBLISHED' AND q.current_published_version IS NOT NULL
    ON CONFLICT DO NOTHING;
  END LOOP;
END $$;
SELECT catalog_link_seed_revisions();
