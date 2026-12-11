// Screen state machine: idle -> extracting -> analyzing -> success | error.
import type { AnalyzeRequest } from "../api/analyze.ts";
import type { Analysis } from "./schema.ts";

export type AppState =
  | { status: "idle" }
  | { status: "extracting"; fileName: string }
  | { status: "analyzing"; request: AnalyzeRequest }
  | { status: "success"; request: AnalyzeRequest; result: Analysis }
  /** `request` is set when text was already extracted, so "Spróbuj ponownie" can re-send it. */
  | { status: "error"; message: string; request: AnalyzeRequest | null };

export type AppAction =
  | { type: "fileSelected"; fileName: string }
  | { type: "analysisStarted"; request: AnalyzeRequest }
  | { type: "analysisSucceeded"; result: Analysis }
  | { type: "failed"; message: string }
  | { type: "reset" };

export const initialState: AppState = { status: "idle" };

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "fileSelected":
      return { status: "extracting", fileName: action.fileName };
    case "analysisStarted":
      return { status: "analyzing", request: action.request };
    case "analysisSucceeded":
      // A result only counts if we are still waiting for it.
      if (state.status !== "analyzing") return state;
      return {
        status: "success",
        request: state.request,
        result: action.result,
      };
    case "failed":
      if (state.status === "extracting") {
        return { status: "error", message: action.message, request: null };
      }
      if (state.status === "analyzing") {
        return {
          status: "error",
          message: action.message,
          request: state.request,
        };
      }
      return state;
    case "reset":
      return initialState;
  }
}
