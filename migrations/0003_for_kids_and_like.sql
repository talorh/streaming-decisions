-- Whether it's fine for children under 12, as the AI judged it once (src/jobs/judge-titles.ts): genres can't say, as
-- Bluey's and South Park's are the same. Null until it's judged.
ALTER TABLE titles ADD COLUMN for_kids INTEGER CHECK (for_kids IN (0, 1));
-- Descriptions in the search index are now the story alone, without the name or the cast, so all of them are due again.
UPDATE titles SET embedded_at = NULL;

-- "More like this" for a title, once the AI has chosen it (src/features/title/like-lists.ts): rows of title ids.
CREATE TABLE like_lists (
	title_id TEXT PRIMARY KEY REFERENCES titles (id),
	rows TEXT NOT NULL,
	made_at TEXT NOT NULL
) WITHOUT ROWID;
