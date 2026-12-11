// Gemini REST client (generateContent). The only code that talks to the upstream API.
// Upstream error bodies are never passed on: callers get only a coarse failure kind.
import { z } from 'zod';
import { ModelOutputSchema } from './schema';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export type ModelRequest = {
	model: string;
	systemInstruction: string;
	/** Parts of the single user turn, in order. */
	userParts: readonly string[];
	/** 'minimal' asks for minimal thinking (used for the slower fallback model). */
	thinking: 'default' | 'minimal';
	timeoutMs: number;
};

export type ModelFailure = 'rate_limited' | 'unavailable' | 'timeout' | 'upstream';

export type ModelResult = { ok: true; text: string } | { ok: false; failure: ModelFailure; status?: number };

/** Injected into analyze, so tests use a fake model and never touch the network. */
export type ModelCaller = (request: ModelRequest) => Promise<ModelResult>;

/**
 * JSON Schema for Gemini's responseJsonSchema. Gemini supports only part of JSON Schema
 * (unsupported keywords are ignored), so Zod stays the real check.
 */
function buildResponseSchema(): Record<string, unknown> {
	const { $schema: _ignored, ...schema } = z.toJSONSchema(ModelOutputSchema, { io: 'output' });
	return schema;
}

const RESPONSE_SCHEMA = buildResponseSchema();

const GeminiResponseSchema = z.object({
	candidates: z
		.array(
			z.object({
				content: z
					.object({
						parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })).optional(),
					})
					.optional(),
			}),
		)
		.optional(),
});

export function buildGeminiBody(request: ModelRequest): Record<string, unknown> {
	return {
		systemInstruction: { parts: [{ text: request.systemInstruction }] },
		contents: [{ role: 'user', parts: request.userParts.map((text) => ({ text })) }],
		generationConfig: {
			temperature: 0.2,
			responseMimeType: 'application/json',
			responseJsonSchema: RESPONSE_SCHEMA,
			...(request.thinking === 'minimal' ? { thinkingConfig: { thinkingLevel: 'minimal' } } : {}),
		},
	};
}

/** Joins the non-thought text parts of the first candidate. Empty string if there are none (e.g. blocked). */
export function extractText(body: unknown): string {
	const parsed = GeminiResponseSchema.safeParse(body);
	if (!parsed.success) return '';
	const parts = parsed.data.candidates?.[0]?.content?.parts ?? [];
	return parts
		.filter((part) => part.thought !== true)
		.map((part) => part.text ?? '')
		.join('');
}

function failureForStatus(status: number): ModelFailure {
	if (status === 429) return 'rate_limited';
	if (status === 503 || status === 500 || status === 502) return 'unavailable';
	if (status === 504) return 'timeout';
	return 'upstream';
}

function isTimeout(error: unknown): boolean {
	return error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError');
}

export function createGeminiCaller(apiKey: string, fetchFn: typeof fetch = fetch): ModelCaller {
	return async (request) => {
		const url = `${API_BASE}/${encodeURIComponent(request.model)}:generateContent`;
		try {
			const response = await fetchFn(url, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
				body: JSON.stringify(buildGeminiBody(request)),
				signal: AbortSignal.timeout(request.timeoutMs),
			});
			if (!response.ok) {
				// Status only: the upstream body may echo the prompt.
				console.warn(`gemini ${request.model} returned ${response.status}`);
				return { ok: false, failure: failureForStatus(response.status), status: response.status };
			}
			const json: unknown = await response.json();
			return { ok: true, text: extractText(json) };
		} catch (error) {
			if (isTimeout(error)) return { ok: false, failure: 'timeout' };
			console.warn(`gemini ${request.model} request failed`);
			return { ok: false, failure: 'upstream' };
		}
	};
}
