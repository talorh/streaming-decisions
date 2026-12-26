# Working on Decisions

- Read `docs/development-standards.md` and `docs/architecture.md` first. Every rule there holds; `npm run check` enforces the mechanical ones.
- Branches: `feature/*` or `fix/*` into `staging`, then `main`, fast-forward only. Staging runs a commit before live does. Live changes only through `npm run release`.
- A bug fix starts with a test that fails. Each release adds a line to `CHANGELOG.md`: `- [Feature|Enhancement|Fix] **Area:** what changed`.
- Secrets live in the git-ignored `.secrets.*.json` files and in Worker secrets. Never print one, commit one, or get past the secret guard.
- Only touch Decisions' own Cloudflare resources (`docs/runbooks/cloudflare-setup.md`). Nothing else on talor.org or in the account. Anything destructive or billed needs a yes first. Dry-run before a change.
- The film API's 1,000 requests a month are shared by everything. Never call it from a page, a test or staging.
- Australian English, plain words, no dashes as punctuation. Colours are Netflix's black, charcoal and red. Never brown.
- No AI attribution in commits.
