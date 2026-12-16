import streamlit as st
import yfinance as yf
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, balanced_accuracy_score
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

st.set_page_config(page_title='StockIntel AI', layout='wide')
st.title('StockIntel AI | Market intelligence')
st.caption('Research prototype • End-of-day forecasting • Not a trading signal')
symbol = st.sidebar.text_input('Ticker (NSE: .NS, BSE: .BO)', 'TATASTEEL.NS').strip().upper()
@st.cache_data(ttl=900)
def prices(symbol):
    return yf.Ticker(symbol).history(period='5y', auto_adjust=True)
@st.cache_data(ttl=900)
def news(symbol):
    return yf.Ticker(symbol).news
@st.cache_data(ttl=3600)
def fundamentals(symbol):
    return yf.Ticker(symbol).info
try:
    df=prices(symbol)
    if len(df)<250: raise ValueError('Insufficient price history; check the ticker.')
except Exception as e:
    st.error(f'Price data unavailable: {e}'); st.stop()
c=df.Close
r=c.pct_change(); delta=c.diff()
gain=delta.clip(lower=0).ewm(alpha=1/14,adjust=False).mean()
loss=(-delta.clip(upper=0)).ewm(alpha=1/14,adjust=False).mean()
f=pd.DataFrame({'return_1':r,'return_5':c.pct_change(5),'return_20':c.pct_change(20),'sma20_ratio':c/c.rolling(20).mean()-1,'sma50_ratio':c/c.rolling(50).mean()-1,'volatility':r.rolling(20).std(),'rsi':100-100/(1+gain/loss.replace(0,np.nan)),'volume_ratio':df.Volume/df.Volume.rolling(20).mean()-1,'macd':(c.ewm(span=12).mean()-c.ewm(span=26).mean())/c})
f=f.replace([np.inf,-np.inf],np.nan).dropna()
future=c.shift(-1)
y=(future>c).astype(int).where(future.notna()).reindex(f.index)
X=f.loc[y.notna()]; y=y.dropna().astype(int)
cut=int(len(X)*.8)
if cut<100 or y.iloc[:cut-1].nunique()<2 or y.iloc[cut:].nunique()<2:
    st.error('Insufficient varied training/test data.'); st.stop()
model=RandomForestClassifier(n_estimators=200,max_depth=5,min_samples_leaf=15,random_state=42)
# Purge boundary row because its label uses the following session.
model.fit(X.iloc[:cut-1],y.iloc[:cut-1]); pred=model.predict(X.iloc[cut:]); acc=accuracy_score(y.iloc[cut:],pred); bal=balanced_accuracy_score(y.iloc[cut:],pred)
baseline=max(y.iloc[cut:].mean(),1-y.iloc[cut:].mean())
model.fit(X,y)
latest=f.iloc[[-1]]; p=model.predict_proba(latest)[0,list(model.classes_).index(1)]
if latest.index[-1]!=df.index[-1]: st.warning('Latest feature row is older than the latest quote.')
a,b,d,e=st.columns(4)
a.metric('Latest adjusted close',f'{c.iloc[-1]:,.2f}',f'{r.iloc[-1]*100:.2f}%')
b.metric('Model direction', 'UP' if p>.5 else 'DOWN / FLAT' if p<.5 else 'UNCERTAIN')
d.metric('Model up score',f'{p:.1%}')
e.metric('Holdout accuracy',f'{acc:.1%}')
st.caption(f'Forecast feature date: {latest.index[-1].date()} | Next trading session | Down class includes unchanged prices. Model scores are not calibrated probabilities. Latest bar may be incomplete during trading hours.')
t1,t2,t3,t4=st.tabs(['Price & technicals','News sentiment','Fundamentals','Model evaluation'])
with t1:
    st.line_chart(pd.DataFrame({'Close':c,'SMA 20':c.rolling(20).mean(),'SMA 50':c.rolling(50).mean()}).tail(250))
    st.metric('RSI (14)',f'{latest.rsi.iloc[0]:.1f}')
    st.bar_chart(df.Volume.tail(60))
with t2:
    analyzer=SentimentIntensityAnalyzer(); rows=[]
    try:
        for item in news(symbol):
            n=item.get('content',item); title=n.get('title',''); url=(n.get('canonicalUrl') or {}).get('url') or n.get('link','')
            if title: rows.append({'Headline':title,'Published':n.get('pubDate',''),'Score':analyzer.polarity_scores(title)['compound'],'URL':url})
    except Exception as exc: st.warning(f'News unavailable: {exc}')
    if rows:
        table=pd.DataFrame(rows); score=table.Score.mean(); st.metric('Mean headline sentiment',f'{score:+.2f}'); st.dataframe(table,column_config={'URL':st.column_config.LinkColumn('Source')},hide_index=True)
    else: st.info('No headlines returned.')
    st.caption('English headline sentiment only, not full-article analysis. News is separate from the price model; historical timestamped news is required to train a combined model without leakage.')
with t3:
    try:
        info=fundamentals(symbol)
        st.write(info.get('longName',symbol)); st.write(info.get('longBusinessSummary','Summary unavailable.'))
        st.table(pd.DataFrame([(label, str(info.get(key,'Unavailable'))) for label,key in [('Market cap','marketCap'),('Trailing P/E','trailingPE'),('Debt/equity','debtToEquity'),('Revenue growth','revenueGrowth'),('Profit margin','profitMargins'),('Sector','sector')]],columns=['Metric','Value']))
    except Exception as exc: st.warning(f'Fundamentals unavailable: {exc}')
with t4:
    st.write(f'Chronological holdout: {X.index[cut].date()} to {X.index[-1].date()} ({len(pred)} sessions).')
    st.write(f'Accuracy: {acc:.1%} | Balanced accuracy: {bal:.1%} | Majority-class benchmark: {baseline:.1%}')
    st.bar_chart(pd.Series(model.feature_importances_,index=X.columns).sort_values())
    st.warning('Historical accuracy does not guarantee future results. No transaction-cost backtest, live execution, or probability calibration is implemented.')
st.caption('Source: Yahoo Finance via yfinance. Data may be delayed, incomplete or unavailable; verify provider terms before commercial use.')
