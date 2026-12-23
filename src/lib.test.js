import { describe, it, expect } from "vitest";
import {
  dstr,
  startOfWeek,
  addDays,
  defaultPersonsForSpan,
  EVENING_PERSONS,
  prepConstraintForDay,
  matchesPrepConstraint,
  PREP_TIME_THRESHOLD,
  tagColor,
  assignStore,
  isRegular,
  stapleKind,
  STAPLE_KIND_INTERVAL,
  splitGroceryColumns,
  parseQuantity,
  aggregateQuantities,
  toPerPerson,
  toReferenceSix,
  scaleQuantity,
  scaleQuantityForShopping,
  DEFAULT_PERSONS,
  aisleRank,
  compareByAisle,
  pickRandomRecipe,
} from "./lib.js";

describe("date helpers", () => {
  it("dstr formats as YYYY-MM-DD", () => {
    expect(dstr(new Date("2026-08-25T14:00:00Z"))).toBe("2026-08-25");
  });

  it("startOfWeek returns the preceding Sunday at midnight", () => {
    // Wednesday 26 Aug 2026 -> Sunday 23 Aug 2026
    const wed = new Date(2026, 7, 26, 15, 30);
    const sun = startOfWeek(wed);
    expect(sun.getDay()).toBe(0);
    expect(sun.getDate()).toBe(23);
    expect(sun.getHours()).toBe(0);
    expect(sun.getMinutes()).toBe(0);
  });

  it("startOfWeek on a Sunday returns that same day at midnight", () => {
    const sun = new Date(2026, 7, 23, 9, 0);
    const result = startOfWeek(sun);
    expect(result.getDate()).toBe(23);
    expect(result.getHours()).toBe(0);
  });

  it("addDays crosses month boundaries correctly", () => {
    const aug30 = new Date(2026, 7, 30);
    const result = addDays(aug30, 3);
    expect(result.getMonth()).toBe(8); // September (0-indexed)
    expect(result.getDate()).toBe(2);
  });

  it("addDays supports negative offsets", () => {
    const sep2 = new Date(2026, 8, 2);
    const result = addDays(sep2, -3);
    expect(result.getMonth()).toBe(7); // August
    expect(result.getDate()).toBe(30);
  });
});

describe("defaultPersonsForSpan", () => {
  it("EVENING_PERSONS is this household's actual per-evening headcount", () => {
    expect(EVENING_PERSONS).toBe(3);
  });

  it("defaults a plain (non-2-daagse) day to a single evening", () => {
    expect(defaultPersonsForSpan(false)).toBe(3);
  });

  it("defaults a 2-daagse variant to two evenings' worth", () => {
    expect(defaultPersonsForSpan(true)).toBe(6);
  });
});

describe("prepConstraintForDay / matchesPrepConstraint", () => {
  it("requires a long (>=40 min) dish on zondag", () => {
    expect(prepConstraintForDay(0)).toBe("long");
  });

  it("requires a short (<40 min) dish on dinsdag and donderdag", () => {
    expect(prepConstraintForDay(2)).toBe("short");
    expect(prepConstraintForDay(4)).toBe("short");
  });

  it("has no preference on any other day", () => {
    expect(prepConstraintForDay(1)).toBe(null);
    expect(prepConstraintForDay(3)).toBe(null);
    expect(prepConstraintForDay(5)).toBe(null);
    expect(prepConstraintForDay(6)).toBe(null);
  });

  it("PREP_TIME_THRESHOLD is 40 minutes", () => {
    expect(PREP_TIME_THRESHOLD).toBe(40);
  });

  it("'long' matches 40 minutes and up, not under", () => {
    expect(matchesPrepConstraint(40, "long")).toBe(true);
    expect(matchesPrepConstraint(45, "long")).toBe(true);
    expect(matchesPrepConstraint(39, "long")).toBe(false);
  });

  it("'short' matches under 40 minutes, not 40 or over", () => {
    expect(matchesPrepConstraint(39, "short")).toBe(true);
    expect(matchesPrepConstraint(40, "short")).toBe(false);
    expect(matchesPrepConstraint(45, "short")).toBe(false);
  });

  it("no constraint matches any prep time", () => {
    expect(matchesPrepConstraint(5, null)).toBe(true);
    expect(matchesPrepConstraint(500, null)).toBe(true);
  });
});

describe("tagColor", () => {
  it("maps vlees to rust", () => {
    expect(tagColor("vlees")).toBe("#A75135");
  });

  it("maps vis to blue", () => {
    expect(tagColor("vis")).toBe("#4C7A9E");
  });

  it("defaults everything else (veg) to sage", () => {
    expect(tagColor("veg")).toBe("#5C7A5E");
    expect(tagColor("anything-else")).toBe("#5C7A5E");
  });
});

describe("assignStore", () => {
  it("bio mode: Lidl bio wins when everything is bio", () => {
    const a = { lidl: "bio", ah: "bio", ekoplaza: "bio" };
    expect(assignStore(a, "bio")).toEqual({ store: "lidl", bio: true });
  });

  it("trips mode: Lidl still wins when everything is bio (first store that has it)", () => {
    const a = { lidl: "bio", ah: "bio", ekoplaza: "bio" };
    expect(assignStore(a, "trips")).toEqual({ store: "lidl", bio: true });
  });

  it("bio mode: picks AH bio when Lidl isn't bio there (e.g. gemengde sla)", () => {
    const a = { lidl: "non_bio_only", ah: "bio", ekoplaza: "bio" };
    expect(assignStore(a, "bio")).toEqual({ store: "ah", bio: true });
  });

  it("trips mode: picks Lidl non-bio for the same item, minimizing stops", () => {
    const a = { lidl: "non_bio_only", ah: "bio", ekoplaza: "bio" };
    expect(assignStore(a, "trips")).toEqual({ store: "lidl", bio: false });
  });

  it("bio mode: falls through to Ekoplaza when neither Lidl nor AH has bio", () => {
    const a = { lidl: "non_bio_only", ah: "non_bio_only", ekoplaza: "bio" };
    expect(assignStore(a, "bio")).toEqual({ store: "ekoplaza", bio: true });
  });

  it("trips mode: still picks Lidl non-bio for the same item", () => {
    const a = { lidl: "non_bio_only", ah: "non_bio_only", ekoplaza: "bio" };
    expect(assignStore(a, "trips")).toEqual({ store: "lidl", bio: false });
  });

  it("both modes: an item only carried by Ekoplaza always lands there", () => {
    const a = { lidl: "not_available", ah: "not_available", ekoplaza: "bio" };
    expect(assignStore(a, "bio")).toEqual({ store: "ekoplaza", bio: true });
    expect(assignStore(a, "trips")).toEqual({ store: "ekoplaza", bio: true });
  });

  it("bio mode: with no bio anywhere, falls back to the nearest non-bio store", () => {
    const a = { lidl: "non_bio_only", ah: "non_bio_only", ekoplaza: "not_available" };
    expect(assignStore(a, "bio")).toEqual({ store: "lidl", bio: false });
  });

  it("both modes: unassigned when genuinely not available anywhere", () => {
    const a = { lidl: "not_available", ah: "not_available", ekoplaza: "not_available" };
    expect(assignStore(a, "bio")).toEqual({ store: null, bio: null });
    expect(assignStore(a, "trips")).toEqual({ store: null, bio: null });
  });

  it("both modes: unassigned when there's no availability data at all", () => {
    expect(assignStore(undefined, "bio")).toEqual({ store: null, bio: null });
    expect(assignStore(undefined, "trips")).toEqual({ store: null, bio: null });
  });
});

describe("isRegular", () => {
  it("is not a regular right at the threshold", () => {
    expect(isRegular(3)).toBe(false);
  });

  it("is a regular just above the threshold", () => {
    expect(isRegular(4)).toBe(true);
  });

  it("defaults to 1 (not a regular) when unset", () => {
    expect(isRegular(undefined)).toBe(false);
    expect(isRegular(null)).toBe(false);
  });

  it("a high value (e.g. olijfolie) is a regular", () => {
    expect(isRegular(10)).toBe(true);
  });
});

describe("stapleKind", () => {
  it("is null for an item that isn't a staple", () => {
    expect(stapleKind(null)).toBe(null);
    expect(stapleKind(undefined)).toBe(null);
    expect(stapleKind(0)).toBe(null);
  });

  it("is usual at 1, a suggestion for anything longer", () => {
    expect(stapleKind(1)).toBe("usual");
    expect(stapleKind(2)).toBe("suggestion");
    expect(stapleKind(8)).toBe("suggestion");
  });

  it("round-trips through the stored interval", () => {
    expect(stapleKind(STAPLE_KIND_INTERVAL.usual)).toBe("usual");
    expect(stapleKind(STAPLE_KIND_INTERVAL.suggestion)).toBe("suggestion");
  });
});

describe("splitGroceryColumns", () => {
  const recurringItems = {
    roomboter: { intervalWeeks: 1 },
    eieren: { intervalWeeks: 1 },
    koffie: { intervalWeeks: 1 },
    olijfolie: { intervalWeeks: 2 },
    "wc papier": { intervalWeeks: 3 },
  };
  const recipesPerUnit = { roomboter: 8, eieren: 3, koffie: 1, olijfolie: 10, "wc papier": 1 };
  const split = (groceryList, extraItems = {}) => splitGroceryColumns({ groceryList, recurringItems, extraItems, recipesPerUnit });

  it("always lists every staple when no recipe uses them", () => {
    const { ingredients, usual, suggestions } = split([]);
    expect(ingredients).toEqual([]);
    expect(usual.map(([n]) => n)).toEqual(["roomboter", "eieren", "koffie"]);
    expect(suggestions.map(([n]) => n)).toEqual(["olijfolie", "wc papier"]);
  });

  it("keeps a usual regular (boter) under Gebruikelijk, amount included, when a recipe uses it", () => {
    const { ingredients, usual } = split([["roomboter", ["7,5g"]], ["spinazie", ["375g"]]]);
    expect(ingredients).toEqual([["spinazie", ["375g"]]]);
    expect(usual).toContainEqual(["roomboter", ["7,5g"]]);
  });

  it("leaves other staples a recipe uses under Ingrediënten only", () => {
    const { ingredients, usual, suggestions } = split([["eieren", ["3st"]], ["olijfolie", ["15ml"]]]);
    expect(ingredients.map(([n]) => n)).toEqual(["eieren", "olijfolie"]);
    expect(usual.map(([n]) => n)).toEqual(["roomboter", "koffie"]);
    expect(suggestions.map(([n]) => n)).toEqual(["wc papier"]);
  });

  it("skips a staple that was already added by hand", () => {
    const { usual, suggestions } = split([], { koffie: true, "wc papier": true });
    expect(usual.map(([n]) => n)).toEqual(["roomboter", "eieren"]);
    expect(suggestions.map(([n]) => n)).toEqual(["olijfolie"]);
  });
});

describe("parseQuantity", () => {
  it("parses a whole gram amount", () => {
    expect(parseQuantity("900g")).toEqual({ amount: 900, unit: "g" });
  });

  it("parses a comma-decimal ml amount", () => {
    expect(parseQuantity("67,5ml")).toEqual({ amount: 67.5, unit: "ml" });
  });

  it("parses a count (st) amount", () => {
    expect(parseQuantity("3st")).toEqual({ amount: 3, unit: "st" });
  });

  it("rejects anything not in normalized <amount><unit> form", () => {
    expect(parseQuantity("3 tenen")).toBe(null);
    expect(parseQuantity("2,5 blik")).toBe(null);
    expect(parseQuantity("900kg")).toBe(null);
  });
});

describe("aggregateQuantities", () => {
  it("sums several recipes' worth of the same ingredient, rounded to a buyable amount", () => {
    // 12+18+8 = 38 -> under 100, nearest 5
    expect(aggregateQuantities(["12g", "18g", "8g"])).toBe("40g");
  });

  it("names the unit once, not per recipe", () => {
    expect(aggregateQuantities(["30ml", "45ml"])).toBe("75ml");
  });

  it("rounds a non-whole sum to the nearest buyable amount", () => {
    // 22,5+45 = 67,5 -> under 100, nearest 5
    expect(aggregateQuantities(["22,5ml", "45ml"])).toBe("70ml");
  });

  it("is a no-op for a single already-round quantity", () => {
    expect(aggregateQuantities(["3st"])).toBe("3st");
  });

  it("returns an empty string for no quantities (e.g. a recurring item)", () => {
    expect(aggregateQuantities([])).toBe("");
  });

  it("falls back to joining raw strings when units genuinely differ", () => {
    expect(aggregateQuantities(["12g", "3st"])).toBe("12g + 3st");
  });

  it("falls back to joining raw strings when something doesn't parse", () => {
    expect(aggregateQuantities(["12g", "een snufje"])).toBe("12g + een snufje");
  });

  it("rounds a whole-item (st) amount to the nearest item", () => {
    expect(aggregateQuantities(["2st", "1st"])).toBe("3st");
  });
});

// The household's own rounding rule for what actually gets bought: g/ml
// round to the nearest 25 from 100 up, nearest 5 below that (never to 0).
describe("shopping-amount rounding (via aggregateQuantities)", () => {
  it.each([
    ["114g", "125g"],
    ["161g", "150g"],
    ["280g", "275g"],
    ["355g", "350g"],
    ["73g", "75g"],
    ["100g", "100g"], // already exactly on a multiple of 25
  ])("rounds %s to %s", (input, expected) => {
    expect(aggregateQuantities([input])).toBe(expected);
  });

  it("never rounds a positive amount down to 0", () => {
    expect(aggregateQuantities(["1g"])).toBe("5g");
    expect(aggregateQuantities(["1st"])).toBe("1st");
  });
});

describe("per-person quantity conversions", () => {
  it("DEFAULT_PERSONS is the recipe form's reference batch size", () => {
    expect(DEFAULT_PERSONS).toBe(6);
  });

  it("toPerPerson divides an evenly-divisible amount cleanly", () => {
    expect(toPerPerson("675g")).toBe("112,5g");
  });

  it("toPerPerson keeps enough precision for an amount that doesn't divide evenly", () => {
    expect(toPerPerson("340g")).toBe("56,6667g");
  });

  it("toReferenceSix is the inverse of toPerPerson", () => {
    expect(toReferenceSix("112,5g")).toBe("675g");
    expect(toReferenceSix(toPerPerson("340g"))).toBe("340g");
  });

  it("scaleQuantity multiplies a per-person amount by a day's headcount", () => {
    expect(scaleQuantity("112,5g", 2)).toBe("225g");
    expect(scaleQuantity("112,5g", 6)).toBe("675g");
  });

  it("scaleQuantityForShopping matches the recipe's original total when scaled back to 6", () => {
    // A recipe entered as 900g rijst (for 6) stores 150g/persoon; scaling
    // that by the default 6 people should land back on the original 900g.
    expect(scaleQuantityForShopping(toPerPerson("900g"), 6)).toBe("900g");
  });

  it("scaleQuantityForShopping applies the household's buy-rounding for a single day", () => {
    // 19g/persoon x 6 = 114g -> rounds to 125g, same rule as aggregateQuantities.
    expect(scaleQuantityForShopping("19g", 6)).toBe("125g");
  });
});

describe("aisleRank", () => {
  it("orders the named aisles fruit through kaas_vlees_vis", () => {
    expect(aisleRank("fruit")).toBeLessThan(aisleRank("groente"));
    expect(aisleRank("groente")).toBeLessThan(aisleRank("brood"));
    expect(aisleRank("brood")).toBeLessThan(aisleRank("kruiden"));
    expect(aisleRank("kruiden")).toBeLessThan(aisleRank("noten"));
    expect(aisleRank("noten")).toBeLessThan(aisleRank("houdbaar"));
    expect(aisleRank("houdbaar")).toBeLessThan(aisleRank("kaas_vlees_vis"));
  });

  it("puts an uncategorized or unknown item last", () => {
    expect(aisleRank(undefined)).toBeGreaterThan(aisleRank("kaas_vlees_vis"));
    expect(aisleRank(null)).toBeGreaterThan(aisleRank("kaas_vlees_vis"));
    expect(aisleRank("something-unrecognized")).toBeGreaterThan(aisleRank("kaas_vlees_vis"));
  });
});

describe("compareByAisle", () => {
  it("sorts entries by aisle first, alphabetically within an aisle", () => {
    const aisleByName = { banaan: "fruit", appel: "fruit", ui: "groente", koffie: undefined };
    const entries = [["koffie", []], ["ui", []], ["banaan", []], ["appel", []]];
    entries.sort(compareByAisle(aisleByName));
    expect(entries.map(([name]) => name)).toEqual(["appel", "banaan", "ui", "koffie"]);
  });
});

describe("pickRandomRecipe", () => {
  const recipes = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("only picks from recipes not in avoidIds", () => {
    for (let i = 0; i < 20; i++) {
      const pick = pickRandomRecipe(recipes, new Set(["a", "b"]));
      expect(pick.id).toBe("c");
    }
  });

  it("falls back to the full list when every recipe is avoided", () => {
    const pick = pickRandomRecipe(recipes, new Set(["a", "b", "c"]));
    expect(["a", "b", "c"]).toContain(pick.id);
  });

  it("returns null for an empty recipe list", () => {
    expect(pickRandomRecipe([], new Set())).toBeNull();
  });
});
