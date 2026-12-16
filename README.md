# StockIntel AI 2.0

A local Indian equity research dashboard. It includes a browser interface and a Python server, plus a simulation for exploring every page. It does not place orders. Predictions are experimental and can be wrong.

## Start on Windows

1. Right-click the ZIP and choose **Extract All**. Open the extracted project folder. Leave Version 1 where it is.
2. Double-click **Start_StockIntel.cmd**. It uses the Windows Python launcher with Python 3.13, creates a new project environment and installs the base dependencies on first use. Internet is required for installation.
3. Wait for the browser to open. If needed, visit [127.0.0.1:8520](http://127.0.0.1:8520). Keep the terminal open. Stop with **Ctrl+C** before starting another launcher.

Version 2 serves its own web page. The old Streamlit command belongs to Version 1.

For a quick tour, choose **Sample data** from the feed menu. You can also start with **Explore_Sample.cmd**. All simulated prices, headlines, financials, flows, deals and model results are fictional. The simulator can generate values even for a made-up ticker. Personal holdings and alerts use separate storage from samples. Existing real-feed alert checks continue while the server runs.

## First checks

- Press **/** and search for Tata Steel, Reliance, ONGC, a symbol like `TCS.NS`, or an index such as `^NSEI`. Select a result. A starter list expands when the Upstox instrument files load. The directory includes exchange instruments beyond ordinary shares. A search match does not guarantee data availability.
- Select **1D** for minute bars and **Candles** for open, high, low and close. The other ranges show adjusted daily prices. Hover to inspect a bar. Index cards and watchlist numbers use daily closes.
- Use the star to add up to 15 symbols. The screener compares the starter list and your watchlist, including gainers and losers within that selection.
- Choose **Model evaluation** to compare one- and five-session results. A forecast uses the last valid completed daily bar. An intraday quote can have a later timestamp.
- In **Price alerts**, select a stock and a threshold. Test a sample alert with a level below the simulated price and **At or above**. It should appear in the log after the next fresh check.
- In **Portfolio risk**, enter the shares held for each ticker. The server calculates current weights, annualised historical volatility, peak-to-trough loss and a historical 95% daily loss estimate. It values fixed quantities over up to 253 common adjusted closes. Minimum history is 61 common sessions. This is a hypothetical historical risk estimate, not a statement of actual portfolio returns.

## Feeds and optional connections

| Area | How it works |
| --- | --- |
| Price, news, fundamentals | Yahoo Finance through yfinance. Minute prices can be delayed, missing or stale. On the overview, Yahoo is polled about every 45 seconds while the page is visible. The minute chart refreshes about once per minute. Daily data are cached for four minutes. Reopen the page to refresh daily results. |
| Intraday quotes | Close the existing server. Run **Connect_Upstox.cmd** and enter a valid Upstox access token in the hidden local prompt. The server uses Upstox Full Market Quotes V3 about every eight seconds while the overview is visible. These are snapshots. Tick-by-tick streaming is outside this version. The token is held in memory for this run. Renew it with Upstox when needed. |
| Alerts | The server checks all active alerts while running. New or delayed quotes older than 150 seconds for Yahoo or 90 seconds for Upstox are ignored. A trade must be at least as recent as the alert. Polling can miss brief crossings. Closing the server or sleeping the laptop pauses checks. Browser notifications require permission and an open tab. There is no SMS or email delivery. |
| Options chain | Select an eligible stock or index, then an expiry. Upstox contracts and chain endpoints require permission. Alternatively import a CSV. Open interest totals, put/call ratio and largest OI strikes describe positions, not future direction. |
| FII / FPI and DII | The app attempts an NSE cash report. When unavailable, import daily buy and sell values in ₹ crore. Keep one market scope per file. The app calculates net values and compares direction. Provisional figures can change. |
| Bulk and block deals | The app attempts an NSE snapshot. Import a combined file or separate bulk and block files when needed. Filter by symbol, client or type. Reported buys and sells are counted separately. |
| Policy watch | RBI and Press Information Bureau RSS, plus a text box for a headline or excerpt. Rules identify possible sector exposure and items to verify. They do not determine the effect on prices. Official feeds may return no items. |
| Global markets | Compares the selected ticker with seven overseas, currency and commodity series using daily correlation and sensitivity. Prior-date matching reduces timing mismatches. It does not prove cause. |
| Ask StockIntel | Default local search uses TF-IDF to rank evidence from the selected stock, model, headlines and relevant reports. Each question is searched independently. With a local Ollama model, the app can generate conversational answers using retrieved evidence. Check figures against their source. |

For generative chat, install [Ollama](https://ollama.com/) and run a local model that fits your laptop. In PowerShell, run the following from this project folder with the exact model name printed by `ollama list`.

```powershell
ollama list
$env:OLLAMA_MODEL = "replace-with-your-installed-model"
.\Start_StockIntel.cmd
```

The optional chat request sends the question, up to four previous messages and matched evidence to the Ollama service at 127.0.0.1 on port 11434. Choose a locally installed model if you want local inference. No hosted AI key is required. Unavailable Ollama falls back to the evidence list. Keep broker credentials out of chat, files, screenshots and source control.

## Price and news model

The model estimates whether the adjusted closing price one or five trading sessions ahead will exceed the input close. Flat sessions belong with declines. The score is an uncalibrated estimate. It does not state the expected price change or the chance of making money.

- Missing or nonpositive closes and duplicate dates are removed. Indian daily bars dated today are excluded before 16:00 IST. The stale-data warning uses weekdays and can appear on exchange holidays. Missing historical sessions can affect horizons.
- At least 260 completed sessions are required. Inputs include returns, trend, volatility, RSI, MACD and volume. The app averages logistic regression and random forest scores. The last quarter of eligible decisions is tested in three expanding windows. Every training outcome predates its test window. The benchmark uses each training window's majority class. The fitted model then uses all known outcomes for its latest estimate.
- Current headlines are scored with English VADER. The news tab halves their weight every three days. The training archive uses the first time StockIntel observed the title. A local archive grows when headlines are loaded. Earlier coverage can come from a timestamped CSV. Duplicated titles are merged. No article body, verification of factual accuracy or corporate-event reconciliation is performed.
- Each eligible headline enters the first session whose 15:30 IST cutoff is at or after its availability. Model features include headline count, mean sentiment and three-session tone. The combined model requires news on at least 40 early sessions and 10 evaluation sessions, plus at least one item in the latest three sessions. Otherwise the app identifies the forecast as price only. Coverage thresholds determine whether this comparison is shown. Historical imports must reflect what was knowable at the time.
- The evaluation compares directional accuracy, balanced accuracy, baseline and Brier score. Five-session outcomes overlap. Data revisions, splits, fees, slippage and survivorship can affect real-world performance. There is no return guarantee or live execution.

### Optional additional estimators

After the first successful launch, stop the server. In PowerShell, inside the folder, run these commands to add XGBoost and LightGBM to the equal-weight ensemble for this session.

```powershell
.\.venv\Scripts\python.exe -m pip install -r .\boosters.txt
$env:STOCKINTEL_BOOST = "1"
.\Start_StockIntel.cmd
```

## Bring your own reports

Download a blank CSV template on the corresponding page or open the **templates** folder. Use UTF-8 with a header row. Use ISO dates, plain numbers without grouping, and the exact selected ticker for options and news. Limit each import to 50,000 rows and 7.5 MB. Imported news is merged into the archive. Other imports replace that report. A combined deal file and separate deal files replace one another. The sample rows below only illustrate column formats.

| Template | Example data row |
| --- | --- |
| flows.csv | `2025-12-15,FPI,1000,1100` |
| deals.csv | `2025-12-15,Bulk,TCS,Example Fund,Buy,100000,3000` |
| options.csv | `RELIANCE.NS,2025-12-30,1500,12000,9000,16,17,25,15` |
| news.csv | `RELIANCE.NS,2025-12-15T11:45:00+05:30,Illustrative company update,Example publisher,` |

For daily flows select FII, FPI or DII. Buy and sell are in ₹ crore. Deal prices are rupees per share. Options IV is in percentage points. The news time must include a timezone and represent initial availability. Never add invented news to your real research archive.

## Files and troubleshooting

- Your local data folder is `%USERPROFILE%\.stockintel-v2`. The SQLite database contains news, imported reports and alerts. The exchange directories are cached separately. The browser stores your watchlist, last selected symbol and portfolio. The local server binds only to 127.0.0.1. No accounts or multi-user access controls are provided.
- If a report fails, check its source date, try again later or use a CSV. Yahoo and NSE may throttle or decline requests. If the page is blank, keep the terminal open and visit the address it printed. Port 8520 can be changed with `python app.py --port 8521` in an environment with the dependencies installed.
- To run manually on Windows with Python 3.13, use the commands below from the extracted folder.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

The automated tests can be run with `.\.venv\Scripts\python.exe -m unittest discover -s tests -v`. Tests use an isolated temporary folder, fictional data and mocked broker responses. The app is intended for personal local research. Check provider permissions before redistributing any data or hosting it for others.

## Source references

- [Yahoo Finance via yfinance](https://github.com/ranaroussi/yfinance)
- [Upstox authentication](https://upstox.com/developer/api-documentation/authentication/), [instruments](https://upstox.com/developer/api-documentation/instruments/), [quotes](https://upstox.com/developer/api-documentation/get-full-market-quote-v3/), [intraday candles](https://upstox.com/developer/api-documentation/v3/get-intra-day-candle-data/) and [options](https://upstox.com/developer/api-documentation/get-pc-option-chain/)
- [NSE institutional activity](https://data.nseindia.com/institutional-investors) and [cash market reports](https://data.nseindia.com/cash-segment)
- [RBI releases](https://www.rbi.org.in/Scripts/rss.aspx) and [PIB releases](https://www.pib.gov.in/ViewRss.aspx?lang=1&reg=1)
- [Ollama chat API](https://docs.ollama.com/api/chat)

