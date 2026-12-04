-- New accounts default to the Vietnamese IANA zone the profile page recommends.
-- Existing rows keep their stored zone (Asia/Bangkok has the same +07:00 offset).
ALTER TABLE users ALTER COLUMN time_zone SET DEFAULT 'Asia/Ho_Chi_Minh';
