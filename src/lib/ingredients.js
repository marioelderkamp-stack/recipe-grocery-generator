// What the app knows about an ingredient besides the recipes it's in:
//   aisleCategory   where it is in the shop, which orders the lists
//   recipesPerUnit  how many recipes one purchase lasts
//   staple          "usual" or "suggestion" if it's on the list every week, whatever is being cooked
//   availability    per shop, see stores.js
//   vegGroup        vegetables in the same group can stand in for each other, see recipes.js

// In walking order. Anything without a category (dairy, frozen, household) comes after these.
export const AISLES = {
  fruit: "Fruit",
  groente: "Groente",
  brood: "Brood",
  kruiden: "Kruiden",
  noten: "Noten",
  houdbaar: "Houdbaar",
  kaas_vlees_vis: "Kaas/vlees/vis",
};

const AISLE_ORDER = Object.keys(AISLES);
const aisleRank = ({ aisleCategory }) => {
  const rank = AISLE_ORDER.indexOf(aisleCategory);
  return rank === -1 ? AISLE_ORDER.length : rank;
};
export const compareByName = (a, b) => a.name.localeCompare(b.name, "nl");
export const compareByAisle = (a, b) => aisleRank(a) - aisleRank(b) || compareByName(a, b);

export const STAPLES = { usual: "Gebruikelijk", suggestion: "Suggestie" };

// Something one purchase of which lasts many recipes (salt, olive oil) is presumed to be in the house.
export const REGULAR_THRESHOLD = 3;
export const isRegular = (ingredient) => ingredient.recipesPerUnit > REGULAR_THRESHOLD;

export const cleanName = (name) => name.trim().replace(/\s+/g, " ");
const folded = (name) => cleanName(name).toLowerCase();

// Finds an ingredient by name without letting "Ui" and "ui" become two different things.
export function findByName(ingredients, name) {
  const wanted = folded(name);
  return Object.values(ingredients).find((ingredient) => folded(ingredient.name) === wanted);
}

// Completions for a partly typed name, those starting with it first.
export function suggestNames(ingredients, typed, limit = 6) {
  const query = folded(typed);
  if (!query) return [];
  const startsWith = (ingredient) => folded(ingredient.name).startsWith(query);
  return Object.values(ingredients)
    .filter(({ name }) => folded(name).includes(query) && folded(name) !== query)
    .sort((a, b) => startsWith(b) - startsWith(a) || compareByName(a, b))
    .slice(0, limit)
    .map(({ name }) => name);
}

// `changes` as in updateIngredient: only what's different, and only the shops that are.
export const withChanges = (ingredient, changes) =>
  ({ ...ingredient, ...changes, availability: { ...ingredient.availability, ...changes.availability } });

// ---------- The form and the unlocked row ----------

// A draft holds what's in the fields; the number is text there.
export const emptyIngredient = (name = "") =>
  ({ name, aisleCategory: null, recipesPerUnit: 1, staple: null, vegGroup: null, availability: {} });
export const ingredientDraft = (ingredient) => ({ ...ingredient, recipesPerUnit: String(ingredient.recipesPerUnit) });

// What a draft changes about the ingredient it was made from. A field that's left empty or makes no sense
// keeps what was there.
export function changesIn(draft, ingredient) {
  const typedUnit = Number(draft.recipesPerUnit);
  const read = {
    name: cleanName(draft.name) || ingredient.name,
    aisleCategory: draft.aisleCategory,
    recipesPerUnit: Number.isInteger(typedUnit) && typedUnit >= 1 ? typedUnit : ingredient.recipesPerUnit,
    staple: draft.staple,
  };
  const changes = Object.fromEntries(Object.entries(read).filter(([field, value]) => value !== ingredient[field]));
  const availability = Object.entries(draft.availability).filter(([store, status]) => status !== ingredient.availability[store]);
  return availability.length > 0 ? { ...changes, availability: Object.fromEntries(availability) } : changes;
}

// ---------- Merging two ingredients ----------

// What an ingredient takes over from another that's merged into it: whatever it didn't have itself.
export function inheritance(from, into) {
  const missing = ["aisleCategory", "vegGroup", "staple"].filter((field) => from[field] && !into[field]);
  return {
    ...Object.fromEntries(missing.map((field) => [field, from[field]])),
    availability: Object.fromEntries(Object.entries(from.availability).filter(([store]) => !(store in into.availability))),
  };
}

// ---------- Ingrediënten beheren ----------

export const NO_FILTERS = {
  stores: { lidl: "any", ah: "any", ekoplaza: "any" },
  aisle: "any",
  regularity: "any",
  staple: "any",
  usage: "any",
};

export const countFilters = ({ stores, ...rest }) =>
  [...Object.values(stores), ...Object.values(rest)].filter((value) => value !== "any").length;

const matches = (wanted, actual) => wanted === "any" || wanted === actual;

export function filterIngredients(ingredients, { query, filters, usage }) {
  const wanted = folded(query);
  return Object.values(ingredients)
    .filter((ingredient) =>
      folded(ingredient.name).includes(wanted)
      && Object.entries(filters.stores).every(([store, status]) =>
        matches(status, ingredient.availability[store] ?? "not_available"))
      && matches(filters.aisle, ingredient.aisleCategory ?? "none")
      && matches(filters.regularity, isRegular(ingredient) ? "stock" : "fresh")
      && matches(filters.staple, ingredient.staple ?? "none")
      && matches(filters.usage, usage.get(ingredient.id) ? "used" : "unused"))
    .sort(compareByName);
}

// How many recipes each ingredient is in: ingredient id → number.
export function countUsage(recipes) {
  const usage = new Map();
  for (const { ingredients } of Object.values(recipes)) {
    for (const { ingredientId } of ingredients) usage.set(ingredientId, (usage.get(ingredientId) ?? 0) + 1);
  }
  return usage;
}
