# Decisions

https://decisions.talor.org helps a family pick something to watch from the Australian streaming services it has: films, TV, and who shows which sport. One Cloudflare Worker, D1, Vectorize, R2 and Workers AI. No accounts and no admin area; Turnstile is at the door.

```
npm ci              install, and set up the git hooks
npm run dev         the site on this computer
npm run check       types, tests, file sizes, rules, secrets (before every commit)
npm run e2e         the browser suite, in podman
npm run staging     committed code to https://staging-decisions.talor.org
npm run release     the checks, the browser suite, then live
npm run logs        the live site's warnings and errors
```

Start with [docs/README.md](docs/README.md). Working rules are in [CLAUDE.md](CLAUDE.md).
