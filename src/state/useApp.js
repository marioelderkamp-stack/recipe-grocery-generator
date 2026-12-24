import { createContext, use, useMemo, useSyncExternalStore } from "react";
import { groceryItems } from "../lib/groceries.js";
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
