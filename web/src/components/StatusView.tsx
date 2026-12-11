type Props = {
  stage: "extracting" | "analyzing";
  fileName: string;
};

const STAGES = {
  extracting: { step: 1, label: "Odczytywanie tekstu z pliku PDF…" },
  analyzing: { step: 2, label: "Analiza dokumentu przez AI…" },
} as const;

export function StatusView({ stage, fileName }: Props) {
  const { step, label } = STAGES[stage];
  return (
    <section className="status" aria-busy="true">
      <div className="spinner" aria-hidden="true" />
      <p className="status__file">{fileName}</p>
      {/* The live region stays mounted between stages, so the change is announced. */}
      <p role="status" aria-live="polite" className="status__label">
        Krok {step} z 2: {label}
      </p>
    </section>
  );
}
