MATCH (e:SmartGymKB:Exercise {kb_version:"kb_3c4f96e634672bb0",node_id:'SQUAT'})
      -[h:HAS_CRITERION]->(t:SmartGymKB:TechniqueCriterion)
      -[r:SUPPORTED_BY]->(c:SmartGymKB:Chunk)
      <-[d:HAS_CHUNK]-(s:SmartGymKB:Source)
WHERE t.kb_version=e.kb_version AND c.kb_version=e.kb_version AND s.kb_version=e.kb_version
  AND t.node_id IN ['squat_bracing','squat_start_feet','squat_range','squat_knee_tracking']
RETURN e,h,t,r,c,d,s;
