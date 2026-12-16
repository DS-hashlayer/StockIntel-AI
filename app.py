"""StockIntel AI 2.0. Local single-user dashboard and alert worker."""

import argparse
import json
import math
import os
import re
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import numpy as np
import pandas as pd

import data as feeds
from analysis_engine import forecast, global_sensitivity, indicators, now, portfolio
from data import archive, cache, daily, db, name, news, parallel, valid
from research import answer, chain, impact, import_data, policy, reports

ROOT = Path(__file__).parent
MODES = ("sample", "yahoo", "broker")


def jsonsafe(obj):
    if isinstance(obj, dict):
        return {str(k): jsonsafe(v) for k, v in obj.items()}
    if isinstance(obj, (tuple, list)):
        return [jsonsafe(x) for x in obj]
    if isinstance(obj, pd.Timestamp):
        return str(obj.date())
    if isinstance(obj, np.generic):
        obj = obj.item()
    if isinstance(obj, float) and not math.isfinite(obj):
        return None
    return obj


def stale(d):
    ref = pd.Timestamp(now().date())
    if now().hour < 16:
        ref -= pd.Timedelta(days=1)
    ref = pd.offsets.BDay().rollback(ref)
    return bool(d.index[-1] < ref)


def summary(s, demo):
    d, _ = daily(s, demo)
    c = d.Close
    return dict(
        symbol=s,
        name=name(s),
        price=c.iloc[-1],
        change=c.iloc[-1] / c.iloc[-2] - 1,
        asOf=c.index[-1],
        stale=not demo and stale(d),
        week=c.iloc[-1] / c.iloc[-6] - 1 if len(c) >= 6 else None,
        month=c.iloc[-1] / c.iloc[-22] - 1 if len(c) >= 22 else None,
        spark=c.tail(30).tolist(),
        rsi=indicators(d).rsi.iloc[-1],
    )


def candles(d, mini=False):
    return [
        [t.strftime("%Y-%m-%d %H:%M" if mini else "%Y-%m-%d")]
        + [round(x, 4) for x in arr]
        for t, arr in zip(d.index, d.values.tolist())
    ]


def snapshot(s, demo):
    d, removed = daily(s, demo)
    summary_data = summary(s, demo)
    return dict(
        **summary_data,
        skipped=removed,
        stats=indicators(d).iloc[-1].to_dict(),
        bars=candles(d),
        volume=d.Volume.iloc[-1],
    )


@cache(210, 36)
def model(s, demo, h, version):
    d, _ = daily(s, demo)
    return dict(**forecast(d, archive(s, demo), h), stale=not demo and stale(d))


def predict(s, demo, h):
    with db() as c:
        v = c.execute(
            "SELECT count(*),max(time),sum(julianday(time)) FROM news WHERE symbol=?",
            (s,),
        ).fetchone()
    return model(s, demo, h, tuple(v))


def global_market(s, demo):
    d, _ = daily(s, demo)

    def calc(sym):
        ref, _ = daily(sym, demo)
        lag = sym in ("^GSPC", "^IXIC", "CL=F", "GC=F", "INR=X")
        return dict(**summary(sym, demo), **global_sensitivity(d, ref, lag), lag=lag)

    return parallel(calc, feeds.WORLD)


def headlines(s, demo):
    error = None
    try:
        rows = news(s, demo)
    except ValueError as e:
        rows = []
        error = str(e)
    if not rows:
        rows = archive(s, demo)[:15]
        if rows:
            error = "Showing archived headlines by first available time."
    dates = [(now() - pd.Timestamp(x["time"])).total_seconds() / 86400 for x in rows]
    weights = np.exp(-np.log(2) * np.clip(dates, 0, 180) / 3)
    score = np.average([r["score"] for r in rows], weights=weights) if rows else None
    return dict(rows=rows, score=score, notice=error)


def alerts(mode):
    with db() as c:
        return [
            dict(r)
            for r in c.execute(
                "SELECT * FROM alerts WHERE mode=? ORDER BY id DESC", (mode,)
            )
        ]


def new_alert(mode, s, side, level):
    if side not in ["above", "below"] or not math.isfinite(level) or level <= 0:
        raise ValueError("Choose a positive price and a direction.")
    with db() as c:
        if len([x for x in alerts(mode) if not x["fired"]]) >= 15:
            raise ValueError("Limit of 15 active alerts per feed.")
        c.execute(
            "INSERT INTO alerts(mode,symbol,side,level,created,state) VALUES(?,?,?,?,?,?)",
            (mode, s, side, level, now().isoformat(), "Waiting for a fresh price"),
        )


def check_alerts(mode, provider=None):
    active = [r for r in alerts(mode) if not r["fired"]]
    if not active:
        return
    try:
        quotes = (provider or feeds.quotes)(
            tuple(sorted({r["symbol"] for r in active})), mode
        )
    except Exception:
        quotes = {}
    with db() as c:
        for r in active:
            q = quotes.get(r["symbol"])
            hit = False
            state = "Quote unavailable"
            if q:
                t = pd.Timestamp(q["time"])
                age = (now() - t).total_seconds()
                fresh = (
                    q.get("trade", True)
                    and -5 <= age <= (150 if mode == "yahoo" else 90)
                    and t >= pd.Timestamp(r["created"])
                )
                hit = fresh and (
                    q["price"] >= r["level"]
                    if r["side"] == "above"
                    else q["price"] <= r["level"]
                )
                state = (
                    "Triggered"
                    if hit
                    else ("Monitoring" if fresh else "Waiting for a fresh price")
                )
            c.execute(
                "UPDATE alerts SET state=?,last=?,stamp=?,fired=? WHERE id=? AND fired IS NULL",
                (
                    state,
                    q["price"] if q else None,
                    q["time"] if q else None,
                    now().isoformat() if hit else None,
                    r["id"],
                ),
            )


def worker(mode):
    while True:
        try:
            check_alerts(mode)
        except Exception:
            pass
        time.sleep(45 if mode == "yahoo" else 8)


def api(route, p):
    mode = p.get("mode", "yahoo")
    if mode not in MODES:
        raise ValueError("Unknown data feed.")
    demo = mode == "sample"
    s = valid(p.get("symbol", "RELIANCE.NS"))
    if route == "setup":
        return dict(
            broker=bool(feeds.TOKEN),
            directory=len(feeds.directory),
            boost=os.getenv("STOCKINTEL_BOOST") == "1",
            llm=bool(os.getenv("OLLAMA_MODEL")),
        )
    if route == "search":
        return feeds.search(p.get("q", ""), demo)
    if route == "refresh":
        return feeds.refresh_directory()
    if route == "snapshot":
        return snapshot(s, demo)
    if route == "quote":
        return feeds.quotes((s,), mode).get(s)
    if route == "minute":
        return candles(feeds.intraday(s, mode), True)
    if route == "list":
        syms = list(dict.fromkeys(valid(v) for v in p["symbols"][:30]))
        return parallel(lambda x: summary(x, demo), syms)
    if route == "forecast":
        return predict(s, demo, int(p.get("h", 1)))
    if route == "headlines":
        return headlines(s, demo)
    if route == "fundamentals":
        return feeds.fundamentals(s, demo)
    if route == "world":
        return global_market(s, demo)
    if route == "policy":
        return policy(demo)
    if route == "analyse":
        return impact(p["title"][:4000])
    if route in ["flows", "deals"]:
        return reports(route, p.get("source"), demo)
    if route == "options":
        return chain(s, p.get("source"), demo, p.get("expiry"))
    if route == "import":
        if demo:
            raise ValueError("Switch out of sample mode first.")
        result = import_data(p["kind"], s, p["text"])
        return result
    if route == "risk":
        holdings = {valid(k): float(v) for k, v in p["holdings"].items()}
        if len(holdings) > 20 or not holdings:
            raise ValueError("Enter 1 to 20 different Indian equities.")
        if any(k.startswith("^") for k in holdings):
            raise ValueError("Use equity tickers for your portfolio.")
        data = parallel(lambda a: daily(a, demo)[0], list(holdings))
        missing = [s for s, v in data.items() if v is None]
        if missing:
            raise ValueError(
                "Missing prices for "
                + ", ".join(missing)
                + ". No holdings were silently dropped."
            )
        return portfolio(data, holdings)
    if route == "alerts":
        if p.get("action") == "add":
            if mode == "broker" and not feeds.TOKEN:
                raise ValueError("No Upstox token.")
            new_alert(mode, s, p["side"], float(p["level"]))
        if p.get("action") == "delete":
            with db() as c:
                c.execute(
                    "DELETE FROM alerts WHERE mode=? AND id=?", (mode, int(p["id"]))
                )
        return alerts(mode)
    if route == "ask":
        q = p["question"].strip()[:1000]
        if not q:
            raise ValueError("Enter a research question.")
        context = {}
        for label, fn in [
            ("stock", lambda: snapshot(s, demo)),
            ("model", lambda: predict(s, demo, 1)),
            ("news", lambda: headlines(s, demo)),
            ("fundamentals", lambda: feeds.fundamentals(s, demo)),
            ("policy", lambda: policy(demo)),
            ("world", lambda: global_market(s, demo)),
        ]:
            if label == "fundamentals" and not re.search(
                "valuation|fundament|roe|margin|debt|growth|earn|pe ratio|p/e|profit",
                q,
                re.I,
            ):
                continue
            if label == "policy" and not re.search(
                "policy|rbi|government|interest rate|budget", q, re.I
            ):
                continue
            if label == "world" and not re.search(
                "world|global|crude|nasdaq|dollar|foreign", q, re.I
            ):
                continue
            try:
                context[label] = fn()
            except Exception:
                continue
        return answer(s, q, jsonsafe(context), demo, p.get("history", [])[-4:])
    raise ValueError("Unknown action.")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def local(self):
        hosts = {
            "127.0.0.1:" + str(self.server.server_port),
            "localhost:" + str(self.server.server_port),
        }
        return self.headers.get("Host") in hosts and self.headers.get(
            "Origin", "http://" + self.headers.get("Host", "")
        ) == "http://" + self.headers.get("Host", "")

    def reply(self, status, body, kind="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", kind + "; charset=utf-8")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        )
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (ConnectionError, OSError):
            pass

    def do_GET(self):
        if not self.local():
            return self.reply(403, b"{}")
        path = urlsplit(self.path).path
        allowed = {
            "/": ("web/index.html", "text/html"),
            "/style.css": ("web/style.css", "text/css"),
            "/app.js": ("web/app.js", "text/javascript"),
            "/mark.svg": ("web/mark.svg", "image/svg+xml"),
        }
        for k in ("flows", "deals", "options", "news"):
            allowed["/" + k + ".csv"] = ("templates/" + k + ".csv", "text/csv")
        if path not in allowed:
            return self.reply(404, b"{}")
        file, mime = allowed[path]
        self.reply(200, (ROOT / file).read_bytes(), mime)

    def do_POST(self):
        if (
            not self.local()
            or self.headers.get("X-StockIntel") != "2"
            or not self.path.startswith("/api/")
        ):
            return self.reply(403, b"{}")
        try:
            size = int(self.headers.get("Content-length", 0))
            if not 0 < size <= 8_000_000:
                raise ValueError("File exceeds the 8 MB limit.")
            result = api(self.path[5:], json.loads(self.rfile.read(size)))
            body = json.dumps(jsonsafe(result), allow_nan=False).encode()
        except ValueError as exc:
            return self.reply(
                400,
                json.dumps(
                    {"error": str(exc)[:320] or "Invalid request or missing data."}
                ).encode(),
            )
        except Exception as exc:
            print("Request failed:", type(exc).__name__, flush=True)
            return self.reply(
                500,
                b'{"error":"Data unavailable or unsupported response. Check your input and retry."}',
            )
        self.reply(200, body)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8520)
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--sample", action="store_true")
    parser.add_argument("--upstox", action="store_true")
    args = parser.parse_args()
    if args.upstox:
        from getpass import getpass

        feeds.TOKEN = getpass("Upstox access token (hidden, session only): ").strip()
        if not feeds.TOKEN:
            parser.error("No token entered. Use Start_StockIntel.cmd for public feeds.")
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    url = (
        "http://127.0.0.1:"
        + str(server.server_port)
        + "/"
        + ("?sample=1" if args.sample else "?broker=1" if args.upstox else "")
    )
    print(
        "StockIntel AI 2.0  "
        + url
        + "\nKeep this window open for alerts. Press Ctrl+C to stop.",
        flush=True,
    )
    for mode in MODES:
        threading.Thread(target=worker, args=(mode,), daemon=True).start()
    if not args.no_browser:
        threading.Timer(0.7, webbrowser.open, args=[url]).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
