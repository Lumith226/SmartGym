-- One still picture per wrong rep of an AI session (ADR 0036). Removed with the log or the account.
CREATE TABLE log_rep_images(
 log_id uuid NOT NULL REFERENCES workout_logs(id) ON DELETE CASCADE,
 rep integer NOT NULL CHECK(rep BETWEEN 1 AND 100),
 jpeg bytea NOT NULL CHECK(octet_length(jpeg) BETWEEN 100 AND 45000),
 PRIMARY KEY(log_id,rep)
);
