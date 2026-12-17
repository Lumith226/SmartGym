UNWIND ["ace_pushup_780ac9ef30ade53f"] AS ref
MATCH (c:SmartGymKB:Chunk {kb_version:"kb_3c4f96e634672bb0",node_id:ref})<-[:HAS_CHUNK]-(s:Source {kb_version:"kb_3c4f96e634672bb0"})
RETURN "PUSHUP_K08" AS example,"Trong thư viện bài tập, chống đẩy được xếp tác động tới những vùng cơ thể nào?" AS question,"Chống đẩy được xếp tác động tới các vùng cơ thể gồm cánh tay, ngực và vai. [ace_pushup_780ac9ef30ade53f]" AS reply,s.title AS source,c.section AS section,c.node_id AS cited;
