# Vane

En liten webbapp för att räkna goda och mindre goda vanor. Tryck på en vana så fylls stapeln.

**Öppna appen: https://sirfncy.github.io/vane/**

| Vana | Mål | Nollställs |
| --- | --- | --- |
| Vatten | minst 6 glas (2,5 dl, alltså 1,5 liter) | varje dag |
| Små måltider | minst 5 | varje dag |
| Stretchning | minst 1 gång | varje dag |
| Gym | minst 1 pass | varje måndag |
| Alkohol | högst 1 glas | varje måndag |
| Bubbeldryck | högst 1 burk | varje måndag |
| Fet mat | högst 2 måltider | varje måndag |

Vanor och mål ändras i koden, i [`js/habits.js`](js/habits.js). Det finns med flit ingen inställningsvy i appen.

Dygnet bryts kl. 03, så det som loggas sent på kvällen hamnar på rätt dag.

## Månadsrapporten

- Procenten är snittet av alla vanor, och varje vana är snittet av sina avslutade dagar eller veckor.
- Mål ger delpoäng: 3 av 6 glas ger 50 %.
- Gränser ger full poäng så länge de hålls. Dubbelt så mycket som gränsen ger 50 %.
- Räkningen börjar med första hela dagen och första hela veckan.
- En vecka helt utan loggning räknas som missad för mål, men räknas inte alls för gränser.
- En vecka hör till månaden den slutar i, så rapporten är klar den 1:a.
- Under **Utveckling** står de senaste tolv månaderna bredvid varandra, för alla vanor eller en i taget. Den visas när det finns tre månader.
- Ett ändrat mål gäller från sitt startdatum och ändrar inte äldre rapporter.

## Data

Ingen databas, inga konton, ingen spårning. Allt ligger i webbläsarens `localStorage` på den egna enheten. Längst ner i rapporten går det att ladda ner och läsa in en säkerhetskopia.

## Utveckling

Ren HTML, CSS och JavaScript utan byggsteg och beroenden.

```bash
npm start   # http://localhost:4173
npm test
```

Allt på `main` publiceras med GitHub Pages. Typsnittet är [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk) (SIL Open Font License).
