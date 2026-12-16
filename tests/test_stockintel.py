"""Run from the project directory using python -m unittest discover -s tests -v."""

import json
import os
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

import numpy as np
import pandas as pd

tmp = tempfile.TemporaryDirectory()
os.environ["STOCKINTEL_HOME"] = tmp.name
for k in ("UPSTOX_ACCESS_TOKEN", "OLLAMA_MODEL", "STOCKINTEL_BOOST"):
    os.environ.pop(k, None)
import app
import data
import research
from analysis_engine import (
    clean,
    forecast,
    headline_features,
    indicators,
    now,
    portfolio,
)

S = "RELIANCE.NS"


class StockIntel(unittest.TestCase):
    def test_missing_close_and_duplicates(self):
        d = pd.DataFrame(
            {"Close": [10, 11, 12, np.nan, -1]},
            index=[
                "2026-01-01",
                "2026-01-02",
                "2026-01-02",
                "2026-01-03",
                "2026-01-04",
            ],
        )
        result = clean(d)
        self.assertEqual(list(result.Close), [10, 12])
        self.assertEqual(str(result.index[-1].date()), "2026-01-02")
        with self.assertRaises(ValueError):
            clean(d.tail(2))

    def test_cutoffs(self):
        idx = pd.to_datetime(["2025-05-09", "2025-05-12", "2025-05-13"])
        a = [
            data.article("Growth", "2025-05-09T10:00Z", "A"),
            data.article("Loss", "2025-05-09T15:31+05:30", "B"),
            data.article("Future", "2025-05-14T07:00Z", "C"),
        ]
        f = headline_features(idx, a + a)
        self.assertEqual(f.headlines.tolist(), [1, 1, 0])

    def test_rsi_flat(self):
        frame = data.simulation(S)
        frame["Close"] = 1
        self.assertEqual(indicators(frame).rsi.iloc[-1], 50)

    def test_model(self):
        d = data.simulation(S)
        n = data.archive(S, True)
        for h in (1, 5):
            r = forecast(d, n, h)
            self.assertTrue(r["combined"])
            self.assertGreaterEqual(r["up"], 0)
            self.assertLessEqual(r["up"], 1)
            for split in r["splits"]:
                self.assertLess(split["outcomeEnd"], split["testStart"])
                self.assertEqual(
                    d.index.get_loc(split["outcomeEnd"])
                    - d.index.get_loc(split["trainEnd"]),
                    h,
                )
            self.assertEqual(r["end"], d.index[-h - 1])
        self.assertFalse(forecast(d, n[:3], 1)["combined"])

    def test_portfolio(self):
        d = data.simulation(S)
        result = portfolio({S: d}, {S: 5})
        self.assertAlmostEqual(result["value"], d.Close.iloc[-1] * 5)
        self.assertLessEqual(result["drawdown"], 0)
        self.assertEqual(result["largest"], 1)
        with self.assertRaises(ValueError):
            portfolio({S: d}, {S: 0})

    def test_flow_deal_csv(self):
        research.import_data(
            "flows",
            S,
            'Category,Date,Buy Value (Crores),Sell Value (Crores)\nFII/FPI,15-Dec-2026,"1,010",995',
        )
        self.assertEqual(research.reports("flows", "csv", False)[0]["net"], 15)
        with self.assertRaises(ValueError):
            research.import_data("flows", S, "date,category,buy,sell\nx,DII,10,bad")
        self.assertEqual(research.reports("flows", "csv", False)[0]["net"], 15)
        research.import_data(
            "deals",
            S,
            "date,type,symbol,client,side,quantity,price\n2025-10-10,Block,TCS,Demo,BUY,200000,100",
        )
        self.assertEqual(research.reports("deals", "csv", False)[0]["value"], 2)

    def test_csv_options(self):
        header = "symbol,expiry,strike,callOI,putOI\n"
        research.import_data(
            "options",
            S,
            header + S + ",2026-09-29,1200,10,32\n" + S + ",2026-09-29,1250,10,8",
        )
        self.assertEqual(research.chain(S, "csv", False, None)["pcr"], 2)
        with self.assertRaises(ValueError):
            research.import_data("options", S, header + "ITC.NS,2025-11-25,2,100,20")

    def test_news_csv(self):
        h = "symbol,title,available_at\n"
        with self.assertRaises(ValueError):
            research.import_data("news", S, h + S + ",Good results,2025-06-15 09:15")
        for _ in range(2):
            research.import_data(
                "news", S, h + S + ",Good results,2025-06-15T09:15:00+05:30"
            )
        self.assertEqual(len(data.archive(S, False)), 1)

    def test_policy(self):
        self.assertEqual(
            research.impact("Import tariff on steel")[0]["topic"], "Trade & industry"
        )

    def test_alerts(self):
        app.new_alert("yahoo", S, "above", 500)

        def stub(age):
            return lambda *_: {
                S: dict(time=(now() - timedelta(seconds=age)).isoformat(), price=510)
            }

        app.check_alerts("yahoo", stub(300))
        self.assertIsNone(app.alerts("yahoo")[0]["fired"])
        app.check_alerts("yahoo", stub(0))
        fired = app.alerts("yahoo")[0]["fired"]
        self.assertTrue(fired)
        app.check_alerts("yahoo", stub(0))
        self.assertEqual(app.alerts("yahoo")[0]["fired"], fired)
        self.assertEqual(len(app.alerts("sample")), 0)

    def test_mock_broker(self):
        symbol = "^NSEI"
        datafeed = {
            "NSE_INDEX:Nifty 50": {
                "instrument_token": "NSE_INDEX|Nifty 50",
                "last_price": 25000,
                "last_trade_time": "1757000551130",
                "prev_close_price": 24500,
            }
        }
        with patch.object(data, "upstox", return_value=datafeed):
            q = data.quotes((symbol,), "broker")[symbol]
            self.assertEqual(q["cp"], 24500)
        rows = [
            dict(
                strike_price=25000,
                expiry="2026-12-29",
                underlying_spot_price=25200,
                call_options={"market_data": dict(oi=40, ltp=200)},
                put_options={"market_data": dict(oi=20, ltp=70)},
            )
        ]
        with patch.object(research, "upstox", return_value=rows):
            chain = research.chain(symbol, "online", False, None)
            self.assertEqual(chain["pcr"], 0.5)

    def test_local_chat(self):
        d = app.api(
            "ask",
            {
                "mode": "sample",
                "symbol": S,
                "question": "How reliable is the forecast?",
            },
        )
        self.assertTrue(any("Model evaluation" in f["source"] for f in d["facts"]))
        self.assertEqual(d["engine"], "Local search")

    def test_sample_endpoints(self):
        for route in (
            "headlines",
            "flows",
            "deals",
            "options",
            "policy",
            "world",
            "setup",
            "fundamentals",
            "quote",
            "minute",
            "snapshot",
            "search",
        ):
            result = app.api(route, dict(mode="sample", symbol=S))
            self.assertTrue(result, route)
            json.dumps(app.jsonsafe(result), allow_nan=False)

    def test_validation(self):
        for ticker in ("../../a", "<img>", "file:///", "AAPL"):
            with self.assertRaises(ValueError):
                data.valid(ticker)
        self.assertEqual(data.valid("m&m.ns"), "M&M.NS")
        self.assertEqual(
            data.article("Test", "2025-09-08T13:45Z", "Source", "javascript:bad")[
                "url"
            ],
            "",
        )

    def test_required_files(self):
        for f in [
            "web/app.js",
            "web/index.html",
            "web/style.css",
            "web/mark.svg",
            "templates/flows.csv",
            "templates/deals.csv",
            "templates/options.csv",
            "templates/news.csv",
        ]:
            self.assertTrue((Path(app.ROOT) / f).is_file())


if __name__ == "__main__":
    unittest.main()
