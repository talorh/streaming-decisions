import type { AppDeps } from "../app/deps.ts";

/** When the job last finished without a failure, or null. */
export async function lastGoodRun(db: D1Database, job: string): Promise<Date | null> {
	const at = await db.prepare("SELECT ran_at FROM job_runs WHERE job = ? AND ok = 1").bind(job).first<string>("ran_at");
	return at ? new Date(at) : null;
}

/** Runs a job and logs how it went. Only a good run moves its time on, so what a failed one missed is asked for again. */
export async function runJob(deps: AppDeps, job: string, work: (deps: AppDeps) => Promise<Record<string, unknown>>): Promise<void> {
	const started = deps.now().toISOString();
	try {
		const did = await work(deps);
		console.log(JSON.stringify({ event: "job_done", job, ...did }));
		await deps.db.prepare("INSERT INTO job_runs (job, ran_at, ok, detail) VALUES (?1, ?2, 1, ?3) ON CONFLICT (job) DO UPDATE SET ran_at = ?2, ok = 1, detail = ?3").bind(job, started, JSON.stringify(did)).run();
	} catch (err) {
		console.error(JSON.stringify({ event: "job_failed", job, error: String(err), causes: err instanceof AggregateError ? err.errors.map(String) : undefined }));
		throw err;
	}
}
