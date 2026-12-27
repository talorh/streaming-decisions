# What's on Cloudflare

Account `aedc13c6c38a9b3b87360001281eadd0`, zone talor.org `6dc3b0655cc771d8fa489100021707b7`. Only these belong to Decisions.

| What | Live | Staging |
|---|---|---|
| Worker | `streaming-decisions` | `staging-streaming-decisions` |
| Address | decisions.talor.org | staging-decisions.talor.org |
| D1 | `decisions` `f0343e03-9dd0-4941-99af-81db42512f4c` | `decisions-staging` `4b539d65-989a-49a4-963a-06c3309a8465` |
| Vectorize (1024, cosine, `kind` index) | `decisions` | `decisions-staging` |
| Turnstile site key | `0x4AAAAAAHBwQN3NdWRr6mnj` | `0x4AAAAAAHBwQdVjJe8-4LeI` |

The code is at https://github.com/talorh/streaming-decisions, which is public. The Artifacts repo `talor-random/decisions` has the history from before that and nothing uses it. Shared: the zone rate limit in `infra/zone-talor-org/rate-limit.json`, which names only these two hosts.

**Secrets**, in `.secrets.production.json` and `.secrets.staging.json` (git-ignored) and sent with a deploy: `TURNSTILE_SECRET`, `PASS_SECRET` (changing it ends every pass), `STREAMING_API_KEY`.

**Migrations**: `npx cf d1 migrations apply <id> --dir migrations`. `npm run staging` does staging's. Apply live's before a release.

**Workers Builds** deploys the live Worker from GitHub: every push to `main` runs `npm ci && npm run check`, then `npm run deploy:builds`. Other branches build nothing, and staging is deployed from a computer. The Worker's secrets stay as they are, so a build never has them.

| | |
|---|---|
| Settings | `npx cf builds workers get 81c7ae8cd2fb49de92b8a324fc4f265a` |
| Builds | `npx cf builds list --worker 81c7ae8cd2fb49de92b8a324fc4f265a`, then `npx cf builds logs <id>` |
| Build `main` again | `npx cf builds create 81c7ae8cd2fb49de92b8a324fc4f265a --branch main` |
| Its token | "Workers Builds: decisions" under My Profile, API Tokens. It can change Workers on the account and routes on talor.org, and read D1, Vectorize, Workers AI and the account's settings |

To change a Worker secret, put it in the `.secrets.*.json` file and run `npx cf deploy --secrets-file .secrets.production.json` on the commit that's live.
