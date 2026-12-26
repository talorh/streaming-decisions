// Workers AI, through the Worker's AI binding. Each model is named once, only here, so staging and the live site always
// run the same ones: one reads the question and writes the suggestions, one turns text into the search index's numbers.
// scripts/ask-eval.mjs measures how well a model does.
export const MODEL = "@cf/deepseek-ai/deepseek-v4.1-flash-1214";
/** Asked when the first can't answer: models with a date in their name are retired after a few months. */
export const BACKUP = "@cf/google/gemma-4-26b-a4b-it";
export const EMBEDDER = "@cf/baai/bge-m3";
const TIMEOUT_MS = 12_000, THINKING_MS = 22_000;

export interface AiPort {
	/** A short JSON answer, read from the model's text; whoever asks checks its shape. */
	json(system: string, question: string, maxTokens: number, think?: boolean): Promise<unknown>;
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

/** The model answered with nothing: when it thinks first, it went round in circles until it ran out of words. */
class NoAnswer extends Error { override name = "NoAnswer"; }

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
	return {
		async json(system, question, maxTokens, think = false) {
			const ask = async (model: string, think: boolean) => {
				const input = { messages: [{ role: "system", content: system }, { role: "user", content: question }], temperature: 0.3, ...thinking(model, think, maxTokens) };
				const said = answerOf(await inTime(ai.run(model as Parameters<Ai["run"]>[0], input as never), "answer", think ? THINKING_MS : TIMEOUT_MS));
				if (said !== null && typeof said === "object") return said;
				if (typeof said !== "string" || said.trim() === "") throw new NoAnswer("Workers AI gave no answer");
				return jsonIn(said);
			};
			try {
				// Asked afresh, it nearly always gets there, and the backup reads a joke or a quote far worse.
				return await ask(MODEL, think).catch((err: unknown) => { if (think && err instanceof NoAnswer) return ask(MODEL, true); throw err; });
			} catch (err) {
				console.warn(JSON.stringify({ event: "ai_backup_used", model: MODEL, error: String(err) }));
				return await ask(BACKUP, false);
			}
		},
		async embed(texts) {
			const out = await inTime(ai.run(EMBEDDER as Parameters<Ai["run"]>[0], { text: texts } as never), "embed") as { data?: number[][] } | null;
			if (out?.data?.length !== texts.length) throw new Error(`Workers AI gave ${out?.data?.length ?? 0} embeddings for ${texts.length} texts`);
			return out.data;
		},
	};
}
