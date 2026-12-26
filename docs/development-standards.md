# Development standards

Enforced by `npm run check` (marked *) or in review.

1. Files in `src/` and `public/` are 140 lines at most, 160 at the hard limit.*
2. No barrel files and no `import * as`.*
3. SQL is only in `*-repository.ts` and `src/jobs/`.* Values are always bound.
4. `env` is read only in `index.ts`, `config.ts` and `deps.ts`. The time comes from `deps.now()`.*
5. No swallowed errors.* A failure that isn't fatal says why in a comment and is logged. Never log what someone searched for.
6. Everything outside the Worker sits behind a port in `src/platform/`, with a fake in `tests/helpers/fakes.ts`.
7. HTML is made only with the `html` template, which escapes. No inline scripts or styles: the CSP blocks them.
8. Page scripts call the site only through `public/net.js`.* A page works without its script wherever it can.
9. Comments say what or why, in the present tense, with no names or history.*
10. Targets are at least 44px, focus is visible, and reduced motion is respected.
11. Tests cover what a family would notice and what an attacker would try.
