-- T89: food diary per local day, owned by Progress (replaces the browser-only list in /cong-cu).
CREATE TABLE IF NOT EXISTS nutrition_entries (
  id uuid PRIMARY KEY,
  owner_user_id uuid NOT NULL,
  local_date date NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  calories numeric(6,1) NOT NULL CHECK (calories BETWEEN 0 AND 5000),
  protein_g numeric(5,1) NOT NULL DEFAULT 0 CHECK (protein_g BETWEEN 0 AND 500),
  carbs_g numeric(5,1) NOT NULL DEFAULT 0 CHECK (carbs_g BETWEEN 0 AND 500),
  fat_g numeric(5,1) NOT NULL DEFAULT 0 CHECK (fat_g BETWEEN 0 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS nutrition_entries_owner_day ON nutrition_entries (owner_user_id, local_date, created_at, id);
