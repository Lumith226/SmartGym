-- A manually scheduled day is not an application of the whole weekly program.
ALTER TABLE workout_schedules ADD COLUMN program_application_id uuid REFERENCES workout_programs(id);
CREATE INDEX workout_schedule_application ON workout_schedules(program_application_id) WHERE status='ACTIVE';

-- Recognize old complete weekly applications by their common dates, time and timezone.
-- One-off and incomplete schedules remain independent; no schedule or occurrence is deleted.
WITH complete_groups AS (
 SELECT p.program_id,s.start_date,s.end_date,s.local_start,s.time_zone
 FROM workout_schedules s JOIN workout_plans p ON p.id=s.plan_id
 WHERE s.status='ACTIVE' AND p.status='ACTIVE' AND p.program_id IS NOT NULL AND s.mode='WEEKLY'
   AND s.weekdays=ARRAY[p.program_weekday::integer]
 GROUP BY p.program_id,s.start_date,s.end_date,s.local_start,s.time_zone
 HAVING count(DISTINCT s.plan_id)=(SELECT count(*) FROM workout_plans d WHERE d.program_id=p.program_id AND d.status='ACTIVE')
)
UPDATE workout_schedules s SET program_application_id=g.program_id
FROM complete_groups g,workout_plans p
WHERE p.id=s.plan_id AND p.program_id=g.program_id AND s.status='ACTIVE' AND s.mode='WEEKLY'
 AND s.weekdays=ARRAY[p.program_weekday::integer] AND s.start_date=g.start_date
 AND s.end_date IS NOT DISTINCT FROM g.end_date AND s.local_start=g.local_start AND s.time_zone=g.time_zone;
