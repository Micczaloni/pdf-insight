import { useReducer } from "react";
import {
  AnalyzeError,
  analyzeDocument,
  type AnalyzeRequest,
} from "./api/analyze.ts";
import { ErrorView } from "./components/ErrorView.tsx";
import { StatusView } from "./components/StatusView.tsx";
import { UploadZone } from "./components/UploadZone.tsx";
import { appReducer, initialState } from "./lib/appState.ts";
import { extractPdfText, PdfExtractionError } from "./lib/pdf.ts";
import { validateFile } from "./lib/validateFile.ts";
import "./App.css";

// Matches MAX_FILE_NAME_LENGTH in worker/src/request.ts.
const MAX_FILE_NAME_LENGTH = 255;

const NO_TEXT_MESSAGE =
  "Dokument nie zawiera warstwy tekstowej (np. jest skanem), więc nie można go przeanalizować.";

function App() {
  const [state, dispatch] = useReducer(appReducer, initialState);

  async function runAnalysis(request: AnalyzeRequest) {
    dispatch({ type: "analysisStarted", request });
    try {
      const result = await analyzeDocument(request);
      dispatch({ type: "analysisSucceeded", result });
    } catch (err) {
      const message =
        err instanceof AnalyzeError
          ? err.message
          : "Nie udało się przeanalizować dokumentu.";
      dispatch({ type: "failed", message });
    }
  }

  async function handleFile(file: File) {
    dispatch({ type: "fileSelected", fileName: file.name });

    const validation = await validateFile(file);
    if (!validation.ok) {
      dispatch({ type: "failed", message: validation.error });
      return;
    }

    let extracted;
    try {
      extracted = await extractPdfText(await file.arrayBuffer());
    } catch (err) {
      const message =
        err instanceof PdfExtractionError
          ? err.message
          : "Nie udało się odczytać tekstu z pliku PDF.";
      dispatch({ type: "failed", message });
      return;
    }

    if (extracted.pagesWithoutText.length === extracted.pages) {
      dispatch({ type: "failed", message: NO_TEXT_MESSAGE });
      return;
    }

    await runAnalysis({
      fileName: file.name.slice(0, MAX_FILE_NAME_LENGTH),
      pages: extracted.pages,
      pagesWithoutText: extracted.pagesWithoutText,
      text: extracted.text,
    });
  }

  const reset = () => dispatch({ type: "reset" });

  return (
    <div className="app">
      <header className="app__header">
        <h1>PDF Insight</h1>
        <p>Streszczenie i ustrukturyzowane dane z dokumentu PDF.</p>
      </header>

      <main>
        {state.status === "idle" && (
          <UploadZone onFile={(file) => void handleFile(file)} />
        )}

        {(state.status === "extracting" || state.status === "analyzing") && (
          <StatusView
            stage={state.status}
            fileName={
              state.status === "extracting"
                ? state.fileName
                : state.request.fileName
            }
          />
        )}

        {state.status === "error" && (
          <ErrorView
            message={state.message}
            onRetry={
              state.request
                ? () => {
                    if (state.request) void runAnalysis(state.request);
                  }
                : undefined
            }
            onReset={reset}
          />
        )}

        {state.status === "success" && (
          // Placeholder until the full results view (step 4c).
          <section className="result">
            <h2>{state.result.document.title ?? state.request.fileName}</h2>
            <p>{state.result.summary}</p>
            <div className="actions">
              <button type="button" className="button" onClick={reset}>
                Analizuj inny plik
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
