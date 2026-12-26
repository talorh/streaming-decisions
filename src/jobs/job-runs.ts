import type { AppDeps } from "../app/deps.ts";

/** Runs a job, and keeps how its last run went in job_runs. */
export async function runJob(deps: AppDeps, job: string, work: (deps: AppDeps) => Promise<Record<string, unknown>>): Promise<void> {
	const started = deps.now().toISOString();
	const keep = (ok: 0 | 1, detail: unknown) =>
		deps.db.prepare("INSERT INTO job_runs (job, ran_at, ok, detail) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (job) DO UPDATE SET ran_at = ?2, ok = ?3, detail = ?4").bind(job, started, ok, JSON.stringify(detail)).run();
	try {
		const did = await work(deps);
		console.log(JSON.stringify({ event: "job_done", job, ...did }));
		await keep(1, did);
	} catch (err) {
		const failure = { error: String(err), causes: err instanceof AggregateError ? err.errors.map(String) : undefined };
		console.error(JSON.stringify({ event: "job_failed", job, ...failure }));
		await keep(0, failure);
		throw err;
	}
}
