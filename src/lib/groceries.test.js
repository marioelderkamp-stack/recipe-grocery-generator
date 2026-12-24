import { describe, expect, it } from "vitest";
import { amountsFor, groceryItems } from "./groceries.js";

const ingredients = Object.fromEntries([
  { id: "ui", name: "ui", aisleCategory: "groente" },
  { id: "rijst", name: "rijst", aisleCategory: "houdbaar" },
  { id: "zout", name: "zout", aisleCategory: "kruiden", recipesPerUnit: 30 },
  { id: "boter", name: "boter", recipesPerUnit: 10, staple: "usual" },
  { id: "eieren", name: "eieren", recipesPerUnit: 2, staple: "usual" },
  { id: "pindakaas", name: "pindakaas", staple: "suggestion" },
  { id: "broccoli", name: "broccoli", aisleCategory: "groente", vegGroup: "groente" },
  { id: "bloemkool", name: "bloemkool", aisleCategory: "groente", vegGroup: "groente" },
  { id: "batterijen", name: "batterijen" },
].map((i) => [i.id, { recipesPerUnit: 1, aisleCategory: null, staple: null, vegGroup: null, availability: {}, ...i }]));

const recipe = (id, rows) => ({ id, ingredients: rows.map(([ingredientId, quantity, flexible = false]) => ({ ingredientId, quantity, flexible })) });
const recipes = {
  nasi: recipe("nasi", [["rijst", "75g"], ["ui", "0,5st"], ["broccoli", "50g", true], ["zout", "1ml"]]),
  soep: recipe("soep", [["ui", "1st"], ["boter", "5g"], ["eieren", "1st"], ["pindakaas", "10g"]]),
};
const dish = (recipeId, persons, vegOverrideId = null) => ({ recipeId, persons, vegOverrideId });
const itemsFor = (options) =>
  Object.fromEntries(groceryItems({ dishes: [], recipes, ingredients, checked: {}, extras: {}, ...options }).map((i) => [i.id, i]));

describe("amountsFor", () => {
  it("adds up an ingredient over all dishes, each for its own number of people", () => {
    expect(Object.fromEntries(amountsFor([dish("nasi", 6), dish("soep", 3)], recipes, ingredients)))
      .toMatchObject({ rijst: "450g", ui: "6st", broccoli: "300g" });
  });

  it("buys the vegetable that was chosen for that day", () => {
    const amounts = amountsFor([dish("nasi", 3, "bloemkool"), dish("nasi", 3)], recipes, ingredients);
    expect(Object.fromEntries(amounts)).toMatchObject({ bloemkool: "150g", broccoli: "150g" });
  });

  it("skips a recipe that no longer exists", () => {
    expect(amountsFor([dish("weg", 3)], recipes, ingredients).size).toBe(0);
  });
});

describe("groceryItems", () => {
  it("has the staples even when nothing is planned, suggestions crossed off", () => {
    const items = itemsFor({});
    expect(Object.keys(items)).toEqual(["boter", "eieren", "pindakaas"]);
    expect(items.boter).toMatchObject({ column: "usual", crossedOff: false, toBuy: true, amount: "" });
    expect(items.pindakaas).toMatchObject({ column: "suggestion", crossedOff: true, toBuy: false });
  });

  it("starts with what's probably in the house crossed off", () => {
    const items = itemsFor({ dishes: [dish("nasi", 3)] });
    expect(items.zout).toMatchObject({ column: "ingredient", crossedOff: true });
    expect(items.rijst).toMatchObject({ column: "ingredient", crossedOff: false });
  });

  it("puts a staple that's also in a recipe with the ingredients, unless it would start crossed off there", () => {
    const items = itemsFor({ dishes: [dish("soep", 3)] });
    expect(items.eieren).toMatchObject({ column: "ingredient", amount: "3st", crossedOff: false });
    expect(items.pindakaas).toMatchObject({ column: "ingredient", crossedOff: false });
    expect(items.boter).toMatchObject({ column: "usual", amount: "15g", crossedOff: false });
  });

  it("lets a choice made this week win from the default, in both directions", () => {
    const items = itemsFor({ dishes: [dish("nasi", 3)], checked: { zout: false, rijst: true, pindakaas: false } });
    expect(items.zout.toBuy).toBe(true);
    expect(items.rijst.toBuy).toBe(false);
    expect(items.pindakaas.toBuy).toBe(true);
  });

  it("keeps something added by hand on the list, ticked or not", () => {
    expect(itemsFor({ extras: { batterijen: true } }).batterijen)
      .toMatchObject({ column: null, isExtra: true, crossedOff: false, toBuy: true });
    expect(itemsFor({ extras: { batterijen: true }, checked: { batterijen: true } }).batterijen)
      .toMatchObject({ crossedOff: true, toBuy: true });
    expect(itemsFor({ extras: { batterijen: false } }).batterijen).toBeUndefined();
  });

  it("doesn't list a staple twice when it's added by hand, and doesn't presume it's in the house", () => {
    const items = itemsFor({ dishes: [dish("nasi", 3)], extras: { boter: true, zout: true } });
    expect(items.boter.column).toBeNull();
    expect(items.zout).toMatchObject({ column: "ingredient", isExtra: true, crossedOff: false });
  });

  it("is in walking order", () => {
    expect(Object.keys(itemsFor({ dishes: [dish("nasi", 3)] })))
      .toEqual(["broccoli", "ui", "zout", "rijst", "boter", "eieren", "pindakaas"]);
  });
});
