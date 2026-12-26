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
