-- Birth year keeps the age current; the training place guides the suggested program.
ALTER TABLE body_goals ADD COLUMN birth_year integer, ADD COLUMN training_place text
  CHECK (training_place IN ('home_none','home_weights','gym'));
UPDATE body_goals SET birth_year = extract(year FROM updated_at)::integer - age;
