// Remembers on the phone what was last loaded and what's still waiting to be sent, so the app opens at
// once, also without a connection.

import { addDays } from "../lib/dates.js";

// Goes up whenever the shape of the data changes; an older copy is then ignored.
const KEY = "kookplan.v1";
const KEEP_WEEKS_FOR_DAYS = 35;

// The parts of the state that are kept.
export const CACHED = ["recipes", "ingredients", "plan", "locked", "checked", "extras", "offers", "offerChoices", "shopBy"];

// Returns { data, waiting }, or null when there's nothing usable.
export function readCache(storage) {
  try {
    const saved = JSON.parse(storage.getItem(KEY));
    return saved?.data && Array.isArray(saved.waiting) ? saved : null;
  } catch {
    return null;
  }
}

export function writeCache(storage, state, waiting) {
  const oldest = addDays(state.today, -KEEP_WEEKS_FOR_DAYS);
  const recent = (weeks) => Object.fromEntries(Object.entries(weeks).filter(([weekStart]) => weekStart >= oldest));
  const data = {
    ...Object.fromEntries(CACHED.map((key) => [key, state[key]])), checked: recent(state.checked), extras: recent(state.extras),
  };
  try {
    storage.setItem(KEY, JSON.stringify({ data, waiting }));
  } catch {
    // Full, or switched off: the app works without it.
  }
}

export function clearCache(storage) {
  try {
    storage.removeItem(KEY);
  } catch {
    // Nothing to clear, then.
  }
}
