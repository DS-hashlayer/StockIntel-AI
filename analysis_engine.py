"""End-of-day research models. All time-series splits are in trading-session order."""

import os
from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import balanced_accuracy_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

IST = timezone(timedelta(hours=5, minutes=30))
VADER = SentimentIntensityAnalyzer()


def now():
    return datetime.now(IST)


def clean(df, intraday=False):
    if df is None or df.empty or "Close" not in df:
        raise ValueError(
            "No prices returned. Check the symbol and connection, or try again later."
        )
    d = df.copy()
    d.index = pd.to_datetime(d.index)
    if d.index.tz is not None:
        if intraday:
            d.index = d.index.tz_convert(IST)
        d.index = d.index.tz_localize(None)
    if not intraday:
        d.index = d.index.normalize()
    d = d.sort_index()
    for k in ["Open", "High", "Low", "Close", "Volume"]:
        d[k] = pd.to_numeric(d.get(k, np.nan), errors="coerce")
    d = d.replace([np.inf, -np.inf], np.nan)
    d = d.loc[(d.Close > 0) & d.index.notna()]
    d = d[~d.index.duplicated(keep="last")]
    if d.empty:
        raise ValueError("The feed contained no usable closing prices.")
    d.loc[d.Volume < 0, "Volume"] = np.nan
    return d[["Open", "High", "Low", "Close", "Volume"]]


def indicators(d):
    c = d.Close
    r = c.pct_change(fill_method=None)
    gain = c.diff().clip(lower=0).ewm(alpha=1 / 14, adjust=False, min_periods=14).mean()
    loss = (
        (-c.diff().clip(upper=0)).ewm(alpha=1 / 14, adjust=False, min_periods=14).mean()
    )
    rsi = (100 * gain / (gain + loss)).where(gain + loss != 0, 50)
    ma = c.rolling(20).mean()
    std = c.rolling(20).std()
    macd = c.ewm(span=12, adjust=False).mean() - c.ewm(span=26, adjust=False).mean()
    tr = pd.concat(
        [d.High - d.Low, (d.High - c.shift()).abs(), (d.Low - c.shift()).abs()], axis=1
    ).max(axis=1)
    return pd.DataFrame(
        dict(
            sma20=ma,
            sma50=c.rolling(50).mean(),
            sma200=c.rolling(200).mean(),
            rsi=rsi,
            macd=macd,
            signal=macd.ewm(span=9, adjust=False).mean(),
            atr=tr.rolling(14).mean(),
            lower=ma - 2 * std,
            upper=ma + 2 * std,
            support=d.Low.rolling(20).min(),
            resistance=d.High.rolling(20).max(),
            volatility=r.rolling(20).std() * np.sqrt(252),
            volumeRatio=d.Volume / d.Volume.rolling(20).mean().replace(0, np.nan),
            momentum=c.pct_change(20, fill_method=None),
        ),
        index=d.index,
    )


def headline_features(index, articles):
    """Map known-at timestamps to the first 15:30 IST cutoff at or after arrival."""
    count = np.zeros(len(index))
    pos = np.zeros(len(index))
    cutoff = index + pd.Timedelta(hours=15, minutes=30)
    seen = set()
    for a in sorted(articles, key=lambda row: row["time"]):
        dt = pd.Timestamp(a["time"])
        if dt.tz is None:
            raise ValueError(
                "News times need an explicit timezone, for example +05:30."
            )
        dt = dt.tz_convert(IST).tz_localize(None)
        k = cutoff.searchsorted(dt, side="left")
        if k >= len(index) or (k == 0 and (cutoff[0] - dt).days > 3):
            continue
        key = ("".join(ch for ch in a["title"].lower() if ch.isalnum()), dt.date())
        if key in seen:
            continue
        seen.add(key)
        count[k] += 1
        pos[k] += float(a["score"])
    f = pd.DataFrame(
        {"headlines": count, "sentiment": pos / np.maximum(1, count)}, index=index
    )
    f["tone_3"] = pd.Series(pos, index=index).rolling(
        3, min_periods=1
    ).sum() / f.headlines.rolling(3, min_periods=1).sum().clip(lower=1)
    return f


def estimators():
    models = {
        "Logistic regression": make_pipeline(
            StandardScaler(),
            LogisticRegression(
                max_iter=500,
                **(
                    {"alpha": 1 / 0.12}
                    if "alpha" in LogisticRegression().get_params()
                    else {"C": 0.12}
                ),
            ),
        ),
        "Random forest": RandomForestClassifier(
            n_estimators=80, min_samples_leaf=15, max_depth=5, random_state=42, n_jobs=1
        ),
    }
    if os.getenv("STOCKINTEL_BOOST") == "1":
        try:
            from lightgbm import LGBMClassifier
            from xgboost import XGBClassifier
        except ImportError:
            raise ValueError(
                "Install the optional models in boosters.txt before enabling STOCKINTEL_BOOST."
            )
        args = dict(
            n_estimators=55, max_depth=3, learning_rate=0.04, random_state=42, n_jobs=1
        )
        models["XGBoost"] = XGBClassifier(**args)
        models["LightGBM"] = LGBMClassifier(**args, verbosity=-1, num_leaves=7)
    return models


def scores(train, target, test):
    result = {}
    for name, model in estimators().items():
        model.fit(train, target)
        result[name] = model.predict_proba(test)[:, 1]
    return result


def evaluate(X, c, h, first):
    y = (c.shift(-h) > c).astype(int)
    end = len(X) - h
    windows = np.linspace(first, end, 4, dtype=int)
    predicted = []
    majority = []
    splits = []
    for lo, hi in zip(windows[:-1], windows[1:]):
        # All training outcomes are observed strictly before the first test session.
        tr = X.iloc[: lo - h]
        target = y.iloc[: lo - h]
        if target.nunique() < 2:
            raise ValueError("Training data has no variation in direction.")
        predicted.append(
            pd.DataFrame(scores(tr, target, X.iloc[lo:hi]), index=X.index[lo:hi])
        )
        majority.extend([int(target.mean() > 0.5)] * (hi - lo))
        splits.append(
            dict(
                trainEnd=X.index[lo - h - 1],
                outcomeEnd=X.index[lo - 1],
                testStart=X.index[lo],
                testEnd=X.index[hi - 1],
            )
        )
    pred = pd.concat(predicted)
    actual = y.loc[pred.index]
    if actual.nunique() < 2:
        raise ValueError("Evaluation data has only one direction.")
    raw = pred.mean(axis=1)
    binary = (raw > 0.5).astype(int)
    acc = (binary == actual).mean()
    base = (actual == majority).mean()
    latest = scores(X.iloc[:end], y.iloc[:end], X.iloc[[-1]])
    up = float(np.mean([v[0] for v in latest.values()]))
    return dict(
        up=up,
        accuracy=acc,
        balanced=balanced_accuracy_score(actual, binary),
        benchmark=base,
        brier=((raw - actual) ** 2).mean(),
        n=len(actual),
        start=pred.index[0],
        end=pred.index[-1],
        splits=splits,
        models=[
            dict(name=name, score=v[0], accuracy=((pred[name] > 0.5) == actual).mean())
            for name, v in latest.items()
        ],
        recent=[
            dict(date=i, score=raw[i], actual=int(actual[i]))
            for i in pred.index[-10:][::-1]
        ],
    )


def forecast(d, articles, h=1):
    if h not in (1, 5):
        raise ValueError("Select 1 or 5 sessions.")
    if len(d) < 260:
        raise ValueError("At least 260 completed price sessions are needed.")
    i = indicators(d)
    c = d.Close
    X = pd.DataFrame(
        {
            "r1": c.pct_change(),
            "r5": c.pct_change(5),
            "r20": i.momentum,
            "sma20": c / i.sma20 - 1,
            "sma50": c / i.sma50 - 1,
            "rsi": i.rsi,
            "macd": i.macd / c,
            "volatility": i.volatility,
            "volumeRatio": i.volumeRatio.fillna(1),
            "noVolume": i.volumeRatio.isna().astype(float),
        }
    )
    news = headline_features(d.index, articles)
    X = X.iloc[49:]
    c = c.loc[X.index]
    news = news.loc[X.index]
    first = int(0.75 * (len(c) - h))
    early = (news.headlines.iloc[: first - h] > 0).sum()
    late = (news.headlines.iloc[first:-h] > 0).sum()
    combined = early >= 40 and late >= 10 and news.headlines.iloc[-3:].sum() > 0
    price = evaluate(X, c, h, first)
    result = evaluate(X.join(news), c, h, first) if combined else price
    return dict(
        **result,
        priceOnly=price["accuracy"],
        priceUp=price["up"],
        combined=combined,
        early=early,
        late=late,
        recentCount=news.headlines.iloc[-3:].sum(),
        asOf=d.index[-1],
        h=h,
    )


def portfolio(prices, quantities):
    if not quantities or any(not np.isfinite(q) or q <= 0 for q in quantities.values()):
        raise ValueError("Enter positive quantities.")
    p = pd.concat({s: prices[s].Close for s in quantities}, axis=1).dropna().tail(253)
    if len(p) < 61:
        raise ValueError(
            "Fewer than 61 common sessions. Check the holdings and history."
        )
    assets = p.mul(pd.Series(quantities))
    total = assets.sum(axis=1)
    weight = assets.iloc[-1] / total.iloc[-1]
    ret = total.pct_change().dropna()
    if not np.isfinite(total).all():
        raise ValueError("Invalid portfolio value.")
    return dict(
        asOf=total.index[-1],
        n=len(ret),
        value=total.iloc[-1],
        vol=ret.std() * np.sqrt(252),
        drawdown=(total / total.cummax() - 1).min(),
        var95=max(0, -ret.quantile(0.05)),
        largest=weight.max(),
        change=total.iloc[-1] / total.iloc[0] - 1,
        positions=[
            dict(
                symbol=s,
                qty=quantities[s],
                price=p[s].iloc[-1],
                value=assets[s].iloc[-1],
                weight=weight[s],
            )
            for s in weight.sort_values(ascending=False).index
        ],
        series=[[str(t.date()), v] for t, v in total.items()],
    )


def global_sensitivity(stock, world, lag):
    # US sessions are only matched to subsequent Indian dates.
    a = stock.Close.pct_change().rename("stock")
    b = world.Close.pct_change().rename("foreign")
    if lag:
        z = pd.merge_asof(
            a.to_frame(),
            b.to_frame().assign(foreignDate=b.index),
            left_index=True,
            right_index=True,
            allow_exact_matches=False,
            tolerance=pd.Timedelta(days=5),
        )
        z = z.dropna().drop_duplicates("foreignDate", keep="first")
    else:
        z = pd.concat([a, b], axis=1)
    z = z.dropna().tail(90)
    if len(z) < 25 or z.foreign.std() == 0:
        return dict(n=len(z), corr=None, beta=None)
    return dict(
        n=len(z),
        corr=z.stock.corr(z.foreign),
        beta=z.stock.cov(z.foreign) / z.foreign.var(),
    )
