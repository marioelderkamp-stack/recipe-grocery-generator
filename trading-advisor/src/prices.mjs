// Daily close prices from Yahoo Finance's public chart endpoint.
// Not verified against the live endpoint in every environment; failures throw.

export async function fetchDailyCloses(symbol, { range = '3mo', fetchImpl = fetch } = {}) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d`;
  const res = await fetchImpl(url, { headers: { 'User-Agent': 'Mozilla/5.0 (trading-advisor)' } });
  if (!res.ok) throw new Error(`price request for ${symbol} failed: HTTP ${res.status}`);
  const json = await res.json();
  return parseChart(json);
}

/** Exported for tests. */
export function parseChart(json) {
  const result = json?.chart?.result?.[0];
  if (!result || !result.timestamp) {
    throw new Error(`no price data: ${json?.chart?.error?.description ?? 'unknown error'}`);
  }
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const rows = [];
  result.timestamp.forEach((ts, i) => {
    const close = closes[i];
    if (typeof close === 'number' && Number.isFinite(close)) {
      rows.push({ date: new Date(ts * 1000).toISOString().slice(0, 10), close });
    }
  });
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}
