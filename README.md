# Kookplan

A weekly meal planner and grocery-list generator (Dutch UI). React + Vite, no
backend — recipes, the cooking history, and the checked-off grocery items are
all persisted to the browser's `localStorage`.

## Local development

```bash
npm install
npm run dev
```

Opens on http://localhost:5173. `npm run build` produces a static `dist/`
bundle; `npm run preview` serves that bundle locally.

## Project structure

- `src/App.jsx` — the whole app (planner, recipe manager, grocery list).
- `src/main.jsx` — React entry point.
- `index.html` — Vite entry HTML.

## Workflow

- Work happens on feature branches; open a PR into `main`.
- `.github/workflows/ci.yml` runs lint + build on every push/PR.
- Vercel is connected to this repo: pushes to `main` deploy to production,
  and every PR gets its own preview URL automatically — no manual deploy
  step needed.

## Data model notes

- Recipes and the day→recipe cooking history live under `weekboek:recipes`
  and `weekboek:history` in `localStorage`; per-week checked grocery items
  live under `weekboek:week:<date>:checked`. There's no sync between
  devices/browsers — it's local to whichever browser you use.

## Backups

`.github/workflows/backup-db.yml` runs daily and commits a full snapshot of
every Supabase table to `backups/latest.json`, so a wiped or corrupted
database can be rebuilt rather than lost outright. To do it by hand:

```bash
VITE_SUPABASE_URL=... VITE_SUPABASE_ANON_KEY=... npm run backup
```

To restore (upserts everything back in dependency-safe order — safe to
re-run, won't duplicate rows):

```bash
VITE_SUPABASE_URL=... VITE_SUPABASE_ANON_KEY=... VITE_HOUSEHOLD_SECRET=... npm run restore
```

## AI recipe import

The ✨ button in Recepten beheren lets you hand a recipe URL or pasted text
to `supabase/functions/import-recipe`, which asks Claude to extract it into
this app's own schema (ingredients scaled per person, Dutch names, no "met"
in the title) and writes it — the same conventions a hand-entered recipe
follows.

Since the app has no login, this is a paid endpoint reachable by anyone with
the link, so it's deliberately gated three ways: the `x-household-secret`
header (same secret every write already requires), a 15-calls-per-24h cap
tracked in `ai_import_log`, and a hard cap on how much page/text content
ever reaches Claude per call. None of that is configurable from the UI on
purpose — raise `MAX_CALLS_PER_DAY` in the function itself if 15/day is too
tight.

Deploy/update it with the Supabase CLI, and set its two secrets once (not
`VITE_` vars — these stay server-side):

```bash
supabase functions deploy import-recipe
supabase secrets set HOUSEHOLD_SECRET=...   # same value as VITE_HOUSEHOLD_SECRET
supabase secrets set ANTHROPIC_API_KEY=...  # from console.anthropic.com
```
