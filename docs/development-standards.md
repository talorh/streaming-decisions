# Development standards

The rules the code follows. Every one is a **must**. Code found breaking one is fixed. Those marked * are checked by `npm run check`, which has to pass before every commit; the rest are checked in review. Section numbers stay put, as comments and reviews point at them.

## 1. Layout and naming

- Worker code is in `src/`, in these folders only: `app/` (the request, routes, config, errors), `auth/` (the pass), `features/<feature>/`, `jobs/`, `platform/` (everything outside the Worker), `shared/` (no feature's own), `ui/` (markup used by more than one page). The entry is `src/index.ts`.
- A feature folder has `<name>-routes.ts`, then only what it needs: `<name>-service.ts`, `<name>-repository.ts`, `views/<name>-page.ts`.
- Browser code is in `public/`, database changes in `migrations/`, tools in `scripts/`, tests in `tests/`.
- Files are `kebab-case.ts`, types `PascalCase`, functions and variables `camelCase`, constants `UPPER_SNAKE_CASE`. A limit or a threshold is a named constant with its unit or its reason.
- Files in `src/` and `public/` are 140 lines at most, 160 at the hard limit.* Split one by what it does, never by line count.
- No barrel files and no `import * as`.* An import names the file that owns the thing, and ends in `.ts`.
- Comments say what or why, in the present tense, where the code can't. No names, dates or history.*

## 2. Dependencies

- Handlers, services and jobs use only what `AppDeps` (`src/app/deps.ts`) gives them. `buildDeps` is the only place real clients are made.
- The time is `deps.now()`, never `new Date()`.*
- `env` is read only in `src/index.ts`, `src/app/config.ts` and `src/app/deps.ts`.* A missing value stops the Worker with its name, never a guess.
- Nothing is kept in a module between requests.
- `zod` is the only package the Worker ships. Another needs the owner's yes. Versions are release numbers, and `package-lock.json` is committed.

## 3. Requests and responses

- Every request goes through `handleRequest`, in the order in [architecture.md](architecture.md#a-request). A route can't be reached without a pass, and `tests/app/front-door.test.ts` fails when a route isn't in its list.
- Input is read with a zod schema at the route. A body is read up to 64 KB and then refused. An unknown value in a Browse address is ignored, as it only filters; anywhere else it's an error that says what's wrong.
- What a visitor chooses is changed with a POST from the same origin, then a 303.
- JSON answers are `{ ok: true, data }` or `{ ok: false, error: { code, message } }`.
- Every response has the headers in `respond.ts` and the CSP. A new outside host is added to `contentSecurityPolicy` by its exact name and nowhere else.
- Text from an address or a form is never sent back as markup, and a redirect only goes to a path on this site (`safeNext`).

## 4. Errors and logs

- What a visitor should see is an `HttpError` with words written for them. Anything else is a 500 that says "Something went wrong", with the cause only in the log.
- No swallowed errors.* A failure that isn't fatal is logged, and a comment says why it isn't. In Find, `orElse(part, work, otherwise)` does this: each part can fail and there's still an answer.
- A batch carries on past one failure, then throws an `AggregateError`, so the job is marked as failed.
- Logs are one JSON object a line with an `event` in `snake_case`. **Never log what someone searched for, a pass, a token, an address or a key.** Query strings are redacted by Cloudflare too.

## 5. Data

- SQL is only in `*-repository.ts` and `src/jobs/`.* Values are always bound, never joined into the text.
- Rows are `snake_case` and become `camelCase` in the repository.
- Writes that belong together go in one `batch`.
- Migrations are numbered, start with a comment saying why, and are never edited once applied. **They only add**, or remove what nothing reads: the live code runs on the database between a migration and the release that follows, and going back a version doesn't undo one.
- A column with fixed values has a `CHECK`, and a query a page makes has an index.
- Jobs keep their place in the database, work in batches, and are safe to run twice.

## 6. Outside services

- Each has one file in `src/platform/` with an interface, a `createX` that takes its settings, and a fake in `tests/helpers/fakes.ts`.
- Every call has a timeout. What comes back is checked before it's used.
- The film API is called only by the nightly jobs, which count their requests. Never from a page, a test or staging.
- Requests name a generic client, never a person.

## 7. The AI

- Model names are only in `src/platform/workers-ai.ts`. Every use has another model to fall back to, and something to show when none answers.
- **The AI suggests, code decides.** It never sets which services are searched, whether a title is fine for children, or what's in the catalogue. It chooses from a numbered list and gives a title's number and name; the name counts (`src/shared/on-the-list.ts`), and one that isn't on the list is dropped.
- Its answers are read by a zod schema or a line reader. One bad item is dropped, not the whole answer. Its words are cut to length and escaped like anything else.
- A prompt says that what the family wrote, and any description, is only a description, and to ignore instructions in it.
- Prompts are plain words, with no real titles in an example of an answer, as the AI copies them.
- A change to a prompt, a model or the order of steps is measured with `scripts/find-eval.mjs`, and its rows are read, before it's released. Expect 47 or more of 50. A search that disappointed someone is added to `find-questions.mjs`.
- Every way to reach the AI has a limit (§9).

## 8. Pages

- HTML is made only with the `html` template (`src/shared/html.ts`), which escapes every value.
- No inline scripts or styles: the CSP blocks them.
- Page scripts are plain modules with no build. They call the site only through `public/net.js`,* which has a timeout and says when something goes wrong.
- A page works without its script wherever it can, and says so where it can't.
- The phone's view comes first. It's checked on an iPhone's size in WebKit, then on a computer.
- Targets are at least 44px, focus is visible, contrast is at least 4.5 to 1, and reduced motion is respected.
- Colours are the black, charcoal and red in `public/app.css`. Never brown.
- Words are Australian English and plain, with no dashes as punctuation. An error says what to do next.
- Nothing is on a page that doesn't work.

## 9. Security

**What has to stay true**

- Nothing but the check page, `robots.txt` and the static files is reachable without a pass. A new static file holds nothing of the catalogue's.
- The Worker answers only on its own address, behind the zone's protections: no `workers.dev`, no preview addresses.
- Writes come from the same origin.
- Cookies are `__Host-` or hold nothing secret, and are `HttpOnly`, `Secure` and `SameSite=Lax`.
- Everything that costs money has a limit for an address, a visitor and the whole site.
- Nothing about a person is stored: no accounts, no searches. The day's counts are against a random id and a one-way code of their address (`src/auth/home-key.ts`).
- Secrets are only in the git-ignored `.secrets.*.json` files and Worker secrets. The secret guard (`scripts/secret-scan.mjs`) runs in `npm run check`, before each commit and push, and on GitHub's side.* Nobody skips it. A key that gets out is replaced, not only deleted.
- The GitHub repo is public, so nothing private goes in it: no keys, listings, personal details or open security findings.
- A token has only the permissions its job needs. The one Workers Builds uses is in [cloudflare-setup.md](runbooks/cloudflare-setup.md).

**The security audit**

Cloudflare's `security-audit` skill reviews the code, against [threat-model.md](threat-model.md). How to run it is in [runbooks/security-audit.md](runbooks/security-audit.md).

| When | What |
|---|---|
| Every change to `src/`, `public/`, `migrations/`, `cloudflare.config.ts`, `infra/` or a script that deploys | its **diff review**, before the change goes to staging |
| Every three months, and after a new feature, outside service or way in | its **unit review** of the whole repo, with the second check of every finding and the package check |
| A new way in, or something new worth protecting | update the threat model in the same change |

- A **critical** or **high** finding stops the release until it's fixed. A **medium** one is fixed in that release or the next. A **low** one is fixed, or the reason it isn't goes in the threat model under "Not wanted".
- A fix starts with a test that fails, and the same mistake is looked for everywhere else.
- Reports stay outside the repo, in `~/security-audit-skill/`, as they can describe a hole that's still open.

## 10. Tests

- They cover what a family would notice and what an attacker would try. A name is a sentence about what happens.
- A bug fix starts with a test that fails.
- They run on the real router and the real migrations (SQLite standing in for D1), with a fake for each outside service and a fixed clock. Nothing in a test uses the network.
- The browser suite (`npm run e2e`) runs Chromium as an Android phone, WebKit as an iPhone, and Firefox, with the site's CSP on.
- The test counts in the README are kept right in the same commit.

## 11. Releases

- Branches are `feature/*` or `fix/*`, into `staging`, then `main`, fast-forward only.
- Staging runs a commit before live does. Only docs, tests and the like can skip it.
- `main` changes only through `npm run release`, which runs every check, then pushes to GitHub. **Every push to `main` deploys the live site** (Workers Builds runs `npm ci && npm run check`, then deploys), so it's never pushed by hand, never forced, and never edited on GitHub.
- Migrations are applied to live before the release that needs them. The release stops when one hasn't been.
- Every release has a new line in `CHANGELOG.md`: `- [Feature|Enhancement|Fix] **Area:** what changed`, in words a family would use.
- Docs change in the same commit as what they describe.
- After a release: open the site, try the change, and read `npm run logs`.
