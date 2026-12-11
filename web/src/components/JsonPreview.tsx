type Props = {
  /** The exact text that the download saves. */
  json: string;
};

export function JsonPreview({ json }: Props) {
  return (
    <details className="json-preview">
      <summary>Podgląd JSON</summary>
      <pre tabIndex={0} aria-label="Wynik analizy w formacie JSON">
        <code>{json}</code>
      </pre>
    </details>
  );
}
