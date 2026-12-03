CREATE TABLE IF NOT EXISTS program_templates (
  id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9_-]{1,63}$'),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  subtitle text NOT NULL DEFAULT '',
  level text NOT NULL DEFAULT 'Trung bình',
  days_per_week integer NOT NULL DEFAULT 3 CHECK (days_per_week BETWEEN 1 AND 7),
  duration_weeks integer NOT NULL DEFAULT 6 CHECK (duration_weeks BETWEEN 1 AND 52),
  focus text NOT NULL DEFAULT 'Toàn thân',
  schedule jsonb NOT NULL DEFAULT '[]'::jsonb,
  lifecycle text NOT NULL DEFAULT 'PUBLISHED' CHECK (lifecycle IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  sort_order integer NOT NULL DEFAULT 0,
  edit_version integer NOT NULL DEFAULT 1 CHECK (edit_version > 0),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS program_templates_lifecycle ON program_templates(lifecycle, sort_order) WHERE deleted_at IS NULL;

INSERT INTO program_templates (id, title, subtitle, level, days_per_week, duration_weeks, focus, schedule, lifecycle, sort_order)
VALUES
  ('full_body', 'Full Body 3 ngày / tuần', 'Cân bằng sức mạnh toàn thân, phù hợp người mới và lịch bận rộn.', 'Người mới', 3, 6, 'Toàn thân', '[]'::jsonb, 'PUBLISHED', 1),
  ('upper_lower', 'Upper / Lower 4 ngày / tuần', 'Chia thân trên và thân dưới luân phiên giúp tối ưu phục hồi cơ.', 'Trung bình', 4, 8, 'Sức mạnh & Phì đại', '[]'::jsonb, 'PUBLISHED', 2),
  ('push_pull_legs', 'Push / Pull / Legs 6 ngày', 'Lộ trình nâng cao phân nhóm cơ Đẩy, Kéo và Chân chuyên sâu.', 'Nâng cao', 6, 8, 'Tăng cơ chuyên sâu', '[]'::jsonb, 'PUBLISHED', 3),
  ('home_no_equip', 'Tập tại nhà không cần tạ', 'Bài tập trọng lượng cơ thể linh hoạt cho không gian nhỏ.', 'Mọi cấp độ', 4, 4, 'Đốt mỡ & Sức bền', '[]'::jsonb, 'PUBLISHED', 4)
ON CONFLICT (id) DO NOTHING;
