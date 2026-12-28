import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { TABLES } from "./database.mjs";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const names = Object.keys(TABLES);
// A log, and a copy of what another site says.
const NOT_BACKED_UP = ["ai_import_log", "offers"];

// A table that's missing here is a table that's missing from every backup.
it("knows every table the app uses", () => {
  const used = [...read("../src/api/api.js").matchAll(/\bfrom\("(\w+)"\)/g)].map(([, table]) => table);
  expect(used.length).toBeGreaterThan(0);
  expect(names).toEqual(expect.arrayContaining(used.filter((table) => !NOT_BACKED_UP.includes(table))));
});

it("agrees with the schema about the tables, their keys and the order to fill them in", () => {
  const tables = [...read("../supabase/schema.sql").matchAll(/^create table (\w+) \(\n([\s\S]*?)\n\);$/gm)]
    .filter(([, table]) => !NOT_BACKED_UP.includes(table));
  expect(tables.map(([, table]) => table).sort()).toEqual([...names].sort());
  for (const [, table, columns] of tables) {
    const key = /^ {2}primary key \((.+)\)$/m.exec(columns)?.[1] ?? /^ {2}(\w+) .*\bprimary key\b/m.exec(columns)[1];
    expect(TABLES[table]).toBe(key.replace(" ", ""));
    for (const [, other] of columns.matchAll(/\breferences (\w+)/g)) {
      expect(names.indexOf(other)).toBeLessThan(names.indexOf(table));
    }
  }
});
