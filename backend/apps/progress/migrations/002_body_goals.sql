CREATE TABLE IF NOT EXISTS body_goals (
  owner_user_id uuid PRIMARY KEY,
  sex text NOT NULL CHECK (sex IN ('male', 'female')),
  age integer NOT NULL CHECK (age BETWEEN 10 AND 100),
  height_cm numeric(5,1) NOT NULL CHECK (height_cm BETWEEN 100 AND 250),
  weight_kg numeric(5,1) NOT NULL CHECK (weight_kg BETWEEN 25 AND 300),
  activity_factor numeric(3,2) NOT NULL CHECK (activity_factor BETWEEN 1.10 AND 2.50),
  goal text NOT NULL CHECK (goal IN ('cut', 'maintain', 'bulk')),
  bmi numeric(4,1) NOT NULL,
  bmi_category text NOT NULL,
  bmr integer NOT NULL,
  tdee integer NOT NULL,
  target_calories integer NOT NULL,
  protein_grams integer NOT NULL,
  carbs_grams integer NOT NULL,
  fat_grams integer NOT NULL,
  water_ml integer NOT NULL,
  recommended_template_id text NOT NULL DEFAULT 'full_body',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS body_measurements (
  id uuid PRIMARY KEY,
  owner_user_id uuid NOT NULL,
  measured_at timestamptz NOT NULL DEFAULT now(),
  weight_kg numeric(5,1) NOT NULL CHECK (weight_kg BETWEEN 25 AND 300),
  bmi numeric(4,1) NOT NULL,
  notes text
);

CREATE INDEX IF NOT EXISTS body_measurements_owner_at
  ON body_measurements (owner_user_id, measured_at DESC);
