// Pure evaluation logic: given a suggestion and a daily close series, decide
// whether it resolved and whether it was a hit.

/**
 * @param {object} suggestion  { date, action }
 * @param {Array<{date:string, close:number}>} closes  sorted ascending by date
 * @param {number} horizon     number of trading bars after entry to exit
 * @returns {null | {entryDate, entryPrice, exitDate, exitPrice, returnPct, hit}}
 *   null while the horizon has not yet passed.
 */
export function evaluateSuggestion(suggestion, closes, horizon) {
  const entryIdx = closes.findIndex((c) => c.date >= suggestion.date);
  if (entryIdx === -1) return null;
  const exitIdx = entryIdx + horizon;
  if (exitIdx >= closes.length) return null;

  const entry = closes[entryIdx];
  const exit = closes[exitIdx];
  const returnPct = ((exit.close - entry.close) / entry.close) * 100;
  const hit = suggestion.action === 'buy' ? returnPct > 0 : returnPct < 0;

  return {
    entryDate: entry.date,
    entryPrice: entry.close,
    exitDate: exit.date,
    exitPrice: exit.close,
    returnPct: round(returnPct, 4),
    hit,
  };
}

/** Aggregate accuracy over resolved suggestions. */
export function accuracy(suggestions) {
  const resolved = suggestions.filter((s) => s.status === 'resolved');
  const hits = resolved.filter((s) => s.hit).length;
  const byAction = {};
  for (const action of ['buy', 'sell']) {
    const subset = resolved.filter((s) => s.action === action);
    byAction[action] = {
      resolved: subset.length,
      hits: subset.filter((s) => s.hit).length,
      hitRate: subset.length ? round(subset.filter((s) => s.hit).length / subset.length, 4) : null,
    };
  }
  return {
    total: suggestions.length,
    pending: suggestions.length - resolved.length,
    resolved: resolved.length,
    hits,
    hitRate: resolved.length ? round(hits / resolved.length, 4) : null,
    byAction,
  };
}

function round(n, digits) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}
