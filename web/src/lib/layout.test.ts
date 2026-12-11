import { describe, expect, it } from "vitest";
import { itemsToText, joinPages, type PositionedText } from "./layout.ts";

function item(
  str: string,
  x: number,
  y: number,
  width = str.length * 5,
  height = 10,
): PositionedText {
  return { str, x, y, width, height };
}

describe("itemsToText", () => {
  it("orders lines top to bottom regardless of input order", () => {
    const items = [
      item("trzecia", 50, 600),
      item("pierwsza", 50, 700),
      item("druga", 50, 650),
    ];
    expect(itemsToText(items)).toBe("pierwsza\ndruga\ntrzecia");
  });

  it("orders items within a line left to right", () => {
    const items = [item("świat", 100, 700), item("Witaj", 50, 700)];
    expect(itemsToText(items)).toBe("Witaj świat");
  });

  it("keeps items with slightly different y on one line", () => {
    const items = [item("Kwota:", 50, 700), item("184 500,00 zł", 90, 701.5)];
    expect(itemsToText(items)).toBe("Kwota: 184 500,00 zł");
  });

  it("does not insert a space between touching items", () => {
    const items = [item("Umo", 50, 700, 15), item("wa", 65, 700, 10)];
    expect(itemsToText(items)).toBe("Umowa");
  });

  it("does not double spaces that pdf.js already emits", () => {
    const items = [item("Strona ", 50, 700, 35), item(" 1", 100, 700, 10)];
    expect(itemsToText(items)).toBe("Strona 1");
  });

  it("drops empty items and returns an empty string for no items", () => {
    expect(itemsToText([item("", 50, 700)])).toBe("");
    expect(itemsToText([])).toBe("");
  });

  it("reads two columns row by row (known limitation: no gutter detection)", () => {
    const items = [
      item("L1", 50, 700),
      item("L2", 50, 680),
      item("R1", 300, 700),
      item("R2", 300, 680),
    ];
    expect(itemsToText(items)).toBe("L1 R1\nL2 R2");
  });
});

describe("joinPages", () => {
  const long = "To jest strona z wystarczającą ilością tekstu.";

  it("joins pages with Polish separators", () => {
    expect(joinPages([long, long])).toEqual({
      pages: 2,
      text: `--- Strona 1 ---\n${long}\n--- Strona 2 ---\n${long}`,
      pagesWithoutText: [],
    });
  });

  it("lists pages under 20 trimmed characters as pages without text (1-based) and omits their text", () => {
    const result = joinPages([long, "   11   ", "", long]);
    expect(result.pages).toBe(4);
    expect(result.pagesWithoutText).toEqual([2, 3]);
    expect(result.text).toBe(
      `--- Strona 1 ---\n${long}\n--- Strona 2 ---\n--- Strona 3 ---\n--- Strona 4 ---\n${long}`,
    );
  });

  it("counts exactly 20 characters as text", () => {
    expect(joinPages(["a".repeat(20)]).pagesWithoutText).toEqual([]);
    expect(joinPages(["a".repeat(19)]).pagesWithoutText).toEqual([1]);
  });
});
