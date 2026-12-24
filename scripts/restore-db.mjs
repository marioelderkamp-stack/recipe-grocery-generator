// Puts a snapshot from backup-db.mjs back into the database. What's in the snapshot replaces what is there now;
// what was added since stays. Can be repeated, also when it stopped halfway. An empty database needs
// supabase/schema.sql first.
//
// Usage: npm run restore [-- path/to/snapshot.json], without a path backups/latest.json

import { readFileSync } from "node:fs";
import { LATEST, TABLES, request, run, setting } from "./database.mjs";

const CHUNK_SIZE = 500;

run(() => {
  const file = process.argv[2] ?? LATEST;
  const { amounts, tables } = JSON.parse(readFileSync(file, "utf8"));
  // Up to September 2026 recipes were stored for six people, so everything would come back six times too big.
  if (amounts !== "per person") throw new Error(`${file} is from before amounts were stored per person, so it can't be restored.`);

  const headers = [`x-household-secret: ${setting("VITE_HOUSEHOLD_SECRET")}`, "Prefer: resolution=merge-duplicates,return=minimal"];
  for (const [table, key] of Object.entries(TABLES)) {
    const rows = tables[table] ?? [];
    for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
      request(`${table}?on_conflict=${key}`, { headers, body: rows.slice(i, i + CHUNK_SIZE) });
    }
    console.log(`${table}: ${rows.length} rows restored`);
  }
});
