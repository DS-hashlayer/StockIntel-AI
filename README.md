# StockIntel AI
Python 3.11 or 3.12 recommended. Open this folder in VS Code and run:

    py -m venv .venv
    .venv\Scripts\python.exe -m pip install -r requirements.txt
    .venv\Scripts\python.exe -m streamlit run app.py

Open http://localhost:8501. Internet is required for Yahoo Finance. Example tickers: TATASTEEL.NS, RELIANCE.NS, ONGC.NS, TCS.NS, AAPL.

Prototype uses adjusted daily prices and a random forest for next-session direction. News sentiment is separate, not a model input. No live execution or guaranteed accuracy. For research only. Check data licensing before public deployment.
