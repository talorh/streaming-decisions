# When something breaks

1. `npm run logs` (add `--since 3h`, `--ray <id>` from the error page, or `--staging`).
2. **Suggestions say "Close matches":** Workers AI failed (`suggest_part_failed`). Search and Browse still work.
3. **Nothing new is showing:** look at `job_runs` in D1. `ok` is 0 and `detail` says why when the last run failed. The next night carries on from the same place (`change_progress`). `FilmQuotaSpent` means the month's requests are used up; they come back on the 1st, UTC.
4. **Nobody can get in:** check Turnstile's status and `check_not_passed` in the logs.
5. **A bad release:** go back to the version before (`AGENTS.md`, "Go back to the version before"), then fix it on staging.
