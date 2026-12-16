# StockIntel AI 2.0

These are proposed upgrades. The current Streamlit app uses daily prices for its model and displays headline sentiment separately.

## Data quality and charts

- Handle missing closing prices and flag incomplete or stale quotes.
- Support company and ticker search for NSE and BSE stocks, watchlists, comparisons and a screener.
- Add candlesticks, intraday prices, index snapshots and market movers. Show the source, timestamp and delay for each feed.
- Expand technical indicators and show quarterly results, profitability and valuation in Indian currency units.

## Model evaluation and news

- Compare the random forest with simple baselines and other models on rolling, chronological test periods. Report performance against the baselines and check probability calibration.
- Remove duplicate headlines and account for publication time and relevance.
- Test combined news and price forecasts only with historical news available at each forecast time. Compare the results with a price-only model.

## Market context and research tools

- Explore FII and DII activity, bulk and block deals, options chains, government and RBI announcements, and global market movements.
- Add price alerts, portfolio risk analysis and a research chatbot that links to its sources.

Real-time feeds and historical datasets depend on provider access and licensing.
