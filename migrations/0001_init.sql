-- The catalogue: what's on the Australian services, as the film API gave it, and the day's AI use.
CREATE TABLE titles (
	id TEXT PRIMARY KEY,
	kind TEXT NOT NULL CHECK (kind IN ('movie', 'series')),
	name TEXT NOT NULL,
	-- The name in lower case without accents or punctuation, for searching (shared/words.ts).
	search TEXT NOT NULL,
	year INTEGER,
	overview TEXT NOT NULL,
	runtime INTEGER,
	seasons INTEGER,
	rating INTEGER,
	genres TEXT NOT NULL,
	cast_names TEXT NOT NULL,
	directors TEXT NOT NULL,
	poster_url TEXT,
	tall_url TEXT,
	wide_url TEXT,
	-- Popularity over the year: lower is more popular. 1000000 is a title no popularity list has had yet.
	rank INTEGER NOT NULL DEFAULT 1000000,
	-- This week's popularity order; null outside the week's list.
	hot INTEGER,
	-- When its description last went into the search index; null when it's due.
	embedded_at TEXT,
	updated_at TEXT NOT NULL
);
CREATE INDEX titles_rank ON titles (rank);
CREATE INDEX titles_kind_rank ON titles (kind, rank);
CREATE INDEX titles_hot ON titles (hot) WHERE hot IS NOT NULL;
CREATE INDEX titles_search ON titles (search);
CREATE INDEX titles_due ON titles (rank) WHERE embedded_at IS NULL;

CREATE TABLE offers (
	title_id TEXT NOT NULL REFERENCES titles (id),
	service TEXT NOT NULL,
	link TEXT NOT NULL,
	expires_at TEXT,
	PRIMARY KEY (title_id, service)
) WITHOUT ROWID;
CREATE INDEX offers_expiring ON offers (expires_at) WHERE expires_at IS NOT NULL;

-- When a title arrived on a service, from the film API's changes: kept apart, as offers are replaced whole.
CREATE TABLE arrivals (
	title_id TEXT NOT NULL REFERENCES titles (id),
	service TEXT NOT NULL,
	arrived_at TEXT NOT NULL,
	PRIMARY KEY (title_id, service)
) WITHOUT ROWID;
CREATE INDEX arrivals_at ON arrivals (arrived_at);

CREATE TABLE title_genres (
	genre TEXT NOT NULL,
	title_id TEXT NOT NULL REFERENCES titles (id),
	PRIMARY KEY (genre, title_id)
) WITHOUT ROWID;
CREATE INDEX title_genres_title ON title_genres (title_id);

CREATE TABLE people (
	title_id TEXT NOT NULL REFERENCES titles (id),
	name TEXT NOT NULL,
	search TEXT NOT NULL,
	PRIMARY KEY (title_id, search)
) WITHOUT ROWID;
CREATE INDEX people_search ON people (search);

-- Suggestions asked for in a Melbourne day, by pass and for the whole site ('site'). Never the question.
CREATE TABLE ai_usage (
	day TEXT NOT NULL,
	who TEXT NOT NULL,
	uses INTEGER NOT NULL,
	PRIMARY KEY (day, who)
) WITHOUT ROWID;

CREATE TABLE job_runs (
	job TEXT PRIMARY KEY,
	ran_at TEXT NOT NULL,
	ok INTEGER NOT NULL CHECK (ok IN (0, 1)),
	detail TEXT NOT NULL
);
