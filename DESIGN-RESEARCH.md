# Replay Lab design research

Reviewed 15 October 2026. These references inform the workflow; vendor capabilities are not claims about MeowPips.

| Backtesting reference | Finding from official documentation | MeowPips decision |
| --- | --- | --- |
| [FX Replay session basics](https://support.fxreplay.com/articles/general-session-basics) | Named sessions, a session selector, chart entry, per-session statistics and settings. | Make session selection change the main chart preview; keep a direct Resume action and independent saves. |
| [FX Replay session setup](https://support.fxreplay.com/articles/setting-up-your-first-backtesting-session) | Asset selection and configuration precede chart entry. | Separate the session launchpad from results. Keep balance, costs and start visible in setup. |
| [Forex Tester Online](https://forextester.com/features/) | Historical replay, playback controls, multi-chart workspaces and session-filtered results. | Prioritize a real interactive historical chart, with clear separation from live spot quotes. |
| [TradingView Bar Replay](https://www.tradingview.com/support/solutions/43000474024-how-do-i-turn-bar-replay-on/) | Start-point selection, playback controls and current-versus-historical data distinctions. | Preview only already-revealed candles. Label source clock and live Gold API data independently. |
| [QuantConnect backtest results](https://www.quantconnect.com/docs/v2/cloud-platform/backtesting/results) | A chart-centered results workspace, sortable history, rename and clone actions. | Use compact session comparisons, meaningful sorting and direct actions instead of repeated empty statistic boxes. |

Visual exploration: smoked glass, graphite workstation, and high-contrast instrument panels. The selected direction is an original Replay Lab: compact icon navigation, oversized editorial heading, a wide interactive chart beside a session launchpad and gold instrument, and chart previews in the session library. It retains the MeowPips logo, charcoal surfaces and #39ff14 identity. Typography and chart data carry the hierarchy; restrained grid motion and hover lighting support it.

Some vendor screenshot/CDN requests were blocked by their access protections. No vendor image or proprietary UI asset was copied. The implementation uses the already-installed open-source Lightweight Charts library and the local dataset.

Existing constraints: EURUSD execution only, normalized M1 history, independent browser-local sessions, original files unchanged, real Gold API spot quotes, no invented returns or historical market prices. Research does not add unsupported tick, broker, multi-chart or automated strategy capabilities.

Current direction after user feedback: use the MeowPips charcoal and neon green theme with clear boxes for statistics, shortcuts, quotes and independent sessions. Dashboard charts, candle previews, orbital artwork and the sage glass palette have been removed. Charts belong inside the replay workspace.

