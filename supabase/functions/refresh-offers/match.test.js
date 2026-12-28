import { describe, expect, it } from "vitest";
import { forms, offerRows } from "./match.ts";

const product = (name, changes) => ({
  base_product_id: name, name, price: 1, original_price: 2, valid_from: "2026-12-21", valid_until: "2026-12-27", ...changes,
});
const match = (ingredient, ...names) =>
  offerRows(names.map((name) => product(name)), [{ id: "i", name: ingredient }], "ah", "2026-12-26").map((row) => row.name);

describe("forms", () => {
  it.each([["banaan", "bananen"], ["tomaat", "tomaten"], ["sjalot", "sjalotten"], ["ui", "uien"],
    ["bananen", "banaan"], ["walnoten", "walnoot"], ["appel", "appels"], ["courgette", "courgettes"]])(
    "knows %s as %s", (word, other) => expect(forms(word)).toContain(other));
});

describe("offerRows", () => {
  it("matches whole words only", () => {
    expect(match("appel", "Elstar appels", "Sinaasappel", "Appelmoes")).toEqual(["Elstar appels"]);
    expect(match("kaas", "Goudse kaas", "Roomkaas", "Kas")).toEqual(["Goudse kaas"]);
  });

  it("wants every word of the ingredient, but not how it's kept", () => {
    expect(match("rode ui", "Rode uien", "Ui", "Rode kool")).toEqual(["Rode uien"]);
    expect(match("tonijn uit blik", "Tonijn in olijfolie")).toEqual(["Tonijn in olijfolie"]);
  });

  it("keeps sweet potatoes apart", () => {
    expect(match("aardappelen", "Zoete aardappel", "Kruimige aardappelen")).toEqual(["Kruimige aardappelen"]);
    expect(match("zoete aardappel", "Zoete aardappelen", "Aardappelen")).toEqual(["Zoete aardappelen"]);
  });

  it("knows what the shops call some things, and ignores accents", () => {
    expect(match("wc papier", "AH Toiletpapier zacht")).toEqual(["AH Toiletpapier zacht"]);
    expect(match("crème fraîche", "Boeren creme fraiche")).toEqual(["Boeren creme fraiche"]);
  });

  it("leaves out what something is only an ingredient of, unless that's the ingredient", () => {
    expect(match("appel", "Knijpfruit appel banaan", "Biologisch sap appel", "Elstar appels")).toEqual(["Elstar appels"]);
    expect(match("roomboter", "Roomboter spritsen", "Roomboter gevulde koeken", "Roomboter")).toEqual(["Roomboter"]);
    expect(match("afwasmiddel", "Dreft Afwasmiddel original")).toHaveLength(1);
    expect(match("spinazie", "80% Groentesap spinazie", "Spinazie pesto", "Spinazie")).toEqual(["Spinazie"]);
  });

  it("says whether it is the thing itself", () => {
    const main = (ingredient, name) =>
      offerRows([product(name)], [{ id: "i", name: ingredient }], "ah", "2026-12-26")[0].is_main;
    expect(main("mozzarella", "Galbani Mozzarella maxi 385 g")).toBe(true);
    expect(main("wc papier", "AH Toiletpapier zacht 4-laags 12 rollen")).toBe(true);
    expect(main("pompoen", "Desem pompoen brood")).toBe(false);
    expect(main("ui", "Filet ei en ui")).toBe(false);
    expect(main("ui", "Brie & ui")).toBe(false);
  });

  it("leaves out what has ended and what isn't cheaper", () => {
    const rows = offerRows([
      product("Boter oud", { valid_until: "2026-12-20" }),
      product("Boter duur", { price: 2 }),
      product("Boter 2 halen", { price: 2, multi_buy_quantity: 2, multi_buy_price: 3 }),
      product("Boter folder", { original_price: null }),
    ], [{ id: "i", name: "boter" }], "lidl", "2026-12-26");
    expect(rows.map((row) => row.name)).toEqual(["Boter 2 halen", "Boter folder"]);
  });

  it("keeps one row per product, the offer that starts first", () => {
    const rows = offerRows([
      product("Boter", { valid_from: "2026-12-28", valid_until: "2027-01-03", price: 1.5 }),
      product("Boter", { price: 1.25, dietary_tags: ["bio"] }),
    ], [{ id: "i", name: "boter" }], "ah", "2026-12-26");
    expect(rows).toEqual([expect.objectContaining({ price_cents: 125, original_price_cents: 200, bio: true, valid_from: "2026-12-21" })]);
  });
});
