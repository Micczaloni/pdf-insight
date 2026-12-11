import { describe, expect, it } from "vitest";
import { AnalysisSchema, ModelOutputSchema } from "./schema";

// Same cases as worker/test/schema.spec.ts.
// Example from the brief (section 04), with keyPoints padded to the required 3 and the added pagesWithoutText field.
function validAnalysis() {
  return {
    document: {
      fileName: "umowa.pdf",
      pages: 4,
      language: "pl",
      type: "umowa",
      title: "Umowa serwisowa" as string | null,
      date: "2026-09-01" as string | null,
      pagesWithoutText: [] as number[],
    },
    summary: "Umowa określa zasady świadczenia usług serwisowych.",
    keyPoints: [
      "Okres umowy 12 mies.",
      "Wynagrodzenie 12 500 zł",
      "Termin płatności 1 października",
    ],
    entities: {
      organizations: ["Przykład sp. z o.o."],
      people: [] as string[],
    },
    amounts: [
      { value: 12500.0 as unknown, currency: "PLN", context: "wynagrodzenie" },
    ],
    dates: [{ date: "2026-10-01", context: "termin płatności" }],
    keywords: ["serwis", "SLA"],
  };
}

type Data = ReturnType<typeof validAnalysis>;

function validModelOutput() {
  const { document, ...rest } = validAnalysis();
  const { language, type, title, date } = document;
  return { document: { language, type, title, date }, ...rest };
}

function firstAmount(d: Data) {
  const amount = d.amounts[0];
  if (!amount) throw new Error("fixture has no amount");
  return amount;
}

function firstDate(d: Data) {
  const date = d.dates[0];
  if (!date) throw new Error("fixture has no date");
  return date;
}

describe("AnalysisSchema", () => {
  it("accepts the brief example", () => {
    expect(AnalysisSchema.safeParse(validAnalysis()).success).toBe(true);
  });

  it("accepts null date, null title and empty arrays", () => {
    const data = validAnalysis();
    data.document = { ...data.document, date: null, title: null };
    data.entities = { organizations: [], people: [] };
    data.amounts = [];
    data.dates = [];
    data.keywords = [];
    expect(AnalysisSchema.safeParse(data).success).toBe(true);
  });

  it.each<[string, (d: Data) => void]>([
    ["non-ISO date", (d) => (d.document.date = "12.03.2026")],
    ["non-existent date", (d) => (firstDate(d).date = "2026-02-30")],
    [
      "currency symbol instead of ISO code",
      (d) => (firstAmount(d).currency = "zł"),
    ],
    ["lowercase currency", (d) => (firstAmount(d).currency = "pln")],
    [
      "amount as Polish-formatted string",
      (d) => (firstAmount(d).value = "184 500,00"),
    ],
    ["3-letter language code", (d) => (d.document.language = "pol")],
    ["unknown document type", (d) => (d.document.type = "list")],
    ["2 keyPoints", (d) => (d.keyPoints = ["a", "b"])],
    [
      "8 keyPoints",
      (d) => (d.keyPoints = ["1", "2", "3", "4", "5", "6", "7", "8"]),
    ],
    ["empty summary", (d) => (d.summary = "   ")],
    ["missing entities", (d) => delete (d as Partial<Data>).entities],
    [
      "page number 0 in pagesWithoutText",
      (d) => (d.document.pagesWithoutText = [0]),
    ],
  ])("rejects %s", (_name, mutate) => {
    const data = validAnalysis();
    mutate(data);
    expect(AnalysisSchema.safeParse(data).success).toBe(false);
  });

  it("strips unknown extra keys instead of failing", () => {
    const result = AnalysisSchema.safeParse({ ...validAnalysis(), extra: "x" });
    expect(result.success).toBe(true);
    expect(result.success && "extra" in result.data).toBe(false);
  });
});

describe("ModelOutputSchema", () => {
  it("accepts model output without client-provided fields", () => {
    expect(ModelOutputSchema.safeParse(validModelOutput()).success).toBe(true);
  });

  it("drops fileName/pages if the model returns them anyway", () => {
    const output = validModelOutput();
    const result = ModelOutputSchema.safeParse({
      ...output,
      document: { ...output.document, fileName: "x", pages: 999 },
    });
    expect(result.success).toBe(true);
    expect(result.success && "fileName" in result.data.document).toBe(false);
  });
});
