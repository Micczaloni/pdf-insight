// Analysis orchestration: primary model, one fallback on 503/429, one retry on invalid output,
// all within a fixed time budget. Errors returned here are Polish and safe to show to the user.
import { extractTextDates } from './dates';
import type { ModelCaller, ModelFailure } from './gemini';
import { dedupeOrganizations } from './postprocess';
import { buildRetryNote, buildUserPrompt, SYSTEM_INSTRUCTION } from './prompt';
import type { AnalyzeRequest } from './request';
import { AnalysisSchema, ModelOutputSchema, type Analysis } from './schema';

export const DEFAULT_BUDGET_MS = 25_000;
/** Below this, another upstream call cannot finish in time. */
const MIN_CALL_MS = 2_000;

export type AnalyzeDeps = {
	callModel: ModelCaller;
	primaryModel: string;
	fallbackModel: string;
	budgetMs?: number;
	now?: () => number;
};

export type AnalyzeResult = { ok: true; result: Analysis } | { ok: false; status: 429 | 502 | 504; error: string };

const ERRORS = {
	rateLimited: 'Usługa AI jest chwilowo przeciążona. Spróbuj ponownie za minutę.',
	unavailable: 'Usługa AI jest chwilowo niedostępna. Spróbuj ponownie później.',
	timeout: 'Analiza trwała zbyt długo. Spróbuj ponownie.',
	invalidOutput: 'Model AI zwrócił nieprawidłową odpowiedź. Spróbuj ponownie.',
} as const;

function failureResult(failure: ModelFailure): AnalyzeResult {
	switch (failure) {
		case 'rate_limited':
			return { ok: false, status: 429, error: ERRORS.rateLimited };
		case 'timeout':
			return { ok: false, status: 504, error: ERRORS.timeout };
		case 'unavailable':
		case 'upstream':
			return { ok: false, status: 502, error: ERRORS.unavailable };
	}
}

type ParsedOutput = { ok: true; data: Analysis } | { ok: false; issues: string[] };

/**
 * Parses the model text, cleans it up deterministically and merges in the client metadata. fileName, pages, pagesWithoutText never come from the model.
 * Dates the document does not contain with an explicit day (textDates) are dropped: the model must not guess a day.
 */
function parseModelText(text: string, request: AnalyzeRequest, textDates: ReadonlySet<string>): ParsedOutput {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return { ok: false, issues: ['response is not valid JSON'] };
	}
	const output = ModelOutputSchema.safeParse(json);
	if (!output.success) {
		return {
			ok: false,
			issues: output.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`),
		};
	}
	const analysis = AnalysisSchema.safeParse({
		...output.data,
		entities: {
			...output.data.entities,
			organizations: dedupeOrganizations(output.data.entities.organizations),
		},
		dates: output.data.dates.filter((entry) => textDates.has(entry.date)),
		document: {
			...output.data.document,
			date: output.data.document.date !== null && textDates.has(output.data.document.date) ? output.data.document.date : null,
			fileName: request.fileName,
			pages: request.pages,
			pagesWithoutText: request.pagesWithoutText,
		},
	});
	return analysis.success ? { ok: true, data: analysis.data } : { ok: false, issues: ['result does not match schema'] };
}

export async function analyzeDocument(request: AnalyzeRequest, deps: AnalyzeDeps): Promise<AnalyzeResult> {
	const now = deps.now ?? Date.now;
	const deadline = now() + (deps.budgetMs ?? DEFAULT_BUDGET_MS);
	const userPrompt = buildUserPrompt(request);
	const textDates = extractTextDates(request.text);

	let model = deps.primaryModel;
	let onFallback = false;
	let retryNote: string | null = null;

	for (;;) {
		const timeoutMs = deadline - now();
		if (timeoutMs < MIN_CALL_MS) {
			return failureResult('timeout');
		}

		const response = await deps.callModel({
			model,
			systemInstruction: SYSTEM_INSTRUCTION,
			userParts: retryNote ? [userPrompt, retryNote] : [userPrompt],
			thinking: onFallback ? 'minimal' : 'default',
			timeoutMs,
		});

		if (!response.ok) {
			const canFallBack =
				(response.failure === 'rate_limited' || response.status === 503) &&
				!onFallback &&
				deps.fallbackModel.length > 0 &&
				deps.fallbackModel !== deps.primaryModel;
			if (canFallBack) {
				model = deps.fallbackModel;
				onFallback = true;
				continue;
			}
			return failureResult(response.failure);
		}

		const parsed = parseModelText(response.text, request, textDates);
		if (parsed.ok) {
			return { ok: true, result: parsed.data };
		}
		if (retryNote !== null) {
			return { ok: false, status: 502, error: ERRORS.invalidOutput };
		}
		retryNote = buildRetryNote(parsed.issues);
	}
}
