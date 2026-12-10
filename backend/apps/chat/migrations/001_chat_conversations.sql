-- Chat history per account (ADR 0032). The whole conversation is one row: the Web keeps the turns as a list
-- and saves it after each answer. Rows not touched for 90 days are deleted by the chat service.
CREATE TABLE chat_migrations (version integer PRIMARY KEY, checksum text NOT NULL);
CREATE TABLE chat_conversations (
  id uuid PRIMARY KEY,
  owner_user_id uuid NOT NULL,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  turns jsonb NOT NULL CHECK (jsonb_typeof(turns) = 'array' AND jsonb_array_length(turns) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0)
);
CREATE INDEX chat_conversations_owner_recent ON chat_conversations (owner_user_id, updated_at DESC);
CREATE INDEX chat_conversations_stale ON chat_conversations (updated_at);
