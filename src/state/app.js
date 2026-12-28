// Everything the app can do. Components read the state and call these; what a change means for the week
// plan or the list is worked out in lib/.

import { addDays, todayKey, weekStartOf } from "../lib/dates.js";
import { cleanName, emptyIngredient, findByName, inheritance, withChanges } from "../lib/ingredients.js";
import { applyChanges, planChanges, removeRecipe } from "../lib/plan.js";
import { replaceIngredient } from "../lib/recipes.js";
import { CACHED, readCache, writeCache } from "./cache.js";
import { createStore } from "./store.js";
import { createSync } from "./sync.js";

const SAVE_CACHE_AFTER_MS = 300;

const byId = (items) => Object.fromEntries(items.map((item) => [item.id, item]));
const without = (items, id) => Object.fromEntries(Object.entries(items).filter(([key]) => key !== id));
const planPaths = (changes) =>
  Object.entries(changes).flatMap(([day, fields]) => Object.keys(fields).map((field) => `plan/${day}/${field}`));

export function createApp({ api, storage, now = () => new Date() }) {
  const cached = readCache(storage);
  const today = todayKey(now());

  const store = createStore({
    // Kept in the database:
    recipes: {}, // id → recipe
    ingredients: {}, // id → ingredient, see lib/ingredients.js
    plan: {}, // day → what's planned, see lib/plan.js
    locked: {}, // week → true
    checked: {}, // week → { [ingredient id]: crossed off or not }
    extras: {}, // week → { [ingredient id]: true if added by hand }
    offers: [], // what's on offer in the shops, see lib/offers.js
    offerChoices: {}, // ingredient id → { [offer key]: it is or isn't what we buy }

    // On this phone only:
    shopBy: "bio", // how Winkel divides the list: "bio", "trips" (see lib/stores.js) or "all"
    ...cached?.data,

    // Until the app closes:
    today,
    weekStart: weekStartOf(today),
    newItems: [], // typed under Lijst but not confirmed yet
    notice: null, // the message at the bottom, with a way back
    status: cached?.data ? "ready" : "loading", // or "failed", when there's nothing to show at all
    offline: false,
    refused: false, // a change the database didn't accept
    waiting: 0, // changes that still have to be sent
  });

  const sync = createSync({
    store,
    api,
    onRefused() {
      store.set({ refused: true });
      refresh();
    },
  });

  // ---------- Loading ----------

  // The week on screen and the ones a swipe away.
  const fetchGroceries = () => {
    const { weekStart } = store.get();
    return sync.load(() => api.loadGroceries([addDays(weekStart, -7), weekStart, addDays(weekStart, 7)]));
  };
  const loadGroceries = () => fetchGroceries().catch(() => store.set({ offline: true }));

  // Nice to have: without them the rest of the app works as ever.
  const loadOffers = () => sync.load(api.loadOffers).catch(() => {});

  let refreshing = null;
  function refresh() {
    refreshing ??= Promise.all([sync.load(api.load), fetchGroceries(), loadOffers()])
      .then(() => store.set({ status: "ready", offline: false }))
      .catch(() => store.set((state) => ({ status: state.status === "ready" ? "ready" : "failed", offline: true })))
      .finally(() => { refreshing = null; });
    return refreshing;
  }
  // After a change on the server: a refresh that was already running may have missed it.
  async function refreshAgain() {
    await refreshing;
    return refresh();
  }

  function goToWeek(weekStart) {
    store.set({ weekStart, notice: null });
    return loadGroceries();
  }

  function updateToday() {
    const day = todayKey(now());
    if (day === store.get().today) return;
    store.set(({ today: yesterday, weekStart }) => ({
      today: day,
      // Whoever was looking at the current week wants to see the current week.
      weekStart: weekStart === weekStartOf(yesterday) ? weekStartOf(day) : weekStart,
    }));
  }

  // On opening the app, and every time it comes back into view or online: somebody else may have changed
  // something, and there may be changes left to send.
  function resume() {
    updateToday();
    sync.flush();
    return refresh();
  }

  // Every so often while the app is on screen, so that two people in the shop see what the other has
  // already taken.
  function keepUp() {
    updateToday();
    return store.get().offline ? resume() : loadGroceries();
  }

  // Once anything gets through again, the rest is out of date as well.
  let wasOffline = false;
  store.subscribe(() => {
    const { offline } = store.get();
    const isBack = wasOffline && !offline;
    wasOffline = offline;
    if (isBack) refresh();
  });

  // ---------- Remembering ----------

  const saveCache = () => writeCache(storage, store.get(), sync.waitingPaths());
  let cacheTimer = null;
  let remembered = store.get();
  store.subscribe(() => {
    const state = store.get();
    const isSame = [...CACHED, "waiting"].every((key) => state[key] === remembered[key]);
    if (isSame || state.status !== "ready") return;
    remembered = state;
    clearTimeout(cacheTimer);
    cacheTimer = setTimeout(saveCache, SAVE_CACHE_AFTER_MS);
  });

  // ---------- The message with "Ongedaan maken" ----------

  const notify = (text, undo) => store.set({ notice: text ? { text, undo } : null });

  // ---------- The week ----------

  // Changes the plan with one of the functions from lib/plan.js. With `undoText` the change can be undone.
  function updatePlan(change, undoText) {
    const before = store.get().plan;
    const after = change(before);
    const changes = planChanges(before, after);
    if (Object.keys(changes).length === 0) return;
    store.set({ plan: after });
    sync.changed(planPaths(changes));
    notify(undoText, () => updatePlan((plan) => applyChanges(plan, planChanges(after, before))));
  }

  // Sets a value for one ingredient in one week; `kind` is "checked" or "extras".
  function setForWeek(kind, ingredientId, value, { undoText, weekStart = store.get().weekStart } = {}) {
    store.set((state) => ({ [kind]: { ...state[kind], [weekStart]: { ...state[kind][weekStart], [ingredientId]: value } } }));
    sync.changed([`${kind}/${weekStart}/${ingredientId}`]);
    notify(undoText, () => setForWeek(kind, ingredientId, !value, { weekStart }));
  }
  const setCrossedOff = (ingredientId, crossedOff, options) => setForWeek("checked", ingredientId, crossedOff, options);
  const setExtra = (ingredientId, isExtra, options) => setForWeek("extras", ingredientId, isExtra, options);

  // Whether an offer is about the thing this household buys; null takes the answer back.
  function chooseOffer(ingredientId, offerKey, isIt) {
    store.set(({ offerChoices }) =>
      ({ offerChoices: { ...offerChoices, [ingredientId]: { ...offerChoices[ingredientId], [offerKey]: isIt } } }));
    sync.changed([`offerChoices/${ingredientId}/${offerKey}`]);
  }

  function toggleLock() {
    const { weekStart, locked } = store.get();
    store.set({ locked: { ...locked, [weekStart]: !locked[weekStart] } });
    sync.changed([`locked/${weekStart}`]);
    notify(null);
  }

  // ---------- Recipes and ingredients: only with a connection, and every one of these can fail ----------

  // Turned down by the database, somebody else probably changed or deleted the same thing. The error goes
  // on to the screen that asked for it, which by then shows how things really are.
  const attempt = (action) => async (...args) => {
    try {
      return await action(...args);
    } catch (error) {
      if (!error.isTemporary) await refreshAgain();
      throw error;
    }
  };

  const putIngredients = (ingredients) => {
    store.set((state) => ({ ingredients: { ...state.ingredients, ...byId(ingredients) } }));
    sync.saved(ingredients.map(({ id }) => `ingredients/${id}`));
  };
  const putRecipes = (recipes) => {
    store.set((state) => ({ recipes: { ...state.recipes, ...byId(recipes) } }));
    sync.saved(recipes.map(({ id }) => `recipes/${id}`));
  };

  // Takes a recipe as read from the form: ingredients that don't exist yet have a name but no id.
  async function saveRecipe(recipe, { isNew }) {
    const created = await api.ensureIngredients(recipe.ingredients.filter((row) => !row.ingredientId).map((row) => row.name));
    putIngredients(created);
    const saved = {
      ...recipe,
      ingredients: recipe.ingredients.map(({ ingredientId, name, quantity, flexible }) => ({
        ingredientId: ingredientId ?? created.find((ingredient) => ingredient.name === name).id, quantity, flexible,
      })),
    };
    await api.saveRecipe(saved, { isNew });
    putRecipes([saved]);
  }

  async function suspendRecipe(id) {
    await api.suspendRecipe(id);
    putRecipes([{ ...store.get().recipes[id], suspended: true }]);
  }

  async function deleteRecipe(id) {
    await sync.flush(); // a change to the plan that still mentions it would be refused afterwards
    await api.deleteRecipe(id);
    const { plan } = store.get();
    const planned = removeRecipe(plan, id);
    store.set((state) => ({ recipes: without(state.recipes, id), plan: planned }));
    sync.saved([`recipes/${id}`, ...planPaths(planChanges(plan, planned))]);
  }

  async function importRecipe(input) {
    const recipe = await api.importRecipe(input);
    await refreshAgain();
    return recipe;
  }

  async function createIngredient(ingredient) {
    await api.createIngredient(ingredient);
    putIngredients([ingredient]);
    return ingredient;
  }

  // `changes` holds only what's different; availability only the stores that changed.
  async function updateIngredient(id, changes) {
    await api.updateIngredient(id, changes);
    putIngredients([withChanges(store.get().ingredients[id], changes)]);
  }

  async function mergeIngredient(fromId, intoId) {
    await sync.flush();
    const { recipes, ingredients } = store.get();
    const { changed } = replaceIngredient(recipes, fromId, intoId);
    const changes = inheritance(ingredients[fromId], ingredients[intoId]);
    try {
      await api.mergeIngredient(fromId, intoId, { recipes: changed, changes });
      putRecipes(changed);
      putIngredients([withChanges(ingredients[intoId], changes)]);
      forgetIngredient(fromId);
    } finally {
      refreshAgain(); // for what was crossed off, and to see how far it got if it failed halfway
    }
  }

  async function deleteIngredient(id) {
    await sync.flush();
    await api.deleteIngredient(id);
    forgetIngredient(id);
  }

  function forgetIngredient(id) {
    store.set((state) => ({ ingredients: without(state.ingredients, id) }));
    sync.saved([`ingredients/${id}`]);
  }

  // ---------- New items under Lijst ----------

  // Adding something the app already knows takes effect right away. Anything else first becomes a "nieuw"
  // row, where the name can still be corrected before it ends up among the ingredients.
  function addItem(typedName) {
    const name = cleanName(typedName);
    const known = findByName(store.get().ingredients, name);
    if (known) setExtra(known.id, true);
    else if (name) {
      store.set(({ newItems, weekStart }) => ({
        newItems: [...newItems, { id: crypto.randomUUID(), weekStart, name, aisleCategory: null, availability: {}, failed: false }],
      }));
    }
  }

  const updateNewItem = (id, patch) =>
    store.set(({ newItems }) => ({ newItems: newItems.map((item) => (item.id === id ? { ...item, ...patch } : item)) }));
  const removeNewItem = (id) => store.set(({ newItems }) => ({ newItems: newItems.filter((item) => item.id !== id) }));

  async function confirmNewItem(id) {
    const { newItems, ingredients } = store.get();
    const { name, weekStart, aisleCategory, availability } = newItems.find((item) => item.id === id);
    const known = findByName(ingredients, name);
    try {
      if (!known) {
        await createIngredient({ ...emptyIngredient(cleanName(name)), id, aisleCategory, availability });
      } else if (aisleCategory || Object.keys(availability).length > 0) {
        await updateIngredient(known.id, { ...(aisleCategory && { aisleCategory }), availability });
      }
      removeNewItem(id);
      setExtra(known?.id ?? id, true, { weekStart });
    } catch (error) {
      updateNewItem(id, { failed: true });
      if (!error.isTemporary) refreshAgain(); // somebody else may just have added the same thing
    }
  }

  return {
    getState: store.get,
    subscribe: store.subscribe,

    start() {
      // What this phone hadn't been able to send last time goes first.
      if (cached?.waiting.length > 0) sync.changed(cached.waiting);
      return refresh();
    },
    resume,
    refresh,
    keepUp,
    saveCache,

    goToWeek,
    toggleLock,
    updatePlan,
    setShopBy: (shopBy) => store.set({ shopBy }),
    setCrossedOff,
    setExtra,
    chooseOffer,
    addItem,
    updateNewItem,
    removeNewItem,
    confirmNewItem,

    saveRecipe: attempt(saveRecipe),
    suspendRecipe: attempt(suspendRecipe),
    deleteRecipe: attempt(deleteRecipe),
    importRecipe,
    createIngredient: attempt(createIngredient),
    updateIngredient: attempt(updateIngredient),
    mergeIngredient: attempt(mergeIngredient),
    deleteIngredient: attempt(deleteIngredient),

    dismissNotice: () => notify(null),
    dismissRefused: () => store.set({ refused: false }),
  };
}
