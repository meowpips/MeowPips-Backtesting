# Forecasting tools

Researched against TradingView's official guides on October 14, 2026. The replay uses an independent drawing library, not proprietary TradingView code. These drawings do not execute orders.

| Tool | Behavior and settings | Official reference |
| --- | --- | --- |
| Long position | Movable entry and right edge; independently resizable target/stop; account size, USD or percentage risk, leverage, lot size, quantity precision, exact exit prices, region colors/transparency, compact/always-visible stats, reverse direction. | [Long position](https://www.tradingview.com/support/solutions/43000517002-long-position-drawing-tool/) |
| Short position | Same controls, with target below entry and stop above it. Leverage caps quantity alongside risk sizing. | [Short position](https://www.tradingview.com/support/solutions/43000516992-short-position-drawing-tool/), [calculations](https://www.tradingview.com/support/solutions/43000475660-how-to-use-long-and-short-position-drawing-tools/) |
| Position forecast | Source/target prices and time, projection line, independently colored balloons and success/failure banners. Evaluated against revealed target-time candles; unresolved forecasts do not see future data. | [Position forecast](https://www.tradingview.com/support/solutions/43000517004-position-forecast-drawing-tool/) |
| Bars pattern | Copies only revealed historical bars. Drag, mirror time order, flip prices, or select OHLC/open-close/line modes and source. | [Bars pattern](https://www.tradingview.com/support/solutions/43000517006-bar-pattern-drawing-tool/) |
| Ghost feed | Click a multi-segment path and double-click to finish. Simulated candles retain a stable seed/amplitude. Adjustable variance, transparency, candle bodies, borders and wicks. | [Ghost feed](https://www.tradingview.com/support/solutions/43000748168-ghost-feed-drawing-tool/) |
| Sector | Origin, horizontal future point, projected price point. Resizable sector with border, background gradient and transparency. | [Sector](https://www.tradingview.com/support/solutions/43000516995-sector-drawing-tool/) |

All six offer editable coordinates, selection, moving/resizing, cloning, locking, hiding, layering and removal. Full TradingView parity is not claimed: alert delivery, drawing templates and per-timeframe visibility editors are not provided here. Volume tools were not part of this forecasting pass and require volume data absent from the supplied CSV.

Favorites use menu stars. The separate floating icon bar can be dragged by its dotted grip; its position and chosen tools persist locally. Arrow keys move its focused grip; Home/double-click resets it. The bottom star toggles its visibility. The side rail adapts to available chart height without a scrollbar.

Verification: browser placement/settings checks for all six; reversal, money-risk and compact-stat saves; favorite drag restoration/live updates; no sidebar overflow at 1366×768. `npm test` additionally checks forecast pending/success/failure states using the installed renderer and revealed candle data.
