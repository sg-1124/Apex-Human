import "server-only";

/**
 * Google Gemini over raw fetch (no SDK). Text, JSON and embeddings.
 * Text/JSON: 30 s timeout, no retries, thinking off. Embeddings never throw.
 */

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const EMBED_MODEL = "gemini-embedding-001";
export const EMBED_DIMS = 768;
const EMBED_BATCH = 100;

export const AI_NOT_SET_UP =
  "AI isn't set up on this server, so I can't do that. Ask your admin to add the Gemini API key.";

const key = () => process.env.GEMINI_API_KEY?.trim() ?? "";
/**
 * gemini-2.5-flash (the spec's model) is closed to new Google accounts, and the newer flash models were
 * overloaded in testing, so the default is gemini-3.1-flash-lite (the owner's choice).
 */
const chatModel = () => process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";

export function isAIConfigured(): boolean {
  return key().length > 0;
}

/** Logs at most 500 characters of an error body. Never logs the key. */
function logError(where: string, detail: unknown) {
  const text = typeof detail === "string" ? detail : detail instanceof Error ? detail.message : JSON.stringify(detail);
  console.error(`[gemini] ${where}: ${String(text).slice(0, 500)}`);
}

async function post(url: string, body: unknown, timeoutMs: number): Promise<unknown> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status} ${text}`);
  }
  return res.json();
}

type GenOpts = { system?: string; temperature?: number; maxTokens?: number; model?: string; timeoutMs?: number };

/** The quick model that checks each search result (the spec's gemini-2.5-flash-lite is closed to new keys). */
export const gateModel = () => process.env.GEMINI_GATE_MODEL?.trim() || "gemini-3.1-flash-lite";

type GenResponse = {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
};

/** Reads the text of the first candidate. No text, or a finish other than STOP / MAX_TOKENS, is an error. */
export function readCandidateText(json: unknown): string {
  const c = (json as GenResponse)?.candidates?.[0];
  const text = (c?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  const finish = c?.finishReason;
  if (!text.trim()) throw new Error(`empty reply (finishReason ${finish ?? "none"})`);
  if (finish && finish !== "STOP" && finish !== "MAX_TOKENS") throw new Error(`finishReason ${finish}`);
  return text;
}

async function generate(prompt: string, opts: GenOpts, extra: Record<string, unknown> = {}): Promise<string> {
  if (!isAIConfigured()) throw new Error(AI_NOT_SET_UP);
  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    ...(opts.system ? { systemInstruction: { parts: [{ text: opts.system }] } } : {}),
    generationConfig: {
      temperature: opts.temperature,
      maxOutputTokens: opts.maxTokens,
      thinkingConfig: { thinkingBudget: 0 },
      ...extra,
    },
  };
  try {
    const json = await post(`${BASE}/${opts.model ?? chatModel()}:generateContent`, body, opts.timeoutMs ?? 30_000);
    return readCandidateText(json);
  } catch (err) {
    logError("generate", err);
    throw err;
  }
}

/** Plain text. Defaults: temperature 0.7, 400 tokens. Throws on failure. */
export function aiGenerate(prompt: string, opts: GenOpts = {}): Promise<string> {
  return generate(prompt, { temperature: 0.7, maxTokens: 400, ...opts });
}

/** Removes ``` fences that a model sometimes wraps JSON in. */
export function stripFences(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

/** JSON with a response schema. Defaults: temperature 0.6, 700 tokens. Throws on failure. */
export async function aiJSON<T>(prompt: string, schema: Record<string, unknown>, opts: GenOpts = {}): Promise<T> {
  const text = await generate(
    prompt,
    { temperature: 0.6, maxTokens: 700, ...opts },
    { responseMimeType: "application/json", responseSchema: schema },
  );
  return JSON.parse(stripFences(text)) as T;
}

/** Scales a vector to length 1 (Gemini only normalises the full 3072-dim output). */
export function normalize(v: number[]): number[] {
  const len = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  if (!len || !Number.isFinite(len)) return v;
  return v.map((x) => x / len);
}

export type EmbedTask = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

/** One vector per text, or null for any that failed. Never throws. */
export async function aiEmbedBatch(texts: string[], task: EmbedTask = "RETRIEVAL_DOCUMENT"): Promise<(number[] | null)[]> {
  const out: (number[] | null)[] = texts.map(() => null);
  if (!isAIConfigured() || texts.length === 0) return out;
  for (let start = 0; start < texts.length; start += EMBED_BATCH) {
    const slice = texts.slice(start, start + EMBED_BATCH);
    try {
      const json = (await post(
        `${BASE}/${EMBED_MODEL}:batchEmbedContents`,
        {
          requests: slice.map((text) => ({
            model: `models/${EMBED_MODEL}`,
            content: { parts: [{ text: text.slice(0, 8000) }] },
            taskType: task,
            outputDimensionality: EMBED_DIMS,
          })),
        },
        20_000,
      )) as { embeddings?: { values?: number[] }[] };
      (json.embeddings ?? []).forEach((e, i) => {
        if (Array.isArray(e.values) && e.values.length === EMBED_DIMS) out[start + i] = normalize(e.values);
      });
    } catch (err) {
      logError("embed", err);
    }
  }
  return out;
}

/** One vector, or null. Never throws. */
export async function aiEmbed(text: string, task: EmbedTask = "RETRIEVAL_QUERY"): Promise<number[] | null> {
  const [v] = await aiEmbedBatch([text], task);
  return v ?? null;
}
