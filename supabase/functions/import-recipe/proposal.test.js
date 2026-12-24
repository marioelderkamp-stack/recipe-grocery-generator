import { describe, expect, it } from "vitest";
import { normalizeQuantity, parseQuantity } from "../../../src/lib/quantities.js";
import { RECIPE_NAME_MAX_LENGTH } from "../../../src/lib/recipes.js";
import { ANSWER_SCHEMA, instructionsFor, toRecipe } from "./proposal.ts";

const propose = (changes) => ({
  name: "Soep", tag: "veg", course: "main", sideRecommended: false, prepMinutes: 30, persons: 4,
  instructions: "Kook het gaar.", ingredients: [{ name: "ui", amount: 2, unit: "st" }], ...changes,
});
const ingredientsOf = (ingredients, known = []) => toRecipe(propose({ ingredients }), known).ingredients;

describe("toRecipe", () => {
  it("works the amounts out per person, in the units the app stores", () => {
    expect(ingredientsOf([
      { name: "ui", amount: 2, unit: "st" }, { name: "aardappelen", amount: 1.5, unit: "kg" },
      { name: "olijfolie", amount: 3, unit: "el" }, { name: "rijst", amount: 100, unit: "g" },
    ])).toEqual([
      { name: "ui", quantity: "0,5st" }, { name: "aardappelen", quantity: "375g" },
      { name: "olijfolie", quantity: "11,25ml" }, { name: "rijst", quantity: "25g" },
    ]);
    expect(toRecipe(propose({ persons: 3, ingredients: [{ name: "rijst", amount: 100, unit: "g" }] }), []).ingredients)
      .toEqual([{ name: "rijst", quantity: "33,3333g" }]);
  });

  it("converts like the app does, for every unit it can be given", () => {
    const { unit } = ANSWER_SCHEMA.properties.recipe.anyOf[0].properties.ingredients.items.properties;
    for (const name of unit.enum) {
      const [{ quantity }] = toRecipe(propose({ persons: 1, ingredients: [{ name: "iets", amount: 2.5, unit: name }] }), []).ingredients;
      expect(quantity).toBe(normalizeQuantity(`2,5 ${name}`));
      expect(parseQuantity(quantity)).not.toBeNull();
    }
  });

  it("has every ingredient once, spelled the way the app already does", () => {
    expect(ingredientsOf([
      { name: " Roomboter", amount: 30, unit: "g" }, { name: "zwarte linzen", amount: 200, unit: "g" },
      { name: "roomboter", amount: 10, unit: "g" }, { name: "Zwarte  linzen", amount: 200, unit: "g" },
    ], ["roomboter"])).toEqual([{ name: "roomboter", quantity: "10g" }, { name: "zwarte linzen", quantity: "100g" }]);
  });

  it("keeps the first of two amounts that can't be added up, and leaves out what has none", () => {
    expect(ingredientsOf([
      { name: "ui", amount: 2, unit: "st" }, { name: "ui", amount: 50, unit: "g" }, { name: "zout", amount: 0, unit: "g" },
    ])).toEqual([{ name: "ui", quantity: "0,5st" }]);
  });

  it("names a recipe the way the household does", () => {
    const nameOf = (name) => toRecipe(propose({ name }), []).name;
    expect(nameOf("Pasta met zalm")).toBe("Pasta zalm");
    expect(nameOf("Metworst uit de oven")).toBe("Metworst uit de oven");
    expect(nameOf("Hartige taart van spinazie, feta en walnoten")).toBe("Hartige taart van spinazie");
    expect(nameOf("Aardappelanderstamppotmetworstjes")).toHaveLength(RECIPE_NAME_MAX_LENGTH);
    expect(nameOf(" ")).toBe("Nieuw recept");
  });

  it("never recommends a side with a side", () => {
    expect(toRecipe(propose({ sideRecommended: true }), []).side_recommended).toBe(true);
    expect(toRecipe(propose({ sideRecommended: true, course: "side" }), []).side_recommended).toBe(false);
  });

  it("copes with a recipe for nobody that takes no time", () => {
    const recipe = toRecipe(propose({ persons: 0, prepMinutes: 0 }), []);
    expect([recipe.prep_minutes, recipe.ingredients]).toEqual([1, [{ name: "ui", quantity: "2st" }]]);
  });
});

describe("what Claude is asked", () => {
  it("lists the ingredients with the unit they mostly have", () => {
    const rows = (...quantities) => quantities.map((quantity) => ({ quantity }));
    expect(instructionsFor([
      { name: "wortel", recipe_ingredients: rows("1st", "50g", "100g") }, { name: "bakpapier", recipe_ingredients: [] },
    ])).toMatch(/\nwortel \(g\), bakpapier$/);
  });

  // The API refuses a schema that isn't.
  it("is closed all the way down", () => {
    const objects = [];
    const collect = (schema) => {
      if (schema.type === "object") objects.push(schema);
      [...Object.values(schema.properties ?? {}), ...(schema.anyOf ?? []), ...(schema.items ? [schema.items] : [])].forEach(collect);
    };
    collect(ANSWER_SCHEMA);
    expect(objects).toHaveLength(3);
    for (const schema of objects) {
      expect(schema.additionalProperties).toBe(false);
      expect(schema.required).toEqual(Object.keys(schema.properties));
    }
  });
});
