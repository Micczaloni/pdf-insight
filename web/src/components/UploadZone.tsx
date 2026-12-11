import { useEffect, useId, useRef, useState, type DragEvent } from "react";

type Props = {
  onFile: (file: File) => void;
};

export function UploadZone({ onFile }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const noticeId = useId();

  // A file dropped outside the drop zone would make the browser open it and
  // lose the app state. Cancel the default for the whole window.
  useEffect(() => {
    const preventDefault = (event: globalThis.DragEvent) =>
      event.preventDefault();
    window.addEventListener("dragover", preventDefault);
    window.addEventListener("drop", preventDefault);
    return () => {
      window.removeEventListener("dragover", preventDefault);
      window.removeEventListener("drop", preventDefault);
    };
  }, []);

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files.item(0);
    if (file) onFile(file);
  }

  return (
    <section className="upload" aria-labelledby="upload-heading">
      <h2 id="upload-heading">Wybierz dokument PDF</h2>
      <p id={noticeId} className="notice">
        Tekst dokumentu zostanie wysłany do zewnętrznego API AI (Google Gemini).
        Sam plik PDF nie opuszcza przeglądarki.
      </p>
      <div
        className={dragging ? "dropzone dropzone--active" : "dropzone"}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <p>Przeciągnij plik tutaj albo</p>
        <button
          type="button"
          className="button button--primary"
          aria-describedby={noticeId}
          onClick={() => inputRef.current?.click()}
        >
          Wybierz plik PDF
        </button>
        <p className="hint">Tylko PDF, maksymalnie 10 MB.</p>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={(event) => {
            const file = event.target.files?.item(0);
            // Clear the value so picking the same file again still fires onChange.
            event.target.value = "";
            if (file) onFile(file);
          }}
        />
      </div>
    </section>
  );
}
