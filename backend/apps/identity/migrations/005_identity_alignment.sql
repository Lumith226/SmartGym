ALTER TABLE sessions DROP CONSTRAINT IF EXISTS sessions_user_id_fkey;
ALTER TABLE sessions ADD CONSTRAINT sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE email_actions DROP CONSTRAINT IF EXISTS email_actions_user_id_fkey;
ALTER TABLE email_actions ADD CONSTRAINT email_actions_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS sessions_user_expires ON sessions(user_id, expires_at);
CREATE INDEX IF NOT EXISTS email_actions_user_expires ON email_actions(user_id, expires_at);
CREATE INDEX IF NOT EXISTS identity_outbox_published ON outbox_events(published_at);
