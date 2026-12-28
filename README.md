# Kookplan

A weekly meal planner that turns the week's dinners into a grocery list, sorted by which shop sells what. For
one household, on a phone, in Dutch. [PRODUCT.md](PRODUCT.md) is about what it's for and
[DESIGN.md](DESIGN.md) about how it looks.

## Local development

Needs Node 22.

```bash
npm install
cp .env.example .env.local   # and fill in the values
npm run dev
```

There is only one database, so what you change locally really changes. Leave `VITE_HOUSEHOLD_SECRET` empty to
be sure: everything can then be read, but the database refuses to save.

| Command | |
| --- | --- |
| `npm test` | The tests; `npm run test:watch` keeps running them |
| `npm run lint` | Mistakes and accessibility |
| `npm run build` | The production version, in `dist/`; `npm run preview` serves it, including offline use |
| `npm run check:function` | Type check of the two functions (needs a connection) |
| `npm run backup`, `npm run restore` | See [Backups](#backups) |

## How it's put together

React, Vite and a Supabase database; there's no server of our own apart from two functions: the AI import and
the offers.

- `src/lib/`: the rules, as plain functions without React or a database. How a week is planned, what goes on the
  list, which shop something comes from, how amounts add up. Start here to change what the app does.
- `src/state/`: what the app knows and everything it can do (`app.js`), and how that's kept in step with the
  database (`sync.js`).
- `src/api/`: the only place that talks to the database. `rows.js` translates between its rows and our objects.
- `src/planner/`, `src/groceries/`, `src/recipes/`, `src/ingredients/`: a folder per screen.
- `src/components/`: what the screens share. `src/styles/tokens.css` has the colours.
- `src/serviceWorker.js`: makes the app open without a connection.
- `supabase/schema.sql`: the whole database.
- `supabase/functions/import-recipe/`: the AI import.
- `supabase/functions/refresh-offers/`: fetches the offers.

Things that aren't obvious:

- **Saving happens in the background.** A change shows up at once and is sent afterwards. Without a connection it
  waits on the phone, also when the app is closed, until it can be sent. Only what changed is sent, so two people
  can cross things off the same list.
- **What somebody else did comes in by itself**: what's crossed off or added by hand every 20 seconds, everything
  else when the app comes back on screen.
- **Dates in the database are one day early**, for historical reasons. `src/api/rows.js` explains it, and is the
  only place that has to know.
- **Amounts are stored per person** as `112,5g`, `30ml` or `0,5st`; the database refuses anything else. On screen
  recipes are for six.
- **A crossed-off item is one thing on both lists**: at home it means "we have this", in the shop "it's in the
  basket".

## Offers

`supabase/functions/refresh-offers` fetches the current offers of the three shops from
[PrijsProfeet](https://www.prijsprofeet.nl) every morning and keeps what could be about one of the ingredients.
Under Lijst and Winkel somebody says per product whether it's what the household buys; only those show up as an
offer. Using PrijsProfeet for free means naming it, with a link, wherever its data is on screen.

The database starts the function, see the end of `supabase/schema.sql`. It's deployed with
`supabase functions deploy refresh-offers --no-verify-jwt`; there are no secrets to set for it.

## Deploying

Work on a branch and open a pull request; CI runs the tests, lint, build and type check. Vercel gives every pull
request its own preview and puts `main` live. There is only one database, so what you change in a preview really
changes.

The AI import isn't part of that, see below.

## Access

There's no login. Anyone can read with the publishable key; the database only accepts a change that comes with the
household secret, which it keeps in Supabase Vault. The app sends that secret along, so it's part of the
JavaScript that every visitor gets. It keeps out whoever comes across the database, not whoever has the link to
the app.

## Backups

`npm run backup` writes all data to `backups/latest.json`, `npm run restore` puts it back. What's in the snapshot
replaces what's in the database, and what was added since stays.

To rebuild a database from nothing: create a Supabase project, run `supabase/schema.sql` in its SQL editor, store
the household secret the way its last line shows, point `.env.local` to the project and run `npm run restore`.

`.github/workflows/backup-db.yml` makes a backup every day and commits the result if anything changed. It needs the
repository secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The snapshot contains all recipes and week
plans, so in a public repository those are public too.

Snapshots from before September 2026 can't be restored: recipes were still stored for six people then.

## AI import

The ✨ button in Recepten beheren hands a link or a pasted text to `supabase/functions/import-recipe`. That has
Claude write it down the way this household does (Dutch names, amounts per person, known ingredients under the
name they already have) and saves it as a new recipe.

Every import costs a few cents, and anyone who has the link to the app can do it. That's why there's a maximum of
15 in 24 hours, along with a limit to how much Claude gets to read and write. The numbers are at the top of
`index.ts`.

Deploy it with the Supabase CLI. The two secrets only have to be set once, and stay on the server:

```bash
supabase functions deploy import-recipe
supabase secrets set HOUSEHOLD_SECRET=...   # the same value as VITE_HOUSEHOLD_SECRET
supabase secrets set ANTHROPIC_API_KEY=...  # from the Claude Console
```
