// Analysis result schema (brief, section 04) - the contract between model, Worker and frontend.
// This file is duplicated byte-for-byte in web/src/lib/schema.ts; a test in web/ fails if they differ.
// Fields may be added, never removed or renamed.
import { z } from 'zod';

export const DOCUMENT_TYPES = ['faktura', 'umowa', 'oferta', 'raport', 'inne'] as const;

function isRealCalendarDate(value: string): boolean {
	const parsed = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** ISO 8601 calendar date, YYYY-MM-DD, that actually exists (rejects 2026-02-30). */
export const IsoDateSchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected date in YYYY-MM-DD format')
	.refine(isRealCalendarDate, 'Date does not exist');

/** ISO 4217 currency code, e.g. PLN, EUR, USD. */
export const CurrencySchema = z.string().regex(/^[A-Z]{3}$/, 'Expected ISO 4217 currency code');

const nonEmptyText = z.string().trim().min(1);

/** document fields the model fills in. */
const ModelDocumentSchema = z.object({
	language: z.string().regex(/^[a-z]{2}$/, 'Expected ISO 639-1 language code'),
	type: z.enum(DOCUMENT_TYPES),
	title: nonEmptyText.nullable(),
	date: IsoDateSchema.nullable(),
});

const analysisBody = {
	summary: nonEmptyText.max(1500),
	keyPoints: z.array(nonEmptyText).min(3).max(7),
	entities: z.object({
		organizations: z.array(nonEmptyText),
		people: z.array(nonEmptyText),
	}),
	amounts: z.array(
		z.object({
			value: z.number(),
			currency: CurrencySchema,
			context: z.string(),
		}),
	),
	dates: z.array(
		z.object({
			date: IsoDateSchema,
			context: z.string(),
		}),
	),
	keywords: z.array(nonEmptyText),
};

/** What the model must return. fileName, pages and pagesWithoutText come from the client, not the model. */
export const ModelOutputSchema = z.object({
	document: ModelDocumentSchema,
	...analysisBody,
});

/** Full analysis result shown in the UI and downloaded as JSON. */
export const AnalysisSchema = z.object({
	document: z.object({
		fileName: nonEmptyText,
		pages: z.number().int().positive(),
		...ModelDocumentSchema.shape,
		/** Added field: 1-based numbers of pages with no text layer (e.g. scans); their content was not analysed. */
		pagesWithoutText: z.array(z.number().int().positive()),
	}),
	...analysisBody,
});

export type ModelOutput = z.infer<typeof ModelOutputSchema>;
export type Analysis = z.infer<typeof AnalysisSchema>;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
