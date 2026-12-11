// PDF Insight API: POST /analyze. Checks run in a fixed order:
// origin -> method/path -> rate limit -> size -> body validation.
import { analyzeDocument } from './analyze';
import { createGeminiCaller } from './gemini';
import { allowedOrigin, jsonError, jsonResponse, preflightResponse, readBodyCapped } from './http';
import { parseAnalyzeRequest } from './request';

/** 1.5 MB: room for MAX_TEXT_CHARS of multi-byte, JSON-escaped text plus metadata. */
const MAX_BODY_BYTES = 1_572_864;
const DEFAULT_MAX_TEXT_CHARS = 200_000;
const RATE_LIMIT_PERIOD_SECONDS = 60;

function maxTextChars(env: Env): number {
	const value = Number(env.MAX_TEXT_CHARS);
	return Number.isInteger(value) && value > 0 ? value : DEFAULT_MAX_TEXT_CHARS;
}

export default {
	async fetch(request, env): Promise<Response> {
		// 1. Origin allowlist. Other (or missing) origins get 403 without CORS headers.
		const origin = allowedOrigin(request, env.ENVIRONMENT);
		if (!origin) {
			return jsonError(403, 'Niedozwolone źródło żądania.', null);
		}

		// 2. Method and path.
		const { pathname } = new URL(request.url);
		if (pathname !== '/analyze') {
			return jsonError(404, 'Nie znaleziono.', origin);
		}
		if (request.method === 'OPTIONS') {
			return preflightResponse(origin);
		}
		if (request.method !== 'POST') {
			return jsonError(405, 'Niedozwolona metoda.', origin, { Allow: 'POST, OPTIONS' });
		}

		// 3. Rate limit per client IP.
		const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
		const { success } = await env.RATE_LIMITER.limit({ key: ip });
		if (!success) {
			return jsonError(429, 'Zbyt wiele żądań. Spróbuj ponownie za minutę.', origin, {
				'Retry-After': String(RATE_LIMIT_PERIOD_SECONDS),
			});
		}

		// 4. Size: declared length first, then the real length while reading.
		const tooLarge = 'Dokument jest za duży do analizy.';
		const declaredLength = Number(request.headers.get('Content-Length'));
		if (declaredLength > MAX_BODY_BYTES) {
			return jsonError(413, tooLarge, origin);
		}
		const body = await readBodyCapped(request, MAX_BODY_BYTES);
		if (!body.ok) {
			return body.reason === 'too_large'
				? jsonError(413, tooLarge, origin)
				: jsonError(400, 'Nie udało się odczytać żądania.', origin);
		}

		// 5. JSON parse and request validation.
		let json: unknown;
		try {
			json = JSON.parse(body.text);
		} catch {
			return jsonError(400, 'Nieprawidłowy format JSON.', origin);
		}
		const parsed = parseAnalyzeRequest(json, maxTextChars(env));
		if (!parsed.ok) {
			return jsonError(parsed.status, parsed.error, origin);
		}

		// 6. Analysis.
		if (!env.GEMINI_API_KEY) {
			console.warn('GEMINI_API_KEY is not set');
			return jsonError(500, 'Usługa jest chwilowo niedostępna.', origin);
		}
		const analysis = await analyzeDocument(parsed.data, {
			callModel: createGeminiCaller(env.GEMINI_API_KEY),
			primaryModel: env.GEMINI_MODEL,
			fallbackModel: env.GEMINI_FALLBACK_MODEL ?? '',
		});
		if (!analysis.ok) {
			return jsonError(analysis.status, analysis.error, origin);
		}
		return jsonResponse(200, { result: analysis.result }, origin);
	},
} satisfies ExportedHandler<Env>;
