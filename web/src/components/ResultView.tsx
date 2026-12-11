import { useEffect, useMemo, useRef } from "react";
import { downloadAnalysis, serializeAnalysis } from "../lib/download.ts";
import {
  documentTypeLabel,
  formatAmount,
  formatDate,
  languageLabel,
  pagesWithoutTextNotice,
} from "../lib/format.ts";
import type { Analysis } from "../lib/schema.ts";
import { JsonPreview } from "./JsonPreview.tsx";

type Props = {
  result: Analysis;
  onReset: () => void;
};

const EMPTY = "Brak danych w dokumencie.";

function TextList({ items }: { items: readonly string[] }) {
  if (items.length === 0) return <p className="empty">{EMPTY}</p>;
  return (
    <ul>
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

export function ResultView({ result, onReset }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { document: doc } = result;
  const json = useMemo(() => serializeAnalysis(result), [result]);
  const notice = pagesWithoutTextNotice(doc.pagesWithoutText);

  // Move focus to the result so keyboard and screen reader users land on it.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="result" aria-labelledby="result-heading">
      <h2 id="result-heading" ref={headingRef} tabIndex={-1}>
        {doc.title ?? doc.fileName}
      </h2>

      {notice && (
        <p className="warning" role="note">
          {notice}
        </p>
      )}

      <dl className="meta">
        <div>
          <dt>Plik</dt>
          <dd>{doc.fileName}</dd>
        </div>
        <div>
          <dt>Typ</dt>
          <dd>{documentTypeLabel(doc.type)}</dd>
        </div>
        <div>
          <dt>Strony</dt>
          <dd>{doc.pages}</dd>
        </div>
        <div>
          <dt>Język</dt>
          <dd>{languageLabel(doc.language)}</dd>
        </div>
        <div>
          <dt>Data dokumentu</dt>
          <dd>
            {doc.date ? (
              <time dateTime={doc.date}>{formatDate(doc.date)}</time>
            ) : (
              "Brak"
            )}
          </dd>
        </div>
      </dl>

      <h3>Podsumowanie</h3>
      <p>{result.summary}</p>

      <h3>Kluczowe punkty</h3>
      <TextList items={result.keyPoints} />

      <h3>Podmioty</h3>
      <h4>Organizacje</h4>
      <TextList items={result.entities.organizations} />
      <h4>Osoby</h4>
      <TextList items={result.entities.people} />

      <h3>Kwoty</h3>
      {result.amounts.length === 0 ? (
        <p className="empty">{EMPTY}</p>
      ) : (
        <div className="table-wrap" tabIndex={0} aria-label="Tabela kwot">
          <table>
            <thead>
              <tr>
                <th scope="col">Kwota</th>
                <th scope="col">Waluta</th>
                <th scope="col">Kontekst</th>
              </tr>
            </thead>
            <tbody>
              {result.amounts.map((amount, index) => (
                <tr key={index}>
                  <td className="num">
                    {formatAmount(amount.value, amount.currency)}
                  </td>
                  <td>{amount.currency}</td>
                  <td>{amount.context}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h3>Daty</h3>
      {result.dates.length === 0 ? (
        <p className="empty">{EMPTY}</p>
      ) : (
        <ul>
          {result.dates.map((entry, index) => (
            <li key={index}>
              <time dateTime={entry.date}>{formatDate(entry.date)}</time>
              {entry.context && ` – ${entry.context}`}
            </li>
          ))}
        </ul>
      )}

      <h3>Słowa kluczowe</h3>
      {result.keywords.length === 0 ? (
        <p className="empty">{EMPTY}</p>
      ) : (
        <ul className="tags">
          {result.keywords.map((keyword, index) => (
            <li key={index}>{keyword}</li>
          ))}
        </ul>
      )}

      <JsonPreview json={json} />

      <div className="actions">
        <button
          type="button"
          className="button button--primary"
          onClick={() => downloadAnalysis(result)}
        >
          Pobierz JSON
        </button>
        <button type="button" className="button" onClick={onReset}>
          Analizuj inny plik
        </button>
      </div>
    </section>
  );
}
