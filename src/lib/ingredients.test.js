import { describe, expect, it } from "vitest";
import {
  NO_FILTERS, changesIn, compareByAisle, countFilters, countUsage, filterIngredients, findByName, ingredientDraft,
  inheritance, isRegular, suggestNames, withChanges,
} from "./ingredients.js";

const ingredient = (id, fields = {}) => ({
  id, name: id, recipesPerUnit: 1, aisleCategory: null, staple: null, availability: {}, vegGroup: null, ...fields,
});
const byId = (...list) => Object.fromEntries(list.map((i) => [i.id, i]));

describe("compareByAisle", () => {
  it("follows the walk through the shop, then the alphabet, with everything else last", () => {
    const list = [
      ingredient("melk"), ingredient("rijst", { aisleCategory: "houdbaar" }), ingredient("ui", { aisleCategory: "groente" }),
      ingredient("boter"), ingredient("appel", { aisleCategory: "fruit" }), ingredient("prei", { aisleCategory: "groente" }),
    ];
    expect(list.sort(compareByAisle).map((i) => i.id)).toEqual(["appel", "prei", "ui", "rijst", "boter", "melk"]);
  });
});

describe("isRegular", () => {
  it("is anything that lasts more than three recipes", () => {
    expect(isRegular(ingredient("zout", { recipesPerUnit: 4 }))).toBe(true);
    expect(isRegular(ingredient("rijst", { recipesPerUnit: 3 }))).toBe(false);
  });
});

describe("findByName", () => {
  it("ignores capitals and stray spaces", () => {
    const ingredients = byId(ingredient("1", { name: "rode ui" }), ingredient("2", { name: "ui" }));
    expect(findByName(ingredients, "  Rode  UI ")?.id).toBe("1");
    expect(findByName(ingredients, "u")).toBeUndefined();
  });
});

describe("suggestNames", () => {
  const ingredients = byId(...["bosui", "ui", "uienpoeder", "rode ui", "prei"].map((name) => ingredient(name)));

  it("lists names that start with the query first and leaves out an exact match", () => {
    expect(suggestNames(ingredients, "UI")).toEqual(["uienpoeder", "bosui", "rode ui"]);
  });

  it("stays quiet without a query, and stops at the limit", () => {
    expect(suggestNames(ingredients, "  ")).toEqual([]);
    expect(suggestNames(ingredients, "i", 2)).toHaveLength(2);
  });
});

describe("filterIngredients", () => {
  const ingredients = byId(
    ingredient("zout", { recipesPerUnit: 30, aisleCategory: "kruiden", availability: { lidl: "bio" } }),
    ingredient("boter", { staple: "usual", availability: { lidl: "non_bio_only", ah: "bio" } }),
    ingredient("prei", { aisleCategory: "groente" }),
  );
  const usage = new Map([["zout", 5], ["prei", 1]]);
  const names = (filters, query = "") =>
    filterIngredients(ingredients, { query, usage, filters: { ...NO_FILTERS, ...filters } }).map((i) => i.id);

  it("shows everything, by name, until something is filled in", () => {
    expect(names({})).toEqual(["boter", "prei", "zout"]);
    expect(names({}, "O")).toEqual(["boter", "zout"]);
  });

  it.each([
    [{ aisle: "none" }, ["boter"]],
    [{ aisle: "groente" }, ["prei"]],
    [{ regularity: "stock" }, ["zout"]],
    [{ regularity: "fresh" }, ["boter", "prei"]],
    [{ staple: "usual" }, ["boter"]],
    [{ staple: "none" }, ["prei", "zout"]],
    [{ usage: "unused" }, ["boter"]],
    [{ usage: "used" }, ["prei", "zout"]],
    [{ stores: { lidl: "bio", ah: "any", ekoplaza: "any" } }, ["zout"]],
    [{ stores: { lidl: "not_available", ah: "any", ekoplaza: "any" } }, ["prei"]],
  ])("applies %j", (filters, expected) => {
    expect(names(filters)).toEqual(expected);
  });

  it("counts the filters that are on", () => {
    expect(countFilters(NO_FILTERS)).toBe(0);
    expect(countFilters({ ...NO_FILTERS, aisle: "none", stores: { ...NO_FILTERS.stores, ah: "bio" } })).toBe(2);
  });
});

describe("countUsage", () => {
  it("counts recipes per ingredient", () => {
    const recipes = {
      a: { ingredients: [{ ingredientId: "ui" }, { ingredientId: "zout" }] },
      b: { ingredients: [{ ingredientId: "ui" }] },
    };
    expect([...countUsage(recipes)]).toEqual([["ui", 2], ["zout", 1]]);
  });
});

describe("changesIn", () => {
  const boter = ingredient("boter", { aisleCategory: "brood", recipesPerUnit: 2, staple: "usual", availability: { ah: "bio", lidl: "bio" } });
  const changed = (fields) => changesIn({ ...ingredientDraft(boter), ...fields }, boter);

  it("is empty as long as nothing really changes", () => {
    expect(changed({})).toEqual({});
    expect(changed({ name: "  boter ", recipesPerUnit: "2" })).toEqual({});
  });

  it("holds only what's different, also for the shops", () => {
    expect(changed({ name: "roomboter", staple: null, availability: { ah: "bio", lidl: "non_bio_only", ekoplaza: "bio" } }))
      .toEqual({ name: "roomboter", staple: null, availability: { lidl: "non_bio_only", ekoplaza: "bio" } });
    expect(changed({ recipesPerUnit: "5", aisleCategory: null })).toEqual({ recipesPerUnit: 5, aisleCategory: null });
  });

  it("ignores a field that was emptied or can't be read", () => {
    expect(changed({ name: " ", recipesPerUnit: "" })).toEqual({});
    expect(changed({ recipesPerUnit: "0" })).toEqual({});
    expect(changed({ recipesPerUnit: "1,5" })).toEqual({});
  });
});

describe("inheritance", () => {
  it("fills in what the ingredient that stays didn't have, and leaves the rest alone", () => {
    const from = ingredient("tomaat", { aisleCategory: "fruit", staple: "usual", vegGroup: "a", availability: { lidl: "bio", ah: "bio" } });
    const into = ingredient("tomaten", { aisleCategory: "groente", availability: { ah: "non_bio_only" } });
    const changes = inheritance(from, into);
    expect(changes).toEqual({ staple: "usual", vegGroup: "a", availability: { lidl: "bio" } });
    expect(withChanges(into, changes)).toEqual({
      ...into, staple: "usual", vegGroup: "a", availability: { ah: "non_bio_only", lidl: "bio" },
    });
  });
});
