MATCH (m:SmartGymKB:ModelLabel {kb_version:"kb_3c4f96e634672bb0"}) RETURN m.exercise_code AS exercise,count(m) AS labels,collect(distinct m.model_sha256) AS model ORDER BY exercise;
