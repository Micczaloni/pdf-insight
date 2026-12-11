// JSON download of the validated analysis. The file holds exactly the object that passed AnalysisSchema.
import type { Analysis } from "./schema.ts";

const FALLBACK_NAME = "dokument";

/** Characters that are invalid in file names on Windows/macOS/Linux, plus control characters. */
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[<>:"/\\|?*\u0000-\u001f]/g;

/** "Umowa 14.PDF" -> "Umowa 14.insight.json". */
export function jsonFileName(fileName: string): string {
  const base = fileName
    .replace(/\.pdf$/i, "")
    .replace(UNSAFE_CHARS, "_")
    .trim()
    .replace(/^\.+/, "");
  return `${base || FALLBACK_NAME}.insight.json`;
}

/** The exact text shown in the preview and saved in the download. */
export function serializeAnalysis(analysis: Analysis): string {
  return `${JSON.stringify(analysis, null, 2)}\n`;
}

export function downloadAnalysis(analysis: Analysis): void {
  const blob = new Blob([serializeAnalysis(analysis)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = jsonFileName(analysis.document.fileName);
  document.body.append(link);
  link.click();
  link.remove();
  // Revoke after the click has been handled, so the download is not cancelled.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
