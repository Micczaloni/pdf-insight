import { describe, expect, it, vi } from "vitest";
import {
  AnalyzeError,
  analyzeDocument,
  type AnalyzeRequest,
} from "./analyze.ts";

const API_URL = "http://worker.test/";

const request: AnalyzeRequest = {
  fileName: "umowa.pdf",
  pages: 4,
  pagesWithoutText: [],
  text: "--- Strona 1 ---\nUmowa serwisowa",
};

function validAnalysis() {
  return {
    document: {
      fileName: "umowa.pdf",
      pages: 4,
      language: "pl",
      type: "umowa",
      title: "Umowa serwisowa",
      date: "2026-09-01",
      pagesWithoutText: [],
    },
    summary: "Umowa określa zasady świadczenia usług serwisowych.",
    keyPoints: [
      "Okres umowy 12 mies.",
      "Wynagrodzenie 12 500 zł",
      "Płatność 1 października",
    ],
    entities: { organizations: ["Przykład sp. z o.o."], people: [] },
    amounts: [{ value: 12500, currency: "PLN", context: "wynagrodzenie" }],
    dates: [{ date: "2026-10-01", context: "termin płatności" }],
    keywords: ["serwis"],
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function fetchReturning(response: Response) {
  return vi.fn<typeof fetch>().mockResolvedValue(response);
}

async function catchError(promise: Promise<unknown>): Promise<AnalyzeError> {
  try {
    await promise;
  } catch (err) {
    if (err instanceof AnalyzeError) return err;
    throw err;
  }
  throw new Error("expected AnalyzeError");
}

describe("analyzeDocument", () => {
  it("POSTs the request as JSON to <apiUrl>/analyze and returns the result", async () => {
    const fetchFn = fetchReturning(
      jsonResponse(200, { result: validAnalysis() }),
    );

    const result = await analyzeDocument(request, { apiUrl: API_URL, fetchFn });

    expect(result.document.fileName).toBe("umowa.pdf");
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe("http://worker.test/analyze");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(request);
  });

  it("rejects a 200 response that fails the schema", async () => {
    const bad = validAnalysis();
    bad.keyPoints = ["tylko jeden"];
    const fetchFn = fetchReturning(jsonResponse(200, { result: bad }));

    const err = await catchError(
      analyzeDocument(request, { apiUrl: API_URL, fetchFn }),
    );

    expect(err.kind).toBe("invalid_response");
    expect(err.message).toMatch(/nieprawidłową odpowiedź/);
  });

  it("rejects a 200 response that is not JSON", async () => {
    const fetchFn = fetchReturning(
      new Response("<html>oops</html>", { status: 200 }),
    );

    const err = await catchError(
      analyzeDocument(request, { apiUrl: API_URL, fetchFn }),
    );

    expect(err.kind).toBe("invalid_response");
  });

  it("passes through the Worker's Polish message on 429", async () => {
    const fetchFn = fetchReturning(
      jsonResponse(429, {
        error: "Zbyt wiele żądań. Spróbuj ponownie za minutę.",
      }),
    );

    const err = await catchError(
      analyzeDocument(request, { apiUrl: API_URL, fetchFn }),
    );

    expect(err.kind).toBe("http");
    expect(err.status).toBe(429);
    expect(err.message).toBe("Zbyt wiele żądań. Spróbuj ponownie za minutę.");
  });

  it("uses a Polish fallback message when the error body is not the expected shape", async () => {
    const fetchFn = fetchReturning(
      new Response("Bad Gateway", { status: 502 }),
    );

    const err = await catchError(
      analyzeDocument(request, { apiUrl: API_URL, fetchFn }),
    );

    expect(err.kind).toBe("http");
    expect(err.status).toBe(502);
    expect(err.message).toMatch(/chwilowo niedostępna/);
  });

  it("maps a network failure to a Polish network error", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to fetch"));

    const err = await catchError(
      analyzeDocument(request, { apiUrl: API_URL, fetchFn }),
    );

    expect(err.kind).toBe("network");
    expect(err.message).toMatch(/Brak połączenia/);
  });

  it("times out when the Worker does not answer in time", async () => {
    const fetchFn = vi.fn<typeof fetch>((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason),
        );
      });
    });

    const err = await catchError(
      analyzeDocument(request, { apiUrl: API_URL, fetchFn, timeoutMs: 10 }),
    );

    expect(err.kind).toBe("timeout");
    expect(err.message).toMatch(/zbyt długo/);
  });

  it("reports a caller abort as aborted, not as a network error", async () => {
    const controller = new AbortController();
    const fetchFn = vi.fn<typeof fetch>((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason),
        );
      });
    });

    const promise = analyzeDocument(request, {
      apiUrl: API_URL,
      fetchFn,
      signal: controller.signal,
    });
    controller.abort();
    const err = await catchError(promise);

    expect(err.kind).toBe("aborted");
  });

  it("fails with a config error when no API URL is set", async () => {
    const fetchFn = fetchReturning(
      jsonResponse(200, { result: validAnalysis() }),
    );

    const err = await catchError(
      analyzeDocument(request, { apiUrl: "  ", fetchFn }),
    );

    expect(err.kind).toBe("config");
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
