// Display helpers for the results view. Output is plain text, rendered by React as text nodes.
import type { DocumentType } from "./schema.ts";

const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  faktura: "Faktura",
  umowa: "Umowa",
  oferta: "Oferta",
  raport: "Raport",
  inne: "Inne",
};

export function documentTypeLabel(type: DocumentType): string {
  return DOCUMENT_TYPE_LABELS[type];
}

/** "pl" -> "polski (pl)". Falls back to the code alone. */
export function languageLabel(code: string): string {
  try {
    const name = new Intl.DisplayNames(["pl"], { type: "language" }).of(code);
    return name && name !== code ? `${name} (${code})` : code;
  } catch {
    return code;
  }
}

/**
 * Banner text built from the page numbers, never hardcoded.
 * Returns null when every page had a text layer.
 */
export function pagesWithoutTextNotice(
  pages: readonly number[],
): string | null {
  const unique = [...new Set(pages)].sort((a, b) => a - b);
  if (unique.length === 0) return null;
  const list = unique.join(", ");
  return unique.length === 1
    ? `Strona bez warstwy tekstowej: ${list} – jej treść nie została uwzględniona w analizie.`
    : `Strony bez warstwy tekstowej: ${list} – ich treść nie została uwzględniona w analizie.`;
}

/** 184500 PLN -> "184 500,00 zł". Never converts; a code Intl rejects is shown as-is. */
export function formatAmount(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("pl-PL", {
      style: "currency",
      currency,
    }).format(value);
  } catch {
    const number = new Intl.NumberFormat("pl-PL", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
    return `${number} ${currency}`;
  }
}

/** "2026-03-12" -> "12 marca 2026". The date is read in UTC so it never shifts by a day. */
export function formatDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(date);
}
