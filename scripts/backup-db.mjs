// Writes all data in the database to backups/latest.json. Reading is open to anyone with the publishable
// key, so this doesn't need the household secret.
//
// Usage: npm run backup

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { LATEST, TABLES, request, run } from "./database.mjs";

// The database hands out this many rows at most, whatever is asked for.
const PAGE_SIZE = 1000;

function readTable(table) {
  const rows = [];
  let page;
  do {
    page = JSON.parse(request(`${table}?select=*&order=${TABLES[table]}&limit=${PAGE_SIZE}&offset=${rows.length}`));
    rows.push(...page);
  } while (page.length === PAGE_SIZE);
  console.log(`${table}: ${rows.length} rows`);
  return rows;
}

run(() => {
  const tables = Object.fromEntries(Object.keys(TABLES).map((table) => [table, readTable(table)]));
  // No date in here: the daily workflow only commits when something changed, and git knows when that was.
  mkdirSync(path.dirname(LATEST), { recursive: true });
  writeFileSync(LATEST, `${JSON.stringify({ amounts: "per person", tables }, null, 2)}\n`);
  console.log(`Written to ${LATEST}`);
});
