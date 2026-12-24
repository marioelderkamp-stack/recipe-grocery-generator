import { describe, expect, it } from "vitest";
import { addDays, weekDays } from "./dates.js";
import {
  EMPTY_DAY, applyChanges, dayOf, dishesOf, generateWeek, isPlannedFrom, mealOn, moveDish, moveSide, planChanges, removeDish,
  removeRecipe, removeSide, rerollDish, rerollSide, setDish, setPersons, setSide, setSidePersons, setTwoDay, setVegetable,
  sideOn, suitsWeekday,
} from "./plan.js";

const [SUN, MON, TUE, WED, THU, FRI, SAT] = weekDays("2026-12-20");
const plan = (days) => Object.fromEntries(Object.entries(days).map(([day, fields]) => [day, { ...EMPTY_DAY, ...fields }]));
// Just the fields that differ from an empty day, which keeps the expectations readable.
const filled = (days) => planChanges({}, days);

describe("mealOn", () => {
  const days = plan({ [MON]: { recipeId: "stew", twoDay: true }, [WED]: { recipeId: "soup", persons: 5 } });

  it("is the day's own dish, for three people unless somebody said otherwise", () => {
    expect(mealOn(days, WED)).toMatchObject({ cookDay: WED, recipeId: "soup", persons: 5 });
  });

  it("carries a two-day dish over to the next evening, cooked for twice as many", () => {
    expect(mealOn(days, MON)).toMatchObject({ cookDay: MON, persons: 6 });
    expect(mealOn(days, TUE)).toMatchObject({ cookDay: MON, recipeId: "stew", persons: 6 });
    expect(mealOn(days, THU)).toBeNull();
  });

  it("never carries a dish over into the next week", () => {
    const saturday = plan({ [SAT]: { recipeId: "stew", twoDay: true } });
    expect(mealOn(saturday, addDays(SAT, 1))).toBeNull();
  });
});

describe("dishesOf", () => {
  it("counts a two-day dish once, and a side for every evening it's on", () => {
    const days = plan({
      [MON]: { recipeId: "stew", twoDay: true, sideRecipeId: "salad" },
      [TUE]: { sideRecipeId: "bread", sidePersons: 2 },
    });
    expect(dishesOf(days, SUN).map(({ recipeId, persons }) => [recipeId, persons]))
      .toEqual([["stew", 6], ["salad", 3], ["bread", 2]]);
  });

  it("ignores a side that has no meal to go with", () => {
    expect(dishesOf(plan({ [MON]: { sideRecipeId: "salad" } }), SUN)).toEqual([]);
    expect(sideOn(plan({ [MON]: { sideRecipeId: "salad" } }), MON)).toBeNull();
  });
});

describe("setDish", () => {
  it("replaces a dish but keeps the people, the side and the second evening", () => {
    const days = plan({ [MON]: { recipeId: "stew", persons: 8, twoDay: true, sideRecipeId: "salad", vegOverrideId: "kale" } });
    expect(filled(setDish(days, MON, "soup"))).toEqual({
      [MON]: { recipeId: "soup", persons: 8, twoDay: true, sideRecipeId: "salad" },
    });
  });

  it("gives a second evening its own dish and ends the two-day one, but leaves that evening's side", () => {
    const days = plan({ [MON]: { recipeId: "stew", twoDay: true }, [TUE]: { sideRecipeId: "salad" } });
    expect(filled(setDish(days, TUE, "soup"))).toEqual({
      [MON]: { recipeId: "stew" }, [TUE]: { recipeId: "soup", sideRecipeId: "salad" },
    });
  });

  it("starts an empty day from scratch, whatever was left behind on it", () => {
    const days = plan({ [MON]: { persons: 9, sideRecipeId: "salad" } });
    expect(filled(setDish(days, MON, "soup"))).toEqual({ [MON]: { recipeId: "soup" } });
  });

  it("does nothing when the dish is already there", () => {
    const days = plan({ [MON]: { recipeId: "stew", vegOverrideId: "kale" } });
    expect(setDish(days, MON, "stew")).toBe(days);
  });
});

describe("removeDish", () => {
  it("clears the day, and the side of the second evening that went with it", () => {
    const days = plan({
      [MON]: { recipeId: "stew", twoDay: true, persons: 8, sideRecipeId: "salad" },
      [TUE]: { sideRecipeId: "bread", sidePersons: 4 },
    });
    expect(filled(removeDish(days, MON))).toEqual({});
  });

  it("leaves the next day alone when that has its own dish", () => {
    const days = plan({ [MON]: { recipeId: "stew" }, [TUE]: { recipeId: "soup", sideRecipeId: "bread" } });
    expect(filled(removeDish(days, MON))).toEqual({ [TUE]: { recipeId: "soup", sideRecipeId: "bread" } });
  });
});

describe("setTwoDay", () => {
  it("replaces what the next day had, down to the evening after that", () => {
    const days = plan({
      [MON]: { recipeId: "stew" },
      [TUE]: { recipeId: "soup", twoDay: true, sideRecipeId: "bread" },
      [WED]: { sideRecipeId: "salad" },
    });
    expect(filled(setTwoDay(days, MON, true))).toEqual({ [MON]: { recipeId: "stew", twoDay: true } });
  });

  it("turned off, takes the second evening's side with it", () => {
    const days = plan({ [MON]: { recipeId: "stew", twoDay: true }, [TUE]: { sideRecipeId: "salad" } });
    expect(filled(setTwoDay(days, MON, false))).toEqual({ [MON]: { recipeId: "stew" } });
  });
});

describe("people and vegetables", () => {
  const days = plan({ [MON]: { recipeId: "stew", twoDay: true }, [TUE]: { sideRecipeId: "salad" } });

  it("are changed on the day the dish is cooked, also from the second evening", () => {
    expect(filled(setPersons(days, TUE, 7))[MON]).toMatchObject({ persons: 7 });
    expect(filled(setVegetable(days, TUE, "kale"))[MON]).toMatchObject({ vegOverrideId: "kale" });
  });

  it("belong to the evening itself for a side", () => {
    expect(filled(setSidePersons(days, TUE, 2))[TUE]).toEqual({ sideRecipeId: "salad", sidePersons: 2 });
  });

  it("can't drop below one person", () => {
    expect(mealOn(setPersons(days, MON, 0), MON).persons).toBe(1);
  });
});

describe("moveDish", () => {
  it("trades two dishes and leaves everything else where it was", () => {
    const days = plan({
      [MON]: { recipeId: "stew", persons: 8, sideRecipeId: "salad", vegOverrideId: "kale" },
      [THU]: { recipeId: "soup", persons: 2 },
    });
    expect(filled(moveDish(days, MON, THU))).toEqual({
      [MON]: { recipeId: "soup", persons: 8, sideRecipeId: "salad" },
      [THU]: { recipeId: "stew", persons: 2, vegOverrideId: "kale" },
    });
  });

  it("ends a two-day dish when something is dropped on its second evening", () => {
    const days = plan({ [MON]: { recipeId: "stew", twoDay: true }, [WED]: { recipeId: "soup" } });
    expect(filled(moveDish(days, WED, TUE))).toEqual({
      [MON]: { recipeId: "stew" }, [TUE]: { recipeId: "soup" }, [WED]: { recipeId: "stew" },
    });
  });

  it("does nothing when a dish is dropped on its own second evening", () => {
    const days = plan({ [MON]: { recipeId: "stew", twoDay: true } });
    expect(moveDish(days, MON, TUE)).toBe(days);
    expect(moveDish(days, MON, MON)).toBe(days);
    expect(moveDish(days, WED, MON)).toBe(days);
  });

  it("moves the whole meal to an empty day", () => {
    const days = plan({ [MON]: { recipeId: "stew", persons: 5, sideRecipeId: "salad", sidePersons: 4 } });
    expect(filled(moveDish(days, MON, FRI))).toEqual({
      [FRI]: { recipeId: "stew", persons: 5, sideRecipeId: "salad", sidePersons: 4 },
    });
  });

  it("takes the second evening along if there's room for it", () => {
    const days = plan({ [MON]: { recipeId: "stew", twoDay: true, persons: 8 }, [TUE]: { sideRecipeId: "salad" }, [FRI]: { recipeId: "soup" } });
    expect(filled(moveDish(days, MON, WED))).toEqual({
      [WED]: { recipeId: "stew", twoDay: true, persons: 8 }, [FRI]: { recipeId: "soup" },
    });
    expect(filled(moveDish(days, MON, SUN))[SUN]).toEqual({ recipeId: "stew", twoDay: true, persons: 8 });
  });

  it("cooks for one evening where there's no room for a second", () => {
    const days = plan({ [MON]: { recipeId: "stew", twoDay: true, persons: 8 }, [FRI]: { recipeId: "soup" } });
    expect(filled(moveDish(days, MON, THU))).toEqual({ [THU]: { recipeId: "stew" }, [FRI]: { recipeId: "soup" } });
    expect(filled(moveDish(days, MON, SAT))[SAT]).toEqual({ recipeId: "stew" });
  });
});

describe("moveSide", () => {
  const days = plan({
    [MON]: { recipeId: "stew", sideRecipeId: "salad", sidePersons: 5 },
    [TUE]: { recipeId: "soup", sideRecipeId: "bread", sidePersons: 2 },
    [WED]: { recipeId: "pasta" },
  });

  it("trades two sides", () => {
    const next = moveSide(days, MON, TUE);
    expect(sideOn(next, MON)).toEqual({ recipeId: "bread", persons: 5 });
    expect(sideOn(next, TUE)).toEqual({ recipeId: "salad", persons: 2 });
  });

  it("moves to a day that has a meal but no side", () => {
    const next = moveSide(days, MON, WED);
    expect(sideOn(next, MON)).toBeNull();
    expect(sideOn(next, WED)).toEqual({ recipeId: "salad", persons: 5 });
  });

  it("refuses a day without a meal", () => {
    expect(moveSide(days, MON, THU)).toBe(days);
  });

  it("forgets the number of people along with the side", () => {
    expect(filled(removeSide(days, MON))[MON]).toEqual({ recipeId: "stew" });
  });
});

describe("picking at random", () => {
  const recipe = (id, fields = {}) => ({ id, course: "main", suspended: false, sideRecommended: false, prepMinutes: 30, ...fields });
  const slow = Array.from({ length: 6 }, (_, i) => recipe(`slow${i}`, { prepMinutes: 60 }));
  const quick = Array.from({ length: 6 }, (_, i) => recipe(`quick${i}`, { prepMinutes: 20, sideRecommended: true }));
  const sides = Array.from({ length: 6 }, (_, i) => recipe(`side${i}`, { course: "side" }));
  const paused = recipe("paused", { suspended: true, prepMinutes: 60 });
  const recipes = [...slow, ...quick, ...sides, paused];
  const byId = Object.fromEntries(recipes.map((r) => [r.id, r]));
  const manyTimes = (check) => { for (let i = 0; i < 200; i++) check(); };

  it("fills all seven days, slow on Sunday and quick on Tuesday and Thursday", () => {
    manyTimes(() => {
      const next = generateWeek({}, SUN, recipes);
      const dishes = weekDays(SUN).map((day) => dayOf(next, day).recipeId);
      expect(new Set(dishes).size).toBe(7);
      expect(dishes).not.toContain("paused");
      expect(byId[dishes[0]].prepMinutes).toBe(60);
      expect([dishes[2], dishes[4]].every((id) => byId[id].prepMinutes === 20)).toBe(true);
    });
  });

  it("adds a different side wherever one is recommended, and nowhere else", () => {
    manyTimes(() => {
      const next = generateWeek({}, SUN, recipes);
      const chosen = weekDays(SUN).map((day) => dayOf(next, day));
      chosen.forEach((day) => expect(Boolean(day.sideRecipeId)).toBe(byId[day.recipeId].sideRecommended));
      const ids = chosen.map((day) => day.sideRecipeId).filter(Boolean);
      expect(new Set(ids).size).toBe(ids.length);
    });
  });

  it("avoids what was eaten in the past three weeks, but not longer ago", () => {
    const eaten = plan({
      [addDays(SUN, -1)]: { recipeId: "slow0" }, [addDays(SUN, -21)]: { recipeId: "slow1" }, [addDays(SUN, -22)]: { recipeId: "slow2" },
    });
    const sundays = new Set();
    manyTimes(() => sundays.add(dayOf(generateWeek(eaten, SUN, recipes), SUN).recipeId));
    expect(sundays).toEqual(new Set(["slow2", "slow3", "slow4", "slow5"]));
  });

  it("would rather break the rhythm than cook the same thing twice", () => {
    const few = [...slow.slice(0, 6), quick[0]];
    manyTimes(() => {
      const next = generateWeek({}, SUN, few);
      expect(new Set(weekDays(SUN).map((day) => dayOf(next, day).recipeId)).size).toBe(7);
    });
  });

  it("still fills the week with too few recipes, and leaves it alone with none", () => {
    const next = generateWeek({}, SUN, [slow[0]]);
    expect(weekDays(SUN).every((day) => dayOf(next, day).recipeId === "slow0")).toBe(true);
    const days = plan({ [MON]: { recipeId: "stew" } });
    expect(generateWeek(days, SUN, [paused, ...sides])).toBe(days);
  });

  it("starts the week afresh, but remembers how many people a day is for", () => {
    const next = generateWeek(plan({
      [MON]: { recipeId: "stew", persons: 8, vegOverrideId: "kale" },
      [WED]: { recipeId: "stew", persons: 9, twoDay: true },
      [addDays(SAT, 1)]: { recipeId: "next week" },
    }), SUN, recipes);
    expect(dayOf(next, MON)).toMatchObject({ persons: 8, vegOverrideId: null });
    expect(dayOf(next, WED)).toMatchObject({ persons: null, twoDay: false });
    expect(dayOf(next, addDays(SAT, 1)).recipeId).toBe("next week");
  });

  it("rerolls to something that isn't on this week already", () => {
    const days = plan({ [MON]: { recipeId: "slow0" }, [TUE]: { recipeId: "slow1" }, [WED]: { recipeId: "slow2" } });
    const picks = new Set();
    manyTimes(() => picks.add(dayOf(rerollDish(days, MON, slow), MON).recipeId));
    expect(picks).toEqual(new Set(["slow3", "slow4", "slow5"]));
  });

  it("rerolls a side only for a dish that asks for one", () => {
    const days = plan({ [MON]: { recipeId: "slow0", sideRecipeId: "side0", sidePersons: 4 } });
    expect(dayOf(rerollDish(days, MON, [...slow, ...sides]), MON)).toMatchObject({ sideRecipeId: null, sidePersons: null });
    expect(dayOf(rerollDish(days, MON, [...quick, ...sides]), MON).sideRecipeId).toMatch(/^side/);
  });

  it("rerolls a second evening into a dish of its own", () => {
    const next = rerollDish(plan({ [MON]: { recipeId: "slow0", twoDay: true } }), TUE, slow);
    expect(mealOn(next, TUE).cookDay).toBe(TUE);
    expect(dayOf(next, MON).twoDay).toBe(false);
  });

  it("rerolls the side to a different one", () => {
    const days = plan({ [MON]: { recipeId: "slow0", sideRecipeId: "side0" }, [TUE]: { recipeId: "slow1", sideRecipeId: "side1" } });
    manyTimes(() => expect(["side0", "side1"]).not.toContain(dayOf(rerollSide(days, MON, recipes), MON).sideRecipeId));
    expect(rerollSide(days, MON, slow)).toBe(days);
  });

  it("puts no limit on the other weekdays", () => {
    expect(suitsWeekday(recipe("x", { prepMinutes: 90 }), 5)).toBe(true);
    expect(suitsWeekday(recipe("x", { prepMinutes: 40 }), 0)).toBe(true);
    expect(suitsWeekday(recipe("x", { prepMinutes: 40 }), 2)).toBe(false);
  });
});

describe("bookkeeping", () => {
  it("knows whether a recipe is still coming up", () => {
    const week = plan({ [MON]: { recipeId: "soep" }, [WED]: { recipeId: "pasta", sideRecipeId: "sla" } });
    expect(isPlannedFrom(week, TUE, "soep")).toBe(false);
    expect(isPlannedFrom(week, MON, "soep")).toBe(true);
    expect(isPlannedFrom(week, TUE, "sla")).toBe(true);
    expect(isPlannedFrom(week, TUE, "taart")).toBe(false);
  });

  it("takes a deleted recipe out of every day, as a dish and as a side", () => {
    const days = plan({
      [MON]: { recipeId: "stew", twoDay: true }, [TUE]: { sideRecipeId: "salad" }, [THU]: { recipeId: "soup", sideRecipeId: "stew" },
    });
    expect(filled(removeRecipe(days, "stew"))).toEqual({ [THU]: { recipeId: "soup" } });
  });

  it("reports only the fields that changed, and can be turned around to undo", () => {
    const before = plan({ [MON]: { recipeId: "stew", twoDay: true }, [WED]: { recipeId: "soup" } });
    const after = setDish(before, TUE, "pasta");
    expect(planChanges(before, after)).toEqual({ [MON]: { twoDay: false }, [TUE]: { recipeId: "pasta" } });
    expect(planChanges(after, before)).toEqual({ [MON]: { twoDay: true }, [TUE]: { recipeId: null } });
    expect(filled(applyChanges(after, planChanges(after, before)))).toEqual(filled(before));
    expect(planChanges(before, before)).toEqual({});
  });

  it("changes a side without touching the dish", () => {
    const days = plan({ [MON]: { recipeId: "stew" } });
    expect(planChanges(days, setSide(days, MON, "salad"))).toEqual({ [MON]: { sideRecipeId: "salad" } });
  });
});
