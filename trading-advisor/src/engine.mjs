// Suggestion engine. PLACEHOLDER: picks a random stock and a random action.
// Replace the body of `suggest` with the real analysis later; keep the signature
// and return shape so the rest of the app (storage, evaluation, UI) does not change.

/**
 * @param {object} opts
 * @param {Array<{symbol:string,name:string}>} opts.universe
 * @param {string} opts.date            ISO date YYYY-MM-DD the suggestion is for
 * @param {() => number} [opts.random]  injectable RNG (tests)
 * @returns {{date:string, symbol:string, name:string, action:'buy'|'sell', reason:string}}
 */
export function suggest({ universe, date, random = Math.random }) {
  if (!Array.isArray(universe) || universe.length === 0) {
    throw new Error('universe is empty');
  }
  const stock = universe[Math.floor(random() * universe.length)];
  const action = random() < 0.5 ? 'buy' : 'sell';
  return {
    date,
    symbol: stock.symbol,
    name: stock.name,
    action,
    reason: 'placeholder: random pick (no analysis yet)',
  };
}
