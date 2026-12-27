# Architecture

How Decisions works inside. What it does for a family is in [spec.md](spec.md), the rules for its code in [development-standards.md](development-standards.md), and the ids of everything on Cloudflare in [runbooks/cloudflare-setup.md](runbooks/cloudflare-setup.md).

[At a glance](#at-a-glance) · [A request](#a-request) · [The pass](#the-pass) · [A suggestion](#a-suggestion) · [More like this](#more-like-this) · [The AI](#the-ai) · [The catalogue](#the-catalogue) · [The jobs](#the-jobs) · [The data](#the-data) · [Limits](#limits) · [When something fails](#when-something-fails) · [Building and releasing](#building-and-releasing) · [Where things are](#where-things-are) · [Decisions made](#decisions-made)

## At a glance

One Cloudflare Worker serves everything. It makes each page on the server, and small scripts in `public/` add to them. There's no framework, no build step for the browser, and one package (`zod`).

![How it fits together](diagrams/how-it-fits.svg)

| Part | What it's for |
|---|---|
| Worker | pages, suggestions and the jobs, run in Sydney beside the database |
| D1 | the catalogue, the day's counts, and how the jobs are going |
| Vectorize | each title's story as numbers, so a description finds one close in meaning |
| Workers AI | reading what a family says, naming, choosing and arranging |
| Turnstile | checks at the door that a visitor is a person |
| Rate limits | two layers: the zone's, and the Worker's own |
| Streaming Availability API | what's on Australian services, read only by the nightly jobs |
| GitHub and Workers Builds | the code, and each release |

Live and staging are separate Workers, with their own database, index, widget and secrets.

## A request

`src/index.ts` builds what everything may use (`AppDeps`), then `src/app/handle-request.ts` takes each request through these steps, stopping at the first that says no:

1. **Host.** Any address but the site's own gets a bare 404.
2. **Same origin.** Anything but a GET or HEAD must come from the site's own pages (403).
3. **Static files** in `public/` are sent. They're open, and hold nothing of the catalogue's.
4. **The pass** is read. `/check` is the only page that works without one: a page goes there and comes back, and a script gets a 401.
5. **The page limit** (429).
6. **The route**, from the lists in `src/features/*/<name>-routes.ts`.

Every response, errors included, gets the Content Security Policy (this site only, plus the poster host, plus Turnstile on the check page) and `noindex`.

| Route | What it does |
|---|---|
| `GET`, `POST /check` | the door |
| `GET /` | Home |
| `GET /browse` | a grid by kind, genre and order |
| `GET /find` | the box, and the answer when it's a name |
| `POST /api/suggest` | the answer when it's a description |
| `GET /title/:id` | a title |
| `GET /title/:id/like` | its More like this rows, which its page asks for once it's there |
| `GET`, `POST /services` | the switches |
| `GET /about` | about, credits and privacy |

## The pass

`src/auth/pass.ts`. After Turnstile, the browser gets a `__Host-pass` cookie: a random id and an end time, signed with HMAC-SHA-256. Nothing is stored about it. It lasts 30 days, or an hour when Turnstile itself couldn't be reached, so a Cloudflare problem doesn't lock the family out. The token has to be made for this page on this host, and afterwards a visitor only goes to a path on this site.

## A suggestion

`src/features/find/ask-service.ts` runs it. It takes about 10 to 20 seconds, as accuracy matters more than speed.

![The parts of a suggestion](diagrams/suggestion.svg)

**First, is it a name?** A title or a person typed on its own never reaches the AI (`find-service.ts`): the catalogue answers straight away.

**1. Read** (`read-question.ts`). The AI thinks about the question three times at once, on two models, and the first two to finish count. It gives filters (kind, length, years, genres, what to leave out, children watching), the title being quoted or described, one they want more like, a person, and which skills apply. When both name the same title, it's sure.

**2. Name** (`more-ideas.ts`), at the same time. The AI names 70 titles from what it knows, best first, in plain lines. The ones in the catalogue and on their services carry on. When the reading finds a title to go by, it names again around that title.

**3. Gather** (`candidates.ts`). Code makes a numbered list: the title that's meant and its series, the named ones, what the skills look for, titles close in meaning, and popular ones that fit.

**4. Pick** (`pick-titles.ts`). The AI chooses up to 5 from the list and scores each out of 100 for how much of what they said is true of it. It can search again, twice at most, by title, person, story or genre. It gives each pick's number and name, and the name counts, as it sometimes writes the number of the line above. Picks under 60 are left out when there's a better one, and under 50 always.

**5. Keep a series together** (`series-together.ts`). Code adds a strong match's sequels where there's room, and says when one, or the title they mean, is on a service that's switched off.

**6. Arrange** (`more-ideas.ts`, `idea-groups.ts`). The AI puts what's left into up to 3 rows, each with one reason as its heading. Code drops anything already shown and any row with fewer than 3, and adds a row for a star the matches share, from the cast lists. When fewer than 2 rows are left it adds, in order:

1. the rest of what the AI named
2. the best match's More like this
3. the catalogue's own closest titles, which needs no AI

**What code decides, whatever the AI says:** only services that are on; only titles judged fine for children when children are mentioned, and never horror, war or crime for them; and only titles in the catalogue. That's in `searches.ts`, which every search goes through.

**The skills** (`skills.ts`) each cover one kind of question, two at most at a time: `clue` (a joke, a quote, a half-remembered plot), `like`, `family`, `kids`, `mood`, `star` and `series`. A skill has when it applies, how to choose, and what to look for first. To make the AI better at something, add one or sharpen one.

The browser tab keeps the last answer, so coming back from a title doesn't ask again. A link from another site shows a button instead of asking, as asking uses up the day's suggestions (`public/find.js`).

## More like this

`src/features/title/`. The first time anyone opens a title, the AI names what its fans love next, then chooses from those and from the scored list, in rows with headings, then checks its rows and takes out any that don't belong (`like-lists.ts`). The result is kept for 14 days, over every service, and each visitor sees their own services' part.

The scored list (`more-like.ts`) needs no AI. It adds up being in the same series, how close the stories are, shared genres and people, and ratings. It's what shows when the AI can't answer or the day's limit is reached.

## The AI

Models are named only in `src/platform/workers-ai.ts`.

| Model | Used for |
|---|---|
| DeepSeek V4.1 Flash (December) | two readings, picking, the last check of More like this, judging for children |
| DeepSeek V4.1 Flash (October) | the third reading, naming, arranging, choosing More like this |
| Gemma 4 26B | when neither of those answers |
| bge-m3 | stories and descriptions as numbers |

Cloudflare allows each DeepSeek model 20 requests a minute for the whole account, and a suggestion makes about eight. Sharing them doubles that, and each stands in for the other. Gemma allows 300 a minute but is weaker at jokes.

An answer that isn't what was asked for counts as no answer, and the next model is tried. Models with a date in their name are retired after a few months: check them when doing the security audit.

**Measuring it.** `scripts/find-eval.mjs` runs 50 real searches (`find-questions.mjs`) through the whole of Find, over a copy of the live catalogue. It checks what's certain; whether the rows are good is read by a person or an agent. `scripts/ask-eval.mjs` checks only the reading.

## The catalogue

Titles come from the [Streaming Availability API by Movie of the Night](https://www.movieofthenight.com/about/api), for 14 services and only what's included with them. Its terms need the credit in the footer and on About, and forbid passing the data on as an API. It allows 1,000 requests a month, shared by everything.

Pictures load in the browser straight from its CDN, by signed links that are renewed whenever a title is refreshed. It refuses requests from Workers, so they can't be kept here. Its plan allows 1 GB a month.

`scripts/film-pages.mjs` and `scripts/load-catalogue.mjs` did the first load. After that the jobs keep it up by themselves.

## The jobs

`src/jobs/`. How each last went is in the `job_runs` table.

| Job | When | What it does |
|---|---|---|
| `refresh-catalogue` | about 3am in Melbourne, live only | what has gone, what's new, what's leaving, and the week's popular titles; at most 24 requests |
| `fill-catalogue` | straight after | carries on down the long lists the first load didn't finish, most popular first |
| `judge-titles` | every 15 minutes | asks the AI once whether each family or animated title is fine for children; when unsure, no |
| `index-titles` | every 15 minutes | puts new and changed stories in the search index, and takes out what has gone |

- `fill-catalogue` spends only what the month can spare, once every refresh still to come has its 24 requests put aside. When every list has ended, it does nothing.
- Each keeps its place in the database, so a run that stops carries on from there, and running one twice does no harm.
- Staging doesn't call the film API, so its catalogue is only as fresh as its last load.

## The data

| Table | What's in it |
|---|---|
| `titles` | one row each: name, story, year, length, genres, cast, rating, pictures, popularity, `for_kids`, and when it was last indexed |
| `offers` | which service has it, the link, and when it leaves |
| `arrivals` | when it came to a service, for "New" |
| `title_genres`, `people` | for browsing and searching |
| `like_lists` | More like this, for 14 days |
| `ai_usage` | the day's counts, never the question |
| `fill_progress`, `change_progress` | where the nightly jobs are up to |
| `job_runs` | how each job last went |

**About visitors**, only the day's counts are kept, against the pass's random id and a one-way code of the connection's address that changes every day (`src/auth/home-key.ts`). They're cleared the next day. The services chosen are in a cookie on their own device.

## Limits

| What | Limit |
|---|---|
| The check and suggestions | 30 in 10 seconds an address, at Cloudflare's edge (`infra/zone-talor-org/rate-limit.json`) |
| Tries at the check | 20 a minute an address |
| Pages | 120 a minute an address |
| Suggestions | 10 a minute an address; 60 a day a pass; 150 a day an address; 300 a day for the site |
| New More like this lists | 100 a day an address; 300 a day for the site |
| Film API | 1,000 a month, with the last 5 never used |

## When something fails

| What | What a family sees |
|---|---|
| One AI model | nothing: the next answers |
| Every AI model | the closest matches from the catalogue, and a note saying so |
| The search index | suggestions from names, people and genres |
| Turnstile | an hour's pass |
| The film API | yesterday's catalogue; the job carries on the next night |
| A bad release | nothing: a build that fails doesn't deploy |

`npm run logs` shows warnings and errors, and [runbooks/incident.md](runbooks/incident.md) says what to do.

## Building and releasing

![From a change to the live site](diagrams/release.svg)

1. **A branch.** `npm run check` and `npm run e2e`.
2. **Staging.** `npm run staging` applies its migrations and deploys the commit from this computer.
3. **`npm run release`**, on `main`. It stops unless staging has run the commit, every check and the browser suite pass, live's migrations are applied, the changelog has a new line, and a dry run works. It scans what it's about to send for keys.
4. **GitHub.** It pushes `main` and `staging` to [talorh/streaming-decisions](https://github.com/talorh/streaming-decisions).
5. **Workers Builds** sees the push to `main`. It installs with `npm ci`, runs `npm run check` again on a clean machine, then `npm run deploy:builds`, which deploys with the changelog line as the message and the commit as the tag. This takes about a minute.
6. The release waits for that build and says whether it deployed.

Only `main` builds. Pull requests and other branches build nothing, so nobody else's code runs with the site's token. The Worker's secrets aren't in the build: they stay on the Worker. Settings and commands are in [runbooks/cloudflare-setup.md](runbooks/cloudflare-setup.md).

## Where things are

```
src/
  index.ts          the Worker: requests and jobs
  app/              the request's path, routes, config, errors
  auth/             the pass, and the day's code for an address
  features/         home, browse, find, title, services, catalogue, check, about
  jobs/             what runs on a schedule
  platform/         one file for each outside service
  shared/, ui/      words, dates, html, cards, layout
public/             styles, fonts and page scripts
migrations/         the database
scripts/            checks, releases, logs, measuring the AI, the first load
tests/              unit tests; tests/e2e is the browser suite
infra/              the zone's rate limit
```

## Decisions made

- **One Worker, no framework.** Pages are made on the server, so they're quick on a phone and mostly work without scripts.
- **The AI chooses from a list.** It can't offer a title that isn't there, and it doesn't have to know what's on.
- **Many small steps, not one big question.** Each can be measured, limited, retried and replaced.
- **No accounts.** The site knows nothing worth stealing. Turnstile and limits keep scripts out.
- **Smaller models on Cloudflare**, not a bigger one elsewhere: no other account, key or bill, and nothing leaves Cloudflare.
- **No sport.** No free source lists what's on, and a switch that finds nothing isn't wanted.
