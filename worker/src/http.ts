// HTTP helpers: CORS allowlist, JSON responses and a size-capped body reader.

const PROD_ORIGIN = 'https://micczaloni.github.io';
const DEV_ORIGIN = 'http://localhost:5173';

/** Returns the request's Origin if it is on the allowlist, otherwise null. */
export function allowedOrigin(request: Request, environment: string): string | null {
	const origin = request.headers.get('Origin');
	if (origin === PROD_ORIGIN) return origin;
	if (origin === DEV_ORIGIN && environment === 'dev') return origin;
	return null;
}

export function corsHeaders(origin: string): Record<string, string> {
	return {
		'Access-Control-Allow-Origin': origin,
		'Access-Control-Allow-Methods': 'POST, OPTIONS',
		'Access-Control-Allow-Headers': 'Content-Type',
		'Access-Control-Max-Age': '86400',
		Vary: 'Origin',
	};
}

const BASE_HEADERS: Record<string, string> = {
	'Cache-Control': 'no-store',
	'X-Content-Type-Options': 'nosniff',
};

export function jsonResponse(
	status: number,
	body: unknown,
	origin: string | null,
	extraHeaders: Record<string, string> = {},
): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			...BASE_HEADERS,
			'Content-Type': 'application/json; charset=utf-8',
			...(origin ? corsHeaders(origin) : {}),
			...extraHeaders,
		},
	});
}

/** Error response with a Polish, user-facing message. CORS headers only for allowed origins. */
export function jsonError(
	status: number,
	plMessage: string,
	origin: string | null,
	extraHeaders: Record<string, string> = {},
): Response {
	return jsonResponse(status, { error: plMessage }, origin, extraHeaders);
}

export function preflightResponse(origin: string): Response {
	return new Response(null, { status: 204, headers: { ...BASE_HEADERS, ...corsHeaders(origin) } });
}

export type ReadBodyResult = { ok: true; text: string } | { ok: false; reason: 'too_large' | 'unreadable' };

/**
 * Reads the body as UTF-8 text, aborting as soon as more than maxBytes arrive.
 * Content-Length can be absent (chunked) or wrong, so the real length is always counted.
 */
export async function readBodyCapped(request: Request, maxBytes: number): Promise<ReadBodyResult> {
	if (!request.body) return { ok: true, text: '' };
	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			total += value.byteLength;
			if (total > maxBytes) {
				await reader.cancel();
				return { ok: false, reason: 'too_large' };
			}
			chunks.push(value);
		}
	} catch {
		return { ok: false, reason: 'unreadable' };
	}
	const bytes = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	try {
		return { ok: true, text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes) };
	} catch {
		return { ok: false, reason: 'unreadable' };
	}
}
