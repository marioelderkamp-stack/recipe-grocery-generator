#!/usr/bin/env node
import { runDaily, runEvaluate } from './app.mjs';
import { createStore } from './store.mjs';
import { paths } from './app.mjs';
import { accuracy } from './evaluate.mjs';

const cmd = process.argv[2];

async function main() {
  if (cmd === 'daily') {
    const { created, record } = runDaily();
    const verb = created ? 'New suggestion' : 'Already have a suggestion for today';
    console.log(`${verb}: ${record.action.toUpperCase()} ${record.name} (${record.symbol}) on ${record.date}`);
  } else if (cmd === 'evaluate') {
    const results = await runEvaluate();
    if (results.length === 0) console.log('Nothing pending.');
    for (const r of results) {
      if (r.error) console.log(`${r.id}: error: ${r.error}`);
      else if (r.resolved) console.log(`${r.id}: resolved, ${r.hit ? 'HIT' : 'miss'}`);
      else console.log(`${r.id}: still pending`);
    }
  } else if (cmd === 'report') {
    const a = accuracy(createStore(paths.history).all());
    console.log(JSON.stringify(a, null, 2));
  } else {
    console.log('Usage: node src/cli.mjs <daily|evaluate|report>');
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
