# MeowPips Backtesting

MeowPips Backtesting is a local EUR/USD replay workspace for practicing discretionary trades. Replay one-minute candles, place simulated orders, annotate charts, and review results across independent sessions. The app runs on your computer and uses browser storage for your workspace.

## Quick start

Use a recent Node.js LTS release with npm and a modern browser. Clone the repository, then run these commands from its root.

```sh
npm ci
npm start
```

Open [the local dashboard](http://127.0.0.1:4173). Keep the terminal open while using the app. On Windows, [Start Backtesting.cmd](Start%20Backtesting.cmd) also installs dependencies as needed, builds the chart, and opens the browser.

A fresh clone uses 14,400 **synthetic demo** candles so you can try the complete workflow immediately. The chart and simulator work offline after installation. Market Watch needs an internet connection.

## Run a backtest

1. Choose **New session** on the dashboard. Set the name, starting balance, timeframe, start time, spread, commission, and leverage.
2. Open the session and use the replay strip to play, pause, change speed, or step by one minute or one chart bar. Higher timeframes aggregate revealed minutes only, including a partially formed candle.
3. Open **New order** or use **Buy** or **Sell**. Choose a market, limit, or stop order. Set fixed lots or size by risk percentage with a stop loss. Drag stop-loss and take-profit handles on the chart or enter prices in the order form.
4. Manage open positions and pending orders from the trade panel. Review closed trades in the replay ledger or open **Analytics** on the dashboard to see results by session or across the workspace and export a trade CSV.

The chart offers candles, hollow candles, OHLC bars, and area charts, along with indicators such as moving averages, Bollinger Bands, RSI, MACD, KDJ, and ATR. Drawing tools cover lines, channels, Fibonacci, ranges, annotations, and position planning. Planning drawings leave execution to the order ticket. See [Forecasting tools](FORECASTING.md) for tool behavior and controls.

## Historical data

For historical testing, download the October 2026 **MetaTrader M1 EURUSD** data from [HistData](https://www.histdata.com/download-free-forex-historical-data/), extract the CSV, and place it at the path below. Refresh the dashboard and use a session created with that dataset.

```text
Data/EURUSD/DAT_MT_EURUSD_M1_202610.csv
```

The local server uses this CSV when present. Keep your data files in the ignored `Data/` folder. A compatible replacement must use the same path and the same EUR/USD bid OHLC format, with one headerless row per minute.

```text
2026.10.01,17:00,1.10000,1.10030,1.09980,1.10010,0
```

The columns are date, time, open, high, low, close, and volume. Replay preserves the source clock and skips missing minutes. Rows are sorted in memory. Duplicate minutes are merged using the first open, highest high, lowest low, last close, and combined volume. Check coverage in **Data library**. The original local October sample covered October 1 through October 9, 2026. Volume tools need nonzero volume to show meaningful profiles.

## Execution model

| Rule | Simulator behavior |
| --- | --- |
| Price and spread | The CSV provides bid prices. Ask adds a fixed, configurable spread. |
| Market orders | Execute at the last revealed closing quote. |
| Pending orders and exits | Pending orders can trigger starting with the next M1 candle. The engine checks exits at each M1 step, even in higher-timeframe replay. |
| Intraminute ambiguity | If stop loss and take profit touch in the same minute, the stop wins. A pending fill can use the full candle range, including extremes that may have occurred before entry. |
| Gaps | Fills use the opening quote when a gap crosses a level. Limits can improve and stops can worsen. |
| Sizing and costs | One lot is 100,000 EUR. The account is in USD. Commission is configured per lot round trip and split between entry and exit. Percentage risk includes round-trip commission and rounds down to 0.01 lot. Floating P&L excludes unpaid exit commission. |
| Margin | Used margin is entry notional divided by leverage. At each M1 close, equity at or below 50% of used margin triggers liquidation. |

The simulation is candle-based. Tick sequencing, variable spread, swap, latency, and a separate slippage model are outside its scope. Market Watch displays online XAU, XAG, and BTC spot quotes from Gold API. The replay simulator uses EUR/USD candles.

## Sessions, backups, and shortcuts

The dashboard supports search, sorting, favorites, duplication, completion status, and recoverable trash. Each session saves its trades, balance, drawings, indicators, timeframe, and replay position. Different sessions can run in separate tabs. If two tabs edit the same session, the app reports a stale save and lets you export your work.

Export a session from its menu or use **Preferences → Workspace backup** for all sessions, playbook notes, and defaults. Browser storage belongs to the browser profile and local address. Export a backup before clearing site data. Imports require the dataset used when the session was created.

| Shortcut | Action |
| --- | --- |
| `N` | Create a session on the dashboard |
| `/` | Search sessions on the dashboard |
| `Esc` | Close the active dialog or order ticket |
| `Alt+T`, `Alt+H`, `Alt+V` | Pick trend, horizontal, or vertical lines in replay |
| `Ctrl+Z` | Remove the last drawing |

## Development

```sh
npm test       # Execution, CSV parsing, drawing tools, forecasting, and session storage
npm run build  # Build the browser chart bundle
```

| File | Purpose |
| --- | --- |
| `server.cjs`, `demo-candles.cjs` | Loopback HTTP server and deterministic demo candles |
| `engine.js` | CSV normalization, candle aggregation, sizing, fills, and account calculations |
| `dashboard.html`, `dashboard.js`, `sessions.js` | Dashboard, analytics, and browser-local session storage |
| `index.html`, `app.js` | Replay controls, order ticket, and trade ledger |
| `chart-adapter.js`, `toolbar.js`, `build.cjs` | Chart integration, drawing controls, and bundle generation |

The chart uses TradingView Lightweight Charts, lightweight-charts-drawing, and technicalindicators. See the [third-party license notices](third-party-licenses.txt).
