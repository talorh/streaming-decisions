// Workers AI, through the Worker's AI binding. Each model is named once, only here, so staging and the live site always
// run the same ones. Cloudflare allows each of the first two 20 requests a minute for the whole account and one suggestion
// takes about eight, so the work is shared between them and each stands in for the other.
// scripts/ask-eval.mjs and scripts/find-eval.mjs measure how well they do.
export const MODEL = "@cf/deepseek-ai/deepseek-v4.1-flash-1214";
export const SECOND = "@cf/deepseek-ai/deepseek-v4.1-flash-1017";
/** Asked when neither can answer: 300 requests a minute, but weaker at jokes. Models with a date in their name are retired after a few months. */
export const BACKUP = "@cf/google/gemma-4-26b-a4b-it";
export const EMBEDDER = "@cf/baai/bge-m3";
const TIMEOUT_MS = 12_000, LINES_MS = 16_000, THINKING_MS = 22_000;
/** After this long without an answer, only the backup is worth the wait. */
const LONG_ENOUGH_MS = 10_000;

/** `think`: reason first. `second`: start with the second model. */
export interface How { think?: boolean; second?: boolean }

export interface AiPort {
	/** A short JSON answer, read from the model's text; whoever asks checks its shape. */
	json(system: string, question: string, maxTokens: number, how?: How): Promise<unknown>;
	/** An answer in plain lines, read by `read`, which throws when there's nothing in it. */
	lines<T>(system: string, question: string, maxTokens: number, read: (text: string) => T, how?: How): Promise<T>;
	/** Each text as the search index's numbers, in order. */
	embed(texts: string[]): Promise<number[][]>;
}

/** The first {...} in the text: models like to wrap JSON in a code fence, or to say something after it. In a long list they
 * can also put a quote after a number ("year":2021"), which is taken out when it doesn't read without. */
export function jsonIn(text: string): unknown {
	try {
		return firstJson(text);
	} catch (err) {
		const mended = text.replace(/("\s*:\s*\d+)"(?=\s*[,}\]])/g, "$1");
		if (mended === text) throw err;
		return firstJson(mended);
	}
}

function firstJson(text: string): unknown {
	const from = text.indexOf("{");
	for (let to = text.indexOf("}", from); from >= 0 && to >= 0; to = text.indexOf("}", to + 1)) {
		try {
			return JSON.parse(text.slice(from, to + 1));
		} catch (err) {
			// A } inside it, not its last: the next one may close it.
			if (!(err instanceof SyntaxError)) throw err;
		}
	}
	throw new Error("Workers AI's answer had no JSON in it");
}

/** The model's words, wherever its answer keeps them. */
export function answerOf(out: unknown): unknown {
	const o = out as { response?: unknown; choices?: Array<{ message?: { content?: unknown } }> } | null;
	return o?.response ?? o?.choices?.[0]?.message?.content;
}

/** How each family of models is told whether to think first; thinking needs room for more words. */
export function thinking(model: string, think: boolean, maxTokens: number): Record<string, unknown> {
	if (model.includes("gpt-oss")) return { reasoning_effort: think ? "medium" : "low", max_tokens: maxTokens + 1500 };
	return { chat_template_kwargs: { enable_thinking: think }, max_tokens: think ? maxTokens + 1700 : maxTokens };
}

const inTime = <T>(work: Promise<T>, what: string, ms = TIMEOUT_MS): Promise<T> => {
	let timer: ReturnType<typeof setTimeout>;
	const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`Workers AI ${what} didn't answer`)), ms); });
	return Promise.race([work, late]).finally(() => clearTimeout(timer));
};

export function createAi(ai: Ai): AiPort {
	async function ask<T>(system: string, question: string, maxTokens: number, { think = false, second = false }: How, read: (said: unknown) => T, timeout = TIMEOUT_MS): Promise<T> {
		const began = Date.now();
		const from = async (model: string, think: boolean) => {
			const input = { messages: [{ role: "system", content: system }, { role: "user", content: question }], temperature: 0.3, ...thinking(model, think, maxTokens) };
			const said = answerOf(await inTime(ai.run(model as Parameters<Ai["run"]>[0], input as never), "answer", think ? THINKING_MS : timeout));
			// When it thinks first, it can go round in circles until it runs out of words.
			if (said === null || said === undefined || (typeof said === "string" && said.trim() === "")) throw new Error("Workers AI gave no answer");
			return read(said);
		};
		const [first, other] = second ? [SECOND, MODEL] : [MODEL, SECOND];
		const failed = (model: string, err: unknown) => console.warn(JSON.stringify({ event: "ai_model_failed", model, error: String(err) }));
		try {
			return await from(first, think);
		} catch (err) {
			failed(first, err);
		}
		if (think || Date.now() - began < LONG_ENOUGH_MS) {
			try {
				return await from(other, think);
			} catch (err) {
				failed(other, err);
			}
		}
		return await from(BACKUP, false);
	}
	return {
		json: (system, question, maxTokens, how = {}) => ask(system, question, maxTokens, how, (said) => (typeof said === "string" ? jsonIn(said) : said)),
		lines: (system, question, maxTokens, read, how = {}) => ask(system, question, maxTokens, how, (said) => read(String(said)), LINES_MS),
		async embed(texts) {
			const out = await inTime(ai.run(EMBEDDER as Parameters<Ai["run"]>[0], { text: texts } as never), "embed") as { data?: number[][] } | null;
			if (out?.data?.length !== texts.length) throw new Error(`Workers AI gave ${out?.data?.length ?? 0} embeddings for ${texts.length} texts`);
			return out.data;
		},
	};
}
