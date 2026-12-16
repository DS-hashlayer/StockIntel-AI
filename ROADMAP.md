# StockIntel AI 2.0

Version 2.0 replaces the Streamlit prototype with a local Python server and a browser dashboard. See the [setup guide](README.md) for launch instructions, data sources and limitations. The [Version 1.0 snapshot](https://github.com/DS-hashlayer/StockIntel-AI/tree/c95eaa28f8433b90e55bb75131f83c08ffef2d3e) remains available in Git history.

## Available in 2.0

- Search Indian stocks and indices, build a watchlist, compare symbols and inspect candlestick charts.
- Review news sentiment, company fundamentals, global markets, policy announcements and portfolio risk.
- Check price alerts while the server runs. Explore institutional flows, bulk and block deals and options chains using available feeds or CSV imports.
- Compare one-session and five-session forecasts with a baseline. The model uses news only when the timestamped archive has enough coverage.
- Search research evidence locally, with optional answers from an installed Ollama model.

## Remaining work

- Evaluate forecast calibration on additional historical periods.
- Expand coverage of quarterly financial statements and company comparisons.
- Investigate tick-by-tick streaming and alert delivery when the local server is offline.

The current intraday feeds use periodic requests. Live data availability depends on provider access. Sample mode uses simulated data.
