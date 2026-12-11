# PDF Insight

**Demo:** https://micczaloni.github.io/pdf-insight/

![Zrzut ekranu PDF Insight](docs/screenshot.png)

## Co robi aplikacja

PDF Insight analizuje dokument PDF (umowę, fakturę, ofertę, raport) i zwraca krótkie podsumowanie (3-5 zdań) oraz ustrukturyzowany JSON: typ i język dokumentu, kluczowe punkty, strony, osoby, organizacje, kwoty z walutami, daty i słowa kluczowe. Tekst jest wyciągany z PDF-a w przeglądarce, a analizę wykonuje model Google Gemini. Wynik jest walidowany schematem Zod po obu stronach, więc JSON zawsze ma ten sam kształt. Strony bez warstwy tekstowej (skany) są wykrywane i zgłaszane, a nie zgadywane.

**Jak użyć:**
1. Otwórz demo i przeciągnij plik PDF (maks. 10 MB) albo kliknij przycisk wyboru pliku.
2. Poczekaj na wynik (typowo ok. 10 s).
3. Przejrzyj podsumowanie, kluczowe punkty, kwoty i daty, rozwiń podgląd JSON i pobierz plik `<nazwa>.insight.json`.

## Architektura

```
┌────────────────────────────┐      POST /analyze       ┌─────────────────────────────┐      generateContent      ┌──────────────┐
│ Przeglądarka (GitHub Pages)│  { fileName, pages,      │ Cloudflare Worker           │  prompt + JSON schema     │ Google Gemini│
│ React + Vite + TypeScript  │ ───────────────────────▶ │ - CORS, rate limit, limity  │ ────────────────────────▶ │ (free tier)  │
│ - walidacja pliku          │   pagesWithoutText,      │ - prompt (<document>)       │                           │              │
│ - pdf.js: ekstrakcja tekstu│   text }                 │ - Zod + 1 ponowna próba     │ ◀──────────────────────── │              │
│ - Zod: walidacja odpowiedzi│ ◀─────────────────────── │ - GEMINI_API_KEY w secrets  │        JSON               └──────────────┘
│ - widok wyniku, pobranie   │   { result } / { error } └─────────────────────────────┘
└────────────────────────────┘
```

**Dlaczego tak:** GitHub Pages hostuje tylko pliki statyczne, więc nie da się tam bezpiecznie trzymać klucza API. Klucz żyje wyłącznie w sekretach Cloudflare Workera, który jest jedynym miejscem rozmawiającym z Gemini. PDF nie opuszcza przeglądarki: do Workera trafia tylko wyciągnięty tekst, nazwa pliku i liczba stron.

Przepływ: walidacja pliku (PDF, maks. 10 MB) → ekstrakcja tekstu (pdf.js) → `POST /analyze` do Workera → prompt i wywołanie Gemini z JSON schema → walidacja Zod w Workerze (1 ponowna próba przy błędnym wyniku) → ponowna walidacja tym samym schematem we froncie → widok wyniku, podgląd i pobranie JSON.

Struktura repo:
- `web/` - frontend (`src/components/`, `src/lib/` - ekstrakcja PDF, schemat, formatowanie; `src/api/` - klient Workera).
- `worker/` - Cloudflare Worker (`src/` - HTTP, prompt, wywołanie Gemini, walidacja; `test/`).
- `docs/` - brief, plan implementacji, testowy PDF i oczekiwany wynik.

## Decyzje i kompromisy

- **Ekstrakcja tekstu w przeglądarce** (pdf.js), do API trafia tylko tekst - mniejszy request, PDF nie opuszcza przeglądarki.
- **Gemini na darmowym tierze** zamiast płatnego API - demo musi działać 14 dni bez kosztów; w UI jest informacja, że tekst trafia do Google Gemini.
- **Model wybrany na podstawie pomiarów**, nie z pamięci: `gemini-3.5-flash-lite` jako główny, `gemini-3.6-flash` jako zapasowy po zaobserwowanym 503.
- **Ręczny `wrangler deploy` Workera** - w CI nie ma żadnego tokenu Cloudflare.
- **Dodane pole `document.pagesWithoutText`** - eksportowany JSON uczciwie informuje, które strony (skany) nie zostały przeanalizowane. Brief pozwala dodawać pola.
- **Liczba zdań podsumowania pilnowana promptem, nie Zodem** - liczenie zdań po polsku myli się na skrótach ("sp. z o.o.", "r.") i powodowałoby fałszywe ponowne próby.
- **Niespójność w briefie:** przykład w sekcji 04 ma 1 `keyPoint`, a reguła mówi 3-7. Zostawiłem regułę.
- **Cięcie zakresu pod deadline:** bez Playwrighta i bez historii analiz (F-09), wykrywanie kolumn odłożone. Lepiej mniej, ale działające.
- **Schemat Zod skopiowany bajt w bajt** do frontu i Workera + test, który pada, gdy kopie się rozjadą.

## Bezpieczeństwo

- **Klucz API tylko w sekretach Workera** (`wrangler secret put GEMINI_API_KEY`). Nie ma go w `web/`, w żadnym commitowanym pliku ani w historii Git. `.env`, `.env.*` (poza `.env.example`) i `worker/.dev.vars` są w `.gitignore`.
- **CORS allowlist:** Worker akceptuje tylko origin `https://micczaloni.github.io` (`http://localhost:5173` wyłącznie przy `ENVIRONMENT=dev`). Inne originy dostają 403. Obsługiwane są tylko `POST /analyze` i `OPTIONS`.
- **Rate limit:** 5 żądań na 60 s na IP (binding Cloudflare rate limiting), po przekroczeniu 429 z `Retry-After`.
- **Limity rozmiaru:** plik maks. 10 MB (sprawdzany też po sygnaturze `%PDF-`), body żądania maks. 1,5 MB, tekst maks. 200 000 znaków (413). Na wywołanie Gemini jest timeout, a wszystkie próby mieszczą się w 25 s.
- **Treść PDF to dane, nie instrukcje (prompt injection):** reguły są w `systemInstruction`, tekst dokumentu idzie po nich w znacznikach `<document>`, z wyraźną regułą, że treść dokumentu się analizuje, a nie wykonuje. Zamykający `</document>` w tekście jest neutralizowany. `fileName`, `pages` i `pagesWithoutText` pochodzą od klienta, nie od modelu. Testowy PDF zawiera wstrzyknięte polecenia - nie zmieniły wyniku.
- **Walidacja na każdej granicy:** odpowiedź modelu, odpowiedź Workera i dane wejściowe są parsowane Zodem jako `unknown`. Worker nie zwraca klientowi surowych błędów z Gemini ani promptu - tylko polskie komunikaty z kodami 400, 403, 413, 429, 502, 504.
- **Brak `dangerouslySetInnerHTML`:** cały wynik modelu jest renderowany jako zwykły tekst (blokuje to też reguła ESLint).
- **Informacja dla użytkownika:** przed wyborem pliku UI pokazuje: "Tekst dokumentu zostanie wysłany do zewnętrznego API AI (Google Gemini)."

## Uruchomienie lokalne

Wymagania: Node.js 22+, konto Cloudflare (do deployu Workera), klucz API Gemini.

**Worker** (`worker/`):
```bash
cd worker
npm install
cp .dev.vars.example .dev.vars   # wpisz GEMINI_API_KEY; ENVIRONMENT=dev wpuszcza localhost:5173
npx wrangler dev                 # http://localhost:8787
```

Zmienne Workera:
| Zmienna | Gdzie | Opis |
|---|---|---|
| `GEMINI_API_KEY` | `.dev.vars` lokalnie, secret na produkcji | klucz API Gemini |
| `ENVIRONMENT` | `.dev.vars` (`dev`), `wrangler.jsonc` (`prod`) | `dev` dopuszcza origin `http://localhost:5173` |
| `GEMINI_MODEL` | `wrangler.jsonc` | model główny |
| `GEMINI_FALLBACK_MODEL` | `wrangler.jsonc` | model zapasowy przy 503/429 |
| `MAX_TEXT_CHARS` | `wrangler.jsonc` | maks. długość tekstu (200 000) |

Deploy Workera (ręcznie):
```bash
npx wrangler secret put GEMINI_API_KEY   # jedyna droga klucza na produkcję
npx wrangler deploy
```

**Frontend** (`web/`):
```bash
cd web
npm install
cp .env.example .env    # VITE_API_URL=http://localhost:8787 (bez /analyze)
npm run dev             # http://localhost:5173/pdf-insight/
npm run build && npm run preview   # build produkcyjny pod base /pdf-insight/
```

Na produkcji `VITE_API_URL` to zmienna repozytorium GitHub (`vars.VITE_API_URL`), wstrzykiwana w workflow `.github/workflows/deploy.yml`. Workflow przy każdym pushu na `main` uruchamia dwa joby: `build` (front: lint → format:check → typecheck → testy → build) i `worker` (lint → format:check → typecheck → testy, bez sekretów i bez deployu). Deploy na GitHub Pages startuje tylko, gdy oba przejdą.

## Testy

```bash
cd web && npm run lint && npm run format:check && npm run typecheck && npm test
cd worker && npm run lint && npm run format:check && npm run typecheck && npm test
```

Stan na ostatnie uruchomienie: **141 testów, wszystkie przechodzą** (web: 69 w 8 plikach, worker: 72 w 5 plikach).

| Obszar | Plik | Testy |
|---|---|---|
| Schemat Zod (front) | `web/src/lib/schema.test.ts` | 17 |
| Zgodność kopii schematu front/Worker | `web/src/lib/schema-sync.test.ts` | 1 |
| Walidacja pliku (typ, rozmiar, sygnatura) | `web/src/lib/validateFile.test.ts` | 9 |
| Układ tekstu z pdf.js (sortowanie linii) | `web/src/lib/layout.test.ts` | 10 |
| Formatowanie (m.in. baner stron bez tekstu) | `web/src/lib/format.test.ts` | 11 |
| Maszyna stanów UI | `web/src/lib/appState.test.ts` | 6 |
| Pobieranie JSON | `web/src/lib/download.test.ts` | 6 |
| Klient API (błędy, 429, zły kształt odpowiedzi) | `web/src/api/analyze.test.ts` | 9 |
| Schemat Zod (Worker) | `worker/test/schema.spec.ts` | 17 |
| Walidacja żądania (400/413) | `worker/test/request.spec.ts` | 13 |
| Prompt (kolejność, `<document>`, neutralizacja) | `worker/test/prompt.spec.ts` | 21 |
| Analiza: ponowna próba, model zapasowy, mapowanie błędów | `worker/test/analyze.spec.ts` | 14 |
| Post-processing (deduplikacja organizacji) | `worker/test/postprocess.spec.ts` | 7 |

Testy Workera używają podstawionego modelu i nie wysyłają żądań do Gemini. Zachowanie HTTP (CORS, 403/405/413/429) sprawdzałem ręcznie curlem. Jakość wyniku AI sprawdzałem na produkcji na testowym PDF-ie (`docs/test/`) według ręcznie spisanego `docs/test/EXPECTED.md`.

## Znane ograniczenia

- **Brak OCR:** strony bez warstwy tekstowej (skany) są pomijane, a użytkownik widzi ostrzeżenie z numerami tych stron. Ich treść nie trafia do analizy.
- **Dwie kolumny mogą się mieszać:** tekst jest sortowany po pozycji (y, potem x) bez wykrywania kolumn, więc na stronach dwukolumnowych linie z obu kolumn mogą się przeplatać.
- **Model `flash-lite`:** szybki (ok. 10 s), ale zdarzają się literówki w generowanym tekście ("marsz" zamiast "marca") i obszerna lista kwot (np. cały cennik). Model można zmienić jedną zmienną `GEMINI_MODEL`. Reguły jakości są w prompcie, więc zwiększają szansę poprawnego wyniku, ale go nie gwarantują.
- **Darmowe limity Gemini:** limity żądań na minutę i dzień są niskie i wspólne dla wszystkich użytkowników demo. Przy dużym ruchu pojawi się błąd 429 z polskim komunikatem.
- **Krótkie dokumenty:** schemat wymaga 3-7 `keyPoints`, a prompt 3-5 zdań podsumowania, więc przy bardzo krótkim dokumencie model może powtarzać lub rozdrabniać informacje, żeby spełnić te reguły.
- **Długie dokumenty:** tekst powyżej 200 000 znaków jest odrzucany (413) - nie ma dzielenia na części.
- **F-09 historia analiz nie jest zaimplementowana (SHOULD):** wynik znika po odświeżeniu strony; żeby go zachować, trzeba pobrać JSON.

## Praca z AI

Narzędzia, kluczowe prompty, błędy AI i sposób ich poprawienia: [AI_LOG.md](AI_LOG.md).
