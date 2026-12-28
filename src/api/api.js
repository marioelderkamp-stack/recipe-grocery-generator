// Everything the app reads from and writes to Supabase, in terms of the app's own objects.

import { PostgrestClient } from "@supabase/postgrest-js";
import { EMPTY_DAY } from "../lib/plan.js";
import {
  INGREDIENT_SELECT, OFFER_SELECT, PLAN_SELECT, RECIPE_SELECT, dateFromDb, dateToDb, dayFieldsToRow, dayToRow,
  ingredientFromRow, ingredientToRow, offerFromRow, planFromRows, recipeFromRow, recipeIngredientRows, recipeToRow,
  stapleToInterval,
} from "./rows.js";

const TIMEOUT_MS = 10_000;
// Reading a web page and having it turned into a recipe takes a while.
const IMPORT_TIMEOUT_MS = 120_000;
// The most rows Supabase returns at once.
const PAGE_SIZE = 1000;

const NAME_TAKEN = "23505";

// `isTemporary` tells a bad connection or an overloaded server, where trying again later makes sense,
// from a request the database turned down.
export class ApiError extends Error {
  constructor(message, { status = 0, code } = {}) {
    super(message);
    this.name = "ApiError";
    this.isTemporary = status === 0 || status === 408 || status === 429 || status >= 500;
    this.isNameTaken = code === NAME_TAKEN;
  }
}

async function run(query) {
  const { data, error, status } = await query;
  if (error) throw new ApiError(error.message, { status, code: error.code });
  return data;
}

async function selectAll(query) {
  const rows = [];
  for (;;) {
    const page = await run(query().range(rows.length, rows.length + PAGE_SIZE - 1));
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

const byId = (items) => Object.fromEntries(items.map((item) => [item.id, item]));

export function createApi({ url, key, householdSecret, fetch = globalThis.fetch }) {
  // The database only accepts changes that carry the household's secret.
  const headers = { apikey: key, "x-household-secret": householdSecret };
  const db = new PostgrestClient(`${url}/rest/v1`, {
    headers: { ...headers, Authorization: `Bearer ${key}` },
    fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout?.(TIMEOUT_MS) }),
    // Retrying is up to state/sync.js, which knows what's still waiting to be sent.
    retry: false,
  });

  const saveAvailability = (ingredientId, availability) => {
    const rows = Object.entries(availability).map(([store, status]) => ({ ingredient_id: ingredientId, supermarket_id: store, status }));
    return rows.length > 0 && run(db.from("ingredient_availability").upsert(rows));
  };
  const saveStaple = (ingredientId, staple) => run(staple
    ? db.from("recurring_items").upsert({ ingredient_id: ingredientId, interval_weeks: stapleToInterval(staple) })
    : db.from("recurring_items").delete().eq("ingredient_id", ingredientId));

  // `changes` holds only what's different; availability per store.
  async function updateIngredient(id, { availability, staple, ...fields }) {
    const row = ingredientToRow(fields);
    if (Object.keys(row).length > 0) await run(db.from("ingredients").update(row).eq("id", id));
    if (availability) await saveAvailability(id, availability);
    if (staple !== undefined) await saveStaple(id, staple);
  }

  const deleteIngredient = (id) => run(db.from("ingredients").delete().eq("id", id));

  return {
    // ---------- Reading ----------

    async load() {
      const [recipes, ingredients, plan, weeks] = await Promise.all([
        selectAll(() => db.from("recipes").select(RECIPE_SELECT).order("id")),
        selectAll(() => db.from("ingredients").select(INGREDIENT_SELECT).order("id")),
        selectAll(() => db.from("plan_days").select(PLAN_SELECT).order("day")),
        selectAll(() => db.from("weeks").select("week_start,locked").order("week_start")),
      ]);
      return {
        recipes: byId(recipes.map(recipeFromRow)),
        ingredients: byId(ingredients.map(ingredientFromRow)),
        plan: planFromRows(plan),
        locked: Object.fromEntries(weeks.map((row) => [dateFromDb(row.week_start), row.locked])),
      };
    },

    // What was crossed off and added by hand, per week: { [weekStart]: { [ingredientId]: boolean } }.
    async loadGroceries(weekStarts) {
      const inWeeks = (query) => query.in("week_start", weekStarts.map(dateToDb)).order("week_start").order("ingredient_id");
      const [checkedRows, extraRows] = await Promise.all([
        selectAll(() => inWeeks(db.from("grocery_checked").select("week_start,ingredient_id,checked"))),
        selectAll(() => inWeeks(db.from("grocery_overrides").select("week_start,ingredient_id").eq("action", "include"))),
      ]);
      const checked = Object.fromEntries(weekStarts.map((weekStart) => [weekStart, {}]));
      const extras = Object.fromEntries(weekStarts.map((weekStart) => [weekStart, {}]));
      for (const row of checkedRows) checked[dateFromDb(row.week_start)][row.ingredient_id] = row.checked;
      for (const row of extraRows) extras[dateFromDb(row.week_start)][row.ingredient_id] = true;
      return { checked, extras };
    },

    // What's on offer, and what was said about it: { [ingredientId]: { [offer key]: boolean } }.
    async loadOffers() {
      const [offerRows, choiceRows] = await Promise.all([
        selectAll(() => db.from("offers").select(OFFER_SELECT).order("ingredient_id").order("store_id").order("product_key")),
        selectAll(() => db.from("offer_choices").select("ingredient_id,offer_key,approved").order("ingredient_id").order("offer_key")),
      ]);
      const offerChoices = {};
      for (const row of choiceRows) (offerChoices[row.ingredient_id] ??= {})[row.offer_key] = row.approved;
      return { offers: offerRows.map(offerFromRow), offerChoices };
    },

    // ---------- The week: safe to send twice, see state/sync.js ----------

    // Every day in one request, so half a week plan is never saved. All rows carry the same fields.
    savePlan: (days) => run(db.from("plan_days").upsert(days.map(dayToRow))),

    saveLocked: (weeks) =>
      run(db.from("weeks").upsert(weeks.map(({ weekStart, value }) => ({ week_start: dateToDb(weekStart), locked: value })))),

    saveChecked: (items) => run(db.from("grocery_checked").upsert(items.map(({ weekStart, ingredientId, value }) =>
      ({ week_start: dateToDb(weekStart), ingredient_id: ingredientId, checked: value })))),

    async saveExtras(items) {
      const added = items.filter(({ value }) => value);
      if (added.length > 0) {
        await run(db.from("grocery_overrides").upsert(added.map(({ weekStart, ingredientId }) =>
          ({ week_start: dateToDb(weekStart), ingredient_id: ingredientId, action: "include" }))));
      }
      for (const { weekStart, ingredientId } of items.filter(({ value }) => !value)) {
        await run(db.from("grocery_overrides").delete().eq("week_start", dateToDb(weekStart)).eq("ingredient_id", ingredientId));
      }
    },

    // No answer (any more) takes the row away again.
    async saveOfferChoices(items) {
      const said = items.filter(({ value }) => value != null);
      if (said.length > 0) {
        await run(db.from("offer_choices").upsert(said.map(({ ingredientId, offerKey, value }) =>
          ({ ingredient_id: ingredientId, offer_key: offerKey, approved: value }))));
      }
      for (const { ingredientId, offerKey } of items.filter(({ value }) => value == null)) {
        await run(db.from("offer_choices").delete().eq("ingredient_id", ingredientId).eq("offer_key", offerKey));
      }
    },

    // ---------- Recipes ----------

    // Finds or creates ingredients by name and returns them.
    async ensureIngredients(names) {
      if (names.length === 0) return [];
      const rows = await run(db.from("ingredients")
        .upsert(names.map((name) => ({ name })), { onConflict: "name" }).select(INGREDIENT_SELECT));
      return rows.map(ingredientFromRow);
    },

    // The new ingredient rows are written before the old ones are cleared away, so a connection that
    // drops halfway never leaves a recipe without ingredients.
    async saveRecipe(recipe, { isNew }) {
      await run(db.from("recipes").upsert(recipeToRow(recipe)));
      try {
        await run(db.from("recipe_ingredients").upsert(recipeIngredientRows(recipe)));
        const kept = recipe.ingredients.map(({ ingredientId }) => ingredientId);
        await run(db.from("recipe_ingredients").delete().eq("recipe_id", recipe.id).not("ingredient_id", "in", `(${kept})`));
      } catch (error) {
        if (isNew) await db.from("recipes").delete().eq("id", recipe.id);
        throw error;
      }
    },

    suspendRecipe: (id) => run(db.from("recipes").update({ suspended: true }).eq("id", id)),

    async deleteRecipe(id) {
      await run(db.from("plan_days").update({ side_recipe_id: null, side_persons: null }).eq("side_recipe_id", id));
      await run(db.from("plan_days").update(dayFieldsToRow(EMPTY_DAY)).eq("recipe_id", id));
      await run(db.from("recipes").delete().eq("id", id));
    },

    // Hands a link or a pasted text to the import-recipe function, which has Claude turn it into a recipe
    // and saves it. Its own error messages are in Dutch and meant to be shown.
    async importRecipe(input) {
      let response;
      try {
        response = await fetch(`${url}/functions/v1/import-recipe`, {
          method: "POST",
          // The function's gateway takes a JWT as bearer token; the newer keys aren't one.
          headers: { ...headers, "Content-Type": "application/json", ...(!key.startsWith("sb_") && { Authorization: `Bearer ${key}` }) },
          body: JSON.stringify(input),
          signal: AbortSignal.timeout?.(IMPORT_TIMEOUT_MS),
        });
      } catch {
        throw new ApiError("Geen verbinding — probeer het zo nog eens.");
      }
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new ApiError(result?.error ?? "Importeren lukte niet — probeer het zo nog eens.", { status: response.status });
      }
      return result.recipe;
    },

    // ---------- Ingredients ----------

    async createIngredient(ingredient) {
      await run(db.from("ingredients").upsert({ id: ingredient.id, ...ingredientToRow(ingredient) }));
      await saveAvailability(ingredient.id, ingredient.availability);
      if (ingredient.staple) await saveStaple(ingredient.id, ingredient.staple);
    },

    updateIngredient,
    deleteIngredient,

    // Points everything that uses one ingredient at another, then deletes it. Where both have something on
    // record for the same week the one that stays wins. `recipes` are the affected recipes and `changes` what
    // the one that stays takes over, both worked out beforehand.
    async mergeIngredient(fromId, intoId, { recipes, changes }) {
      if (recipes.length > 0) await run(db.from("recipe_ingredients").upsert(recipes.flatMap(recipeIngredientRows)));
      await run(db.from("recipe_ingredients").delete().eq("ingredient_id", fromId));
      await run(db.from("plan_days").update({ veg_override_ingredient_id: intoId }).eq("veg_override_ingredient_id", fromId));
      for (const table of ["grocery_checked", "grocery_overrides", "offer_choices"]) {
        const weeks = await run(db.from(table).select().eq("ingredient_id", fromId));
        if (weeks.length > 0) {
          await run(db.from(table).upsert(weeks.map((row) => ({ ...row, ingredient_id: intoId })), { ignoreDuplicates: true }));
        }
      }
      await updateIngredient(intoId, changes);
      await deleteIngredient(fromId);
    },
  };
}
