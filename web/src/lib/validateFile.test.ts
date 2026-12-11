import { describe, expect, it } from "vitest";
import { MAX_FILE_BYTES, validateFile } from "./validateFile.ts";

const PDF_HEAD = "%PDF-1.7\n";

function makeFile(content: BlobPart[], name: string, type = ""): File {
  return new File(content, name, { type });
}

describe("validateFile", () => {
  it("accepts a .pdf file with the PDF header", async () => {
    expect(await validateFile(makeFile([PDF_HEAD], "umowa.pdf"))).toEqual({
      ok: true,
    });
  });

  it("accepts an upper-case extension", async () => {
    expect(await validateFile(makeFile([PDF_HEAD], "UMOWA.PDF"))).toEqual({
      ok: true,
    });
  });

  it("accepts application/pdf without a .pdf extension", async () => {
    expect(
      await validateFile(makeFile([PDF_HEAD], "plik", "application/pdf")),
    ).toEqual({
      ok: true,
    });
  });

  it("accepts a header preceded by junk bytes", async () => {
    expect(await validateFile(makeFile(["\r\n  ", PDF_HEAD], "a.pdf"))).toEqual(
      { ok: true },
    );
  });

  it("rejects a .txt file", async () => {
    const result = await validateFile(
      makeFile(["hello"], "notes.txt", "text/plain"),
    );
    expect(result).toEqual({
      ok: false,
      error: "Nieobsługiwany typ pliku. Wybierz plik PDF.",
    });
  });

  it("rejects a renamed file without the PDF header", async () => {
    const result = await validateFile(
      makeFile(["GIF89a..."], "fake.pdf", "application/pdf"),
    );
    expect(result).toEqual({
      ok: false,
      error: "Plik nie jest prawidłowym dokumentem PDF.",
    });
  });

  it("rejects an empty file", async () => {
    expect(await validateFile(makeFile([], "empty.pdf"))).toEqual({
      ok: false,
      error: "Plik jest pusty.",
    });
  });

  it("accepts exactly 10 MB", async () => {
    const body = new Uint8Array(MAX_FILE_BYTES - PDF_HEAD.length);
    expect(await validateFile(makeFile([PDF_HEAD, body], "max.pdf"))).toEqual({
      ok: true,
    });
  });

  it("rejects a file over 10 MB", async () => {
    const body = new Uint8Array(MAX_FILE_BYTES - PDF_HEAD.length + 1);
    expect(await validateFile(makeFile([PDF_HEAD, body], "big.pdf"))).toEqual({
      ok: false,
      error: "Plik jest za duży. Maksymalny rozmiar to 10 MB.",
    });
  });
});
