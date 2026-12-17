UNWIND ["ace_pushup_780ac9ef30ade53f", "nsca_movement_progressions_feb61f58b253dc46", "ace_knee_pushup_1110308771f13921", "ace_pushup_d7f4a61d87f7d4f0", "ace_knee_pushup_b752762ac9dbf276", "ace_pushup_8bff59d0fb8e67bd"] AS ref
MATCH (c:SmartGymKB:Chunk {kb_version:"kb_3c4f96e634672bb0",node_id:ref})<-[r:HAS_CHUNK]-(s:Source {kb_version:"kb_3c4f96e634672bb0"})
RETURN s,r,c, c.node_id IN ["ace_pushup_780ac9ef30ade53f"] AS cited;
