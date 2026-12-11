import { describe, expect, it } from "vitest";
import { jsonFileName, serializeAnalysis } from "./download.ts";
import { AnalysisSchema, type Analysis } from "./schema.ts";

const analysis: Analysis = {
  document: {
    fileName: "Test_PDF_Insight_umowa_14-2026.pdf",
    pages: 12,
    language: "pl",
    type: "umowa",
    title: "Umowa nr 14/2026",
    date: "2026-03-12",
    pagesWithoutText: [11],
  },
  summary: "Pierwsze zdanie. Drugie zdanie. Trzecie zdanie.",
  keyPoints: ["Punkt 1", "Punkt 2", "Punkt 3"],
  entities: { organizations: ["Firma sp. z o.o."], people: ["Jan Kowalski"] },
  amounts: [{ value: 184500, currency: "PLN", context: "Wynagrodzenie" }],
  dates: [{ date: "2026-03-12", context: "Zawarcie umowy" }],
  keywords: ["umowa"],
};

describe("jsonFileName", () => {
  it("replaces the .pdf extension", () => {
    expect(jsonFileName("Test_PDF_Insight_umowa_14-2026.pdf")).toBe(
      "Test_PDF_Insight_umowa_14-2026.insight.json",
    );
  });

  it("handles an upper-case extension and dots in the name", () => {
    expect(jsonFileName("Umowa 14.2026.PDF")).toBe(
      "Umowa 14.2026.insight.json",
    );
  });

  it("replaces characters that are invalid in file names", () => {
    expect(jsonFileName('a/b\\c:d*e?"f<g>|h.pdf')).toBe(
      "a_b_c_d_e__f_g__h.insight.json",
    );
  });

  it("falls back to a default name", () => {
    expect(jsonFileName(".pdf")).toBe("dokument.insight.json");
    expect(jsonFileName("...")).toBe("dokument.insight.json");
  });
});

describe("serializeAnalysis", () => {
  it("produces JSON that parses back to the same, schema-valid object", () => {
    const parsed: unknown = JSON.parse(serializeAnalysis(analysis));
    expect(AnalysisSchema.parse(parsed)).toEqual(analysis);
  });

  it("is pretty-printed", () => {
    expect(serializeAnalysis(analysis)).toContain('\n  "document": {');
  });
});
