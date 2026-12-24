import { describe, expect, it } from "vitest";
import {
  draftOf, emptyDraft, ingredientsWith, pickRandom, readDraft, replaceIngredient, searchRecipes, vegetableChoices,
} from "./recipes.js";

const ingredients = Object.fromEntries([
  { id: "broccoli", name: "broccoli", vegGroup: "groente" },
  { id: "bloemkool", name: "bloemkool", vegGroup: "groente" },
  { id: "rijst", name: "rijst", vegGroup: null },
  { id: "ui", name: "ui", vegGroup: null },
].map((i) => [i.id, i]));

const row = (ingredientId, quantity, flexible = false) => ({ ingredientId, quantity, flexible });
const nasi = {
  id: "nasi", name: "Nasi", tag: "veg", course: "main", sideRecommended: true, suspended: false, prepMinutes: 25,
  instructions: "Bakken.", ingredients: [row("rijst", "75g"), row("broccoli", "0,25st", true)],
};

describe("searchRecipes", () => {
  const recipes = [
    { id: "1", name: "Curry met rijst", ingredients: [] },
    { id: "2", name: "Boerenkool", ingredients: [row("rijst", "1g")] },
    { id: "3", name: "Rijstsalade", ingredients: [] },
    { id: "4", name: "Soep", ingredients: [row("ui", "1st")] },
  ];

  it("finds names first and then ingredients", () => {
    expect(searchRecipes(recipes, " RIJST", ingredients).map((r) => r.id)).toEqual(["1", "3", "2"]);
  });

  it("lists everything by name for an empty query", () => {
    expect(searchRecipes(recipes, "", ingredients).map((r) => r.id)).toEqual(["2", "1", "3", "4"]);
  });
});

describe("pickRandom", () => {
  const recipes = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const everyPick = (avoid) =>
    new Set([0, 0.34, 0.67, 0.99].map((n) => pickRandom(recipes, avoid, () => n)?.id));

  it("avoids everything it was asked to avoid", () => {
    expect(everyPick([new Set(["a"]), new Set(["b"])])).toEqual(new Set(["c"]));
  });

  it("gives up the last group first when nothing is left", () => {
    expect(everyPick([new Set(["a"]), new Set(["b", "c"])])).toEqual(new Set(["b", "c"]));
  });

  it("picks from everything rather than nothing", () => {
    expect(everyPick([new Set(["a", "b", "c"])])).toEqual(new Set(["a", "b", "c"]));
    expect(pickRandom([], [])).toBeNull();
  });
});

describe("interchangeable vegetables", () => {
  it("offers the group of the flexible ingredient", () => {
    expect(vegetableChoices(nasi, ingredients)).toMatchObject({
      defaultId: "broccoli", options: [{ id: "bloemkool" }, { id: "broccoli" }],
    });
    expect(vegetableChoices({ ingredients: [row("broccoli", "1st")] }, ingredients)).toBeNull();
  });

  it("swaps only the flexible one, and only for something from its group", () => {
    expect(ingredientsWith(nasi, "bloemkool", ingredients).map((i) => i.ingredientId)).toEqual(["rijst", "bloemkool"]);
    expect(ingredientsWith(nasi, "ui", ingredients)).toBe(nasi.ingredients);
    expect(ingredientsWith(nasi, null, ingredients)).toBe(nasi.ingredients);
  });
});

describe("replaceIngredient", () => {
  const recipes = {
    nasi,
    both: { id: "both", ingredients: [row("broccoli", "0,5st", true), row("rijst", "1g"), row("bloemkool", "0,25st")] },
    units: { id: "units", ingredients: [row("broccoli", "100g"), row("bloemkool", "1st")] },
    neither: { id: "neither", ingredients: [row("ui", "1st")] },
  };

  it("takes the other's place, or adds up if the recipe has both", () => {
    const { changed, blocked } = replaceIngredient(recipes, "broccoli", "bloemkool");
    expect(changed.map((r) => [r.id, r.ingredients])).toEqual([
      ["nasi", [row("rijst", "75g"), row("bloemkool", "0,25st", true)]],
      ["both", [row("rijst", "1g"), row("bloemkool", "0,75st", true)]],
    ]);
    expect(blocked.map((r) => r.id)).toEqual(["units"]);
  });
});

describe("the recipe form", () => {
  const filledIn = (fields) => ({
    ...emptyDraft(), name: "Soep", prepMinutes: "20", rows: [{ key: 1, name: "ui", quantity: "3st", flexible: false }], ...fields,
  });
  const rows = (...list) => ({ rows: list.map(([name, quantity], key) => ({ key, name, quantity, flexible: false })) });
  const errorsFor = (fields) => readDraft(filledIn(fields), ingredients).errors;

  it("gives an unchanged recipe back exactly, flexible vegetable included", () => {
    const { recipe } = readDraft(draftOf(nasi, ingredients), ingredients);
    const { ingredients: _, ...fields } = nasi;
    expect(recipe).toMatchObject(fields);
    expect(recipe.ingredients).toEqual([
      { ingredientId: "rijst", name: "rijst", quantity: "75g", flexible: false },
      { ingredientId: "broccoli", name: "broccoli", quantity: "0,25st", flexible: true },
    ]);
  });

  it("shows amounts for six", () => {
    expect(draftOf(nasi, ingredients).rows.map((r) => r.quantity)).toEqual(["450g", "1,5st"]);
  });

  it("reads what people type, and recognises ingredients whatever the capitals", () => {
    const { recipe } = readDraft(filledIn(rows(["Rijst ", "1,2 kg"], ["Tahin", "2 el"], ["", ""])), ingredients);
    expect(recipe.ingredients).toEqual([
      { ingredientId: "rijst", name: "rijst", quantity: "200g", flexible: false },
      { ingredientId: null, name: "Tahin", quantity: "5ml", flexible: false },
    ]);
  });

  it("forgets a flexible vegetable that was replaced by something outside any group", () => {
    const draft = draftOf(nasi, ingredients);
    draft.rows[1].name = "ui";
    expect(readDraft(draft, ingredients).recipe.ingredients[1]).toMatchObject({ name: "ui", flexible: false });
  });

  it("never recommends a side to go with a side", () => {
    expect(readDraft(filledIn({ course: "side", sideRecommended: true }), ingredients).recipe.sideRecommended).toBe(false);
  });

  it("explains what's wrong instead of saving half a recipe", () => {
    expect(errorsFor({ name: "  " }).name).toMatch(/naam/);
    expect(errorsFor({ name: "x".repeat(31) }).name).toMatch(/te lang/);
    expect(errorsFor({ prepMinutes: "" }).prepMinutes).toBeTruthy();
    expect(errorsFor({ prepMinutes: "0" }).prepMinutes).toBeTruthy();
    expect(errorsFor({ prepMinutes: "12.5" }).prepMinutes).toBeTruthy();
    expect(errorsFor(rows(["", ""])).rows).toMatch(/minstens één/);
    expect(errorsFor(rows(["ui", ""])).rows).toMatch(/Geen hoeveelheid bij ui/);
    expect(errorsFor(rows(["ui", "een paar"])).rows).toMatch(/"een paar" bij ui/);
    expect(errorsFor(rows(["", "300g"])).rows).toMatch(/Bij 300g/);
    expect(errorsFor(rows(["ui", "1st"], ["Ui", "2st"])).rows).toMatch(/ui staat er twee keer in/);
    expect(errorsFor(rows(["Prei", "1st"], ["prei", "2st"])).rows).toMatch(/twee keer/);
  });
});
