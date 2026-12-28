// Keeps the phone and the database in step for everything that changes while planning and shopping. A
// change is on screen at once and sent in the background; without a connection it waits, so ticking off
// groceries works in a shop without reception.
//
// Each value has a path: "plan/2026-12-23/recipeId", "checked/2026-12-20/<ingredient id>". What's waiting
// is only a set of paths. The value itself is read from the state when it's sent, so an item tapped ten
// times is still a single write, and sending one twice does no harm.

import { dayOf } from "../lib/plan.js";

const RETRY_AFTER_MS = [2_000, 5_000, 15_000, 30_000];

const read = (state, path) => path.split("/").reduce((node, key) => node?.[key], state);

// A copy of `node` with the value at a path replaced, or taken out if it's undefined.
function write(node, [key, ...rest], value) {
  const next = { ...node, [key]: rest.length > 0 ? write(node?.[key], rest, value) : value };
  if (next[key] === undefined) delete next[key];
  return next;
}

const unique = (list) => [...new Set(list)];

export function createSync({ store, api, onRefused }) {
  const waiting = new Map(); // path → version of the change
  const confirmed = new Map(); // path → when, for as long as a load is running
  let clock = 0;
  let loading = 0;
  let sending = null;
  let failures = 0;
  let retryTimer = null;

  const report = (status) => store.set({ waiting: waiting.size, ...status });

  function confirm(paths) {
    clock += 1;
    if (loading > 0) for (const path of paths) confirmed.set(path, clock);
  }

  // ---------- Sending ----------

  const weekItems = (paths) => paths.map((path) => {
    const [, weekStart, ingredientId] = path.split("/");
    return { weekStart, ingredientId, value: read(store.get(), path) };
  });

  const senders = {
    // One row per day, every row with the same fields: a request can't leave a column out for some rows.
    plan(paths) {
      const parts = paths.map((path) => path.split("/"));
      const fields = unique(parts.map(([, , field]) => field));
      return api.savePlan(unique(parts.map(([, day]) => day)).map((day) => {
        const planned = dayOf(store.get().plan, day);
        return { day, ...Object.fromEntries(fields.map((field) => [field, planned[field]])) };
      }));
    },
    locked: (paths) => api.saveLocked(weekItems(paths)),
    checked: (paths) => api.saveChecked(weekItems(paths)),
    extras: (paths) => api.saveExtras(weekItems(paths)),
    offerChoices: (paths) => api.saveOfferChoices(paths.map((path) => {
      const [, ingredientId, offerKey] = path.split("/");
      return { ingredientId, offerKey, value: read(store.get(), path) };
    })),
  };

  async function send(kind, paths) {
    const versions = paths.map((path) => waiting.get(path));
    try {
      await senders[kind](paths);
    } catch (error) {
      if (error.isTemporary) throw error;
      // The database turned it down, for instance because a recipe was deleted on another phone. Find out
      // which row it was, so the rest still gets saved.
      const rowOf = (path) => (kind === "plan" ? path.split("/")[1] : path);
      const rows = unique(paths.map(rowOf));
      if (rows.length > 1) {
        for (const row of rows) await send(kind, paths.filter((path) => rowOf(path) === row));
        return;
      }
      for (const path of paths) waiting.delete(path);
      report();
      onRefused();
      return;
    }
    confirm(paths);
    paths.forEach((path, i) => {
      if (waiting.get(path) === versions[i]) waiting.delete(path); // not changed again in the meantime
    });
  }

  async function sendAll() {
    clearTimeout(retryTimer);
    try {
      while (waiting.size > 0) {
        for (const kind of Object.keys(senders)) {
          const paths = [...waiting.keys()].filter((path) => path.startsWith(`${kind}/`));
          if (paths.length > 0) await send(kind, paths);
        }
      }
      failures = 0;
      report({ offline: false });
    } catch {
      report({ offline: true });
      retryTimer = setTimeout(flush, RETRY_AFTER_MS[Math.min(failures, RETRY_AFTER_MS.length - 1)]);
      failures += 1;
    }
  }

  function flush() {
    if (waiting.size > 0) sending ??= sendAll().finally(() => { sending = null; });
    return sending;
  }

  // ---------- Loading ----------

  // Fetches part of the state and puts it in place. A value that changed here, or was confirmed, after the
  // request went out is newer than the answer, so it stays.
  async function load(request) {
    const startedAt = ++clock;
    loading += 1;
    try {
      const fresh = await request();
      store.set((state) => {
        const patch = { ...fresh };
        // These two arrive a few weeks at a time.
        for (const key of ["checked", "extras"]) if (fresh[key]) patch[key] = { ...state[key], ...fresh[key] };
        const newer = [...waiting.keys(), ...[...confirmed].filter(([, at]) => at > startedAt).map(([path]) => path)];
        return newer.filter((path) => path.split("/")[0] in fresh)
          .reduce((next, path) => write(next, path.split("/"), read(state, path)), patch);
      });
    } finally {
      loading -= 1;
      if (loading === 0) confirmed.clear();
    }
  }

  return {
    flush,
    load,
    // Call after changing the state.
    changed(paths) {
      clock += 1;
      for (const path of paths) waiting.set(path, clock);
      report();
      return flush();
    },
    // For something that was saved directly, such as a recipe ("recipes/<id>").
    saved: confirm,
    waitingPaths: () => [...waiting.keys()],
  };
}
