CREATE INDEX IF NOT EXISTS exercises_lifecycle ON exercises(lifecycle) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS exercise_revisions_title ON exercise_revisions((document->>'nameVi'));
CREATE INDEX IF NOT EXISTS catalog_audit_created_at ON catalog_audit(at DESC);
