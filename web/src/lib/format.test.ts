import { describe, expect, it } from "vitest";
import {
  documentTypeLabel,
  formatAmount,
  formatDate,
  languageLabel,
  pagesWithoutTextNotice,
} from "./format.ts";

// pl-PL uses non-breaking spaces; compare with plain spaces.
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

describe("pagesWithoutTextNotice", () => {
  it("returns null when every page has text", () => {
    expect(pagesWithoutTextNotice([])).toBeNull();
  });

  it("uses the singular for one page", () => {
    expect(pagesWithoutTextNotice([11])).toBe(
      "Strona bez warstwy tekstowej: 11 – jej treść nie została uwzględniona w analizie.",
    );
  });

  it("uses the plural and sorts the pages", () => {
    expect(pagesWithoutTextNotice([11, 3])).toBe(
      "Strony bez warstwy tekstowej: 3, 11 – ich treść nie została uwzględniona w analizie.",
    );
  });

  it("ignores duplicates", () => {
    expect(pagesWithoutTextNotice([4, 4])).toMatch(/^Strona bez .*: 4 –/);
  });
});

describe("formatAmount", () => {
  it("formats PLN in Polish style", () => {
    expect(plain(formatAmount(184500, "PLN"))).toBe("184 500,00 zł");
  });

  it("keeps foreign currencies unconverted", () => {
    expect(plain(formatAmount(12000, "EUR"))).toBe("12 000,00 €");
    expect(plain(formatAmount(3500.5, "USD"))).toContain("3500,50");
  });

  it("falls back to the raw code when Intl rejects it", () => {
    expect(plain(formatAmount(10, "zł"))).toBe("10,00 zł");
  });
});

describe("formatDate", () => {
  it("formats an ISO date in Polish without shifting the day", () => {
    expect(formatDate("2026-03-12")).toBe("12 marca 2026");
  });

  it("returns the input when it is not a date", () => {
    expect(formatDate("brak")).toBe("brak");
  });
});

describe("labels", () => {
  it("maps document types to Polish labels", () => {
    expect(documentTypeLabel("umowa")).toBe("Umowa");
  });

  it("names the language and keeps the code", () => {
    expect(languageLabel("pl")).toBe("polski (pl)");
  });
});
