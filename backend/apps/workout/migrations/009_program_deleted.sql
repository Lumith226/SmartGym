-- A deleted program is hidden for good but its rows stay, so past sessions keep their history.
ALTER TABLE workout_programs DROP CONSTRAINT workout_programs_status_check;
ALTER TABLE workout_programs ADD CONSTRAINT workout_programs_status_check CHECK(status IN ('ACTIVE','ARCHIVED','DELETED'));
