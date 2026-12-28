// What backing up and restoring have in common: which tables there are and how to reach the database.

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Every table with its primary key, each one after the tables it refers to, so they can be filled in this
// order. Leaves out ai_import_log, which nobody but the import-recipe function can read, and offers, which
// are fetched again every morning.
export const TABLES = {
  supermarkets: "id",
  ingredients: "id",
  recipes: "id",
  weeks: "week_start",
  recipe_ingredients: "recipe_id,ingredient_id",
  recurring_items: "ingredient_id",
  ingredient_availability: "ingredient_id,supermarket_id",
  ingredient_prices: "ingredient_id,supermarket_id",
  ingredient_restock: "ingredient_id",
  offer_choices: "ingredient_id,offer_key",
  plan_days: "day",
  grocery_checked: "week_start,ingredient_id",
  grocery_overrides: "week_start,ingredient_id",
};

export const LATEST = fileURLToPath(new URL("../backups/latest.json", import.meta.url));

export function setting(name) {
  if (!process.env[name]) throw new Error(`${name} is missing. Put it in .env.local, see .env.example.`);
  return process.env[name];
}

// Goes through curl rather than fetch because curl follows HTTPS_PROXY without being told to.
export function request(path, { headers = [], body } = {}) {
  const all = [`apikey: ${setting("VITE_SUPABASE_ANON_KEY")}`, ...headers];
  try {
    return execFileSync("curl", [
      "--silent", "--show-error", "--fail-with-body", `${setting("VITE_SUPABASE_URL")}/rest/v1/${path}`,
      ...all.flatMap((header) => ["--header", header]),
      ...(body ? ["--header", "Content-Type: application/json", "--data-binary", "@-"] : []),
    ], { input: body && JSON.stringify(body), encoding: "utf8", maxBuffer: 1e9, stdio: "pipe" });
  } catch (error) {
    throw new Error(`${path}: ${error.stdout || error.stderr || error.message}`);
  }
}

// Runs a script and turns a failure into a message without a stack trace.
export function run(script) {
  try {
    script();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
