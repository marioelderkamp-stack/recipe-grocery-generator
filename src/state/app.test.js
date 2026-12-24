import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dayOf, removeDish, setDish, setTwoDay } from "../lib/plan.js";
import { NO_CONNECTION, REFUSED, createFakeApi, createStorage, makeIngredient, makeRecipe } from "../test/fakeApi.js";
import { createApp } from "./app.js";

const WEEK = "2026-12-20";
const [MON, TUE] = ["2026-12-21", "2026-12-22"];

const melk = makeIngredient({ id: "melk" });
const kaas = makeIngredient({ id: "kaas" });
const soep = makeRecipe({ id: "soep", ingredients: [{ ingredientId: "melk", quantity: "100ml", flexible: false }] });
const taart = makeRecipe({ id: "taart", ingredients: [{ ingredientId: "kaas", quantity: "50g", flexible: false }] });

let clock;
function open({ data = {}, storage = createStorage(), fake = createFakeApi({ recipes: [soep, taart], ingredients: [melk, kaas], ...data }) } = {}) {
  const app = createApp({ api: fake.api, storage, now: () => clock });
  return { app, fake, storage, state: app.getState };
}
async function opened(options) {
  const context = open(options);
  await context.app.start();
  return context;
}
// Lets everything that isn't waiting for a timer or a held answer finish.
const settle = () => vi.advanceTimersByTimeAsync(0);
const isChecked = (state, id) => state().checked[WEEK]?.[id];

beforeEach(() => {
  vi.useFakeTimers();
  clock = new Date(2026, 11, 23, 18, 30);
});
afterEach(() => { vi.useRealTimers(); });

describe("starting", () => {
  it("shows this week with what's in the database", async () => {
    const { state } = await opened({ data: { plan: { [MON]: { recipeId: "soep" } }, checked: { [WEEK]: { melk: true } } } });
    expect(state()).toMatchObject({ status: "ready", weekStart: WEEK, today: "2026-12-23", offline: false });
    expect(dayOf(state().plan, MON).recipeId).toBe("soep");
    expect(isChecked(state, "melk")).toBe(true);
  });

  it("says so when there's nothing to show, and recovers", async () => {
    const context = open();
    context.fake.failWith(NO_CONNECTION);
    await context.app.start();
    expect(context.state()).toMatchObject({ status: "failed", offline: true, recipes: {} });
    context.fake.failWith(null);
    await context.app.refresh();
    expect(context.state()).toMatchObject({ status: "ready", offline: false });
  });

  it("opens with what it last knew when there's no connection", async () => {
    const first = await opened();
    first.app.saveCache();
    const second = open({ storage: first.storage, fake: first.fake });
    expect(second.state().status).toBe("ready");
    expect(second.state().recipes.soep.name).toBe("soep");
    first.fake.failWith(NO_CONNECTION);
    await second.app.start();
    expect(second.state()).toMatchObject({ status: "ready", offline: true });
  });

  it("remembers how the list was divided over the shops", async () => {
    const { app, fake, storage } = await opened();
    app.setShopBy("trips");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(open({ storage, fake }).state().shopBy).toBe("trips");
  });

  it("copes with a damaged or blocked cache", async () => {
    for (const damaged of ["{oops", "null", "3", '{"recipes":{}}', '{"data":{}}']) {
      expect((await opened({ storage: createStorage({ "kookplan.v1": damaged }) })).state().status).toBe("ready");
    }
    const blocked = { getItem() { throw new Error(); }, setItem() { throw new Error(); } };
    const { app, state } = await opened({ storage: blocked });
    app.saveCache();
    expect(state().status).toBe("ready");
  });
});

describe("ticking off groceries", () => {
  it("shows at once and sends only that item", async () => {
    const { app, fake, state } = await opened({ data: { checked: { [WEEK]: { kaas: true } } } });
    app.setCrossedOff("melk", true);
    expect(isChecked(state, "melk")).toBe(true);
    await settle();
    expect(fake.calls("saveChecked")).toEqual([[[{ weekStart: WEEK, ingredientId: "melk", value: true }]]]);
    expect(state().waiting).toBe(0);
  });

  it("sends the last choice when an item is tapped again before the first was saved", async () => {
    const { app, fake } = await opened();
    const release = fake.hold("saveChecked");
    app.setCrossedOff("melk", true);
    app.setCrossedOff("melk", false);
    app.setCrossedOff("kaas", true);
    release();
    await settle();
    expect(fake.db.checked[WEEK]).toEqual({ melk: false, kaas: true });
    expect(fake.calls("saveChecked")).toHaveLength(2);
  });

  it("keeps everything without a connection and sends it all once it's back", async () => {
    const { app, fake, state } = await opened();
    fake.failWith(NO_CONNECTION);
    app.setCrossedOff("melk", true);
    app.setCrossedOff("kaas", true);
    app.setExtra("kaas", true);
    await settle();
    expect(state()).toMatchObject({ offline: true, waiting: 3 });
    expect(isChecked(state, "kaas")).toBe(true);
    fake.failWith(null);
    await app.resume();
    await settle();
    expect(state()).toMatchObject({ offline: false, waiting: 0 });
    expect(fake.db.checked[WEEK]).toEqual({ melk: true, kaas: true });
    expect(fake.db.extras[WEEK]).toEqual({ kaas: true });
  });

  it("tries again by itself", async () => {
    const { app, fake, state } = await opened();
    fake.failWith(NO_CONNECTION);
    app.setCrossedOff("melk", true);
    await settle();
    fake.failWith(null);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(fake.db.checked[WEEK]).toEqual({ melk: true });
    expect(state().offline).toBe(false);
  });

  it("still sends what was waiting after the app was closed", async () => {
    const { app, fake, storage } = await opened();
    fake.failWith(NO_CONNECTION);
    app.setCrossedOff("melk", true);
    await settle();
    app.saveCache();
    // Meanwhile somebody else ticked off something else.
    fake.db.checked[WEEK] = { melk: false, kaas: true };
    fake.failWith(null);
    const again = await opened({ storage, fake });
    await settle();
    expect(fake.db.checked[WEEK]).toEqual({ melk: true, kaas: true });
    expect(again.state().checked[WEEK]).toEqual({ melk: true, kaas: true });
  });

  it("doesn't send a change again that was already saved", async () => {
    const { app, fake, storage } = await opened();
    const release = fake.hold("saveChecked");
    app.setCrossedOff("melk", true);
    await vi.advanceTimersByTimeAsync(1_000); // remembered as still to be sent
    release();
    await vi.advanceTimersByTimeAsync(1_000);
    fake.db.checked[WEEK].melk = false; // somebody else's choice since
    const again = await opened({ storage, fake });
    await settle();
    expect(isChecked(again.state, "melk")).toBe(false);
  });

  it("can be undone", async () => {
    const { app, fake, state } = await opened();
    app.setCrossedOff("melk", true, { undoText: "melk afgevinkt" });
    expect(state().notice.text).toBe("melk afgevinkt");
    state().notice.undo();
    await settle();
    expect(fake.db.checked[WEEK]).toEqual({ melk: false });
    expect(state().notice).toBeNull();
  });
});

describe("loading while something changes", () => {
  it("doesn't let an answer that was already under way undo a change", async () => {
    const { app, fake, state } = await opened();
    const release = fake.hold("loadGroceries");
    const loading = app.keepUp();
    app.setCrossedOff("melk", true);
    await settle(); // saved by now, but after the answer was put together
    expect(state().waiting).toBe(0);
    release();
    await loading;
    expect(isChecked(state, "melk")).toBe(true);
    // From then on the database has the last word again.
    fake.db.checked[WEEK].melk = false;
    await app.keepUp();
    expect(isChecked(state, "melk")).toBe(false);
  });

  it("keeps a change that hasn't been sent yet, and takes everything else from the database", async () => {
    const { app, fake, state } = await opened({ data: { plan: { [MON]: { recipeId: "soep" } } } });
    fake.failWith(({ name }) => (name === "savePlan" ? NO_CONNECTION : null));
    app.updatePlan((plan) => setDish(plan, TUE, "taart"));
    fake.db.plan[MON].persons = 5;
    await app.refresh();
    expect(dayOf(state().plan, TUE).recipeId).toBe("taart");
    expect(dayOf(state().plan, MON).persons).toBe(5);
  });

  it("doesn't bring back a recipe that was just deleted, or lose one that was just added", async () => {
    const { app, fake, state } = await opened();
    const release = fake.hold("load");
    const loading = app.refresh();
    await app.deleteRecipe("taart");
    await app.saveRecipe({ ...soep, id: "nieuw", ingredients: [{ ingredientId: "melk", name: "melk", quantity: "1ml", flexible: false }] }, { isNew: true });
    release();
    await loading;
    expect(Object.keys(state().recipes).sort()).toEqual(["nieuw", "soep"]);
  });

  it("shows what somebody else did as soon as the app comes back into view", async () => {
    const { app, fake, state } = await opened();
    fake.db.checked[WEEK] = { kaas: true };
    fake.db.locked[WEEK] = true;
    await app.resume();
    expect(isChecked(state, "kaas")).toBe(true);
    expect(state().locked[WEEK]).toBe(true);
  });
});

describe("keeping up while the app is on screen", () => {
  it("shows what somebody else ticked off", async () => {
    const { app, fake, state } = await opened();
    fake.db.checked[WEEK] = { kaas: true };
    await app.keepUp();
    expect(isChecked(state, "kaas")).toBe(true);
    expect(fake.calls("load")).toHaveLength(1); // only the groceries, not everything
  });

  it("catches up with everything once there's a connection again", async () => {
    const { app, fake, state } = await opened();
    fake.failWith(NO_CONNECTION);
    await app.keepUp();
    expect(state().offline).toBe(true);
    fake.failWith(null);
    fake.db.recipes.koek = makeRecipe({ id: "koek" });
    await app.keepUp();
    expect(state()).toMatchObject({ offline: false, recipes: { koek: { id: "koek" } } });
  });

  it("also does so when it was a waiting change that got through first", async () => {
    const { app, fake, state } = await opened();
    fake.failWith(NO_CONNECTION);
    app.setCrossedOff("melk", true);
    await settle();
    fake.failWith(null);
    fake.db.recipes.koek = makeRecipe({ id: "koek" });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(state()).toMatchObject({ offline: false, waiting: 0, recipes: { koek: { id: "koek" } } });
    expect(fake.calls("load")).toHaveLength(2);
  });
});

describe("a change the database doesn't accept", () => {
  it("is dropped and reported, without holding up the rest", async () => {
    const { app, fake, state } = await opened();
    const mentions = (args, id) => JSON.stringify(args).includes(id);
    fake.failWith(({ name, args }) => (name === "saveChecked" && mentions(args, "melk") ? REFUSED : null));
    const release = fake.hold("saveChecked");
    app.setCrossedOff("boter", true);
    app.setCrossedOff("melk", true); // these two wait for the first, and go out together
    app.setCrossedOff("kaas", true);
    release();
    await settle();
    expect(fake.db.checked[WEEK]).toEqual({ boter: true, kaas: true });
    expect(state()).toMatchObject({ refused: true, waiting: 0 });
    expect(isChecked(state, "melk")).toBeUndefined(); // back to what's really there
    app.dismissRefused();
    expect(state().refused).toBe(false);
  });
});

describe("the plan", () => {
  it("saves all days that change in one request, with only the fields that matter", async () => {
    const { app, fake } = await opened({ data: { plan: { [MON]: { recipeId: "soep" }, [TUE]: { recipeId: "taart", persons: 5 } } } });
    app.updatePlan((plan) => setTwoDay(plan, MON, true));
    await settle();
    expect(fake.calls("savePlan")).toEqual([[[
      { day: MON, twoDay: true, recipeId: "soep", persons: null },
      { day: TUE, twoDay: false, recipeId: null, persons: null },
    ]]]);
  });

  it("undoes exactly what was changed", async () => {
    const { app, fake, state } = await opened({ data: { plan: { [MON]: { recipeId: "soep", persons: 4, sideRecipeId: "taart" } } } });
    app.updatePlan((plan) => removeDish(plan, MON), "soep verwijderd");
    expect(dayOf(state().plan, MON).recipeId).toBeNull();
    state().notice.undo();
    await settle();
    expect(fake.db.plan[MON]).toMatchObject({ recipeId: "soep", persons: 4, sideRecipeId: "taart" });
    expect(state().notice).toBeNull();
  });

  it("sends nothing when nothing changes", async () => {
    const { app, fake } = await opened();
    app.updatePlan((plan) => plan, "niets");
    await settle();
    expect(fake.calls("savePlan")).toEqual([]);
  });

  it("locks and unlocks the week on screen", async () => {
    const { app, fake } = await opened();
    app.toggleLock();
    await settle();
    expect(fake.db.locked).toEqual({ [WEEK]: true });
    app.toggleLock();
    await settle();
    expect(fake.db.locked).toEqual({ [WEEK]: false });
  });
});

describe("the calendar", () => {
  it("moves along to the new week if you were looking at the current one", async () => {
    const { app, state } = await opened();
    clock = new Date(2026, 11, 27, 0, 5);
    app.keepUp();
    expect(state()).toMatchObject({ today: "2026-12-27", weekStart: "2026-12-27" });
  });

  it("stays where you are if you were looking at another week", async () => {
    const { app, state } = await opened();
    await app.goToWeek("2026-12-13");
    clock = new Date(2026, 11, 27, 0, 5);
    app.keepUp();
    expect(state()).toMatchObject({ today: "2026-12-27", weekStart: "2026-12-13" });
  });
});

describe("recipes", () => {
  it("creates ingredients that don't exist yet", async () => {
    const { app, fake, state } = await opened();
    await app.saveRecipe({ ...soep, ingredients: [
      { ingredientId: "melk", name: "melk", quantity: "50ml", flexible: true },
      { ingredientId: null, name: "tahin", quantity: "5ml", flexible: false },
    ] }, { isNew: false });
    expect(fake.calls("ensureIngredients")).toEqual([[["tahin"]]]);
    expect(state().recipes.soep.ingredients).toEqual([
      { ingredientId: "melk", quantity: "50ml", flexible: true },
      { ingredientId: "id-tahin", quantity: "5ml", flexible: false },
    ]);
    expect(state().ingredients["id-tahin"].name).toBe("tahin");
  });

  it("leaves the recipe as it was when saving fails", async () => {
    const { app, fake, state } = await opened();
    fake.failWith(NO_CONNECTION);
    await expect(app.saveRecipe({ ...soep, name: "Anders" }, { isNew: false })).rejects.toBe(NO_CONNECTION);
    expect(state().recipes.soep.name).toBe("soep");
  });

  it("catches up when it's refused because of what somebody else did", async () => {
    const { app, fake, state } = await opened();
    fake.failWith(({ name }) => (name === "saveRecipe" ? REFUSED : null));
    delete fake.db.ingredients.melk;
    await expect(app.saveRecipe({ ...soep, name: "Anders" }, { isNew: false })).rejects.toBe(REFUSED);
    expect(state().ingredients.melk).toBeUndefined();
  });

  it("takes a deleted recipe out of the plan", async () => {
    const { app, state } = await opened({ data: { plan: { [MON]: { recipeId: "soep", sideRecipeId: "taart" }, [TUE]: { recipeId: "taart" } } } });
    await app.deleteRecipe("taart");
    expect(state().recipes.taart).toBeUndefined();
    expect(dayOf(state().plan, MON)).toMatchObject({ recipeId: "soep", sideRecipeId: null });
    expect(dayOf(state().plan, TUE).recipeId).toBeNull();
  });

  it("shows an imported recipe", async () => {
    const { app, state } = await opened();
    await app.importRecipe({ url: "https://example.com" });
    expect(state().recipes.imported).toBeDefined();
  });
});

describe("ingredients", () => {
  it("merges two into one, in the recipes as well", async () => {
    const { app, fake, state } = await opened();
    await app.mergeIngredient("melk", "kaas");
    expect(state().ingredients.melk).toBeUndefined();
    expect(state().recipes.soep.ingredients).toEqual([{ ingredientId: "kaas", quantity: "100ml", flexible: false }]);
    expect(fake.db.recipes.soep.ingredients[0].ingredientId).toBe("kaas");
  });

  it("keeps what only the merged ingredient knew", async () => {
    const { app, fake, state } = await opened({ data: { ingredients: [
      makeIngredient({ id: "melk", staple: "usual", availability: { ah: "bio" } }), kaas,
    ] } });
    await app.mergeIngredient("melk", "kaas");
    expect(state().ingredients.kaas).toMatchObject({ staple: "usual", availability: { ah: "bio" } });
    expect(fake.db.ingredients.kaas).toMatchObject({ staple: "usual", availability: { ah: "bio" } });
  });

  it("only touches the shops that changed", async () => {
    const { app, state } = await opened({ data: { ingredients: [makeIngredient({ id: "melk", availability: { ah: "bio" } })] } });
    await app.updateIngredient("melk", { availability: { lidl: "bio" }, staple: "usual" });
    expect(state().ingredients.melk).toMatchObject({ availability: { ah: "bio", lidl: "bio" }, staple: "usual" });
  });
});

describe("adding an item to the list", () => {
  it("takes effect at once for something it knows, whatever the capitals", async () => {
    const { app, fake, state } = await opened();
    app.addItem(" Melk ");
    await settle();
    expect(state().newItems).toEqual([]);
    expect(fake.db.extras[WEEK]).toEqual({ melk: true });
  });

  it("waits for confirmation of something new, and survives a failed attempt", async () => {
    const { app, fake, state } = await opened();
    app.addItem("batterijn");
    const [{ id }] = state().newItems;
    app.updateNewItem(id, { name: "batterijen", aisleCategory: "houdbaar" });
    fake.failWith(NO_CONNECTION);
    await app.confirmNewItem(id);
    expect(state().newItems[0]).toMatchObject({ name: "batterijen", failed: true });
    fake.failWith(null);
    await app.confirmNewItem(id);
    await settle();
    expect(state().newItems).toEqual([]);
    expect(state().ingredients[id]).toMatchObject({ name: "batterijen", aisleCategory: "houdbaar" });
    expect(fake.db.extras[WEEK]).toEqual({ [id]: true });
  });

  it("belongs to the week it was typed in", async () => {
    const { app, fake, state } = await opened();
    app.addItem("batterijen");
    const [{ id }] = state().newItems;
    await app.goToWeek("2026-12-27");
    await app.confirmNewItem(id);
    await settle();
    expect(fake.db.extras).toEqual({ [WEEK]: { [id]: true } });
  });

  it("uses the existing ingredient if the name was corrected into one", async () => {
    const { app, fake, state } = await opened();
    app.addItem("melkk");
    const [{ id }] = state().newItems;
    app.updateNewItem(id, { name: "Melk" });
    await app.confirmNewItem(id);
    await settle();
    expect(fake.db.extras[WEEK]).toEqual({ melk: true });
    expect(state().ingredients[id]).toBeUndefined();
  });

  it("can be taken off again, and put back", async () => {
    const { app, fake, state } = await opened({ data: { extras: { [WEEK]: { melk: true } } } });
    app.setExtra("melk", false, { undoText: "melk verwijderd" });
    await settle();
    expect(fake.db.extras[WEEK].melk).toBe(false);
    state().notice.undo();
    await settle();
    expect(fake.db.extras[WEEK].melk).toBe(true);
  });
});
