-- Full-text and fuzzy exercise search (T77). Text is folded with catalog_search_key first, so
-- searches ignore Vietnamese accents ("nguc" finds "ngực"). The tsvector adds word-prefix matches
-- over names and summary; pg_trgm word_similarity tolerates small typos ("sqat" finds "squat").
-- The public list still orders by id, so keyset cursors keep working.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE exercise_revisions ADD COLUMN search_document tsvector GENERATED ALWAYS AS (
  to_tsvector('simple'::regconfig, catalog_search_key(
    coalesce(document->>'nameVi', '') || ' ' || coalesce(document->>'nameEn', '') || ' ' || coalesce(document->>'summary', '')))
) STORED;

CREATE INDEX exercise_revisions_search_document ON exercise_revisions USING gin(search_document);
CREATE INDEX exercise_revisions_search_trgm ON exercise_revisions USING gin(search_key gin_trgm_ops);
