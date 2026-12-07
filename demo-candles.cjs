// Deterministic, fictional OHLC data for trying the workspace offline.
function demoCandles() {
  const rows = [];
  const start = Date.UTC(2025, 0, 6);
  let open = 110000;
  let seed = 42;

  for (let day = 0; day < 10; day++) {
    const tradeDay = day + (day >= 5 ? 2 : 0);
    for (let minute = 0; minute < 1440; minute++) {
      const clock = new Date(start + (tradeDay * 1440 + minute) * 60000).toISOString();
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const close = open + (seed >>> 16) % 41 - 20;
      const high = Math.max(open, close) + 1 + (seed >>> 8) % 12;
      const low = Math.min(open, close) - 1 - seed % 12;
      const prices = [open, high, low, close].map(price => (price / 100000).toFixed(5));
      rows.push([clock.slice(0, 10).replaceAll('-', '.'), clock.slice(11, 16), ...prices, 0].join(','));
      open = close;
    }
  }

  return rows.join('\n') + '\n';
}

module.exports = demoCandles;
