# Decisions: a guide for agents

https://decisions.talor.org helps a family pick something to watch from the Australian streaming services it has. One Cloudflare Worker (TypeScript) with D1, Vectorize and Workers AI.

## Read first

- `docs/architecture.md`: how a request, a suggestion and the jobs work
- `docs/development-standards.md`: the rules for code; `npm run check` enforces the mechanical ones
- `docs/runbooks/cloudflare-setup.md`: what's on Cloudflare, with ids
- `docs/threat-model.md`: who could attack it, and what has to stay true

## Rules

- Branches: `feature/*` or `fix/*` into `staging`, then `main`, fast-forward only. Staging runs a commit before live does. Live changes only through `npm run release`: every push to `main` on GitHub deploys, so never push it by hand.
- A bug fix starts with a test that fails. Each release adds a line to `CHANGELOG.md`: `- [Feature|Enhancement|Fix] **Area:** what changed`.
- Secrets live in the git-ignored `.secrets.*.json` files and in Worker secrets. Never print one, commit one, ask for one in chat, or get past the secret guard (`--no-verify`, `SECRET_SCAN_ALLOW`, or editing its rules).
- A change to requests, the pass, limits, what the AI is sent, scripts or packages gets a security review before staging: `docs/runbooks/security-audit.md`.
- Behaviour, limits, routes, tables or commands that change are changed in `docs/` in the same commit.
- Only touch Decisions' own Cloudflare resources. Nothing else on talor.org or in the account. Anything destructive or billed needs a yes first. Dry-run before a change.
- The film API's 1,000 requests a month are shared by everything. Never call it from a page, a test or staging.
- Australian English, plain words, no dashes as punctuation. Colours are Netflix's black, charcoal and red. Never brown.
- No AI attribution in commits.
- The GitHub repo is public. Nothing private goes in it: no keys, no downloaded listings (`.data/`), no family details, and commits use the owner's GitHub noreply address (`git config user.email`).

## Commands

| Command | What it does |
|---|---|
| `npm ci` | installs, and sets up the git hooks |
| `npm run dev` | the site on this computer |
| `npm run check` | types, tests, file sizes, rules, secrets; before every commit |
| `npm run e2e` | the browser suite, in podman; `npm run e2e -- <word>` for some of it |
| `npm run staging` | committed code to staging; `-- --dry-run` changes nothing |
| `npm run release` | every check, then GitHub `main`, which deploys live; `-- --check-only` stops before it changes anything |
| `npm run logs` | the last hour's warnings and errors; `-- --since 3h`, `-- --staging` |

## Release a change

You need Node 26.12 or later, podman, `gh` or git able to push to GitHub, `cf` logged in (`npx cf auth whoami`; if not, ask the owner to run `npx cf auth login`), and `.secrets.staging.json` and `.secrets.production.json` in the project's folder. Check that the files exist without opening them.

1. **Commit on a branch.** Make it from `staging`. Run `npm run check` and `npm run e2e`. Add the `CHANGELOG.md` line.
2. **If prompts, models or how suggestions are made changed**, measure them:
   ```
   node --no-warnings scripts/copy-catalogue.mjs     a read-only copy of the live catalogue, into .data/
   node --no-warnings scripts/find-eval.mjs --show   50 real searches; expect 47 or more right
   ```
   Read the rows as well as the score. It shares the live site's limit of 20 requests a minute for each model, so run one at a time and not at family time.
3. **Staging.**
   ```
   git checkout staging && git merge --ff-only <branch>
   npm run staging
   ```
   This applies staging's migrations and then deploys. Open https://staging-decisions.talor.org and try what changed: Turnstile stops scripts, so use a browser. Then `npm run logs -- --staging`.
4. **Live migrations**, only when `migrations/` changed. The live code is still the old version while this runs, so a migration has to work with both. Look first, then apply:
   ```
   export CLOUDFLARE_ACCOUNT_ID=aedc13c6c38a9b3b87360001281eadd0
   npx cf d1 migrations list f0343e03-9dd0-4941-99af-81db42512f4c --dir migrations
   npx cf d1 migrations apply f0343e03-9dd0-4941-99af-81db42512f4c --dir migrations
   ```
5. **Live.**
   ```
   git checkout main && git merge --ff-only staging
   npm run release
   ```
   It stops at the first check that fails and says why: fix that, never go round it. Then it pushes `main` and `staging` to GitHub, Workers Builds deploys `main`, and it waits for that. A build that fails changes nothing: `npx cf builds logs <id>` says why.
6. **Check it.** Open https://decisions.talor.org, try the change, and run `npm run logs`. Tell the owner what changed in plain words, and anything that didn't work.

## Go back to the version before

```
npx cf workers deployments list --worker streaming-decisions --per-page 3
npx cf workers deployments create --worker streaming-decisions --strategy percentage --versions '[{"version_id":"<the one before>","percentage":100}]' --dry-run
```

Run the second again without `--dry-run`. This doesn't undo a migration. Then fix the problem on a branch and release as usual. More in `docs/runbooks/incident.md`.

## Set it up from nothing

Only for a new account or address: everything here already exists for decisions.talor.org. Each step makes something in the owner's account, so say what it is and get a yes. Add `--dry-run` first.

1. `npm ci`, `npx cf auth login`, and set `CLOUDFLARE_ACCOUNT_ID`. The address's zone must be on the account.
2. **Databases.** For live and staging: `npx cf d1 create --name decisions --primary-location-hint oc` (`decisions-staging` for the other), then `npx cf d1 migrations apply <id> --dir migrations`.
3. **Search indexes.** For both: `npx cf vectorize create --name decisions --index-config-dimensions 1024 --index-config-metric cosine`, then `npx cf vectorize metadata-indexes create decisions --property-name kind --index-type string`. Do the second before anything is indexed: titles saved earlier can't be filtered.
4. **Turnstile.** One widget each: `npx cf turnstile widgets create --name Decisions --domains <host> --widget-mode managed`. The answer contains its secret, so have the owner run it and put the secret in the file below.
5. **Secrets.** The owner makes `.secrets.production.json` and `.secrets.staging.json`, each with `TURNSTILE_SECRET`, `PASS_SECRET` (`openssl rand -base64 48`, different in each) and `STREAMING_API_KEY` (Streaming Availability API by Movie of the Night).
6. **Ids.** Put the account, databases, indexes, hosts and site keys in `cloudflare.config.ts`. The account and database ids are also in `scripts/`: find them with `grep -rn "<old id>" scripts docs AGENTS.md`.
7. **Rate limit.** Add the rule in `infra/zone-talor-org/rate-limit.json` to the zone's `http_ratelimit` phase. Read the phase first and keep every rule that's there: `cf rulesets entrypoint replace` replaces them all, for every site on the zone.
8. **Listings.** `scripts/film-pages.mjs` downloads them (about 900 of the month's 1,000 requests, with the key in `.secrets.film.json`), and `scripts/load-catalogue.mjs <d1-id>,<d1-id>` loads them. The jobs index the titles, judge them for children and fill in the rest over the following nights.
9. **First deploy.** `npm run staging`, then on `main` `npx cf deploy --secrets-file .secrets.production.json`. That makes the Worker, its address, its schedules and its secrets.
10. **Deploys from GitHub.** Connect the repo to the Worker in the dashboard (Settings, Builds): branch `main`, build `npm ci && npm run check`, deploy `npm run deploy:builds`, no previews. Put the Worker's tag in `scripts/release-push.mjs`. From then on, release as above.

## Where things are

- `src/index.ts` the Worker; `src/app/` requests, routes and errors; `src/auth/` the pass
- `src/features/` one folder each: home, browse, find, title, services, catalogue
- `src/jobs/` what runs on a schedule; `src/platform/` everything outside the Worker, one file each
- `public/` styles and page scripts; `migrations/` the database
- `tests/` with stand-ins for every outside service in `tests/helpers/fakes.ts`; `tests/e2e/` the browser suite
