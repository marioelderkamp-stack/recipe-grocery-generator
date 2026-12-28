// Stands in for the database in tests: the same functions as api/api.js on data in memory. Individual
// calls can be held up (`hold`) or made to fail (`failWith`).

import { withChanges } from "../lib/ingredients.js";
import { applyChanges, removeRecipe } from "../lib/plan.js";

export const NO_CONNECTION = Object.assign(new Error("no connection"), { isTemporary: true });
export const REFUSED = Object.assign(new Error("refused"), { isTemporary: false });

const copy = (value) => JSON.parse(JSON.stringify(value));
const byId = (items) => Object.fromEntries(items.map((item) => [item.id, item]));

export const makeIngredient = (fields) =>
  ({ recipesPerUnit: 1, aisleCategory: null, vegGroup: null, staple: null, availability: {}, name: fields.id, ...fields });
export const makeRecipe = (fields) => ({
  tag: "veg", course: "main", instructions: "", prepMinutes: 30, suspended: false, sideRecommended: false, ingredients: [],
  name: fields.id, ...fields,
});

export function createFakeApi({ recipes = [], ingredients = [], plan = {}, locked = {}, checked = {}, extras = {}, offers = [], offerChoices = {} } = {}) {
  const db = copy({ recipes: byId(recipes), ingredients: byId(ingredients), plan, locked, checked, extras, offers, offerChoices });
  const calls = [];
  const holds = {};
  let failure = () => null;

  const setWeekValues = (table) => (items) => {
    for (const { weekStart, ingredientId, value } of items) (db[table][weekStart] ??= {})[ingredientId] = value;
  };

  const functions = {
    load: () => ({ recipes: db.recipes, ingredients: db.ingredients, plan: db.plan, locked: db.locked }),
    loadGroceries: (weeks) => ({
      checked: Object.fromEntries(weeks.map((week) => [week, db.checked[week] ?? {}])),
      extras: Object.fromEntries(weeks.map((week) => [week, db.extras[week] ?? {}])),
    }),
    loadOffers: () => ({ offers: db.offers, offerChoices: db.offerChoices }),
    saveOfferChoices: (items) => {
      for (const { ingredientId, offerKey, value } of items) (db.offerChoices[ingredientId] ??= {})[offerKey] = value;
    },
    savePlan: (days) => { db.plan = applyChanges(db.plan, Object.fromEntries(days.map(({ day, ...fields }) => [day, fields]))); },
    saveLocked: (weeks) => { for (const { weekStart, value } of weeks) db.locked[weekStart] = value; },
    saveChecked: setWeekValues("checked"),
    saveExtras: setWeekValues("extras"),
    ensureIngredients: (names) => names.map((name) => {
      const found = Object.values(db.ingredients).find((ingredient) => ingredient.name === name);
      const ingredient = found ?? makeIngredient({ id: `id-${name}`, name });
      db.ingredients[ingredient.id] = ingredient;
      return ingredient;
    }),
    saveRecipe: (recipe) => { db.recipes[recipe.id] = recipe; },
    suspendRecipe: (id) => { db.recipes[id].suspended = true; },
    deleteRecipe: (id) => { delete db.recipes[id]; db.plan = removeRecipe(db.plan, id); },
    importRecipe: () => { db.recipes.imported = makeRecipe({ id: "imported" }); return { id: "imported", name: "imported" }; },
    createIngredient: (ingredient) => { db.ingredients[ingredient.id] = ingredient; },
    updateIngredient: (id, changes) => { db.ingredients[id] = withChanges(db.ingredients[id], changes); },
    mergeIngredient: (fromId, intoId, { recipes: changed, changes }) => {
      Object.assign(db.recipes, byId(changed));
      db.ingredients[intoId] = withChanges(db.ingredients[intoId], changes);
      delete db.ingredients[fromId];
    },
    deleteIngredient: (id) => { delete db.ingredients[id]; },
  };

  const api = Object.fromEntries(Object.entries(functions).map(([name, respond]) => [name, async (...args) => {
    const call = { name, args: copy(args) };
    calls.push(call);
    const error = failure(call);
    if (error) throw error;
    // Like a real server: the answer is what was there when the request came in, however long it takes.
    const answer = copy(respond(...copy(args)) ?? null);
    await holds[name];
    return answer;
  }]));

  return {
    api,
    db,
    calls: (name) => calls.filter((call) => call.name === name).map((call) => call.args),
    failWith(next) { failure = typeof next === "function" ? next : () => next; },
    // Keeps answers to a call back until the returned function is called.
    hold(name) {
      let release;
      holds[name] = new Promise((resolve) => { release = resolve; });
      return () => { delete holds[name]; release(); };
    },
  };
}

export function createStorage(initial = {}) {
  const items = { ...initial };
  return {
    items,
    getItem: (key) => items[key] ?? null,
    setItem: (key, value) => { items[key] = value; },
    removeItem: (key) => { delete items[key]; },
  };
}
