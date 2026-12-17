WITH 'kb_3c4f96e634672bb0' AS v
CALL (v) {
  MATCH (n:SmartGymKB {kb_version:v}) RETURN count(n) AS nodes
}
CALL (v) {
  MATCH (:SmartGymKB {kb_version:v})-[r]->(:SmartGymKB {kb_version:v})
  RETURN count(r) AS relationships
}
RETURN nodes, relationships;
