// The week plan. `plan` maps a calendar day to what's planned on it; every function here returns a new
// plan and leaves the old one alone.
//
// Each day plans its own dish. A day marked `twoDay` cooks for two evenings: the next day eats the same
// meal ("Tweede dag") as long as it has no dish of its own. That never crosses into the next week, since
// every week has its own shopping list. A side dish belongs to one evening and is never passed on.

import { addDays, weekDays, weekStartOf, weekdayOf } from "./dates.js";
import { isSide, pickRandom } from "./recipes.js";

export const EMPTY_DAY = Object.freeze({
  recipeId: null, persons: null, twoDay: false, vegOverrideId: null, sideRecipeId: null, sidePersons: null,
});
const NO_SIDE = { sideRecipeId: null, sidePersons: null };

// This household eats with three. `persons` is only stored once somebody changes it.
export const EVENING_PERSONS = 3;

export const dayOf = (plan, day) => ({ ...EMPTY_DAY, ...plan[day] });

const isSunday = (day) => weekdayOf(day) === 0;
export const canSpanTwoDays = (day) => weekdayOf(day) !== 6;

// What's on the table on a day: its own dish, or the one from the day before. `cookDay` is the day the
// dish is planned on, which is where changes to it belong.
export function mealOn(plan, day) {
  const previous = addDays(day, -1);
  const cookDay = dayOf(plan, day).recipeId ? day
    : !isSunday(day) && dayOf(plan, previous).twoDay && dayOf(plan, previous).recipeId ? previous
      : null;
  if (!cookDay) return null;
  const { recipeId, persons, twoDay, vegOverrideId } = dayOf(plan, cookDay);
  return { cookDay, recipeId, twoDay, vegOverrideId, persons: persons ?? EVENING_PERSONS * (twoDay ? 2 : 1) };
}

export function sideOn(plan, day) {
  const { sideRecipeId, sidePersons } = dayOf(plan, day);
  return sideRecipeId && mealOn(plan, day) ? { recipeId: sideRecipeId, persons: sidePersons ?? EVENING_PERSONS } : null;
}

// Everything cooked in a week: each dish once, however many evenings it covers.
export const dishesOf = (plan, weekStart) => weekDays(weekStart).flatMap((day) => {
  const meal = mealOn(plan, day);
  const side = sideOn(plan, day);
  return [...(meal?.cookDay === day ? [meal] : []), ...(side ? [side] : [])];
});

function change(plan, changes) {
  const next = applyChanges(plan, changes);
  // A side goes with a meal, so it disappears along with it, also on the second evening.
  for (const day of Object.keys(changes).flatMap((changed) => [changed, addDays(changed, 1)])) {
    if (dayOf(next, day).sideRecipeId && !mealOn(next, day)) next[day] = { ...next[day], ...NO_SIDE };
  }
  return next;
}

// The day before stops covering this one once this one has a dish of its own.
const detach = (plan, day) => (!isSunday(day) && dayOf(plan, addDays(day, -1)).twoDay
  ? { [addDays(day, -1)]: { twoDay: false } } : {});

// ---------- Changes to a single day ----------

export function setDish(plan, day, recipeId) {
  const own = dayOf(plan, day);
  if (own.recipeId === recipeId) return plan;
  return change(plan, {
    ...detach(plan, day),
    // Replacing a dish keeps the number of people and the side; an empty day starts from scratch.
    [day]: { ...(mealOn(plan, day) ? null : EMPTY_DAY), recipeId, vegOverrideId: null },
  });
}

export const removeDish = (plan, day) => change(plan, { [day]: EMPTY_DAY });

// Turning it on hands the next day over to this dish, replacing whatever was planned there.
export const setTwoDay = (plan, day, twoDay) =>
  change(plan, { [day]: { twoDay }, ...(twoDay && { [addDays(day, 1)]: EMPTY_DAY }) });

export const setSide = (plan, day, recipeId) => change(plan, { [day]: { sideRecipeId: recipeId } });
export const removeSide = (plan, day) => change(plan, { [day]: NO_SIDE });

const atLeastOne = (persons) => Math.max(1, Math.round(persons));
export const setPersons = (plan, day, persons) =>
  change(plan, { [mealOn(plan, day).cookDay]: { persons: atLeastOne(persons) } });
export const setSidePersons = (plan, day, persons) => change(plan, { [day]: { sidePersons: atLeastOne(persons) } });
export const setVegetable = (plan, day, ingredientId) =>
  change(plan, { [mealOn(plan, day).cookDay]: { vegOverrideId: ingredientId } });

// ---------- Dragging ----------

// Two days trade dishes; how many people eat, the sides and the second evening stay with the day. Dropped
// on an empty day there's nothing to trade, so the whole meal moves.
export function moveDish(plan, from, to) {
  const source = dayOf(plan, from);
  const target = mealOn(plan, to);
  if (!source.recipeId || from === to || target?.cookDay === from) return plan;
  if (target) {
    return change(plan, {
      ...(target.cookDay !== to && detach(plan, to)),
      [from]: { recipeId: target.recipeId, vegOverrideId: target.vegOverrideId },
      [to]: { recipeId: source.recipeId, vegOverrideId: source.vegOverrideId },
    });
  }
  // The second evening comes along if there's room for it.
  const after = addDays(to, 1);
  const twoDay = source.twoDay && canSpanTwoDays(to) && (after === from || !mealOn(plan, after));
  return change(plan, {
    [from]: EMPTY_DAY,
    [to]: { ...source, twoDay, persons: twoDay === source.twoDay ? source.persons : null },
  });
}

export function moveSide(plan, from, to) {
  const { sideRecipeId, sidePersons } = dayOf(plan, from);
  const target = dayOf(plan, to);
  if (!sideRecipeId || from === to || !mealOn(plan, to)) return plan;
  return change(plan, target.sideRecipeId
    ? { [from]: { sideRecipeId: target.sideRecipeId }, [to]: { sideRecipeId } }
    : { [from]: NO_SIDE, [to]: { sideRecipeId, sidePersons } });
}

// ---------- Picking at random ----------

const usableMains = (recipes) => recipes.filter((recipe) => !recipe.suspended && !isSide(recipe));
const usableSides = (recipes) => recipes.filter((recipe) => !recipe.suspended && isSide(recipe));
export const canGenerate = (recipes) => usableMains(recipes).length > 0;

// Sunday has time for something slow; Tuesday and Thursday have to be quick.
const LONG_FROM_MINUTES = 40;
export function suitsWeekday(recipe, weekday) {
  if (weekday === 0) return recipe.prepMinutes >= LONG_FROM_MINUTES;
  if (weekday === 2 || weekday === 4) return recipe.prepMinutes < LONG_FROM_MINUTES;
  return true;
}

const recipesOn = (plan, days) =>
  new Set(days.flatMap((day) => [dayOf(plan, day).recipeId, dayOf(plan, day).sideRecipeId]).filter(Boolean));
const recentlyEaten = (plan, weekStart) =>
  recipesOn(plan, Array.from({ length: 21 }, (_, i) => addDays(weekStart, -1 - i)));

// Fills the whole week with something new for every day. The number of people a day was set to stays,
// except where it was for two evenings.
export function generateWeek(plan, weekStart, recipes, random = Math.random) {
  const mains = usableMains(recipes);
  if (mains.length === 0) return plan;
  const recent = recentlyEaten(plan, weekStart);
  const chosen = new Set();
  const pick = (candidates) => {
    const recipe = pickRandom(candidates, [chosen, recent], random);
    if (recipe) chosen.add(recipe.id);
    return recipe;
  };
  const changes = {};
  weekDays(weekStart).forEach((day, weekday) => {
    // Rather a dish that doesn't suit the day than the same one twice in a week.
    const suitable = mains.filter((recipe) => suitsWeekday(recipe, weekday) && !chosen.has(recipe.id));
    const dish = pick(suitable.length > 0 ? suitable : mains);
    const side = dish.sideRecommended ? pick(usableSides(recipes)) : null;
    const { persons, twoDay, sidePersons } = dayOf(plan, day);
    changes[day] = {
      ...EMPTY_DAY, recipeId: dish.id, persons: twoDay ? null : persons,
      ...(side && { sideRecipeId: side.id, sidePersons }),
    };
  });
  return change(plan, changes);
}

// The dice next to a day: a different dish that's not on elsewhere this week, with a side only if the
// recipe asks for one.
export function rerollDish(plan, day, recipes, random = Math.random) {
  const elsewhere = recipesOn(plan, weekDays(weekStartOf(day)).filter((other) => other !== day));
  const recent = recentlyEaten(plan, weekStartOf(day));
  const current = new Set([mealOn(plan, day)?.recipeId]);
  const dish = pickRandom(usableMains(recipes), [current, elsewhere, recent], random);
  if (!dish) return plan;
  const side = dish.sideRecommended ? pickRandom(usableSides(recipes), [elsewhere, recent], random) : null;
  const next = setDish(plan, day, dish.id);
  return side ? setSide(next, day, side.id) : removeSide(next, day);
}

export function rerollSide(plan, day, recipes, random = Math.random) {
  const elsewhere = recipesOn(plan, weekDays(weekStartOf(day)).filter((other) => other !== day));
  const current = new Set([dayOf(plan, day).sideRecipeId]);
  const side = pickRandom(usableSides(recipes), [current, elsewhere, recentlyEaten(plan, weekStartOf(day))], random);
  return side ? setSide(plan, day, side.id) : plan;
}

// ---------- Bookkeeping ----------

export const isPlannedFrom = (plan, today, recipeId) => Object.entries(plan)
  .some(([day, planned]) => day >= today && [planned.recipeId, planned.sideRecipeId].includes(recipeId));

export const removeRecipe = (plan, recipeId) => Object.keys(plan).reduce((next, day) => {
  if (dayOf(next, day).recipeId === recipeId) return removeDish(next, day);
  if (dayOf(next, day).sideRecipeId === recipeId) return removeSide(next, day);
  return next;
}, plan);

export const applyChanges = (plan, changes) => ({
  ...plan,
  ...Object.fromEntries(Object.entries(changes).map(([day, fields]) => [day, { ...dayOf(plan, day), ...fields }])),
});

// The fields in which `after` differs from `before`, per day: { [day]: { field: value } }.
export function planChanges(before, after) {
  const changes = {};
  for (const day of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[day] === after[day]) continue;
    const [was, is] = [dayOf(before, day), dayOf(after, day)];
    const fields = Object.keys(EMPTY_DAY).filter((field) => was[field] !== is[field]);
    if (fields.length > 0) changes[day] = Object.fromEntries(fields.map((field) => [field, is[field]]));
  }
  return changes;
}
