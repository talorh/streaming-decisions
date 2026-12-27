# The security audit

Cloudflare's `security-audit` skill, run by an agent that has it. When to run it, and what to do about each severity, is in [development standards §9](../development-standards.md#9-security). It reads code and changes nothing, and never tests the live site.

## A change (every time)

Ask the agent: "Run the security-audit skill's diff review on this branch against `staging`." It's one read, takes minutes, and uses [the threat model](../threat-model.md).

## The whole repo (every three months)

It starts about 13 read-only agents, which costs, so it needs the owner's yes. Work on a clean copy, as the project's folder has the secret files:

```
OUT=~/security-audit-skill/decisions/run-<n>
mkdir -p $OUT/results && cp -rL <the skill's folder> $OUT/skill
git clone -q --single-branch --branch staging . $OUT/src && cd $OUT/src
node $OUT/skill/advise.cjs --repo .                                  what it will do, and its cost
node $OUT/skill/unit-review/plan-units.cjs --repo . --out $OUT/plan
```

Then follow the skill's `UNIT-REVIEW.md`: review each unit, merge, check every finding a second time, and write the final report. For the packages: `node $OUT/skill/deps/scan-deps.cjs --repo . --out $OUT/deps --advisories`. It sends only public package names and versions, to OSV.

Next time, give it the last run's `baseline.json`, and it reads only what has changed.

## What the code can't show

Look at these by hand each time:

- `npx cf builds workers get 81c7ae8cd2fb49de92b8a324fc4f265a`: `main` only, previews off
- The token "Workers Builds: decisions": still only what it needs
- `curl -sI https://decisions.talor.org/`: goes to the check, with the CSP and the other headers
- `https://streaming-decisions.<account>.workers.dev`: doesn't answer
- The zone's rate limit still names both hosts (`infra/zone-talor-org/rate-limit.json`)
- GitHub: secret scanning and push protection on, no alerts, and `main` can't be forced

## Afterwards

Fix what it found, then keep the report out of the repo. Put the date and the counts, not the findings, in the table.

| Date | Kind | Result |
|---|---|---|
| 27 Dec 2026 | Whole repo, each file read once and every finding checked again; packages | 12 findings: 0 critical, 0 high, 1 medium, 11 low. 154 packages, no advisories |
