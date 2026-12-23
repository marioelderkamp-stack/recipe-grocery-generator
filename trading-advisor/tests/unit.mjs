import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { suggest } from '../src/engine.mjs';
import { evaluateSuggestion, accuracy } from '../src/evaluate.mjs';
import { parseChart } from '../src/prices.mjs';
import { createStore } from '../src/store.mjs';
import { runDaily, runEvaluate } from '../src/app.mjs';

const U = [{ symbol: 'A', name: 'Alpha' }, { symbol: 'B', name: 'Beta' }];

test('suggest returns the required shape and uses universe members', () => {
  const s = suggest({ universe: U, date: '2026-01-02', random: () => 0.7 });
  assert.equal(s.date, '2026-01-02');
  assert.ok(U.some((u) => u.symbol === s.symbol));
  assert.ok(['buy', 'sell'].includes(s.action));
  assert.equal(typeof s.reason, 'string');
});

test('suggest rejects an empty universe', () => {
  assert.throws(() => suggest({ universe: [], date: '2026-01-02' }));
});

const closes = [
  { date: '2026-01-02', close: 100 },
  { date: '2026-01-05', close: 110 },
  { date: '2026-01-06', close: 105 },
];

test('buy is a hit when price rises over horizon', () => {
  const r = evaluateSuggestion({ date: '2026-01-02', action: 'buy' }, closes, 1);
  assert.equal(r.entryPrice, 100);
  assert.equal(r.exitPrice, 110);
  assert.equal(r.returnPct, 10);
  assert.equal(r.hit, true);
});

test('sell is a hit when price falls over horizon', () => {
  const r = evaluateSuggestion({ date: '2026-01-05', action: 'sell' }, closes, 1);
  assert.equal(r.returnPct, -4.5455);
  assert.equal(r.hit, true);
});

test('entry uses first trading day on or after suggestion date (weekend)', () => {
  const r = evaluateSuggestion({ date: '2026-01-03', action: 'buy' }, closes, 1);
  assert.equal(r.entryDate, '2026-01-05');
});

test('returns null while horizon has not passed', () => {
  assert.equal(evaluateSuggestion({ date: '2026-01-06', action: 'buy' }, closes, 1), null);
  assert.equal(evaluateSuggestion({ date: '2026-02-01', action: 'buy' }, closes, 1), null);
});

test('accuracy aggregates only resolved suggestions', () => {
  const a = accuracy([
    { status: 'resolved', action: 'buy', hit: true },
    { status: 'resolved', action: 'buy', hit: false },
    { status: 'resolved', action: 'sell', hit: true },
    { status: 'pending', action: 'sell' },
  ]);
  assert.equal(a.total, 4);
  assert.equal(a.resolved, 3);
  assert.equal(a.pending, 1);
  assert.equal(a.hits, 2);
  assert.equal(a.hitRate, 0.6667);
  assert.equal(a.byAction.buy.hitRate, 0.5);
});

test('accuracy with nothing resolved has null rate', () => {
  assert.equal(accuracy([]).hitRate, null);
});

test('parseChart drops null closes and sorts by date', () => {
  const rows = parseChart({
    chart: { result: [{ timestamp: [1767312000, 1767225600, 1767398400], indicators: { quote: [{ close: [5, null, 7] }] } }] },
  });
  assert.deepEqual(rows.map((r) => r.close), [5, 7]);
  assert.ok(rows[0].date < rows[1].date);
});

test('parseChart throws on error payload', () => {
  assert.throws(() => parseChart({ chart: { result: null, error: { description: 'Not Found' } } }), /Not Found/);
});

test('store: add, duplicate guard, update', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ta-'));
  try {
    const store = createStore(join(dir, 'h.json'));
    assert.deepEqual(store.all(), []);
    const rec = store.add({ date: '2026-01-02', symbol: 'A', name: 'Alpha', action: 'buy' });
    assert.equal(rec.status, 'pending');
    assert.throws(() => store.add({ date: '2026-01-02', symbol: 'B', name: 'Beta', action: 'sell' }));
    store.update(rec.id, { status: 'resolved', hit: true });
    assert.equal(store.all()[0].status, 'resolved');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runDaily is idempotent per date; runEvaluate resolves pending', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ta-'));
  try {
    const store = createStore(join(dir, 'h.json'));
    const first = runDaily({ store, date: '2026-01-02', random: () => 0 });
    const second = runDaily({ store, date: '2026-01-02', random: () => 0 });
    assert.equal(first.created, true);
    assert.equal(second.created, false);
    assert.equal(store.all().length, 1);

    const results = await runEvaluate({
      store,
      getCloses: async () => [
        { date: '2026-01-02', close: 10 },
        { date: '2026-01-05', close: 12 },
      ],
    });
    assert.equal(results[0].resolved, true);
    const rec = store.all()[0];
    assert.equal(rec.status, 'resolved');
    assert.equal(rec.hit, rec.action === 'buy');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runEvaluate records price errors without crashing', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ta-'));
  try {
    const store = createStore(join(dir, 'h.json'));
    runDaily({ store, date: '2026-01-02', random: () => 0 });
    const results = await runEvaluate({ store, getCloses: async () => { throw new Error('down'); } });
    assert.equal(results[0].error, 'down');
    assert.equal(store.all()[0].status, 'pending');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
