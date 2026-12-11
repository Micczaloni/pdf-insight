import { describe, expect, it } from "vitest";
import type { AnalyzeRequest } from "../api/analyze.ts";
import { appReducer, initialState, type AppState } from "./appState.ts";
import type { Analysis } from "./schema.ts";

const request: AnalyzeRequest = {
  fileName: "umowa.pdf",
  pages: 2,
  pagesWithoutText: [],
  text: "--- Strona 1 ---\nTreść",
};
// The reducer never inspects the result, so a cast placeholder is enough here.
const result = { summary: "x" } as unknown as Analysis;

describe("appReducer", () => {
  it("runs the happy path idle -> extracting -> analyzing -> success", () => {
    let state: AppState = initialState;
    state = appReducer(state, { type: "fileSelected", fileName: "umowa.pdf" });
    expect(state).toEqual({ status: "extracting", fileName: "umowa.pdf" });
    state = appReducer(state, { type: "analysisStarted", request });
    expect(state).toEqual({ status: "analyzing", request });
    state = appReducer(state, { type: "analysisSucceeded", result });
    expect(state).toEqual({ status: "success", request, result });
  });

  it("an error during extraction has no request to retry", () => {
    const state = appReducer(
      { status: "extracting", fileName: "a.txt" },
      { type: "failed", message: "Błąd" },
    );
    expect(state).toEqual({ status: "error", message: "Błąd", request: null });
  });

  it("an error during analysis keeps the request for a retry", () => {
    const state = appReducer(
      { status: "analyzing", request },
      { type: "failed", message: "Błąd" },
    );
    expect(state).toEqual({ status: "error", message: "Błąd", request });
  });

  it("retry re-enters analyzing with the same request", () => {
    const state = appReducer(
      { status: "error", message: "Błąd", request },
      { type: "analysisStarted", request },
    );
    expect(state).toEqual({ status: "analyzing", request });
  });

  it("ignores a late result or error after reset", () => {
    expect(appReducer(initialState, { type: "analysisSucceeded", result })).toBe(
      initialState,
    );
    expect(appReducer(initialState, { type: "failed", message: "x" })).toBe(
      initialState,
    );
  });

  it("reset returns to idle", () => {
    expect(
      appReducer({ status: "success", request, result }, { type: "reset" }),
    ).toEqual({ status: "idle" });
  });
});
