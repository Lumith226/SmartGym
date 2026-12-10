-- T88: keep the height used for each weigh-in, so a user without a saved goal enters it only once.
ALTER TABLE body_measurements ADD COLUMN height_cm numeric(4,1) CHECK (height_cm IS NULL OR height_cm BETWEEN 100 AND 250);
