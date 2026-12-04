-- A program groups one plan per weekday (ADR 0033). Plans stay the unit that schedules and
-- sessions point at; a program only owns their weekday slot, its name and its length.
CREATE TABLE workout_programs(
  id uuid PRIMARY KEY,
  owner_user_id uuid NOT NULL,
  name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 120),
  source_template_id text CHECK(source_template_id IS NULL OR source_template_id ~ '^[a-z0-9_-]{1,80}$'),
  duration_weeks integer NOT NULL DEFAULT 4 CHECK(duration_weeks BETWEEN 1 AND 52),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','ARCHIVED')),
  version integer NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX workout_programs_owner_status ON workout_programs(owner_user_id,status,id);

ALTER TABLE workout_plans
  ADD COLUMN program_id uuid REFERENCES workout_programs(id),
  ADD COLUMN program_weekday smallint CHECK(program_weekday BETWEEN 1 AND 7),
  ADD CONSTRAINT workout_plans_program_slot CHECK((program_id IS NULL)=(program_weekday IS NULL));
CREATE UNIQUE INDEX workout_plans_program_day ON workout_plans(program_id,program_weekday) WHERE status='ACTIVE' AND program_id IS NOT NULL;

-- Backfill: the Web used to name the plans of a program "<program> — <T2..T7|CN>: <day>".
-- Group active plans by that prefix; a plan without the prefix becomes a one-day program.
-- When two plans claim the same weekday, the one with a running schedule (then the newest)
-- joins the program and the others stay standalone plans. Nothing is deleted.
CREATE TEMP TABLE program_backfill ON COMMIT DROP AS
WITH parsed AS (
  SELECT p.id, p.owner_user_id, p.created_at,
    coalesce(nullif(left(btrim(split_part(p.title, ' — ', 1)), 120), ''), left(p.title, 120)) AS prefix,
    CASE substring(p.title FROM ' — (T[2-7]|CN):')
      WHEN 'T2' THEN 1 WHEN 'T3' THEN 2 WHEN 'T4' THEN 3 WHEN 'T5' THEN 4 WHEN 'T6' THEN 5 WHEN 'T7' THEN 6 WHEN 'CN' THEN 7 END AS label_day,
    (SELECT s.weekdays[1] FROM workout_schedules s WHERE s.plan_id=p.id AND s.status='ACTIVE' AND s.mode='WEEKLY' ORDER BY s.created_at LIMIT 1) AS schedule_day,
    (SELECT ceil((s.end_date - s.start_date + 1)/7.0)::int FROM workout_schedules s WHERE s.plan_id=p.id AND s.status='ACTIVE' AND s.end_date IS NOT NULL
      ORDER BY s.created_at DESC LIMIT 1) AS weeks,
    EXISTS(SELECT 1 FROM workout_schedules s WHERE s.plan_id=p.id AND s.status='ACTIVE') AS scheduled
  FROM workout_plans p WHERE p.status='ACTIVE'
), ranked AS (
  SELECT *, coalesce(label_day, schedule_day, 1) AS day,
    row_number() OVER (PARTITION BY owner_user_id, prefix, coalesce(label_day, schedule_day, 1) ORDER BY scheduled DESC, created_at DESC, id) AS rn
  FROM parsed
), groups AS (
  SELECT owner_user_id, prefix, gen_random_uuid() AS program_id, min(created_at) AS created_at,
    least(52, greatest(1, coalesce(max(weeks), 4))) AS weeks
  FROM ranked WHERE rn=1 GROUP BY owner_user_id, prefix
)
SELECT r.id AS plan_id, r.day, g.program_id, g.owner_user_id, g.prefix, g.created_at, g.weeks
FROM ranked r JOIN groups g USING (owner_user_id, prefix) WHERE r.rn=1;

INSERT INTO workout_programs(id,owner_user_id,name,duration_weeks,created_at,updated_at)
SELECT DISTINCT program_id, owner_user_id, prefix, weeks, created_at, created_at FROM program_backfill;
UPDATE workout_plans p SET program_id=b.program_id, program_weekday=b.day FROM program_backfill b WHERE p.id=b.plan_id;
