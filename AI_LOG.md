# AI_LOG

## Narzędzia

- Claude Code w VS Code - pisał kod i testy. Plan powstał na Opusie. Limit użycia był blisko końca, więc po każdym kroku czyściłem kontekst (`/clear`) i dalej szedłem według planu zapisanego w pliku.
- Claude w osobnym czacie - przeczytał ze mną brief i testowy PDF, pomógł przygotować CLAUDE.md, a potem robił review każdego kroku na plikach w repo. Pomagał też przy README i tym logu.
- Gemini (gemini-3.5-flash-lite, zapasowo gemini-3.6-flash) - model, który analizuje dokumenty w aplikacji.

## Jak pracowałem

Zanim powstała pierwsza linijka kodu, razem z Claude w czacie przygotowałem CLAUDE.md ze stackiem, komendami i zasadami bezpieczeństwa, a w `.claude/settings.json` zablokowałem Claude Code dostęp do plików z kluczem. Z testowej umowy wypisaliśmy też, co powinno z niej wyjść (`docs/test/EXPECTED.md`): kwoty, daty, strony umowy i pułapki w pliku, np. stronę 11 bez tekstu. Do tej listy porównywałem potem wyniki aplikacji.

Claude Code najpierw rozpisał plan (`docs/PLAN.md`), który poprawiłem przed startem. Każdy krok kończył się jednym commitem, a przed commitem sprawdzałem lint, typy, testy i diff. Pustą stronę wrzuciłem na GitHub Pages na samym początku, żeby problemy z `base` i Pages wyszły od razu, a nie godzinę przed terminem.

## Najważniejsze prompty

Prompty pisałem po angielsku. Poniżej skrócone wersje.

1. Plan, zanim powstał jakikolwiek kod:
   > Read CLAUDE.md, docs/BRIEF.md and docs/test/EXPECTED.md. Make a step-by-step plan for all MUST items. Each step ends with one commit and a check I can run. List open questions and risks. Do not write code yet.

2. Poprawki do planu, które dopisałem przed akceptacją:
   > Full flow working on GitHub Pages by 14:30, even with minimal UI. Drop Playwright. Only sort text by y, then x - column detection later. The banner about pages without text must be built from pagesWithoutText, never a hardcoded page number.

3. Wybór modelu. Najpierw sam odpytałem API: gemini-3.8-flash zwracał 503, 3.6-flash odpowiadał 11-12 s na jedno słowo, a 3.5-flash-lite poniżej sekundy. Potem:
   > Use gemini-3.5-flash-lite as the main model and gemini-3.6-flash as a fallback. If the main model returns 503 or 429, try the fallback once, within the same 25 s.

4. Poprawa jakości po teście na produkcji:
   > The summary called 184 500 PLN a budget. In the document the budget is 250 000 PLN and 184 500 PLN is the contractor's remuneration. Add a prompt rule: describe each amount with the exact role the document gives it.

5. Review na koniec, w nowej sesji bez wcześniejszego kontekstu:
   > Check the whole repo against docs/BRIEF.md. For each requirement write OK, missing or broken, with file and line. Skip style. Don't change anything, just report.

## Gdzie AI się pomyliło

- Model Gemini pomylił kwoty w podsumowaniu: 184 500 zł nazwał budżetem, a w umowie budżet to 250 000 zł, a 184 500 to wynagrodzenie wykonawcy. Wyszło przy porównaniu z EXPECTED.md. Dodałem regułę w prompcie i przy kolejnych testach było już dobrze, ale to tylko prompt, więc gwarancji nie ma.
- Claude Code wpisał nazwę modelu tylko do `.dev.vars`, który działa lokalnie. Na produkcji Worker dostałby pustą wartość. Złapałem to przy review, poprawione w `38a619f`.
- Szablon Vite nie miał `"strict": true`, a brief tego wymaga. Dodane razem z regułami ESLint na `any`, `console.log` i `dangerouslySetInnerHTML`.
- Claude zostawiał w tle uruchomione serwery `wrangler dev` i moje curle trafiały w starą instancję na innym porcie. Przez chwilę nie rozumiałem, czemu wyniki się nie zgadzają, aż zauważyłem różne porty w logach.
- Testy przechodziły, ale typecheck nie obejmował folderu z testami. Poprawione w `e51ddc8`.
- Te same organizacje pojawiały się dwa razy (krótka i pełna nazwa), a kwot było 56, razem z kapitałem zakładowym. Organizacje poprawiłem regułą w prompcie i filtrem w Workerze (`7fbc09d`). Kwot jest mniej, ale model Lite dalej wrzuca cały cennik, a czasem też kapitał zakładowy.
- Model Lite robi literówki, np. "31 marsz 2028". To koszt szybkiego modelu (wynik w ok. 10 s), model można zmienić jedną zmienną.
- Model dopisywał dzień 1 do dat, które w dokumencie mają tylko miesiąc ("wrzesień 2025" zamieniał na 2025-09-01). Reguła w prompcie nie pomogła, więc dodałem w Workerze sprawdzenie, które zostawia tylko daty zapisane w tekście.
- Review na koniec znalazło jeszcze: kod nie przechodził Prettiera, Worker nie miał ESLinta ani testów w CI, upuszczenie PDF-a obok strefy uploadu otwierało plik w przeglądarce, a w repo brakowało zrzutu ekranu z README. Wszystko poprawione przed oddaniem.

## Decyzje

- Tekst z PDF-a wyciągam w przeglądarce (pdf.js), do Workera idzie sam tekst.
- Gemini na darmowym tierze, bo demo ma działać 14 dni bez kosztów. W UI jest informacja, że tekst trafia do Google.
- Worker wdrażam ręcznie wranglerem, żeby w GitHub Actions nie trzymać tokenu Cloudflare.
- Dodałem pole `document.pagesWithoutText`, żeby JSON mówił, których stron (skanów) nie analizowano. Brief pozwala dodawać pola.
- Liczby zdań w podsumowaniu pilnuje prompt, a nie Zod, bo liczenie zdań po polsku wykłada się na skrótach typu "sp. z o.o." albo "r.".
- Przykład w briefie ma 1 keyPoint, a reguła mówi 3-7. Trzymam się reguły.
- Schemat Zod jest skopiowany do frontu i Workera, a test pilnuje, żeby kopie były identyczne. Wspólny pakiet byłby czystszy, ale nie chciałem stawiać monorepo pod 24 h.
- Odpuściłem historię analiz (F-09), OCR i wykrywanie dwóch kolumn. Wolałem mieć dopracowane MUST.

## Sprawdzenie na produkcji

Testowa umowa: wynik w ok. 10 s, wszystkie kluczowe kwoty i daty z EXPECTED.md się zgadzają, 8 600 EUR i 890 USD zostają w swoich walutach, jest ostrzeżenie o skanie na stronie 11. Polecenie ukryte w dokumencie nie zmieniło wyniku.

Żeby nie testować tylko na pliku od Was, zrobiłem drugi dokument: fikcyjną fakturę (`docs/test/Test_faktura_FV-2026-11-042.pdf`) z datą zapisaną słownie, kwotą w euro w uwagach i dopiskiem udającym polecenie dla AI. Typ wyszedł "faktura", do zapłaty 9 102,00 zł, 79 EUR nie zostało przeliczone ani doliczone, a dopisek został zignorowany.

CORS sprawdziłem curlem: obca domena dostaje 403, localhost na produkcji też.
