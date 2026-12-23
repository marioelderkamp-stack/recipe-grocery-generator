// Shared wiring for the CLI and the web server.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { suggest } from './engine.mjs';
import { createStore } from './store.mjs';
import { evaluateSuggestion, accuracy } from './evaluate.mjs';
import { fetchDailyCloses } from './prices.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

export const paths = {
  root,
  history: join(root, 'data', 'history.json'),
  universe: join(root, 'config', 'universe.json'),
  publicDir: join(root, 'public'),
};

export function loadUniverse() {
  return JSON.parse(readFileSync(paths.universe, 'utf8'));
}

export function todayIso(now = new Date()) {
  return now.toISOString().slice(0, 10); // UTC date
}

/** Create today's suggestion if it does not exist yet. Returns {created, record}. */
export function runDaily({ store = createStore(paths.history), date = todayIso(), random } = {}) {
  const existing = store.getForDate(date);
  if (existing) return { created: false, record: existing };
  const config = loadUniverse();
  const s = suggest({ universe: config.stocks, date, random });
  return { created: true, record: store.add(s) };
}

/**
 * Resolve pending suggestions using daily closes.
 * `getCloses` is injectable for tests; defaults to Yahoo.
 */
export async function runEvaluate({
  store = createStore(paths.history),
  getCloses = (symbol) => fetchDailyCloses(symbol),
} = {}) {
  const horizon = loadUniverse().horizonTradingDays;
  const pending = store.all().filter((s) => s.status === 'pending');
  const bySymbol = new Map();
  const results = [];
  for (const s of pending) {
    if (!bySymbol.has(s.symbol)) {
      try {
        bySymbol.set(s.symbol, await getCloses(s.symbol));
      } catch (err) {
        results.push({ id: s.id, error: err.message });
        continue;
      }
    }
    const outcome = evaluateSuggestion(s, bySymbol.get(s.symbol), horizon);
    if (outcome) {
      store.update(s.id, { status: 'resolved', ...outcome });
      results.push({ id: s.id, resolved: true, hit: outcome.hit });
    } else {
      results.push({ id: s.id, resolved: false });
    }
  }
  return results;
}

export function buildState(store = createStore(paths.history), date = todayIso()) {
  const all = store.all().sort((a, b) => b.date.localeCompare(a.date));
  return {
    today: all.find((s) => s.date === date) ?? null,
    history: all,
    accuracy: accuracy(all),
    disclaimer:
      'Educational experiment, not financial advice. The current suggestion engine is a random placeholder.',
  };
}
