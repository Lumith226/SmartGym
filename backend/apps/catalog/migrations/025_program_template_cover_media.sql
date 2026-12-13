-- A program template cover can be picked from the media library instead of a pasted URL.
ALTER TABLE program_templates ADD COLUMN IF NOT EXISTS cover_media_id text REFERENCES media_assets(id);
CREATE INDEX IF NOT EXISTS program_templates_cover_media ON program_templates(cover_media_id) WHERE cover_media_id IS NOT NULL;
