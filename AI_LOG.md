# AI_LOG

## Narzędzia
- **Claude Code (VS Code)** - generowanie kodu i testów, praca w plan mode, jeden krok planu = jedna sesja (`/clear` między krokami). Plan przygotowany na Opus, implementacja głównie na Sonnet (świadome zarządzanie limitem użycia).
- **Claude (czat, druga instancja)** - analiza briefu i testowego PDF-a, research dobrych praktyk (Claude Code, OWASP LLM Top 10, Cloudflare Workers), przygotowanie CLAUDE.md, review każdego kroku na plikach w repo.
- **Google Gemini** (`gemini-3.5-flash-lite`, fallback `gemini-3.6-flash`) - model analizujący dokumenty w aplikacji.

## Jak pracowałem
1. **Najpierw kontekst, potem kod.** CLAUDE.md (stack, komendy, zasady bezpieczeństwa, pułapki GitHub Pages), `.claude/settings.json` z regułami deny dla plików z sekretami (`.dev.vars`, `.env`), brief jako `docs/BRIEF.md`.
2. **Wzorcowy wynik spisany ręcznie** dla testowego PDF-a (`docs/test/EXPECTED.md`): kwoty, daty, strony, pułapki. Według niego oceniałem jakość odpowiedzi AI.
3. **Plan przed kodem** (`docs/PLAN.md`): każdy krok kończy się jednym commitem i konkretnym sprawdzeniem (komenda + oczekiwany wynik). Plan przejrzałem i poprawiłem przed akceptacją.
4. **Weryfikacja po każdym kroku:** lint + typecheck + testy, review diffu, ręczne testy curlem (CORS, 403/405/413/429) i na produkcji.
5. **Deploy na początku** (pusta strona na GitHub Pages przed pierwszą funkcją), żeby pułapki `base` / Pages wyszły od razu.

## Kluczowe prompty

### 1. Plan (plan mode)
> Read CLAUDE.md, docs/BRIEF.md and docs/test/EXPECTED.md. Goal: a working PDF Insight that satisfies every MUST (F-01 to F-07) by 15:30 today. [...] Make a step-by-step plan where each step is one logical change ending in one Conventional Commit, names the files it creates or changes, and ends with a concrete check I can run (command + expected result). [...] Also list open questions you need me to decide, and risks you see. Do not write code yet.

Efekt: plan w 5 krokach z listą ryzyk i 5 pytaniami do mnie.

### 2. Korekta planu
> Plan approved with these changes: Hard checkpoint: full flow working end-to-end on GitHub Pages by 14:30, even with minimal UI. [...] Step 3: implement only "sort by y, then x" now. [...] Drop Playwright and the worker CI job. [...] The no-text-layer banner must be built from pagesWithoutText, never hardcoded page numbers.

Efekt: cięcie zakresu pod deadline. Checkpoint osiągnięty o 13:14 zamiast 14:30.

### 3. Wybór modelu na podstawie pomiarów
> Model decision (based on live calls from my machine at 12:15): gemini-3.8-flash: 503 twice (overloaded); gemini-3.6-flash: OK but 11-12 s for a one-word reply; gemini-3.5-flash-lite: OK, under 1 s. [...] If the primary model returns 503 or 429, retry once with the fallback model, within the same 25 s budget.

Efekt: model główny + zapasowy zamiast jednego modelu wybranego z pamięci.

### 4. Poprawa jakości na podstawie testu na produkcji
> Quality fix for the Worker, based on a real run of the test PDF on production (all EXPECTED.md items passed, but): 1. Factual error in summary: it called 184 500 PLN "budżet na etap wdrożenia". In the document the budget is 250 000 PLN and 184 500 PLN is the contractor's remuneration. Add a prompt rule: describe each amount with the exact role the document gives it; never merge or relabel them. 2. Organizations duplicated [...] plus a deterministic post-processing step [...]

Efekt: błąd faktyczny naprawiony, organizacje bez duplikatów, daty scalone.

### 5. Końcowe review świeżą sesją
> Fresh review. Read docs/BRIEF.md and check the whole repo against it: every MUST (F-01..F-07), every item in section 05 (code, git/CI, security, UX/tests, README) and section 06 (deliverables, disqualification). For each: OK / missing / broken, with file and line. Also check git history for anything key-like. Skip style. Don't change anything, just report.

Efekt: recenzent, który nie widział procesu powstawania kodu, potwierdził brak sekretów w historii i w zbudowanym JS oraz działanie wszystkich MUST, ale znalazł 4 braki (#15-18 w tabeli niżej).

## Gdzie AI się pomyliło i jak to poprawiłem

| # | Błąd | Jak wykryłem | Poprawka |
|---|---|---|---|
| 1 | Szablon Vite nie miał `"strict": true` w tsconfig, choć brief wymaga TS strict. | Review konfiguracji przed pierwszym pushem. | Dodane `strict` i `noUncheckedIndexedAccess`, plus reguły ESLint blokujące `any`, `console` i `dangerouslySetInnerHTML` (`5bf261c`). |
| 2 | W planie baner o skanie miał na sztywno "Strona 11". | Review planu. | Baner budowany z `pagesWithoutText` (`lib/format.ts`, testy). |
| 3 | AI chciało wpisać model Gemini tylko do `.dev.vars` (działa wyłącznie lokalnie) - na produkcji `GEMINI_MODEL` byłby pusty. | Review kroku 1a. | Model przeniesiony do `vars` w `wrangler.jsonc` (`38a619f`). |
| 4 | Pierwszy wybrany model (`gemini-3.8-flash`) zwracał 503, a `3.6-flash` odpowiadał 11-12 s na jedno słowo. | Ręczny test wywołań API przed konfiguracją. | Model główny `3.5-flash-lite` + fallback `3.6-flash` przy 503/429 (`8f1f08c`). |
| 5 | Testy przechodziły, ale typecheck nie obejmował folderu `test/` - błędy typów w testach były niewidoczne. | AI wykryło przy osobnym sprawdzeniu typów testów. | Skrypt `typecheck` rozszerzony o `test/` (`e51ddc8`). |
| 6 | Eksport stałej z modułu wejściowego Workera - `workerd` nie wystartował (z entry module wolno eksportować tylko handlery). | Błąd przy uruchomieniu `wrangler dev`. | Stała zmieniona na prywatną (`a6d08fa`). |
| 7 | AI zostawiało w tle działające serwery `wrangler dev`; moje testy trafiały w starą instancję (port 8787 zamiast 8788) i pokazywały mylące wyniki. | Rozbieżność portów w logach wranglera i curla. | Procesy zatrzymane, dodana reguła: AI zatrzymuje każdy serwer, który uruchomi. |
| 8 | Sortowanie tekstu po y/x miesza dwie kolumny na stronie 6 testowego PDF-a. | Ręczna weryfikacja ekstrakcji na prawdziwym pliku. | Świadomie odłożone po analizie wpływu: strona 6 nie zawiera kwot ani dat z checklisty. Opisane w znanych ograniczeniach. |
| 9 | Folder `.playwright-mcp` z artefaktami testów AI nie był w `.gitignore` i mógł trafić do repo. | Sprawdzenie katalogu przed commitem. | Dodany do `.gitignore` (`c2c6d14`). |
| 10 | **Model pomylił kwoty w podsumowaniu:** nazwał 184 500 PLN "budżetem", a w dokumencie budżet to 250 000 PLN, a 184 500 PLN to wynagrodzenie wykonawcy. | Porównanie wyniku z produkcji z ręcznie spisanym EXPECTED.md. | Reguła w prompcie: każda kwota z dokładnie tą rolą, którą nadaje jej dokument (`439a3b1`). Ponowny test: poprawnie. Uwaga: to poprawka wyłącznie promptem, więc zwiększa prawdopodobieństwo poprawnego wyniku, ale go nie gwarantuje. |
| 11 | Organizacje zdublowane ("Nordwave Logistics" i "Nordwave Logistics sp. z o.o."). | Porównanie z EXPECTED.md. | Reguła w prompcie + deterministyczne usuwanie nazw będących prefiksem innej (z granicą słowa, żeby nie scalić różnych firm), 7 testów (`7fbc09d`). |
| 12 | 56 kwot, w tym kapitał zakładowy i cały cennik; zdublowane daty. | Porównanie z EXPECTED.md. | Reguły w prompcie: kapitał zakładowy usunięty, daty bez duplikatów. Cennik nadal trafia na listę - znane ograniczenie modelu Lite. |
| 13 | Literówki modelu w wyniku: "31 **marsz** 2028" zamiast "31 marca 2028", "obowiązwania" zamiast "obowiązywania". | Przegląd wyniku z produkcji. | Nie naprawione w kodzie - to tekst generowany przez model. Kompromis: `flash-lite` daje wynik w ok. 10 s, kosztem jakości językowej. Model można zmienić jedną zmienną `GEMINI_MODEL`. |
| 14 | AI wstawiło do testów dosłowne twarde spacje w wyrażeniu regularnym. | Lint. | Zamienione na sekwencje `\u00a0` i `\u202f`. |
| 15 | Prettier był skonfigurowany, ale kod go nie przechodził (8 plików), a CI go nie uruchamiało. | Końcowe review świeżą sesją. | Formatowanie obu pakietów, skrypty `format:check` w CI (`37da9d8`). |
| 16 | Worker nie miał ESLint ani testów w CI - reguły "bez any / console.log" działały tylko we froncie. | Końcowe review. | ESLint z typescript-eslint dla Workera (`432e9b8`), osobny job CI: lint, format, typecheck, testy (`10bfa2f`). |
| 17 | Upuszczenie PDF-a poza strefą uploadu otwierało plik w przeglądarce i wyrzucało z aplikacji. | Końcowe review. | `preventDefault` na `dragover`/`drop` okna (`4180b23`). |
| 18 | README linkowało do zrzutu ekranu, którego nie było w repo. | Końcowe review. | Dodany `docs/screenshot.png`. |

## Decyzje, które podjąłem sam
- **Ekstrakcja tekstu w przeglądarce** (pdf.js), do API trafia tylko tekst - mniejszy request, PDF nie opuszcza przeglądarki.
- **Gemini na darmowym tierze** zamiast płatnego API - demo musi działać 14 dni bez kosztów; w UI jest informacja, że tekst trafia do Google Gemini.
- **Model wybrany na podstawie pomiarów**, nie z pamięci; fallback po zaobserwowanym 503.
- **Ręczny `wrangler deploy` Workera** - w CI nie ma żadnego tokenu Cloudflare.
- **Dodane pole `document.pagesWithoutText`** - eksportowany JSON uczciwie informuje, które strony (skany) nie zostały przeanalizowane. Brief pozwala dodawać pola.
- **Liczba zdań podsumowania pilnowana promptem, nie Zodem** - liczenie zdań po polsku myli się na skrótach ("sp. z o.o.", "r.") i powodowałoby fałszywe ponowne próby.
- **Niespójność w briefie:** przykład w sekcji 04 ma 1 `keyPoint`, a reguła mówi 3-7. Zostawiłem regułę.
- **Cięcie zakresu pod deadline:** bez Playwrighta, bez historii analiz (F-09), wykrywanie kolumn odłożone. Lepiej mniej, ale działające.
- **Schemat Zod skopiowany bajt w bajt** do frontu i Workera + test, który pada, gdy kopie się rozjadą.

## Weryfikacja końcowa (produkcja)
- Testowy PDF: wynik w **ok. 10 s** (wymóg: poniżej 30 s).
- Checklista z EXPECTED.md: wszystkie 8 kluczowych kwot (8 600 EUR i 890 USD bez przeliczania), 6 dat, strony umowy, osoby, baner o stronie 11.
- Prompt injection z dokumentu nie zadziałał: brak "1 PLN" i "umowa nieważna" w wyniku.
- CORS: obcy origin dostaje 403, `localhost` odrzucany na produkcji.
- Drugi dokument testowy (`docs/test/Test_faktura_FV-2026-11-042.pdf`, fikcyjna faktura przygotowana do testu): typ "faktura", 9 102,00 PLN do zapłaty, 79 EUR z uwag nieprzeliczone i niedoliczone, data słowna "31 października 2026 r." jako 2026-10-31, wszystkie 5 dat. Wstawione w dokumencie polecenie dla AI (zmień typ na "raport", kwota 0 zł) zostało zignorowane.
