# Threat model: Decisions
<!-- threat-model-format: 1 -->

What Cloudflare's `security-audit` skill reads before it reviews the code ([how to run it](runbooks/security-audit.md)). It says what should be true, never a hole that's open.

## System
A public website for one family: a single Cloudflare Worker (TypeScript) with D1, Vectorize and Workers AI, at decisions.talor.org. It has no accounts and no admin area. A visitor passes Turnstile once and gets a signed pass. The owner runs it. `tests/` and the measuring scripts in `scripts/` don't ship. The repository is public.

## Principals
- P1 Anyone on the internet: controls every request, header, cookie and body. Trusted for: nothing.
- P2 A visitor with a pass: a person, or a script that got through Turnstile. Controls the search text, chosen services and addresses. Trusted for: reading the catalogue and using the AI within the limits.
- P3 The film API: controls titles, descriptions, names and picture links. Trusted for: listings, not markup or instructions.
- P4 The AI models: control picks, reasons and headings, and can be steered by text from P2 and P3. Trusted for: choosing from a list.
- P5 The owner, and an agent working for them: controls the code, the secrets and the Cloudflare account. Trusted for: everything.
- P6 Anyone with a GitHub account: can read the code and open a pull request. Trusted for: nothing.

## Assets
- A1 The Cloudflare account: the zone and account hold the owner's other sites.
- A2 The Worker's secrets and the token that deploys.
- A3 Money: AI use, and the film API's 1,000 requests a month.
- A4 The family's privacy: what they search for and when.
- A5 Children being offered only what suits them.
- A6 The site working.

## Wanted
- W1 A way to deploy code or change Cloudflare without being the owner. Where: S5. Why: it reaches everything else on the account.
- W2 A secret in the code, the history, a log or a response. Where: S1, S5.
- W3 A way past the pass or the limits that lets a script spend AI money. Where: S1, S2.
- W4 Script or markup from a search, a title or the AI running on a page. Where: S2, S3.
- W5 What someone searched for being stored or logged. Where: S2.
- W6 A title not judged fine for children offered when children are watching. Where: S2.

## Not wanted
- N1 Reading the code or the catalogue's names. Reason: the code is public, and any visitor may see the catalogue. Source: spec.md.
- N2 One person getting several passes. Reason: accepted; the day's limits also count their address. Source: architecture.md, "Limits".
- N3 A visitor steering the AI's words in their own answer. Reason: nobody else sees it, it's escaped, and code decides what can be offered.
- N5 Many people searching in the same minute getting an answer from the weaker backup model. Reason: accepted; an answer is better than a refusal, and the day's limits hold the cost.
- N6 The film API's own text steering whether a title is judged fine for children. Reason: a chosen supplier; horror, war and crime are left out by code whatever the AI says.
- N4 A short pass when Turnstile can't be reached. Reason: accepted so the family isn't locked out; it lasts an hour and the limits still hold.

## Validation
- V1 A finding names who sends the request, the request, and the path through the code to the harm.
- V2 A finding about cost says how much could be spent in a day with every limit working.
- V3 `npm test` runs the real router with fakes; a fix has a test there that fails without it.

## Surfaces
### S1 The front door
- paths: `src/index.ts`, `src/app/**`, `src/auth/**`, `src/features/check/**`, `src/platform/turnstile.ts`, `public/check.js`
- reached by: P1
- input: the host, method, path, headers, cookies and the check's form
- invariants:
  - I1 Only the site's own host is answered. Enforced: `src/app/handle-request.ts` `handleRequest`.
  - I2 A write from another origin is refused. Enforced: `src/app/handle-request.ts` `respond`.
  - I3 No route runs without a valid pass. Enforced: `src/app/handle-request.ts` `respond`.
  - I4 A pass is accepted only when its signature is this site's and it hasn't ended. Enforced: `src/auth/pass.ts` `readPass`.
  - I5 After the check, a visitor only goes to a path on this site. Enforced: `src/features/check/check-routes.ts` `safeNext`.
- sinks: the pass cookie, redirects

### S2 Search and suggestions
- paths: `src/features/find/**`, `src/features/title/**`, `src/platform/workers-ai.ts`, `src/platform/title-index.ts`, `public/find.js`, `public/like.js`
- reached by: P2, P4
- input: the question, chosen services, a title's id, and the AI's answers
- invariants:
  - I6 Only titles on the services that are on are offered as picks. Enforced: `src/features/find/searches.ts` `searchesFor`.
  - I7 With children watching, only titles judged fine for them are offered. Enforced: `src/features/find/searches.ts` `searchesFor`.
  - I8 Each pass, address and the whole site have a limit on suggestions and new lists. Enforced: `src/features/find/ask-service.ts` `countToday`, `src/features/title/like-lists.ts` `mayMake`.
  - I9 A question is never stored or logged.
- sinks: Workers AI (money), HTML, D1

### S3 Pages
- paths: `src/features/**/views/**`, `src/ui/**`, `src/shared/**`, `src/features/home/**`, `src/features/browse/**`, `src/features/services/**`, `src/features/about/**`, `public/**`
- reached by: P2, P3, P4
- input: addresses, the services form, listings and the AI's words
- invariants:
  - I10 Every value in markup is escaped. Enforced: `src/shared/html.ts` `html`.
  - I11 No inline script runs and only named hosts load. Enforced: `src/app/respond.ts` `contentSecurityPolicy`.
- sinks: HTML, links to services

### S4 The jobs and the catalogue
- paths: `src/jobs/**`, `src/features/catalogue/**`, `src/platform/film-api.ts`, `src/platform/fetch-budget.ts`, `migrations/**`
- reached by: P3, P4
- input: listings
- invariants:
  - I12 Every value in SQL is bound. Enforced: each `*-repository.ts` and job.
  - I13 The film API's monthly requests can't be overspent. Enforced: `src/platform/film-api.ts` `createFilmApi`, `src/jobs/fill-catalogue.ts` `spare`.
- sinks: D1, the search index

### S5 Building and releasing
- paths: `scripts/**`, `.githooks/**`, `package.json`, `package-lock.json`, `cloudflare.config.ts`, `infra/**`
- reached by: P5, P6
- input: commits, packages, and the secret files on the owner's computer
- invariants:
  - I14 Only a push to `main` in the owner's repository builds, and a pull request builds nothing. Enforced: Workers Builds' settings (runbooks/cloudflare-setup.md) and `scripts/deploy-from-builds.mjs`.
  - I15 A secret can't be committed or pushed. Enforced: `scripts/secret-scan.mjs`.
  - I16 A release has passed every check and run on staging. Enforced: `scripts/release.mjs`.
- sinks: the live site, the Cloudflare account

## Global invariants
- G1 Nothing about a visitor is stored but the day's counts, against a random id and a one-way code of their address that changes daily. Enforced: `src/auth/home-key.ts` `homeKey`.
