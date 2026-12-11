// Client for the Worker's POST /analyze. The response is untrusted: it is parsed as unknown and checked with Zod.
import { z } from "zod";
import { AnalysisSchema, type Analysis } from "../lib/schema.ts";

export const ANALYZE_TIMEOUT_MS = 35_000;

export type AnalyzeRequest = {
  fileName: string;
  pages: number;
  pagesWithoutText: number[];
  text: string;
};

export type AnalyzeErrorKind =
  "config" | "network" | "timeout" | "aborted" | "http" | "invalid_response";

/** Error with a Polish, user-facing message. `status` is set for HTTP errors. */
export class AnalyzeError extends Error {
  readonly kind: AnalyzeErrorKind;
  readonly status: number | null;

  constructor(
    kind: AnalyzeErrorKind,
    message: string,
    status: number | null = null,
  ) {
    super(message);
    this.name = "AnalyzeError";
    this.kind = kind;
    this.status = status;
  }
}

const SuccessBodySchema = z.object({ result: AnalysisSchema });
const ErrorBodySchema = z.object({ error: z.string().trim().min(1).max(500) });

const INVALID_RESPONSE_MESSAGE =
  "Serwer zwrócił nieprawidłową odpowiedź. Spróbuj ponownie.";

function messageForStatus(status: number): string {
  if (status === 413) return "Dokument jest za długi do analizy.";
  if (status === 429) return "Zbyt wiele żądań. Spróbuj ponownie za minutę.";
  if (status === 504) return "Analiza trwała zbyt długo. Spróbuj ponownie.";
  if (status >= 500)
    return "Usługa analizy jest chwilowo niedostępna. Spróbuj ponownie później.";
  return "Nie udało się przeanalizować dokumentu.";
}

export type AnalyzeOptions = {
  /** Worker base URL. Defaults to import.meta.env.VITE_API_URL. */
  apiUrl?: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  /** Lets the caller cancel, e.g. when the user picks another file. */
  signal?: AbortSignal;
};

function buildEndpoint(apiUrl: string | undefined): string {
  const base = apiUrl?.trim();
  if (!base) {
    throw new AnalyzeError(
      "config",
      "Brak konfiguracji adresu API. Skontaktuj się z autorem aplikacji.",
    );
  }
  return `${base.replace(/\/+$/, "")}/analyze`;
}

/** Non-JSON bodies (e.g. a proxy's HTML error page) become undefined. */
function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/** Sends extracted text to the Worker and returns a schema-valid Analysis, or throws AnalyzeError. */
export async function analyzeDocument(
  request: AnalyzeRequest,
  options: AnalyzeOptions = {},
): Promise<Analysis> {
  const endpoint = buildEndpoint(
    options.apiUrl ?? import.meta.env.VITE_API_URL,
  );
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutSignal = AbortSignal.timeout(
    options.timeoutMs ?? ANALYZE_TIMEOUT_MS,
  );
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeoutSignal])
    : timeoutSignal;

  let response: Response;
  let raw: string;
  try {
    response = await fetchFn(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
    // Reading the body stays inside the try: the timeout also covers a slow download.
    raw = await response.text();
  } catch {
    if (timeoutSignal.aborted) {
      throw new AnalyzeError(
        "timeout",
        "Analiza trwała zbyt długo. Spróbuj ponownie.",
      );
    }
    if (options.signal?.aborted) {
      throw new AnalyzeError("aborted", "Analiza została przerwana.");
    }
    throw new AnalyzeError(
      "network",
      "Brak połączenia z serwerem analizy. Sprawdź internet i spróbuj ponownie.",
    );
  }

  const body = parseJson(raw);

  if (!response.ok) {
    const parsedError = ErrorBodySchema.safeParse(body);
    const message = parsedError.success
      ? parsedError.data.error
      : messageForStatus(response.status);
    throw new AnalyzeError("http", message, response.status);
  }

  const parsed = SuccessBodySchema.safeParse(body);
  if (!parsed.success) {
    throw new AnalyzeError(
      "invalid_response",
      INVALID_RESPONSE_MESSAGE,
      response.status,
    );
  }
  return parsed.data.result;
}
