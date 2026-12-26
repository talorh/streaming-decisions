// Workers AI, through the Worker's AI binding. Each model is named once, only here, so staging and the live site always
// run the same ones: one reads the question and writes the suggestions, one turns text into the search index's numbers.
export const MODEL = "@cf/google/gemma-4-26b-a4b-it";
export const EMBEDDER = "@cf/baai/bge-m3";
const TIMEOUT_MS = 20_000;

export interface AiPort {
	/** A short JSON answer, read from the model's text; whoever asks checks its shape. */
	json(system: string, question: string, maxTokens: number): Promise<unknown>;
	/** Each text as the search index's numbers, in order. */
	embed(texts: string[]): Promise<number[][]>;
}

/** The first {...} in the text: models like to wrap JSON in a code fence. */
export function jsonIn(text: string): unknown {
	const from = text.indexOf("{"), to = text.lastIndexOf("}");
	if (from < 0 || to < from) throw new Error("Workers AI's answer had no JSON in it");
	return JSON.parse(text.slice(from, to + 1));
}

const inTime = <T>(work: Promise<T>, what: string): Promise<T> => {
	let timer: ReturnType<typeof setTimeout>;
	const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`Workers AI ${what} didn't answer`)), TIMEOUT_MS); });
	return Promise.race([work, late]).finally(() => clearTimeout(timer));
};

export function createAi(ai: Ai): AiPort {
	return {
		async json(system, question, maxTokens) {
			const input = { messages: [{ role: "system", content: system }, { role: "user", content: question }], max_tokens: maxTokens, temperature: 0.3, chat_template_kwargs: { enable_thinking: false } };
			const out = await inTime(ai.run(MODEL as Parameters<Ai["run"]>[0], input as never), "answer") as { response?: unknown; choices?: Array<{ message?: { content?: unknown } }> } | null;
			const said = out?.response ?? out?.choices?.[0]?.message?.content;
			if (said !== null && typeof said === "object") return said;
			if (typeof said !== "string" || said.trim() === "") throw new Error("Workers AI gave no answer");
			return jsonIn(said);
		},
		async embed(texts) {
			const out = await inTime(ai.run(EMBEDDER as Parameters<Ai["run"]>[0], { text: texts } as never), "embed") as { data?: number[][] } | null;
			if (out?.data?.length !== texts.length) throw new Error(`Workers AI gave ${out?.data?.length ?? 0} embeddings for ${texts.length} texts`);
			return out.data;
		},
	};
}
