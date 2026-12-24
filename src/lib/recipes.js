import { compareByName, findByName, cleanName } from "./ingredients.js";
import { addQuantities, normalizeQuantity, toPerPerson, toReferenceSix } from "./quantities.js";

export const RECIPE_NAME_MAX_LENGTH = 30;
export const TAGS = { veg: "Vegetarisch", vlees: "Vlees", vis: "Vis" };
export const COURSES = { main: "Hoofdgerecht", side: "Bijgerecht" };

export const isSide = (recipe) => recipe.course === "side";

// Matches on the name first, then on ingredients, so "andijvie" also answers "wat kan ik met andijvie?".
export function searchRecipes(recipes, query, ingredients) {
  const wanted = query.trim().toLowerCase();
  const inName = (recipe) => recipe.name.toLowerCase().includes(wanted);
  const inIngredients = (recipe) =>
    recipe.ingredients.some(({ ingredientId }) => ingredients[ingredientId]?.name.toLowerCase().includes(wanted));
  return recipes
    .filter((recipe) => inName(recipe) || inIngredients(recipe))
    .sort((a, b) => inName(b) - inName(a) || compareByName(a, b));
}

// Picks a recipe at random, avoiding every group in `avoid` as long as something is left to choose from.
// The groups are in order of importance: the last one is given up first.
export function pickRandom(recipes, avoid, random = Math.random) {
  for (let kept = avoid.length; kept >= 0; kept--) {
    const candidates = recipes.filter(({ id }) => !avoid.slice(0, kept).some((ids) => ids.has(id)));
    if (candidates.length > 0) return candidates[Math.floor(random() * candidates.length)];
  }
  return null;
}

// ---------- Interchangeable vegetables ----------

// A recipe can mark one ingredient as `flexible`: any vegetable in the same group will do (broccoli,
// bloemkool, sperziebonen…), and a planned day can choose a different one.
export function vegetableChoices(recipe, ingredients) {
  const flexible = recipe.ingredients.find((row) => row.flexible);
  const group = flexible && ingredients[flexible.ingredientId]?.vegGroup;
  if (!group) return null;
  return {
    defaultId: flexible.ingredientId,
    options: Object.values(ingredients).filter(({ vegGroup }) => vegGroup === group).sort(compareByName),
  };
}

// The recipe's ingredients as they are cooked on a day that may have chosen a different vegetable.
export function ingredientsWith(recipe, vegOverrideId, ingredients) {
  const choices = vegOverrideId && vegetableChoices(recipe, ingredients);
  if (!choices?.options.some(({ id }) => id === vegOverrideId)) return recipe.ingredients;
  return recipe.ingredients.map((row) =>
    (row.ingredientId === choices.defaultId ? { ...row, ingredientId: vegOverrideId } : row));
}

// ---------- Merging two ingredients ----------

// Replaces one ingredient by another in every recipe. A recipe that has both gets a single row with the
// amounts added up; where the units differ that's impossible, and the recipe ends up in `blocked`.
export function replaceIngredient(recipes, fromId, intoId) {
  const changed = [];
  const blocked = [];
  for (const recipe of Object.values(recipes)) {
    const from = recipe.ingredients.find((row) => row.ingredientId === fromId);
    if (!from) continue;
    const into = recipe.ingredients.find((row) => row.ingredientId === intoId);
    const quantity = into ? addQuantities(into.quantity, from.quantity) : from.quantity;
    if (!quantity) { blocked.push(recipe); continue; }
    const merged = { ingredientId: intoId, quantity, flexible: from.flexible || Boolean(into?.flexible) };
    const rows = into ? recipe.ingredients.filter((row) => row !== from) : recipe.ingredients;
    changed.push({ ...recipe, ingredients: rows.map((row) => (row === (into ?? from) ? merged : row)) });
  }
  return { changed, blocked };
}

// ---------- The recipe form ----------

// A draft holds what's in the form's fields: text, with amounts "voor 6 personen". Rows carry their own
// key so that removing one doesn't shuffle the others.
let lastKey = 0;
export const emptyRow = () => ({ key: ++lastKey, name: "", quantity: "", flexible: false });

export const emptyDraft = () => ({
  id: null, name: "", tag: "veg", course: "main", sideRecommended: false, suspended: false,
  prepMinutes: "", instructions: "", rows: [emptyRow()],
});

export const draftOf = ({ ingredients: rows, ...recipe }, ingredients) => ({
  ...recipe,
  prepMinutes: String(recipe.prepMinutes ?? ""),
  rows: rows.map(({ ingredientId, quantity, flexible }) => ({
    ...emptyRow(), name: ingredients[ingredientId]?.name ?? "", quantity: toReferenceSix(quantity), flexible,
  })),
});

// Reads a draft back into a recipe. An ingredient that doesn't exist yet has no `ingredientId`, only a
// name; it's created on saving. Returns { recipe } or { errors }, with one message per field of the draft.
export function readDraft(draft, ingredients) {
  const errors = {};
  const name = cleanName(draft.name);
  if (!name) errors.name = "Geef het recept een naam.";
  else if (name.length > RECIPE_NAME_MAX_LENGTH) errors.name = `Naam is te lang — maximaal ${RECIPE_NAME_MAX_LENGTH} tekens.`;

  const prepMinutes = Number(draft.prepMinutes);
  if (!Number.isInteger(prepMinutes) || prepMinutes < 1) errors.prepMinutes = "Vul een bereidingstijd in (hele minuten).";

  const rows = [];
  const fail = (message) => { errors.rows ??= message; };
  for (const row of draft.rows) {
    const typedName = cleanName(row.name);
    const typedQuantity = row.quantity.trim();
    if (!typedName && !typedQuantity) continue;
    const known = findByName(ingredients, typedName);
    const ingredientName = known?.name ?? typedName;
    const quantity = normalizeQuantity(typedQuantity);
    if (!typedName) fail(`Bij ${typedQuantity} staat nog geen ingrediënt.`);
    else if (!quantity) fail(`${typedQuantity ? `"${typedQuantity}"` : "Geen hoeveelheid"} bij ${ingredientName} — gebruik een getal + g, ml of st, bijv. 300g, 45ml of 3st.`);
    else if (rows.some((other) => other.name.toLowerCase() === ingredientName.toLowerCase())) fail(`${ingredientName} staat er twee keer in — tel de hoeveelheden bij elkaar op.`);
    else {
      rows.push({
        ingredientId: known?.id ?? null, name: ingredientName, quantity: toPerPerson(quantity),
        flexible: Boolean(row.flexible && known?.vegGroup),
      });
    }
  }
  if (rows.length === 0) fail("Voeg minstens één ingrediënt toe.");

  if (Object.keys(errors).length > 0) return { errors };
  return {
    recipe: {
      id: draft.id, name, tag: draft.tag, course: draft.course, prepMinutes,
      sideRecommended: draft.course === "main" && draft.sideRecommended,
      suspended: draft.suspended, instructions: draft.instructions.trim(), ingredients: rows,
    },
  };
}
