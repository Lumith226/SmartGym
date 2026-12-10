-- Every template only uses bodyweight exercises from the library, so the equipment labels from 018
-- ("Tạ đòn · Tạ đơn · Máy", "Phòng gym đầy đủ") were wrong. Upper/Lower is an intermediate program
-- and should not be listed for beginners.
UPDATE program_templates t
SET equipment_summary = 'Không cần dụng cụ'
WHERE NOT EXISTS (
  SELECT 1
  FROM jsonb_array_elements(t.schedule) AS day(value),
       jsonb_array_elements(coalesce(day.value->'exercises', '[]'::jsonb)) AS item(value)
  JOIN exercises e ON e.id = item.value->>'exerciseId'
  JOIN exercise_revisions r ON r.exercise_id = e.id AND r.version = e.current_published_version
  WHERE NOT (coalesce(r.document->'equipmentIds', '[]'::jsonb) <@ '["bodyweight"]'::jsonb)
);

DELETE FROM program_template_categories
WHERE template_id = 'upper_lower' AND category_id = 'for_beginners';
