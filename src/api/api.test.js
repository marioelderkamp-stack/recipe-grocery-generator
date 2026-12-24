import { describe, expect, it } from "vitest";
import { createApi } from "./api.js";

// Answers every request with whatever `respond` returns: a value, or a Response for anything unusual.
function setup(respond = () => [], options = {}) {
  const requests = [];
  const fetch = async (input, init) => {
    const url = new URL(input);
    const request = {
      method: init.method, table: url.pathname.split("/").at(-1), params: url.searchParams, headers: new Headers(init.headers),
      body: init.body && JSON.parse(init.body),
    };
    requests.push(request);
    const answer = await respond(request);
    return answer instanceof Response ? answer : Response.json(answer);
  };
  return { api: createApi({ url: "https://db.example", key: "anon", householdSecret: "geheim", fetch, ...options }), requests };
}
const failure = (status, code) => Response.json({ message: "nee", code }, { status });

const recipe = {
  id: "r1", name: "Soep", tag: "veg", course: "main", instructions: "", prepMinutes: 20, suspended: false, sideRecommended: false,
  ingredients: [{ ingredientId: "i1", quantity: "1st", flexible: true }, { ingredientId: "i2", quantity: "5g", flexible: false }],
};

describe("dates", () => {
  it("are a day earlier in the database than on the calendar, in both directions", async () => {
    const { api, requests } = setup(({ table }) => ({
      plan_days: [{ day: "2026-12-22", recipe_id: "r1", persons: null, two_day: true, veg_override_ingredient_id: null, side_recipe_id: null, side_persons: null }],
      weeks: [{ week_start: "2026-12-19", locked: true }],
      grocery_checked: [{ week_start: "2026-12-19", ingredient_id: "i1", checked: false }],
      grocery_overrides: [{ week_start: "2026-12-19", ingredient_id: "i2" }],
    }[table] ?? []));
    const loaded = await api.load();
    expect(loaded.plan["2026-12-23"]).toMatchObject({ recipeId: "r1", twoDay: true });
    expect(loaded.locked).toEqual({ "2026-12-20": true });
    expect(await api.loadGroceries(["2026-12-20"])).toEqual({
      checked: { "2026-12-20": { i1: false } }, extras: { "2026-12-20": { i2: true } },
    });

    requests.length = 0;
    await api.savePlan([{ day: "2027-01-01", recipeId: "r1" }]);
    await api.saveChecked([{ weekStart: "2026-12-27", ingredientId: "i1", value: true }]);
    expect(requests.map((r) => r.body[0])).toEqual([
      { day: "2026-12-31", recipe_id: "r1" },
      { week_start: "2026-12-26", ingredient_id: "i1", checked: true },
    ]);
  });
});

describe("requests", () => {
  it("identify themselves, and carry the secret that allows changes", async () => {
    const { api, requests } = setup();
    await api.suspendRecipe("r1");
    expect(Object.fromEntries(requests[0].headers)).toMatchObject({
      apikey: "anon", authorization: "Bearer anon", "x-household-secret": "geheim",
    });
  });

  it("keep going past the thousand rows the database returns at a time", async () => {
    const rows = Array.from({ length: 2300 }, (_, i) => ({ week_start: `week${i}`, locked: false }));
    const { api, requests } = setup(({ table, params }) => {
      if (table !== "weeks") return [];
      const offset = Number(params.get("offset"));
      return rows.slice(offset, offset + 1000).map((row) => ({ ...row, week_start: "2026-12-19" }));
    });
    await api.load();
    expect(requests.filter((r) => r.table === "weeks").map((r) => r.params.get("offset"))).toEqual(["0", "1000", "2000"]);
  });
});

describe("errors", () => {
  it.each([[503, true], [429, true], [500, true], [403, false], [409, false], [400, false]])(
    "with status %i: worth trying again later is %s", async (status, isTemporary) => {
      const { api } = setup(() => failure(status));
      await expect(api.suspendRecipe("r1")).rejects.toMatchObject({ isTemporary });
    });

  it("count as temporary without a connection", async () => {
    const { api } = setup(() => { throw new TypeError("Failed to fetch"); });
    await expect(api.load()).rejects.toMatchObject({ isTemporary: true });
  });

  it("tell a name that's taken from other refusals", async () => {
    const { api } = setup(() => failure(409, "23505"));
    await expect(api.updateIngredient("i1", { name: "ui" })).rejects.toMatchObject({ isNameTaken: true });
  });
});

describe("saveRecipe", () => {
  it("writes the new ingredients before it clears away the old ones", async () => {
    const { api, requests } = setup();
    await api.saveRecipe(recipe, { isNew: false });
    expect(requests.map((r) => `${r.method} ${r.table}`)).toEqual(["POST recipes", "POST recipe_ingredients", "DELETE recipe_ingredients"]);
    expect(requests[1].body).toEqual([
      { recipe_id: "r1", ingredient_id: "i1", quantity: "1st", flexible: true, sort_order: 0 },
      { recipe_id: "r1", ingredient_id: "i2", quantity: "5g", flexible: false, sort_order: 1 },
    ]);
    expect(requests[2].params.get("ingredient_id")).toBe("not.in.(i1,i2)");
  });

  it("deletes nothing from an existing recipe when the new ingredients can't be saved", async () => {
    const { api, requests } = setup(({ table }) => (table === "recipe_ingredients" ? failure(409) : []));
    await expect(api.saveRecipe(recipe, { isNew: false })).rejects.toThrow();
    expect(requests.some((r) => r.method === "DELETE")).toBe(false);
  });

  it("doesn't leave an empty new recipe behind", async () => {
    const { api, requests } = setup(({ table }) => (table === "recipe_ingredients" ? failure(409) : []));
    await expect(api.saveRecipe(recipe, { isNew: true })).rejects.toThrow();
    expect(requests.at(-1)).toMatchObject({ method: "DELETE", table: "recipes" });
  });
});

describe("importRecipe", () => {
  it("passes on what the function has to say", async () => {
    const { api } = setup(() => Response.json({ error: "Vandaag zijn er al 15 recepten geïmporteerd." }, { status: 429 }));
    await expect(api.importRecipe({ url: "https://x" })).rejects.toThrow("Vandaag zijn er al 15 recepten geïmporteerd.");
  });

  it("has a message of its own when the answer makes no sense", async () => {
    const { api } = setup(() => new Response("<html>", { status: 502 }));
    await expect(api.importRecipe({ url: "https://x" })).rejects.toThrow("Importeren lukte niet");
  });

  it("only sends a key as bearer token if it is one", async () => {
    const answer = () => ({ success: true, recipe: { id: "r1", name: "Soep" } });
    const legacy = setup(answer);
    await legacy.api.importRecipe({ text: "…" });
    expect(legacy.requests[0].headers.get("authorization")).toBe("Bearer anon");
    const modern = setup(answer, { key: "sb_publishable_x" });
    expect(await modern.api.importRecipe({ text: "…" })).toEqual({ id: "r1", name: "Soep" });
    expect(modern.requests[0].headers.get("authorization")).toBeNull();
    expect(modern.requests[0].headers.get("apikey")).toBe("sb_publishable_x");
  });
});
