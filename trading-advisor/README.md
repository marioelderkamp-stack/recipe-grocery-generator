# Trading advisor

Elke dag één aandeel-suggestie (koop of verkoop) voor aandelen die op DEGIRO verhandelbaar zijn, en bijhouden hoe vaak die suggesties kloppen.

**Let op:** dit is een experiment, geen financieel advies. De huidige suggestie-engine is een **willekeurige placeholder**. De echte analyse komt later.

## Wat zit erin

| Onderdeel | Bestand | Status |
|---|---|---|
| Dagelijkse suggestie | `src/engine.mjs` | Placeholder (random). **Hier komt de analyse.** |
| Kandidaten-lijst | `config/universe.json` | Voorbeeldlijst, DEGIRO-beschikbaarheid nog niet gecontroleerd |
| Opslag | `src/store.mjs` → `data/history.json` | Klaar |
| Koersen ophalen | `src/prices.mjs` (Yahoo Finance) | Klaar, niet live getest in de bouwomgeving |
| Evaluatie (klopt het?) | `src/evaluate.mjs` | Klaar, getest |
| CLI | `src/cli.mjs` | Klaar |
| Webpagina | `src/server.mjs`, `public/index.html` | Klaar |

## Gebruik

Geen dependencies nodig, alleen Node 18+.

```bash
npm run daily      # maak het advies van vandaag (één per dag)
npm run evaluate   # zet openstaande adviezen om naar klopt / klopt niet
npm run report     # trefkans als JSON
npm run serve      # webpagina op http://localhost:3000
npm test
```

Typische dagelijkse routine: `npm run daily` in de ochtend, `npm run evaluate` een dag later.

## Hoe "klopt het" wordt bepaald

- Instap: slotkoers op de advies-datum (of de eerstvolgende handelsdag).
- Uitstap: slotkoers `horizonTradingDays` handelsdagen later (standaard 1, in `config/universe.json`).
- **Koop** klopt als het rendement > 0 is; **verkoop** klopt als het rendement < 0 is.
- Geen transactiekosten, valuta-effecten of belasting meegerekend.

## Nog te doen voor de echte suggestie

1. Vervang `suggest()` in `src/engine.mjs` door de echte analyse. Houd dezelfde input/output.
2. Controleer voor elk aandeel in `config/universe.json` of het op DEGIRO verhandelbaar is en zet `degiroVerified` op `true`.
3. Zet `npm run daily` en `npm run evaluate` op een schema (bijv. cron of GitHub Actions) als je dat wilt.

`data/history.json` staat in `.gitignore`: de geschiedenis blijft lokaal.
