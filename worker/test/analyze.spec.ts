import { describe, expect, it } from 'vitest';
import { analyzeDocument, type AnalyzeDeps } from '../src/analyze';
import type { ModelRequest, ModelResult } from '../src/gemini';
import type { AnalyzeRequest } from '../src/request';
import { AnalysisSchema } from '../src/schema';

const PRIMARY = 'primary-model';
const FALLBACK = 'fallback-model';

const request: AnalyzeRequest = {
	fileName: 'umowa.pdf',
	pages: 12,
	pagesWithoutText: [11],
	text: 'Umowa ramowa nr 14/2026 zawarta 12.03.2026. Wynagrodzenie 184 500,00 zł netto.',
};

function validOutput(): Record<string, unknown> {
	return {
		document: { language: 'pl', type: 'umowa', title: 'Umowa ramowa nr 14/2026', date: '2026-03-12' },
		summary: 'Umowa określa wdrożenie systemu CRM.',
		keyPoints: ['Wdrożenie CRM', 'Wynagrodzenie 184 500,00 zł', 'Okres 24 miesięcy'],
		entities: { organizations: ['Nordwave Logistics sp. z o.o.'], people: [] },
		amounts: [{ value: 184500, currency: 'PLN', context: 'wynagrodzenie netto' }],
		dates: [{ date: '2026-03-12', context: 'zawarcie umowy' }],
		keywords: ['CRM'],
	};
}

const ok = (body: unknown): ModelResult => ({ ok: true, text: JSON.stringify(body) });
const invalid: ModelResult = { ok: true, text: '{"summary": 42' };
const status = (code: number): ModelResult => ({
	ok: false,
	failure: code === 429 ? 'rate_limited' : 'unavailable',
	status: code,
});

/** Fake model: returns the scripted results in order and records every request. */
function fakeModel(...results: ModelResult[]) {
	const calls: ModelRequest[] = [];
	const callModel = async (req: ModelRequest): Promise<ModelResult> => {
		calls.push(req);
		const next = results[calls.length - 1];
		if (!next) throw new Error(`unexpected call #${calls.length}`);
		return next;
	};
	return { calls, callModel };
}

function deps(callModel: AnalyzeDeps['callModel'], extra: Partial<AnalyzeDeps> = {}): AnalyzeDeps {
	return { callModel, primaryModel: PRIMARY, fallbackModel: FALLBACK, ...extra };
}

describe('analyzeDocument', () => {
	it('returns a schema-valid result on the first valid answer', async () => {
		const model = fakeModel(ok(validOutput()));
		const result = await analyzeDocument(request, deps(model.callModel));
		expect(result.ok).toBe(true);
		expect(result.ok && AnalysisSchema.safeParse(result.result).success).toBe(true);
		expect(model.calls).toHaveLength(1);
		expect(model.calls[0].model).toBe(PRIMARY);
		expect(model.calls[0].thinking).toBe('default');
	});

	it('drops dates that are not written in the text with a day', async () => {
		const output = validOutput();
		output.document = { language: 'pl', type: 'umowa', title: 'Umowa', date: '2025-09-01' };
		output.dates = [
			{ date: '2026-03-12', context: 'zawarcie umowy' },
			{ date: '2025-09-01', context: 'dostępność: wrzesień 2025' },
		];
		const model = fakeModel(ok(output));
		const result = await analyzeDocument({ ...request, text: `${request.text} Dostępność: wrzesień 2025.` }, deps(model.callModel));
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.result.dates).toEqual([{ date: '2026-03-12', context: 'zawarcie umowy' }]);
		expect(result.result.document.date).toBeNull();
		expect(model.calls).toHaveLength(1);
	});

	it('keeps document.date when it is written in the text', async () => {
		const model = fakeModel(ok(validOutput()));
		const result = await analyzeDocument(request, deps(model.callModel));
		expect(result.ok && result.result.document.date).toBe('2026-03-12');
		expect(result.ok && result.result.dates).toHaveLength(1);
	});

	it('retries once after invalid output and then succeeds', async () => {
		const model = fakeModel(invalid, ok(validOutput()));
		const result = await analyzeDocument(request, deps(model.callModel));
		expect(result.ok).toBe(true);
		expect(model.calls).toHaveLength(2);
		expect(model.calls[0].userParts).toHaveLength(1);
		expect(model.calls[1].userParts).toHaveLength(2);
		expect(model.calls[1].userParts[1]).toContain('not valid JSON');
	});

	it('lists Zod issue paths in the retry note', async () => {
		const bad = validOutput();
		bad.keyPoints = ['only one'];
		const model = fakeModel(ok(bad), ok(validOutput()));
		await analyzeDocument(request, deps(model.callModel));
		expect(model.calls[1].userParts[1]).toContain('keyPoints');
	});

	it('returns 502 with a Polish error after invalid output twice, with exactly 2 calls', async () => {
		const model = fakeModel(invalid, invalid, ok(validOutput()));
		const result = await analyzeDocument(request, deps(model.callModel));
		expect(result).toEqual({ ok: false, status: 502, error: 'Model AI zwrócił nieprawidłową odpowiedź. Spróbuj ponownie.' });
		expect(model.calls).toHaveLength(2);
	});

	it('falls back to the second model with minimal thinking when the primary returns 503', async () => {
		const model = fakeModel(status(503), ok(validOutput()));
		const result = await analyzeDocument(request, deps(model.callModel));
		expect(result.ok).toBe(true);
		expect(model.calls.map((c) => c.model)).toEqual([PRIMARY, FALLBACK]);
		expect(model.calls[1].thinking).toBe('minimal');
	});

	it('falls back when the primary returns 429', async () => {
		const model = fakeModel(status(429), ok(validOutput()));
		const result = await analyzeDocument(request, deps(model.callModel));
		expect(result.ok).toBe(true);
		expect(model.calls[1].model).toBe(FALLBACK);
	});

	it('returns 429 with a Polish error when both models are rate limited', async () => {
		const model = fakeModel(status(429), status(429));
		const result = await analyzeDocument(request, deps(model.callModel));
		expect(result).toEqual({ ok: false, status: 429, error: 'Usługa AI jest chwilowo przeciążona. Spróbuj ponownie za minutę.' });
		expect(model.calls).toHaveLength(2);
	});

	it('returns 502 with a Polish error when both models return 503', async () => {
		const model = fakeModel(status(503), status(503));
		const result = await analyzeDocument(request, deps(model.callModel));
		expect(result).toEqual({ ok: false, status: 502, error: 'Usługa AI jest chwilowo niedostępna. Spróbuj ponownie później.' });
	});

	it('does not fall back on other upstream errors', async () => {
		const model = fakeModel({ ok: false, failure: 'upstream', status: 400 });
		const result = await analyzeDocument(request, deps(model.callModel));
		expect(!result.ok && result.status).toBe(502);
		expect(model.calls).toHaveLength(1);
	});

	it('returns 504 on upstream timeout', async () => {
		const model = fakeModel({ ok: false, failure: 'timeout' });
		const result = await analyzeDocument(request, deps(model.callModel));
		expect(result).toEqual({ ok: false, status: 504, error: 'Analiza trwała zbyt długo. Spróbuj ponownie.' });
	});

	it('does not retry when the time budget is used up', async () => {
		let time = 0;
		const model = fakeModel(invalid, ok(validOutput()));
		const slow = async (req: ModelRequest) => {
			time += 24_000;
			return model.callModel(req);
		};
		const result = await analyzeDocument(request, deps(slow, { now: () => time }));
		expect(!result.ok && result.status).toBe(504);
		expect(model.calls).toHaveLength(1);
	});

	it('passes the remaining budget as the call timeout', async () => {
		const model = fakeModel(ok(validOutput()));
		await analyzeDocument(request, deps(model.callModel, { now: () => 0, budgetMs: 25_000 }));
		expect(model.calls[0].timeoutMs).toBe(25_000);
	});

	it('takes fileName, pages and pagesWithoutText from the request, never from the model', async () => {
		const output = validOutput();
		output.document = { ...(output.document as object), fileName: 'x', pages: 999, pagesWithoutText: [] };
		const model = fakeModel(ok(output));
		const result = await analyzeDocument(request, deps(model.callModel));
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.result.document.fileName).toBe('umowa.pdf');
		expect(result.result.document.pages).toBe(12);
		expect(result.result.document.pagesWithoutText).toEqual([11]);
	});

	it('drops an organization that is a prefix of another one', async () => {
		const output = validOutput();
		output.entities = { organizations: ['Nordwave Logistics', 'Nordwave Logistics sp. z o.o.'], people: [] };
		const model = fakeModel(ok(output));
		const result = await analyzeDocument(request, deps(model.callModel));
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.result.entities.organizations).toEqual(['Nordwave Logistics sp. z o.o.']);
	});
});
