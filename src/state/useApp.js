import { createContext, use, useMemo, useSyncExternalStore } from "react";
import { groceryItems } from "../lib/groceries.js";
import { offersForWeek } from "../lib/offers.js";
import { dishesOf } from "../lib/plan.js";

export const AppContext = createContext(null);

// The actions, see app.js.
export const useApp = () => use(AppContext);

// The state, up to date.
export function useAppState() {
  const app = useApp();
  return useSyncExternalStore(app.subscribe, app.getState, app.getState);
}

const NONE = {};

// The groceries for the week on screen, see lib/groceries.js.
export function useGroceries() {
  const { plan, weekStart, recipes, ingredients, checked, extras } = useAppState();
  const checkedThisWeek = checked[weekStart] ?? NONE;
  const extrasThisWeek = extras[weekStart] ?? NONE;
  return useMemo(
    () => groceryItems({
      dishes: dishesOf(plan, weekStart), recipes, ingredients, checked: checkedThisWeek, extras: extrasThisWeek,
    }),
    [plan, weekStart, recipes, ingredients, checkedThisWeek, extrasThisWeek],
  );
}

// The offers for the week on screen: ingredient id → offers, and what was said about them.
export function useOffers() {
  const { offers, offerChoices, ingredients, weekStart, today } = useAppState();
  const byIngredient = useMemo(
    () => offersForWeek(offers, ingredients, { weekStart, today }),
    [offers, ingredients, weekStart, today],
  );
  return { byIngredient, choices: offerChoices, today };
}
