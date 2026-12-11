// Validation of the POST /analyze request body (untrusted client input).
import { z } from 'zod';

export const MAX_FILE_NAME_LENGTH = 255;
export const MAX_PAGES = 2000;

const AnalyzeRequestSchema = z
	.strictObject({
		fileName: z.string().trim().min(1).max(MAX_FILE_NAME_LENGTH),
		pages: z.number().int().min(1).max(MAX_PAGES),
		pagesWithoutText: z.array(z.number().int().min(1)).max(MAX_PAGES),
		text: z.string(),
	})
	.refine((req) => req.pagesWithoutText.every((page) => page <= req.pages), {
		path: ['pagesWithoutText'],
		message: 'Page number out of range',
	});

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export type ParseRequestResult =
	| { ok: true; data: AnalyzeRequest }
	| { ok: false; status: 400 | 413; error: string };

/** Validates the parsed JSON body. Text over maxTextChars is 413 (too large), every other problem is 400. */
export function parseAnalyzeRequest(body: unknown, maxTextChars: number): ParseRequestResult {
	const result = AnalyzeRequestSchema.safeParse(body);
	if (!result.success) {
		return { ok: false, status: 400, error: 'Nieprawidłowe dane żądania.' };
	}
	const text = result.data.text.trim();
	if (text.length === 0) {
		return { ok: false, status: 400, error: 'Dokument nie zawiera tekstu do analizy.' };
	}
	if (text.length > maxTextChars) {
		return { ok: false, status: 413, error: 'Dokument jest za długi do analizy.' };
	}
	return { ok: true, data: { ...result.data, text } };
}
