-- Idempotent fix for seeded equipment support_revisions and duplicate mountain_climbers
INSERT INTO support_revisions (content_type, content_id, version, document, svg_regions, action)
SELECT 'equipment', id, 1, jsonb_build_object('slug', slug, 'nameVi', label_vi), '[]'::jsonb, 'BOOTSTRAP'
FROM equipment
WHERE id IN ('dumbbell', 'cable', 'machine', 'resistance_band')
ON CONFLICT DO NOTHING;

UPDATE equipment
SET current_published_version = COALESCE(current_published_version, 1),
    current_draft_version = COALESCE(current_draft_version, 1),
    edit_version = GREATEST(edit_version, 1)
WHERE id IN ('dumbbell', 'cable', 'machine', 'resistance_band');

UPDATE exercises
SET lifecycle = 'ARCHIVED',
    current_published_version = NULL,
    deleted_at = COALESCE(deleted_at, now())
WHERE id = 'mountain_climbers'
  AND lifecycle <> 'ARCHIVED';
