-- How far the nightly job has got down each long list of the film API's (src/jobs/fill-catalogue.ts).
CREATE TABLE fill_progress (
	list TEXT PRIMARY KEY,
	-- Pages had so far, and where the next one starts; null is the beginning.
	pages INTEGER NOT NULL,
	cursor TEXT,
	-- 1 once the list has ended.
	done INTEGER NOT NULL CHECK (done IN (0, 1))
) WITHOUT ROWID;
-- Where the first load (scripts/film-pages.mjs) stopped.
INSERT INTO fill_progress (list, pages, cursor, done) VALUES
	('older-movie', 33, '1250:31249', 0),
	('older-series', 0, NULL, 0),
	('recent-movie', 160, '25370366:200', 0),
	('recent-series', 160, '8889089:163', 0);

-- How far the nightly job has read what's new and what has gone (src/jobs/read-changes.ts): changes from `since`, and
-- where the next page starts when it stopped before the end.
CREATE TABLE change_progress (
	kind TEXT PRIMARY KEY CHECK (kind IN ('new', 'removed')),
	since TEXT NOT NULL,
	cursor TEXT
) WITHOUT ROWID;
-- What the first load had already.
INSERT INTO change_progress (kind, since, cursor) VALUES ('new', '2026-12-25T19:00:00.000Z', NULL), ('removed', '2026-12-25T23:00:00.000Z', NULL);
