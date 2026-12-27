<p align="center">
  <img src="public/icon-192.png" width="96" height="96" alt="">
</p>

<h1 align="center">Decisions</h1>

<p align="center">
  What to watch tonight, on the streaming services your family already pays for.<br>
  Describe it, quote it or half remember it, and get an answer everyone can watch.
</p>

<p align="center">
  <img alt="Runs on Cloudflare" src="https://img.shields.io/badge/runs%20on-Cloudflare-141414">
  <img alt="124 unit tests passing" src="https://img.shields.io/badge/unit%20tests-124%20passing-e50914">
  <img alt="57 browser tests passing" src="https://img.shields.io/badge/browser%20tests-57%20passing-e50914">
  <img alt="Node 26" src="https://img.shields.io/badge/node-26-141414">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-141414">
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-141414"></a>
</p>

<p align="center">
  <a href="https://decisions.talor.org"><b>Open the site</b></a> &nbsp;|&nbsp;
  <a href="AGENTS.md"><b>Deploy it</b></a> &nbsp;|&nbsp;
  <a href="docs/README.md"><b>Documentation</b></a>
</p>

<br>

<img src="docs/screenshots/desktop-find.jpg" alt="Find on a computer: 'hockey failure turns pro golfer' gives Happy Gilmore and Happy Gilmore 2, with rows of other ideas underneath" width="100%">

<p align="center">
  <img src="docs/screenshots/phone-home.jpg" alt="Home on a phone" width="32%">
  <img src="docs/screenshots/phone-find.jpg" alt="Find on a phone: 'reader needs t t today junior' gives Billy Madison" width="32%">
  <img src="docs/screenshots/phone-title.jpg" alt="Happy Gilmore's page on a phone: where to watch it, the trailer and what it's about" width="32%">
</p>

<br>

## Why it exists

Working out what to watch takes longer than watching it. Every service only searches itself, half of what comes up costs extra, and nobody can remember what the film was called.

Decisions looks across every service the family has switched on, and nothing else. If it's on the page, it's included in a subscription you have or it's free.

<br>

## What it does

**Find.** Type what you'd say to someone on the couch.

| You type | It finds |
|---|---|
| "pro golfer eats pieces of shit for breakfast" | *Happy Gilmore*, and the second one |
| "water distribution engineer dominates college football" | *The Waterboy* |
| "tell him he's dreamin" | *The Castle* |
| "An Adam Sandler movie the kids can watch" | *Hotel Transylvania*, *Bedtime Stories*, *Leo* |
| "my parents and two teenagers, nothing gory, under two hours" | *Back to the Future*, *The Goonies* |

The best matches come first, scored by how much of what you said is true of them, each with a reason. Under them are other ideas in rows that say what they have in common.

**Home and Browse.** What's popular this week, new, leaving soon and good for the family, by genre, for films or TV.

**A title's page.** A button straight to it on each service, one to find the trailer, and what its fans love next.

**Services.** Switch each of 14 on or off: Netflix, Stan, Binge, Disney+, Prime Video, HBO Max, Apple TV and Paramount+, and the free ones, ABC iview, SBS On Demand, 7plus, 9Now, 10 and Tubi.

<img src="docs/screenshots/desktop-home.jpg" alt="Home on a computer" width="100%">

<p align="center">
  <img src="docs/screenshots/phone-browse.jpg" alt="Browsing comedies on a phone" width="32%">
  <img src="docs/screenshots/phone-services.jpg" alt="The Services page on a phone" width="32%">
</p>

<br>

## How a suggestion is made

The AI is good at jokes and at knowing films. It's bad at knowing what's on Stan this month, so it never decides that.

![A question goes to two parts of the AI at once: three readings of what's meant, and a list of 70 titles worth watching. Code keeps the ones that are really on the family's services and right for who's watching. Then the AI scores the best matches and arranges other ideas into rows, each with one reason.](docs/diagrams/suggestion.svg)

- **Only real titles.** Whatever the AI thinks of is looked up in the catalogue, and nothing else can be shown.
- **Children.** When they're watching, only titles judged fine for under 12s get through. Code decides that, not the AI's answer on the night.
- **Series stay together.** Find the second film and the first comes too. If it's on a service you've switched off, it says so.
- **It keeps working.** If any part of the AI is down there's still an answer from what's left, and Browse and search don't need it.
- **It's measured.** `scripts/find-eval.mjs` runs 50 real searches through the site's own code. An answer usually takes 10 to 20 seconds: accuracy comes before speed.

<br>

## How it fits together

One Worker, and no servers to look after.

![The family's phone or computer goes through DNS, a rate limit and Turnstile to one Worker, which makes the pages, works out suggestions and runs the scheduled jobs. It uses D1 for the catalogue, Vectorize to search by story and Workers AI. The listings come from the film API every night, and posters go straight to the browser.](docs/diagrams/how-it-fits.svg)

The catalogue looks after itself. At about 3am it picks up what's new, leaving and gone, then spends whatever is left of the film API's monthly allowance filling in older titles. Every 15 minutes new titles are indexed and judged for children.

<br>

## Privacy and security

- **No accounts.** Nothing asks who you are. Which services are on is a cookie on your own device.
- **Searches aren't kept or logged.** Your last answer stays in that browser tab, so going back to it is instant.
- **Turnstile at the door,** once, then a signed pass for 30 days.
- **Limits everywhere the AI is used:** 10 suggestions a minute, 60 a day for a visitor, 150 for an address and 300 for the whole site. Pages have a limit too.
- **A strict content security policy,** no inline scripts, and every value escaped by the template.
- **Audited.** Cloudflare's security audit skill reviews every change that matters and the whole repo every three months ([how](docs/runbooks/security-audit.md)).
- **Hidden from search engines.**

<br>

## What it doesn't do

Choices, not gaps.

- **Rent or buy.** If it costs extra on Prime Video or Apple TV, it isn't shown.
- **Sport.** No source lists what's on, and a switch that finds nothing isn't worth having.
- **G, PG and M ratings.** The listings don't have them, and the site says so.
- **Accounts, watchlists or an admin area.**

<br>

## For developers

```bash
npm ci              # install, and set up the git hooks
npm run dev         # the site on this computer
npm run check       # types, tests, file sizes, rules, secrets
npm run e2e         # the browser suite: Android, iPhone, Firefox and a computer
npm run staging     # committed code to staging
npm run release     # every check, then GitHub main, which deploys itself
npm run logs        # the live site's warnings and errors
```

![A branch passes npm run check, goes to staging to be tried by hand, then npm run release runs every check and the browser suite again and pushes to GitHub, where Workers Builds deploys it.](docs/diagrams/release.svg)

**A push to `main` deploys itself.** Workers Builds installs it on a clean machine, runs the checks again and puts it live in about a minute. `npm run release` makes that push, and only after every check passes, then waits to see it deployed. Staging is deployed from your computer with `npm run staging`. No other branch, and no pull request, builds anything.

Good places to start:

- [AGENTS.md](AGENTS.md): the rules, and how to deploy it step by step
- [How it works](docs/architecture.md)
- [What it does](docs/spec.md), page by page
- [The rules for code](docs/development-standards.md)
- [Who could attack it](docs/threat-model.md), and what has to stay true
- [When something breaks](docs/runbooks/incident.md)

**Keys never go in git.** They live in Worker secrets and in git-ignored files. The secret guard refuses them in `npm run check` and on every commit and push.

## Licence

The code is open source under the [MIT licence](LICENSE). The fonts have [their own](public/fonts/LICENSE.txt), and the listings and posters aren't part of it.

<br>

<sub>Listings and posters come from the <a href="https://www.movieofthenight.com/about/api">Streaming Availability API by Movie of the Night</a>. Titles, posters and service names belong to their owners. This is a family's own site and isn't connected with any of them.</sub>
