# AI_LOG

## Narzędzia
- Claude Code (VS Code) - generowanie i refaktoryzacja kodu, praca w plan mode
- Claude (czat) - analiza briefu i testowego PDF-a, research dobrych praktyk, przegląd planu
- Google Gemini (w aplikacji) - model analizujący dokumenty

## Jak pracowałem
1. Najpierw kontekst, potem kod: CLAUDE.md (stack, komendy, zasady bezpieczeństwa), `.claude/settings.json` z regułami deny dla plików z sekretami, brief jako `docs/BRIEF.md`.
2. Ręcznie spisany wzorcowy wynik dla testowego PDF-a (`docs/test/EXPECTED.md`) - według niego oceniałem jakość odpowiedzi AI.
3. Plan w plan mode, potem małe kroki zakończone commitem; po każdym kroku lint + typecheck + testy.

## Kluczowe prompty
<!-- 3-5 najważniejszych. Format: cel, prompt (skrócony), co z tego wyszło. -->

### 1. Plan
> ...

## Gdzie AI się pomyliło i jak to poprawiłem
<!-- Format: co AI zrobiło -> jak to wykryłem -> poprawka (commit). -->

| # | Błąd AI | Jak wykryłem | Poprawka |
|---|---|---|---|
| 1 | | | |

## Decyzje, które podjąłem sam
<!-- Rzeczy, w których nie zgodziłem się z propozycją AI albo wybrałem między wariantami. -->
