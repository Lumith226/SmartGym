CREATE TABLE IF NOT EXISTS program_categories (
  id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9_-]{1,63}$'),
  name_vi text NOT NULL CHECK (length(btrim(name_vi)) BETWEEN 1 AND 120),
  description_vi text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS program_template_categories (
  template_id text NOT NULL REFERENCES program_templates(id) ON DELETE CASCADE,
  category_id text NOT NULL REFERENCES program_categories(id) ON DELETE CASCADE,
  PRIMARY KEY (template_id, category_id)
);

CREATE INDEX IF NOT EXISTS program_template_categories_cat_idx
  ON program_template_categories(category_id, template_id);

ALTER TABLE program_templates
  ADD COLUMN IF NOT EXISTS cover_image_url text,
  ADD COLUMN IF NOT EXISTS equipment_summary text NOT NULL DEFAULT 'Phòng gym',
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false;

INSERT INTO program_categories (id, name_vi, description_vi, sort_order, is_active)
VALUES
  ('for_beginners', 'Cho người mới bắt đầu', 'Giáo án dễ làm quen, phù hợp người mới tập hoặc tập tại nhà.', 1, true),
  ('muscle_strength', 'Tăng cơ & Sức mạnh', 'Lộ trình phân chia nhóm cơ tối ưu cho phát triển cơ bắp và sức mạnh.', 2, true),
  ('home_fitness', 'Tập tại nhà & Đốt mỡ', 'Linh hoạt cho không gian nhỏ, không cần nhiều dụng cụ.', 3, true)
ON CONFLICT (id) DO NOTHING;

UPDATE program_templates
SET is_featured = true, equipment_summary = 'Tạ đòn · Tạ đơn · Máy'
WHERE id = 'full_body' AND equipment_summary = 'Phòng gym';

UPDATE program_templates
SET equipment_summary = 'Phòng gym đầy đủ'
WHERE id = 'upper_lower' AND equipment_summary = 'Phòng gym';

UPDATE program_templates
SET is_featured = true, equipment_summary = 'Phòng gym đầy đủ'
WHERE id = 'push_pull_legs' AND equipment_summary = 'Phòng gym';

UPDATE program_templates
SET is_featured = true, equipment_summary = 'Không cần tạ (Bodyweight)'
WHERE id = 'home_no_equip' AND equipment_summary = 'Phòng gym';

INSERT INTO program_template_categories (template_id, category_id)
SELECT t.id, c.id
FROM (VALUES
  ('full_body', 'for_beginners'),
  ('full_body', 'muscle_strength'),
  ('upper_lower', 'for_beginners'),
  ('upper_lower', 'muscle_strength'),
  ('push_pull_legs', 'muscle_strength'),
  ('home_no_equip', 'for_beginners'),
  ('home_no_equip', 'home_fitness')
) AS v(tid, cid)
JOIN program_templates t ON t.id = v.tid
JOIN program_categories c ON c.id = v.cid
ON CONFLICT DO NOTHING;
