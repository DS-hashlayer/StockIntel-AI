"""Provider adapters, demo data and local first-observed news archive."""

import gzip
import hashlib
import json
import os
import re
import sqlite3
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from functools import wraps
from pathlib import Path
from urllib.parse import quote

import numpy as np
import pandas as pd
import requests
import yfinance as yf

from analysis_engine import IST, VADER, clean, now

HOME = Path(os.environ.get("STOCKINTEL_HOME", Path.home() / ".stockintel-v2"))
HOME.mkdir(parents=True, exist_ok=True)
TOKEN = os.environ.get("UPSTOX_ACCESS_TOKEN", "").strip()
INDEX = {
    "^NSEI": "NSE_INDEX|Nifty 50",
    "^NSEBANK": "NSE_INDEX|Nifty Bank",
    "^BSESN": "BSE_INDEX|SENSEX",
    "^INDIAVIX": "NSE_INDEX|India VIX",
}
BASE = {
    "RELIANCE.NS": ("Reliance Industries", 1486.85),
    "TATASTEEL.NS": ("Tata Steel", 163.82),
    "ONGC.NS": ("Oil and Natural Gas Corporation", 268.9),
    "TCS.NS": ("Tata Consultancy Services", 3350.4),
    "INFY.NS": ("Infosys", 1682.5),
    "HDFCBANK.NS": ("HDFC Bank", 981.30),
    "ICICIBANK.NS": ("ICICI Bank", 1337.4),
    "SBIN.NS": ("State Bank of India", 840.6),
    "ITC.NS": ("ITC", 390.2),
    "BHARTIARTL.NS": ("Bharti Airtel", 1958.2),
    "ETERNAL.NS": ("Eternal (Zomato)", 278.3),
    "LT.NS": ("Larsen & Toubro", 3810.4),
    "WIPRO.NS": ("Wipro", 238.30),
    "SUZLON.NS": ("Suzlon Energy", 53.4),
    "ADANIPOWER.NS": ("Adani Power", 148.6),
    "RELIANCE.BO": ("Reliance Industries", 1486.5),
    "TATASTEEL.BO": ("Tata Steel", 163.8),
    "^NSEI": ("Nifty 50", 25432.6),
    "^NSEBANK": ("Bank Nifty", 56890.2),
    "^BSESN": ("Sensex", 83250.4),
    "^INDIAVIX": ("India VIX", 13.45),
    "^GSPC": ("S&P 500", 6300.7),
    "^IXIC": ("Nasdaq Composite", 20380.4),
    "^N225": ("Nikkei 225", 43000.2),
    "^HSI": ("Hang Seng", 24567.0),
    "INR=X": ("USD / INR", 88.4),
    "CL=F": ("WTI crude", 72.3),
    "GC=F": ("Gold futures", 3100.7),
}
WORLD = ["^GSPC", "^IXIC", "^N225", "^HSI", "INR=X", "CL=F", "GC=F"]


def valid(symbol):
    s = str(symbol).strip().upper()
    if s not in INDEX and not re.fullmatch(r"[A-Z0-9][A-Z0-9&._-]{0,30}\.(NS|BO)", s):
        raise ValueError("Use an Indian ticker like TCS.NS, RELIANCE.BO or ^NSEI.")
    return s


def cache(ttl, limit=96):
    """Bounded time cache with per-key serialization."""

    def wrap(f):
        store = {}
        lock = threading.Lock()
        keys = [threading.RLock() for _ in range(127)]

        @wraps(f)
        def run(*args):
            with keys[hash(args) % len(keys)]:
                with lock:
                    v = store.get(args)
                if v and v[0] > time.monotonic():
                    return v[1]
                result = f(*args)
                with lock:
                    if len(store) >= limit:
                        store.pop(next(iter(store)))
                    store[args] = (time.monotonic() + ttl, result)
                return result

        return run

    return wrap


def parallel(fn, items):
    def safe(x):
        try:
            return fn(x)
        except Exception:
            return None

    with ThreadPoolExecutor(max_workers=5) as pool:
        return dict(zip(items, pool.map(safe, items)))


from contextlib import contextmanager


@contextmanager
def db():
    conn = sqlite3.connect(HOME / "research.db", timeout=12)
    conn.row_factory = sqlite3.Row
    try:
        with conn:
            yield conn
    finally:
        conn.close()


def init():
    with db() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS news(symbol TEXT, title TEXT, time TEXT, score REAL, source TEXT, url TEXT,
             PRIMARY KEY(symbol,title));
        CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY, mode TEXT, symbol TEXT, side TEXT,
             level REAL, created TEXT, fired TEXT, last REAL, stamp TEXT, state TEXT);
        CREATE TABLE IF NOT EXISTS uploads(kind TEXT, symbol TEXT, data TEXT, PRIMARY KEY(kind,symbol));
        """)


init()


def directory_base():
    return {
        s: {"symbol": s, "name": v[0], "key": INDEX.get(s, "")}
        for s, v in BASE.items()
        if s not in WORLD
    }


directory = directory_base()


def read_directory():
    for market in ("NSE", "BSE"):
        try:
            directory.update(
                json.loads((HOME / (market + ".json")).read_text(encoding="utf8"))
            )
        except (OSError, ValueError):
            pass


read_directory()
refresh_lock = threading.Lock()


def refresh_directory():
    with refresh_lock:
        failed = []
        for market in ("NSE", "BSE"):
            path = HOME / (market + ".json")
            if path.exists() and time.time() - path.stat().st_mtime < 43200:
                continue
            try:
                r = requests.get(
                    "https://assets.upstox.com/market-quote/instruments/exchange/"
                    + market
                    + ".json.gz",
                    timeout=22,
                )
                r.raise_for_status()
                items = json.loads(gzip.decompress(r.content))
                rows = {}
                for item in items:
                    if item.get("segment") != market + "_EQ" or not str(
                        item.get("isin", "")
                    ).startswith(("INE", "INF")):
                        continue
                    sym = item["trading_symbol"].upper() + (
                        ".NS" if market == "NSE" else ".BO"
                    )
                    try:
                        valid(sym)
                    except ValueError:
                        continue
                    if sym in rows and item.get("instrument_type") != "EQ":
                        continue
                    rows[sym] = {
                        "name": item.get("short_name") or item["name"],
                        "symbol": sym,
                        "key": item["instrument_key"],
                        "code": str(item["exchange_token"]),
                    }
                if not rows:
                    raise ValueError
                tmp = path.with_suffix(".tmp")
                tmp.write_text(json.dumps(rows), encoding="utf8")
                tmp.replace(path)
                directory.update(rows)
            except Exception:
                failed.append(market)
        return dict(count=len(directory), failed=failed)


def search(q, demo):
    q = q.strip().lower()[:60]
    table = directory_base() if demo else directory.copy()
    matches = [
        v
        for s, v in table.items()
        if q in (s + " " + v["name"] + " " + v.get("code", "")).lower()
    ]
    matches.sort(
        key=lambda v: (
            not v["symbol"].lower().startswith(q),
            v["symbol"] not in BASE,
            not v["symbol"].endswith(".NS"),
        )
    )
    return matches[:14]


def name(s):
    return directory.get(s, {}).get("name") or BASE.get(s, (s,))[0]


def key(s):
    val = directory.get(s, {}).get("key")
    if not val:
        refresh_directory()
        val = directory.get(s, {}).get("key")
    if not val:
        raise ValueError("No Upstox instrument key. Refresh the exchange directory.")
    return val


def upstox(path, params=None):
    if not TOKEN:
        raise ValueError("Connect Upstox with a local token, or import an options CSV.")
    try:
        r = requests.get(
            "https://api.upstox.com/" + path,
            params=params,
            headers={"Authorization": "Bearer " + TOKEN, "Accept": "application/json"},
            timeout=12,
            allow_redirects=False,
        )
        if r.status_code in [401, 403]:
            raise ValueError(
                "Upstox denied access. Check the token and data permissions."
            )
        r.raise_for_status()
        return r.json()["data"]
    except (requests.RequestException, KeyError):
        raise ValueError(
            "Upstox data unavailable. Check your connection and instrument."
        )


def generator(s):
    return np.random.default_rng(int(hashlib.sha256(s.encode()).hexdigest()[:8], 16))


def simulation(s, intra=False):
    rng = generator(s)
    n = 375 if intra else 950
    end = pd.Timestamp(now().date()) - pd.offsets.BDay(1)
    index = (
        pd.date_range(end + pd.Timedelta("9h15min"), periods=n, freq="min")
        if intra
        else pd.bdate_range(end=end, periods=n)
    )
    base = BASE.get(s, ("", 100 + rng.integers(3000)))[1]
    r = rng.normal(0.00045, 0.012, n) + generator("factor").normal(0, 0.006, n)
    if s == "RELIANCE.NS":
        r[-66:] = generator("rise10").normal(0.0027, 0.009, 66)
        r[-1] = 0.0123
    if intra:
        r = r * 0.045
    c = np.exp(np.cumsum(r))
    c = c / c[-1] * base
    o = np.r_[c[0], c[:-1]] * (1 + rng.normal(0, 0.002 if not intra else 0.0001, n))
    w = rng.uniform(0.001, 0.012, n) * c * (0.05 if intra else 1)
    return pd.DataFrame(
        dict(
            Open=o,
            High=np.maximum(o, c) + w,
            Low=np.minimum(o, c) - w,
            Close=c,
            Volume=rng.integers(400000, 9000000, n) // (375 if intra else 1),
        ),
        index=index,
    )


@cache(240)
def daily(s, demo):
    if demo:
        return simulation(s), 0
    try:
        raw = yf.Ticker(s).history(period="5y", auto_adjust=True, timeout=10)
    except Exception:
        raise ValueError(
            "Yahoo daily data unavailable. Retry later or switch to sample mode."
        )
    d = clean(raw)
    # Exclude possibly unfinished Indian daily bars. World history uses prior dates only.
    limit = now().date()
    incl = s not in WORLD and now().hour >= 16
    d = d[d.index.date <= limit] if incl else d[d.index.date < limit]
    if len(d) < 2:
        raise ValueError("Insufficient completed daily bars.")
    return d, len(raw) - len(d)


@cache(25)
def intraday(s, mode):
    if mode == "sample":
        return simulation(s, True)
    if mode == "broker":
        raw = upstox(
            "v3/historical-candle/intraday/" + quote(key(s), safe="") + "/minutes/1"
        )
        rows = raw.get("candles", [])
        if not rows:
            raise ValueError("No Upstox candles for this session.")
        df = pd.DataFrame(
            [r[1:6] for r in rows],
            columns=["Open", "High", "Low", "Close", "Volume"],
            index=pd.to_datetime([r[0] for r in rows]),
        )
        return clean(df, True)
    try:
        raw = yf.Ticker(s).history(
            period="1d", interval="1m", auto_adjust=False, timeout=8, prepost=False
        )
    except Exception:
        raise ValueError(
            "No minute bars. Check the connection and the latest trading session."
        )
    d = clean(raw, True)
    return d[d.index.date == d.index[-1].date()]


@cache(4)
def quotes(symbols, mode):
    if mode == "broker":
        lookup = {key(s): s for s in symbols}
        r = upstox("v3/market-quote/quotes", {"instrument_key": ",".join(lookup)})
        out = {}
        for obj in r.values():
            s = lookup.get(obj.get("instrument_token"))
            if not s or not obj.get("last_price"):
                continue
            stamp = obj.get("last_trade_time")
            t = (
                pd.to_datetime(int(stamp), unit="ms", utc=True).tz_convert(IST)
                if stamp
                else pd.Timestamp(obj["timestamp"]).tz_convert(IST)
            )
            out[s] = dict(
                price=obj["last_price"],
                time=t.isoformat(),
                cp=obj.get("prev_close_price"),
                source="Upstox",
                trade=bool(stamp),
            )
        return out

    def one(s):
        if mode == "sample":
            t = now()
            px = simulation(s).Close.iloc[-1] * (1 + 0.001 * np.sin(time.time() / 18))
            return dict(
                price=px,
                time=t.isoformat(),
                cp=simulation(s).Close.iloc[-2],
                source="Simulation",
                trade=True,
            )
        d = intraday(s, "yahoo")
        return dict(
            price=d.Close.iloc[-1],
            time=d.index[-1].tz_localize(IST).isoformat(),
            source="Yahoo · 1 minute",
            trade=True,
        )

    return {s: q for s, q in parallel(one, list(symbols)).items() if q}


@cache(900)
def fundamentals(s, demo):
    if s.startswith("^"):
        raise ValueError("Company fundamentals do not apply to this index.")
    fields = {
        "Market cap": "marketCap",
        "Trailing P/E": "trailingPE",
        "Forward P/E": "forwardPE",
        "EPS": "trailingEps",
        "Price / book": "priceToBook",
        "Debt / equity (%)": "debtToEquity",
        "Revenue growth": "revenueGrowth",
        "Profit growth": "earningsGrowth",
        "Net margin": "profitMargins",
        "ROE": "returnOnEquity",
        "EBITDA": "ebitda",
        "Dividend yield": "trailingAnnualDividendYield",
    }
    if demo:
        r = generator(s)
        return dict(
            sector="Sample company",
            metrics=dict(
                zip(
                    fields,
                    [
                        int(r.integers(200, 2000)) * 1e10,
                        20.4,
                        18.3,
                        65,
                        2.2,
                        44,
                        0.13,
                        0.09,
                        0.072,
                        0.107,
                        234e9,
                        0.012,
                    ],
                )
            ),
            results=[
                {
                    "period": f"202{y}-03",
                    "revenue": (y + 6) * 1e11,
                    "profit": (y + 5) * 7e9,
                }
                for y in range(2, 6)
            ],
        )
    try:
        ticker = yf.Ticker(s)
        info = ticker.info
        if not info or info.get("currency", "INR") != "INR":
            raise ValueError
    except Exception:
        raise ValueError("Yahoo company data unavailable for this symbol.")
    if not info.get("marketCap"):
        shares = info.get("sharesOutstanding")
        px = info.get("regularMarketPrice") or info.get("currentPrice")
        if shares and px and np.isfinite(shares * px):
            info = dict(info, marketCap=shares * px)
            fields["Market cap (estimated)"] = fields.pop("Market cap")
    results = []
    try:
        df = ticker.income_stmt
        for col in df.columns[:5]:
            results.append(
                dict(
                    period=str(col.date()),
                    revenue=df[col].get(
                        "Total Revenue", df[col].get("Operating Revenue")
                    ),
                    profit=df[col].get("Net Income"),
                )
            )
    except Exception:
        pass
    return dict(
        sector=info.get("sector"),
        metrics={k: info.get(v) for k, v in fields.items()},
        results=results,
    )


def article(title, stamp, source, url=""):
    ts = pd.Timestamp(stamp)
    if pd.isna(ts) or ts.tz is None:
        raise ValueError("Use timezone-aware news timestamps.")
    title = " ".join(str(title).split())[:500]
    if not title:
        raise ValueError("Headline is missing.")
    return dict(
        title=title,
        time=ts.tz_convert(IST).isoformat(),
        score=VADER.polarity_scores(title)["compound"],
        source=source[:100],
        url=url if url and url.startswith(("http://", "https://")) else "",
    )


def save_articles(s, items):
    with db() as con:
        con.executemany(
            """INSERT INTO news(symbol,title,time,score,source,url) VALUES(?,?,?,?,?,?)
        ON CONFLICT(symbol,title) DO UPDATE SET time=MIN(time,excluded.time)""",
            [
                (s, x["title"], x["time"], x["score"], x["source"], x["url"])
                for x in items
            ],
        )


def archive(s, demo):
    if demo:
        idx = simulation(s).index
        return [
            article(
                f"{name(s)} {['reports strong growth', 'faces pressure as orders fall', 'updates capacity plans', 'announces record profit', 'reports disappointing earnings'][int(i % 5)]} · {t.date()}",
                t.tz_localize(IST) + pd.Timedelta(hours=12),
                "Fictional example",
            )
            for i, t in enumerate(idx[::-3])
        ]
    with db() as con:
        return [
            dict(row)
            for row in con.execute(
                "SELECT * FROM news WHERE symbol=? ORDER BY time DESC LIMIT 50000", (s,)
            )
        ]


@cache(600)
def news(s, demo):
    if demo:
        return archive(s, True)[:10]
    rows = []
    try:
        feed = yf.Ticker(s).news
    except Exception:
        raise ValueError("Yahoo headlines unavailable. Try again later.")
    seen = set()
    for itm in feed:
        n = itm.get("content", itm)
        try:
            a = article(
                n["title"],
                n["pubDate"],
                (n.get("provider") or {}).get("displayName") or "Yahoo Finance",
                (n.get("canonicalUrl") or {}).get("url") or n.get("link"),
            )
            tag = re.sub(r"\W+", "", a["title"].casefold())
            if tag in seen or pd.Timestamp(a["time"]) > now():
                continue
            seen.add(tag)
            rows.append(a)
        except (ValueError, KeyError, TypeError):
            pass
    # Score the current headlines by publication time, but archive at first receipt for modelling.
    save_articles(s, [dict(a, time=now().isoformat()) for a in rows])
    return sorted(rows, key=lambda x: x["time"], reverse=True)
