MATCH (e:SmartGymKB:Exercise {node_id:'SQUAT'})
WHERE e.kb_version='kb_3c4f96e634672bb0'
MATCH (e)-[a:HAS_CRITERION]->(t)
MATCH (t)-[b:SUPPORTED_BY]->(c)
MATCH (s)-[d:HAS_CHUNK]->(c)
WHERE t.kb_version=e.kb_version
  AND c.kb_version=e.kb_version
  AND s.kb_version=e.kb_version
RETURN e,a,t,b,c,d,s
LIMIT 100;
