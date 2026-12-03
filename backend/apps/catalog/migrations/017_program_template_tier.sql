ALTER TABLE program_templates
  ADD COLUMN IF NOT EXISTS recommended_tier text
  CHECK (recommended_tier IS NULL OR recommended_tier IN ('home_no_equip', 'full_body', 'upper_lower', 'push_pull_legs'));

UPDATE program_templates SET recommended_tier = id
WHERE id IN ('home_no_equip', 'full_body', 'upper_lower', 'push_pull_legs')
  AND recommended_tier IS NULL;
