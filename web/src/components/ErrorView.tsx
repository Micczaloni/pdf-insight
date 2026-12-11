import { useEffect, useRef } from "react";

type Props = {
  message: string;
  /** Absent when there is no extracted text to re-send. */
  onRetry?: () => void;
  onReset: () => void;
};

export function ErrorView({ message, onRetry, onReset }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Move focus here so keyboard and screen reader users land on the error.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="error" role="alert">
      <h2 ref={headingRef} tabIndex={-1}>
        Coś poszło nie tak
      </h2>
      <p>{message}</p>
      <div className="actions">
        {onRetry && (
          <button
            type="button"
            className="button button--primary"
            onClick={onRetry}
          >
            Spróbuj ponownie
          </button>
        )}
        <button type="button" className="button" onClick={onReset}>
          Wybierz inny plik
        </button>
      </div>
    </section>
  );
}
