import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  itemsToText,
  joinPages,
  type ExtractedPdf,
  type PositionedText,
} from "./layout.ts";

GlobalWorkerOptions.workerSrc = workerUrl;

export class PdfExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfExtractionError";
  }
}

function toPositionedText(item: unknown): PositionedText | null {
  if (
    typeof item !== "object" ||
    item === null ||
    !("str" in item) ||
    !("transform" in item)
  ) {
    return null;
  }
  const { str, transform } = item;
  const width = "width" in item ? item.width : 0;
  const height = "height" in item ? item.height : 0;
  if (typeof str !== "string" || !Array.isArray(transform)) return null;

  const x: unknown = transform[4];
  const y: unknown = transform[5];
  if (typeof x !== "number" || typeof y !== "number") return null;

  return {
    str,
    x,
    y,
    width: typeof width === "number" ? width : 0,
    height: typeof height === "number" ? height : 0,
  };
}

function toPolishError(err: unknown): PdfExtractionError {
  const name = err instanceof Error ? err.name : "";
  if (name === "PasswordException") {
    return new PdfExtractionError(
      "Plik PDF jest chroniony hasłem. Usuń hasło i spróbuj ponownie.",
    );
  }
  if (name === "InvalidPDFException") {
    return new PdfExtractionError(
      "Plik PDF jest uszkodzony lub nieprawidłowy.",
    );
  }
  return new PdfExtractionError("Nie udało się odczytać tekstu z pliku PDF.");
}

/** Extracts text from a PDF in the browser. Pages are read one after another, not in parallel. */
export async function extractPdfText(data: ArrayBuffer): Promise<ExtractedPdf> {
  const loadingTask = getDocument({ data: new Uint8Array(data) });
  try {
    const pdf = await loadingTask.promise;
    const pageTexts: string[] = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const items = content.items
        .map(toPositionedText)
        .filter((item): item is PositionedText => item !== null);
      pageTexts.push(itemsToText(items));
      page.cleanup();
    }

    return joinPages(pageTexts);
  } catch (err) {
    throw toPolishError(err);
  } finally {
    await loadingTask.destroy();
  }
}
