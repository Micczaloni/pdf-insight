# PDF Insight

Demo: https://micczaloni.github.io/pdf-insight/

![PDF Insight - wynik analizy testowej umowy](docs/screenshot.png)

Wgrywasz PDF, a aplikacja pokazuje krótkie podsumowanie i dane w JSON-ie: typ dokumentu, strony umowy, osoby, kwoty, daty i słowa kluczowe. JSON można podejrzeć i pobrać. To zadanie rekrutacyjne na stanowisko Vibe Coder.

## Architektura i decyzje

Przeglądarka → Cloudflare Worker → Gemini

- Front (React, Vite, TypeScript) stoi na GitHub Pages. Tekst z PDF-a wyciągam w przeglądarce przez pdf.js, więc do serwera idzie sam tekst, a nie plik.
- GitHub Pages hostuje tylko pliki statyczne, więc klucz do Gemini trzyma Cloudflare Worker w swoich sekretach. Worker wpuszcza tylko moją domenę (CORS), limituje zapytania (5 na minutę na IP) i rozmiar danych, składa prompt i odpytuje Gemini.
- Odpowiedź modelu sprawdzam Zodem dwa razy: w Workerze, gdzie przy złej odpowiedzi jest jedna ponowna próba, i we froncie przed wyświetleniem.
- Treść PDF-a jest traktowana jako dane, nie polecenia. Reguły są w instrukcji systemowej, a dokument idzie w tagach `<document>`. Testowa umowa i moja faktura w `docs/test/` mają w środku "polecenia dla AI" i nie zmieniają wyniku.
- Model to gemini-3.5-flash-lite, a gemini-3.6-flash jest zapasowy, gdy główny zwróci 503 albo 429. Wybrałem po testach na API: 3.8-flash był przeciążony, a 3.6-flash za wolny jako główny.
- Do schematu dodałem pole `document.pagesWithoutText`, czyli listę stron bez tekstu (skanów), których nie analizowano.
- Schemat Zod jest w dwóch kopiach (web i worker), a test pilnuje, żeby były identyczne. Wspólny pakiet byłby czystszy, ale to więcej konfiguracji, niż było warto przy 24 godzinach.
- Workera wdrażam ręcznie (`npx wrangler deploy`), żeby w GitHub Actions nie było tokenu Cloudflare. Front wdraża się sam po pushu na `main`: lint, format, typecheck, testy, build i deploy.

Jak pracowałem z AI i gdzie się myliło: [AI_LOG.md](AI_LOG.md).

## Uruchomienie lokalne

Potrzebny jest Node 22 i klucz do Gemini API (Google AI Studio).

Worker:

```bash
cd worker
npm install
cp .dev.vars.example .dev.vars   # wpisz swój GEMINI_API_KEY
npx wrangler dev                 # http://localhost:8787
```

Front, w drugim terminalu:

```bash
cd web
npm install
cp .env.example .env
npm run dev                      # http://localhost:5173/pdf-insight/
```

Zmienne środowiskowe:

- `GEMINI_API_KEY` - klucz Gemini. Lokalnie w `worker/.dev.vars`, na produkcji ustawiany przez `npx wrangler secret put GEMINI_API_KEY`. Nigdy nie trafia do repo ani do frontu.
- `ENVIRONMENT` - `dev` lokalnie (wtedy Worker wpuszcza `localhost:5173`), `prod` na Cloudflare.
- `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `MAX_TEXT_CHARS` - w `worker/wrangler.jsonc`.
- `VITE_API_URL` - adres Workera, bez `/analyze` na końcu. Lokalnie w `web/.env`, na produkcji jako zmienna repozytorium na GitHubie (Settings → Secrets and variables → Actions → Variables).

Sprawdzenia (w `web/` i w `worker/`):

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
```

## Znane ograniczenia

- Nie ma OCR. Strony zeskanowane są pomijane, a aplikacja pokazuje, których stron to dotyczy.
- Na stronach w dwóch kolumnach tekst może się przeplatać, bo sortuję go po pozycji bez wykrywania kolumn. W testowej umowie dotyczy to strony 6, na której nie ma kwot ani dat.
- flash-lite jest szybki (testowa umowa ok. 10 s), ale zdarzają mu się literówki i wrzuca do kwot za dużo, np. cały cennik. Reguły w prompcie pomagają, ale nie gwarantują wyniku. Model zmienia się jedną zmienną.
- Daty, których nie ma w tekście z konkretnym dniem, Worker usuwa z wyniku. Daty zapisane w nietypowym formacie mogą przez to wypaść.
- Tekst dłuższy niż 200 000 znaków jest odrzucany, nie ma dzielenia na części (F-08).
- Nie ma historii analiz (F-09).
- Darmowe limity Gemini są wspólne dla wszystkich odwiedzających demo, więc przy większym ruchu może pojawić się komunikat o limicie.
- Przy bardzo krótkim dokumencie reguły "3-7 punktów" i "3-5 zdań" mogą wymusić powtarzanie tych samych informacji.
