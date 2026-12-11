export const MAX_FILE_BYTES = 10 * 1024 * 1024;

const PDF_MAGIC = "%PDF-";
// The PDF header may be preceded by junk bytes; readers (pdf.js included) look in the first 1024.
const MAGIC_SEARCH_BYTES = 1024;

export type FileValidation = { ok: true } | { ok: false; error: string };

function hasPdfMagic(bytes: Uint8Array): boolean {
  const head = String.fromCharCode(...bytes);
  return head.includes(PDF_MAGIC);
}

/** Checks that the file is a PDF of at most 10 MB. Error messages are in Polish. */
export async function validateFile(file: File): Promise<FileValidation> {
  const looksLikePdf =
    file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";
  if (!looksLikePdf) {
    return { ok: false, error: "Nieobsługiwany typ pliku. Wybierz plik PDF." };
  }
  if (file.size === 0) {
    return { ok: false, error: "Plik jest pusty." };
  }
  if (file.size > MAX_FILE_BYTES) {
    return {
      ok: false,
      error: "Plik jest za duży. Maksymalny rozmiar to 10 MB.",
    };
  }

  const head = new Uint8Array(
    await file.slice(0, MAGIC_SEARCH_BYTES).arrayBuffer(),
  );
  if (!hasPdfMagic(head)) {
    return { ok: false, error: "Plik nie jest prawidłowym dokumentem PDF." };
  }
  return { ok: true };
}
