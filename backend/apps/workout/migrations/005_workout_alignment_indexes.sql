CREATE INDEX IF NOT EXISTS workout_idempotency_expiry ON workout_idempotency(expires_at);
