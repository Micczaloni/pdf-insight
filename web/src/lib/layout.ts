// Turns positioned text items from pdf.js into reading-order text.
// Algorithm: sort by y descending (PDF origin is bottom-left), then by x, grouping items into lines
// with a y tolerance. Two-column pages are not split into columns (known limitation).

export interface PositionedText {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A page with fewer non-blank characters than this counts as a page without a text layer. */
export const MIN_PAGE_CHARS = 20;

const MIN_LINE_TOLERANCE = 2;

function lineTolerance(item: PositionedText): number {
  return Math.max(MIN_LINE_TOLERANCE, item.height * 0.5);
}

function groupIntoLines(items: PositionedText[]): PositionedText[][] {
  const sorted = items
    .filter((item) => item.str.length > 0)
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const lines: PositionedText[][] = [];
  let current: PositionedText[] = [];
  let lineY = 0;

  for (const item of sorted) {
    if (current.length > 0 && Math.abs(lineY - item.y) <= lineTolerance(item)) {
      current.push(item);
    } else {
      if (current.length > 0) lines.push(current);
      current = [item];
      lineY = item.y;
    }
  }
  if (current.length > 0) lines.push(current);

  return lines.map((line) => line.sort((a, b) => a.x - b.x));
}

function joinLine(line: PositionedText[]): string {
  let text = "";
  let prevEnd: number | null = null;

  for (const item of line) {
    if (prevEnd !== null) {
      const gap = item.x - prevEnd;
      const needsSpace = gap > Math.max(1, item.height * 0.15);
      if (needsSpace && !/\s$/.test(text) && !/^\s/.test(item.str)) text += " ";
    }
    text += item.str;
    prevEnd = item.x + item.width;
  }

  return text.replace(/\s+/g, " ").trim();
}

/** Builds the text of one page from its positioned items. */
export function itemsToText(items: PositionedText[]): string {
  return groupIntoLines(items)
    .map(joinLine)
    .filter((line) => line.length > 0)
    .join("\n");
}

export interface ExtractedPdf {
  pages: number;
  text: string;
  pagesWithoutText: number[];
}

/**
 * Joins per-page texts with `--- Strona N ---` separators. Pages with fewer than MIN_PAGE_CHARS
 * characters after trimming are listed in pagesWithoutText (1-based) and contribute no text.
 */
export function joinPages(pageTexts: string[]): ExtractedPdf {
  const pagesWithoutText: number[] = [];
  const parts: string[] = [];

  pageTexts.forEach((raw, index) => {
    const pageNumber = index + 1;
    const text = raw.trim();
    parts.push(`--- Strona ${pageNumber} ---`);
    if (text.length < MIN_PAGE_CHARS) {
      pagesWithoutText.push(pageNumber);
    } else {
      parts.push(text);
    }
  });

  return { pages: pageTexts.length, text: parts.join("\n"), pagesWithoutText };
}
