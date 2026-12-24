import { compareByAisle, isRegular } from "./ingredients.js";
import { shoppingAmount } from "./quantities.js";
import { ingredientsWith } from "./recipes.js";

// What a number of dishes need together: ingredient id → amount to buy, in the order of the recipes.
// `dishes` are { recipeId, persons, vegOverrideId }, see plan.js.
export function amountsFor(dishes, recipes, ingredients) {
  const portions = new Map();
  for (const { recipeId, persons, vegOverrideId } of dishes) {
    const recipe = recipes[recipeId];
    if (!recipe) continue;
    for (const { ingredientId, quantity } of ingredientsWith(recipe, vegOverrideId, ingredients)) {
      portions.set(ingredientId, [...(portions.get(ingredientId) ?? []), { quantity, persons }]);
    }
  }
  return new Map([...portions].map(([ingredientId, list]) => [ingredientId, shoppingAmount(list)]));
}

// Which of the three columns under Lijst an ingredient belongs in, if any.
function columnFor(ingredient, isInRecipe, isExtra) {
  const { staple } = ingredient;
  if (staple && !isExtra) {
    if (!isInRecipe) return staple;
    // Butter is bought every week. As an ingredient it would start crossed off, so it stays a staple.
    if (staple === "usual" && isRegular(ingredient)) return "usual";
  }
  return isInRecipe ? "ingredient" : null;
}

// The week's groceries in walking order. Lijst and Winkel show the same items and share one crossed-off
// state: crossed off means "don't need to buy this", whether it was at home already or is in the basket.
//
//   column      "ingredient", "usual" or "suggestion" under Lijst; null for something only added by hand
//   isExtra     added by hand, which keeps it on the list until it's taken off again
//   crossedOff  somebody's choice this week, or else the default for this kind of item
//   toBuy       whether Winkel shows it
export function groceryItems({ dishes, recipes, ingredients, checked, extras }) {
  const amounts = amountsFor(dishes, recipes, ingredients);
  return Object.values(ingredients).flatMap((ingredient) => {
    const { id, name } = ingredient;
    const isExtra = Boolean(extras[id]);
    const column = columnFor(ingredient, amounts.has(id), isExtra);
    if (!column && !isExtra) return [];
    const startsCrossedOff = !isExtra
      && (column === "suggestion" || (column === "ingredient" && isRegular(ingredient)));
    const crossedOff = checked[id] ?? startsCrossedOff;
    return [{ id, name, ingredient, amount: amounts.get(id) ?? "", column, isExtra, crossedOff, toBuy: isExtra || !crossedOff }];
  }).sort((a, b) => compareByAisle(a.ingredient, b.ingredient));
}
