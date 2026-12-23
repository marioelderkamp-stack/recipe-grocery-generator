// Supabase read/write helpers shared across the app.

import { supabase } from "./supabaseClient";

// Hands a recipe URL or pasted recipe text to the import-recipe edge
// function, which asks Claude to extract it into Kookplan's own shape and
// writes it server-side. Throws with the edge function's own Dutch error
// message (bad url, over the daily AI-import cap, invalid extraction, etc.)
// so the caller can show it directly rather than a generic failure.
export async function importRecipeFromAi({ url, text }) {
  const { data, error } = await supabase.functions.invoke("import-recipe", { body: { url, text } });
  if (error) {
    // supabase-js only gives the HTTP status on a non-2xx response, not the
    // JSON body we actually return the Dutch error message in — fetch it
    // ourselves from the underlying response when available.
    const detail = await error.context?.json?.().catch(() => null);
    throw new Error(detail?.error || error.message);
  }
  if (!data?.success) throw new Error(data?.error || "onbekende fout bij importeren");
  return data.recipe;
}

export async function fetchRecipesFromDb() {
  const { data, error } = await supabase
    .from("recipes")
    .select("id,name,tag,instructions,prep_minutes,suspended,course,side_recommended,created_at,recipe_ingredients(quantity,sort_order,flexible,ingredients(id,name,veg_group))")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data.map((r) => {
    const sorted = [...r.recipe_ingredients].sort((a, b) => a.sort_order - b.sort_order);
    const flexRow = sorted.find((ri) => ri.flexible);
    return {
      id: r.id,
      name: r.name,
      tag: r.tag,
      instructions: r.instructions,
      prepMinutes: r.prep_minutes,
      suspended: r.suspended,
      course: r.course,
      sideRecommended: r.side_recommended,
      ingredients: sorted.map((ri) => [ri.ingredients.name, ri.quantity]),
      // The one ingredient this recipe allows swapping for another in the
      // same veg_group (e.g. broccoli <-> bloemkool) — null for a recipe
      // with no flexible row. See updateDayVegOverride for where a chosen
      // swap actually gets stored.
      flexVeg: flexRow ? { ingredientId: flexRow.ingredients.id, name: flexRow.ingredients.name, vegGroup: flexRow.ingredients.veg_group } : null,
    };
  });
}

// Every ingredient that belongs to a veg_group, i.e. every option a flexible
// recipe row could be swapped to — grouped by that veg_group so the planner
// can offer "the other members of this recipe's group" as alternatives.
export async function fetchVegGroups() {
  const { data, error } = await supabase.from("ingredients").select("id,name,veg_group").not("veg_group", "is", null);
  if (error) throw error;
  const groups = {};
  data.forEach((i) => { (groups[i.veg_group] ||= []).push({ id: i.id, name: i.name }); });
  return groups;
}

// Finds or creates ingredient rows for the given names, returning a name -> id map.
export async function resolveIngredientIds(names) {
  const uniqueNames = [...new Set(names)];
  if (uniqueNames.length === 0) return new Map();
  const { data: existing, error: selErr } = await supabase.from("ingredients").select("id,name").in("name", uniqueNames);
  if (selErr) throw selErr;
  const map = new Map(existing.map((i) => [i.name, i.id]));
  const missing = uniqueNames.filter((n) => !map.has(n));
  if (missing.length > 0) {
    const { data: inserted, error: insErr } = await supabase.from("ingredients").insert(missing.map((name) => ({ name }))).select("id,name");
    if (insErr) throw insErr;
    inserted.forEach((i) => map.set(i.name, i.id));
  }
  return map;
}

export async function fetchIngredientsData() {
  const [ingRows, riRows, availRows, recurringRows] = await Promise.all([
    supabase.from("ingredients").select("id,name,recipes_per_unit,aisle_category").order("name", { ascending: true }),
    supabase.from("recipe_ingredients").select("ingredient_id"),
    supabase.from("ingredient_availability").select("ingredient_id,supermarket_id,status"),
    supabase.from("recurring_items").select("ingredient_id,interval_weeks"),
  ]);
  if (ingRows.error) throw ingRows.error;
  if (riRows.error) throw riRows.error;
  if (availRows.error) throw availRows.error;

  const usageCounts = {};
  riRows.data.forEach((row) => { usageCounts[row.ingredient_id] = (usageCounts[row.ingredient_id] || 0) + 1; });

  const availability = {};
  availRows.data.forEach((row) => {
    if (!availability[row.ingredient_id]) availability[row.ingredient_id] = {};
    availability[row.ingredient_id][row.supermarket_id] = row.status;
  });

  const recurringWeeks = {};
  if (!recurringRows.error) {
    recurringRows.data.forEach((row) => { recurringWeeks[row.ingredient_id] = row.interval_weeks; });
  }
  const ingredients = ingRows.data.map((i) => ({ ...i, recurring_interval_weeks: recurringWeeks[i.id] ?? null }));

  return { ingredients, usageCounts, availability };
}

export async function createIngredient(name) {
  const { data, error } = await supabase.from("ingredients").insert({ name }).select("id,name").single();
  if (error) throw error;
  return data;
}

// Renames an ingredient. If the new name collides with an existing ingredient
// (unique constraint), returns { collision: true } instead of throwing, so the
// caller can offer a merge; any other error is rethrown.
export async function renameIngredient(id, newName) {
  const { error } = await supabase.from("ingredients").update({ name: newName }).eq("id", id);
  if (error) {
    if (error.code === "23505") return { collision: true };
    throw error;
  }
  return { collision: false };
}

// Repoints every reference from one ingredient onto another, then deletes the
// old row. ingredient_availability rows for the old ingredient cascade-delete
// automatically (ON DELETE CASCADE), so they don't need handling here.
export async function mergeIngredient(fromId, intoId) {
  const { error: riErr } = await supabase.from("recipe_ingredients").update({ ingredient_id: intoId }).eq("ingredient_id", fromId);
  if (riErr) throw riErr;
  const { error: gcErr } = await supabase.from("grocery_checked").update({ ingredient_id: intoId }).eq("ingredient_id", fromId);
  if (gcErr) throw gcErr;

  // recurring_items has one row per ingredient (PK on ingredient_id) — only
  // repoint fromId's row if intoId isn't already tracked, otherwise intoId's
  // row wins and fromId's is dropped by the cascade-delete below.
  const { data: intoRecurring, error: intoRecurringErr } = await supabase.from("recurring_items").select("ingredient_id").eq("ingredient_id", intoId).maybeSingle();
  if (intoRecurringErr) throw intoRecurringErr;
  if (!intoRecurring) {
    const { error: recurringErr } = await supabase.from("recurring_items").update({ ingredient_id: intoId }).eq("ingredient_id", fromId);
    if (recurringErr) throw recurringErr;
  }

  const { error: delErr } = await supabase.from("ingredients").delete().eq("id", fromId);
  if (delErr) throw delErr;
}

// Only safe to call when the ingredient has zero recipe_ingredients rows —
// the DB itself enforces this (ON DELETE RESTRICT), so callers should check
// the usage count first and hide/disable the action rather than rely on this
// throwing.
export async function deleteIngredient(id) {
  const { error } = await supabase.from("ingredients").delete().eq("id", id);
  if (error) throw error;
}

// Keeps a recipe out of the automatic weekly generator until it's edited
// again (updateRecipe clears this flag on every save).
export async function suspendRecipe(id) {
  const { error } = await supabase.from("recipes").update({ suspended: true }).eq("id", id);
  if (error) throw error;
}

export async function setIngredientAvailability(ingredientId, supermarketId, status) {
  const { error } = await supabase
    .from("ingredient_availability")
    .upsert({ ingredient_id: ingredientId, supermarket_id: supermarketId, status }, { onConflict: "ingredient_id,supermarket_id" });
  if (error) throw error;
}

// How many recipe-uses one typical purchase of this ingredient covers — see
// lib.js's isRegular for how this decides whether it starts crossed off.
export async function setIngredientRecipesPerUnit(ingredientId, recipesPerUnit) {
  const { error } = await supabase.from("ingredients").update({ recipes_per_unit: recipesPerUnit }).eq("id", ingredientId);
  if (error) throw error;
}

// Which aisle this ingredient sorts into on the grocery list (or null for
// "doesn't matter" — dairy, frozen, household items) — see lib.js's
// AISLE_ORDER/compareByAisle for how this drives Lijst/Winkel ordering.
export async function setIngredientAisleCategory(ingredientId, aisleCategory) {
  const { error } = await supabase.from("ingredients").update({ aisle_category: aisleCategory }).eq("id", ingredientId);
  if (error) throw error;
}

// Household staples bought on a fixed weekly cadence (boter, koffie, wc
// papier...) rather than driven by a recipe — see lib.js's isRecurringDue.

export async function fetchRecurringItems() {
  const { data, error } = await supabase.from("recurring_items").select("ingredient_id,interval_weeks,last_bought_week,ingredients(name)");
  if (error) throw error;
  return data;
}

// Only touches interval_weeks — on an existing row this leaves
// last_bought_week untouched, on a brand new one it stays null (due
// immediately, on the assumption a freshly-tracked item isn't already
// known to be in stock).
export async function upsertRecurringItem(ingredientId, intervalWeeks) {
  const { error } = await supabase
    .from("recurring_items")
    .upsert({ ingredient_id: ingredientId, interval_weeks: intervalWeeks }, { onConflict: "ingredient_id" });
  if (error) throw error;
}

export async function markRecurringItemBought(ingredientId, weekStart) {
  const { error } = await supabase.from("recurring_items").update({ last_bought_week: weekStart }).eq("ingredient_id", ingredientId);
  if (error) throw error;
}

export async function removeRecurringItem(ingredientId) {
  const { error } = await supabase.from("recurring_items").delete().eq("ingredient_id", ingredientId);
  if (error) throw error;
}

// One-off items added directly to a specific week's list from Lijst's "voeg
// item toe" bar, rather than coming from a planned recipe or a recurring
// staple. Upserting is idempotent, so adding the same item to the same week
// twice is harmless.
export async function addGroceryOverride(weekStart, ingredientId) {
  const { error } = await supabase
    .from("grocery_overrides")
    .upsert({ week_start: weekStart, ingredient_id: ingredientId, action: "include" }, { onConflict: "week_start,ingredient_id" });
  if (error) throw error;
}

export async function removeGroceryOverride(weekStart, ingredientId) {
  const { error } = await supabase
    .from("grocery_overrides")
    .delete()
    .eq("week_start", weekStart)
    .eq("ingredient_id", ingredientId);
  if (error) throw error;
}

// A planned day's own "aantal personen" — only meaningful on a day that
// already has a plan_days row (a recipe assigned), so this is always an
// update against an existing row, never an upsert.
export async function updateDayPersons(day, persons) {
  const { error } = await supabase.from("plan_days").update({ persons }).eq("day", day);
  if (error) throw error;
}

// A day's own side dish (soup/salad/sushi...) — set independently per
// calendar day, unlike its main (which a tweede dag shares with its cook
// day until explicitly diverged). A tweede dag choosing its own side often
// has no plan_days row yet at all (its main is purely inherited), so this
// upserts rather than only updating; on an existing row this still only
// ever touches side_recipe_id, leaving recipe_id/persons untouched. Pass
// null to clear it.
export async function updateDaySide(day, sideRecipeId) {
  const { error } = await supabase.from("plan_days").upsert({ day, side_recipe_id: sideRecipeId }, { onConflict: "day" });
  if (error) throw error;
}

// A side's own "aantal personen" — same upsert reasoning as updateDaySide
// above, since a tweede dag choosing its own side may not have a plan_days
// row yet.
export async function updateDaySidePersons(day, persons) {
  const { error } = await supabase.from("plan_days").upsert({ day, side_persons: persons }, { onConflict: "day" });
  if (error) throw error;
}

// Whether this day's own dish is a "2-daagse variant" spanning into the next
// calendar day too. Only ever toggled on a day that already has its own
// recipe (a plan_days row already exists), so this is always an update, like
// updateDayPersons.
export async function updateDayTwoDay(day, value) {
  const { error } = await supabase.from("plan_days").update({ two_day: value }).eq("day", day);
  if (error) throw error;
}

// Swaps this day's own recipe's flexible vegetable (e.g. broccoli ->
// bloemkool) for the shopping list and the ingredient line shown here —
// the recipe itself, and every other day/week that uses it, stays
// untouched. Pass null to go back to the recipe's own default. Same
// "already has its own plan_days row" reasoning as updateDayPersons, so
// this is always an update.
export async function updateDayVegOverride(day, ingredientId) {
  const { error } = await supabase.from("plan_days").update({ veg_override_ingredient_id: ingredientId }).eq("day", day);
  if (error) throw error;
}
