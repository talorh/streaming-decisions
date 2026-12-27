# Architecture

One Worker serves everything (`src/index.ts`), with pages made on the server and small module scripts in `public/`.

![How it fits together](diagrams/how-it-fits.svg)

**A request** (`src/app/handle-request.ts`): the right hostname, same-origin for writes, static files, the check page, the pass, then the route. Every response has the CSP and `noindex`.

**The pass** (`src/auth/pass.ts`): a random id and an end time, signed with HMAC, in a `__Host-` cookie. If Turnstile can't be reached, a pass lasts an hour.

**The catalogue** (`src/features/catalogue/`): titles, offers, genres, people and arrivals in D1, from the Streaming Availability API by Movie of the Night. Its terms need the credit in the footer and on About, and forbid republishing the data as an API. `scripts/film-pages.mjs` and `scripts/load-catalogue.mjs` did the first load.

**The nightly refresh** (`src/jobs/refresh-catalogue.ts`, about 3am, live only): what has gone, what's new, what's leaving, and the week's popular titles. At most 24 requests. What it can't get to is read first the next night, or by the job below. Staging's catalogue is only as fresh as its last load.

**Filling in the catalogue** (`src/jobs/fill-catalogue.ts`, straight after the refresh): the first load stopped when the month's requests ran out, so this carries on down the lists, most popular first, a page (20 titles) a request. It only spends what's left once every refresh still to come this month has its 24 put aside, and `fill_progress` keeps its place. When every list has ended it does nothing. To see how it's going, look at `fill-catalogue` in `job_runs`.

**The search index** (`src/jobs/index-titles.ts`, every 15 minutes): titles that are new or changed go into Vectorize through bge-m3, by their story alone.

**Fine for children** (`src/jobs/judge-titles.ts`, every 15 minutes): the listings have no classifications and genres can't tell Bluey from South Park, so the AI judges each family or animated title once (`titles.for_kids`). When it isn't sure, the answer is no.

**A suggestion** (`src/features/find/ask-service.ts`):

1. The AI reads the question three times at once and the first two to finish count (`read-question.ts`): filters, the title it's quoting or joking about, a title they want more like, and which skills apply. When both name the same title, it's sure.
   At the same time it names 45 titles worth watching from what it knows (`more-ideas.ts`), and names them again when the reading finds a title to go by.
2. Code makes the first list (`candidates.ts`): that title and its sequels, the named ones that are really on their services, what the skills look for, titles close in meaning, and popular ones that fit.
3. The AI picks from the numbered list (`pick-titles.ts`) with the skills' advice, and scores each. It can search again, twice at most, by title, person, story or genre.
4. Code adds the rest of a strong match's series where there's room, and says when one of them, or the title they mean, is on a service that's switched off (`series-together.ts`).
5. The AI arranges what's left of the named ones in rows, writing each heading for the titles it chose. Code checks the numbers, adds a row for a star the matches share (from the cast lists), and when there are too few rows uses the rest of the named ones, then the best match's More like this (`idea-groups.ts`).

![The parts of a suggestion](diagrams/suggestion.svg)

A title or a person's name typed on its own never reaches the AI (`find-service.ts`). The browser tab keeps the last answer, so coming back to it from a title doesn't ask again (`public/find.js`).

The **skills** (`skills.ts`) each cover one kind of question: clue, like, family, kids, mood, star, series. Add one there: when it applies, how to choose, and what to look for first. Every search (`searches.ts`) keeps to services that are on, and to titles judged fine for them when children are mentioned, whatever the AI asks for. Each part can fail and there's still an answer.

**More like this** (`src/features/title/more-like.ts`): the index's closest stories, titles sharing people, and the series, scored together. The AI adds what the title's fans love next, then chooses and groups them (`like-lists.ts`). That's kept for 14 days in `like_lists`, for every service, and each visitor sees their own services' part. At most 300 new lists a day; past that, or without the AI, it's the scored list. The page asks for it after it has loaded (`public/like.js`).

**The AI models** are named in `src/platform/workers-ai.ts`: two that share the work and stand in for each other, as Cloudflare allows each 20 requests a minute, and a weaker backup with a higher limit. They think first for reading, and not for the rest. Before changing a model or a prompt, measure it: `scripts/ask-eval.mjs` checks only the reading, and `scripts/find-eval.mjs` runs 50 searches (`find-questions.mjs`) through the whole of Find, over a copy of the live catalogue (`copy-catalogue.mjs`). Add a question there when a search disappoints someone.

**Limits**: the zone's rate limit, 10 suggestions a minute an address, 60 a day a pass, 300 a day for the site.

**Pictures** load in the browser straight from the film API's CDN, by the signed links it gives (good until 2028, and renewed whenever a title is refreshed). Its firewall refuses requests from Workers, so they can't be fetched and kept here. Its plan allows 1 GB a month.
