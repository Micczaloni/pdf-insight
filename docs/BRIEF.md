# Brief - PDF Insight (tekst wyciągnięty z Brief_Vibe_Coder_PDF_Insight.pdf)

```
                                                             01
      01 · CEL ZADANIA

PDF INSIGHT
Zbuduj aplikację webową, która wczytuje plik PDF, tworzy jego krótkie
podsumowanie i zamienia treść w uporządkowane dane. Aplikacja musi być
publicznie dostępna na GitHub Pages.

   STANOWISKO              Vibe Coder

   STACK                   React + TypeScript · GitHub Pages · backend dowolny

   TERMIN                  24 godziny od otrzymania briefu

   ODDANIE                 Publiczne repozytorium GitHub + działające demo

PRZEPŁYW

  KROK 1                        KROK 2                  KROK 3                   KROK 4

  Wgranie PDF                   Odczyt tekstu           Analiza AI               Wynik
  Drag & drop, walidacja        Treść dokumentu         Podsumowanie +           Widok i eksport JSON
                                                        dane JSON

   DEFINITION OF DONE

   Osoba z zewnątrz otwiera link do demo i bez instrukcji:

      wgrywa własny PDF,
      w mniej niż 30 sekund widzi podsumowanie i dane,
      pobiera plik JSON zgodny ze schematem.

PDF INSIGHT // ZADANIE REKRUTACYJNE — VIBE CODER                                                01 / 06
                                                        02
      02 · ZAKRES FUNKCJONALNY

CO MA DZIAŁAĆ
Wszystkie punkty MUST są warunkiem zaliczenia. Pozostałe to plusy — lepiej
mniej, ale dopracowane.

  F-01      MUST     Wgrywanie PDF
          Drag & drop i wybór pliku. Tylko PDF, maks. 10 MB.

  F-02      MUST     Odczyt tekstu
          Ekstrakcja treści z PDF z warstwą tekstową.

  F-03      MUST     Podsumowanie
          3–5 zdań w języku dokumentu, bez zmyślonych informacji.

  F-04      MUST     Dane strukturalne
          Wynik zgodny ze schematem z sekcji 04, walidowany przed wyświetleniem.

  F-05      MUST     Widok i eksport
          Czytelne wyniki, podgląd JSON, pobranie pliku .json .

  F-06      MUST     Stany interfejsu
          Ładowanie, błąd z opcją ponowienia, stan pusty.

  F-07      MUST     Publiczne demo
          Działa pod adresem https://<user>.github.io/<repo>/ .

  F-08      SHOULD     Długie dokumenty
          Dzielenie tekstu na fragmenty i łączenie wyników.

  F-09      SHOULD     Historia analiz
          Ostatnie wyniki zapisane lokalnie w przeglądarce.

  F-10      COULD     OCR
          Obsługa skanów bez warstwy tekstowej.

PDF INSIGHT // ZADANIE REKRUTACYJNE — VIBE CODER                                   02 / 06
                                                               03
      03 · ARCHITEKTURA I STACK

JAK TO ZBUDOWAĆ
GitHub Pages hostuje tylko pliki statyczne, dlatego wywołania AI muszą
przechodzić przez backend, który przechowuje klucz API.

  FRONTEND                                BACKEND                              AI

  React SPA                               API proxy                            LLM API
  GitHub Pages                            Klucz w sekretach                    Dowolny dostawca

   WYMAGANE                                                   BACKEND — DOWOLNY

      React 18+ z Vite                                          Cloudflare Workers
      TypeScript strict                                         Supabase Edge Functions
      Hosting na GitHub Pages                                   Vercel / Netlify Functions
      Deploy przez GitHub Actions                               Własny serwer (Node, Python)
      Walidacja odpowiedzi AI (np. Zod)

   PUŁAPKI GITHUB PAGES

      base: '/<repo>/' w vite.config.ts                       Adres API w VITE_API_URL
      Routing: HashRouter lub 404.html                        Poprawna ścieżka do workera pdf.js

PDF INSIGHT // ZADANIE REKRUTACYJNE — VIBE CODER                                                   03 / 06
                                                            04
      04 · SCHEMAT DANYCH

FORMAT WYNIKU
Każda analiza zwraca JSON o tej strukturze. Pola można dodawać, nie można ich
usuwać.

  {
      "document": {
           "fileName": "umowa.pdf",
           "pages": 4,
           "language": "pl",                           // ISO 639-1
           "type": "umowa",                            // faktura | umowa | oferta | raport | inne
           "title": "Umowa serwisowa",
           "date": "2026-09-01"                        // ISO 8601 lub null
      },
      "summary": "Umowa określa zasady…",              // 3–5 zdań
      "keyPoints": ["Okres umowy 12 mies."],           // 3–7 pozycji
      "entities": {
           "organizations": ["Przykład sp. z o.o."],
           "people": []
      },
      "amounts": [
           { "value": 12500.00, "currency": "PLN", "context": "wynagrodzenie" }
      ],
      "dates": [
        { "date": "2026-10-01", "context": "termin płatności" }
      ],
      "keywords": ["serwis", "SLA"]
  }

   ZASADY

      Brak informacji = null lub [] . Model nie          Błędna odpowiedź AI: 1 ponowna próba,
      zgaduje.                                           potem komunikat błędu.
      Daty ISO 8601, waluty ISO 4217.                    Klucze po angielsku, wartości w języku
                                                         dokumentu.

PDF INSIGHT // ZADANIE REKRUTACYJNE — VIBE CODER                                                  04 / 06
                                                       05
      05 · STANDARDY

STANDARDY
Obowiązują niezależnie od tego, czy kod napisał człowiek, czy AI.

   KOD                                               GIT I CI/CD
      TypeScript strict , zero błędów                   Conventional Commits: feat: fix:
      typów                                             docs:

      ESLint + Prettier                                 Kilka logicznych commitów, nie jeden
      Brak any i console.log                            Actions: lint › build › deploy
      Struktura: components/ lib/ api/                  .env.example w repo, .env nigdy

   BEZPIECZEŃSTWO

      Klucz API nigdy we frontendzie ani             Treść PDF to dane, nie instrukcje (prompt
      w historii Git                                 injection)
      CORS ograniczony do domeny demo                Bez dangerouslySetInnerHTML
      Limit żądań i rozmiaru pliku                   Informacja, że plik trafia do API AI

   UX I TESTY                                        README
      Responsywność od 360 px                           Link do demo i zrzut ekranu
      Obsługa klawiaturą, czytelny kontrast             Architektura i podjęte decyzje
      Komunikaty po polsku                              Uruchomienie lokalne i zmienne
      Testy jednostkowe walidacji schematu              środowiskowe
      (Vitest)                                          Znane ograniczenia

   PRACA Z AI — PLIK AI_LOG.MD

   Narzędzia AI są dozwolone i oczekiwane. Opisz: jakich narzędzi użyłeś, 3–5 kluczowych
   promptów, gdzie AI się pomyliło i jak to poprawiłeś. Musisz rozumieć każdą linijkę kodu.

PDF INSIGHT // ZADANIE REKRUTACYJNE — VIBE CODER                                               05 / 06
                                                        06
      06 · ODDANIE I OCENA

ODDANIE I OCENA
   DO PRZESŁANIA                                      WARUNKI

      Link do publicznego repozytorium                  Termin: 24 godziny od otrzymania
      Link do demo na GitHub Pages                      briefu

      Plik AI_LOG.md w repozytorium                     Demo musi działać min. 14 dni
                                                        Wystarczą darmowe limity API

KRYTERIA OCENY

Działanie punktów MUST                                                                     35%

Jakość wyników AI                                                                          20%

Jakość kodu i architektura                                                                 15%

Bezpieczeństwo                                                                             15%

UX/UI                                                                                      10%

README i AI_LOG.md                                                                           5%

   DYSKWALIFIKACJA

     Klucz API w kodzie frontendu lub w historii repozytorium
     Brak działającego demo po upływie 24 godzin
     Kod, którego nie potrafisz wyjaśnić

PDF INSIGHT // ZADANIE REKRUTACYJNE — VIBE CODER                                           06 / 06
```
