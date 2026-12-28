// The database's rows and the app's own objects, translated both ways.

import { addDays } from "../lib/dates.js";

// Every date in the database is one day early: what's planned on Wednesday 23 December is stored under
// 2026-12-22, and a week that starts on Sunday is stored under the Saturday before it. The first version
// of the app took its dates from UTC, where a Dutch midnight still belongs to the previous day, and all
// history was written that way. Rather than shifting the data under phones that still run an older
// version, the app keeps to that convention; this is the only place that knows about it.
export const dateToDb = (day) => addDays(day, -1);
export const dateFromDb = (date) => addDays(date, 1);

const DAY_COLUMNS = {
  recipeId: "recipe_id",
  persons: "persons",
  twoDay: "two_day",
  vegOverrideId: "veg_override_ingredient_id",
  sideRecipeId: "side_recipe_id",
  sidePersons: "side_persons",
};
export const PLAN_SELECT = ["day", ...Object.values(DAY_COLUMNS)].join();

export const planFromRows = (rows) => Object.fromEntries(rows.map((row) => [
  dateFromDb(row.day),
  Object.fromEntries(Object.entries(DAY_COLUMNS).map(([field, column]) => [field, row[column]])),
]));

export const dayFieldsToRow = (fields) =>
  Object.fromEntries(Object.entries(fields).map(([field, value]) => [DAY_COLUMNS[field], value]));
export const dayToRow = ({ day, ...fields }) => ({ day: dateToDb(day), ...dayFieldsToRow(fields) });

export const RECIPE_SELECT = "id,name,tag,course,instructions,prep_minutes,suspended,side_recommended,"
  + "recipe_ingredients(ingredient_id,quantity,flexible,sort_order)";

export const recipeFromRow = (row) => ({
  id: row.id,
  name: row.name,
  tag: row.tag,
  course: row.course,
  instructions: row.instructions,
  prepMinutes: row.prep_minutes,
  suspended: row.suspended,
  sideRecommended: row.side_recommended,
  ingredients: [...row.recipe_ingredients]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(({ ingredient_id, quantity, flexible }) => ({ ingredientId: ingredient_id, quantity, flexible })),
});

export const recipeToRow = (recipe) => ({
  id: recipe.id,
  name: recipe.name,
  tag: recipe.tag,
  course: recipe.course,
  instructions: recipe.instructions,
  prep_minutes: recipe.prepMinutes,
  suspended: recipe.suspended,
  side_recommended: recipe.sideRecommended,
});

export const recipeIngredientRows = (recipe) => recipe.ingredients.map(({ ingredientId, quantity, flexible }, index) => ({
  recipe_id: recipe.id, ingredient_id: ingredientId, quantity, flexible, sort_order: index,
}));

// Staples used to come back every so many weeks. Only the difference between "every week" and "less
// often" is still used, so an interval above 1 means it's a suggestion.
const STAPLE_INTERVALS = { usual: 1, suggestion: 2 };
export const stapleToInterval = (staple) => STAPLE_INTERVALS[staple];
const stapleFromInterval = (weeks) => (weeks ? (weeks === 1 ? "usual" : "suggestion") : null);

export const INGREDIENT_SELECT = "id,name,recipes_per_unit,aisle_category,veg_group,"
  + "ingredient_availability(supermarket_id,status),recurring_items(interval_weeks)";

export const ingredientFromRow = (row) => ({
  id: row.id,
  name: row.name,
  recipesPerUnit: row.recipes_per_unit,
  aisleCategory: row.aisle_category,
  vegGroup: row.veg_group,
  // At most one row, which PostgREST gives as an object or as a list depending on its version.
  staple: stapleFromInterval([row.recurring_items].flat()[0]?.interval_weeks),
  availability: Object.fromEntries(row.ingredient_availability.map(({ supermarket_id, status }) => [supermarket_id, status])),
});

const INGREDIENT_COLUMNS = { name: "name", recipesPerUnit: "recipes_per_unit", aisleCategory: "aisle_category", vegGroup: "veg_group" };

// Only the columns of the ingredient's own table; staple and availability live in tables of their own.
export const ingredientToRow = (fields) => Object.fromEntries(
  Object.entries(INGREDIENT_COLUMNS).filter(([field]) => field in fields).map(([field, column]) => [column, fields[field]]),
);

// Unlike the plan's, these are the real dates.
export const offerFromRow = (row) => ({
  ingredientId: row.ingredient_id,
  store: row.store_id,
  key: `${row.store_id}:${row.product_key}`,
  name: row.name,
  quantity: row.quantity,
  priceCents: row.price_cents,
  originalCents: row.original_price_cents,
  multiQuantity: row.multi_quantity,
  multiCents: row.multi_price_cents,
  bio: row.bio,
  isMain: row.is_main,
  url: row.url,
  validFrom: row.valid_from,
  validUntil: row.valid_until,
});
export const OFFER_SELECT = "ingredient_id,store_id,product_key,name,quantity,price_cents,original_price_cents,"
  + "multi_quantity,multi_price_cents,bio,is_main,url,valid_from,valid_until";
