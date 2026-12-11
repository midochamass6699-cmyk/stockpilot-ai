#!/usr/bin/env python3
"""Build TechnoFront's daily market-intelligence dataset from public market data.

Yahoo Finance data accessed through yfinance/public screener endpoints may be delayed,
incomplete, unofficial and subject to change. This is an educational scanner, not advice.
"""
import json, math, sys, time
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
import yfinance as yf
import stock_picker

OUT = Path("docs/data/market-intelligence.json")
PICKS = Path("docs/data/picks.json")
CORE = {
    "NVDA": ("NVIDIA", "US"), "MSFT": ("Microsoft", "US"),
    "AAPL": ("Apple", "US"), "AMZN": ("Amazon", "US"),
    "TSLA": ("Tesla", "US"), "AMD": ("Advanced Micro Devices", "US"),
    "MU": ("Micron", "US"), "INTC": ("Intel", "US"),
    "SPY": ("SPDR S&P 500 ETF", "US"), "QQQ": ("Invesco QQQ ETF", "US"),
    "RY.TO": ("Royal Bank of Canada", "Canada"), "TD.TO": ("Toronto-Dominion Bank", "Canada"),
    "CNQ.TO": ("Canadian Natural Resources", "Canada"), "ENB.TO": ("Enbridge", "Canada"),
    "SHOP.TO": ("Shopify", "Canada"), "SU.TO": ("Suncor Energy", "Canada"),
    "BNS.TO": ("Bank of Nova Scotia", "Canada"), "BMO.TO": ("Bank of Montreal", "Canada"),
    "XIU.TO": ("iShares S&P/TSX 60 ETF", "Canada"), "CP.TO": ("Canadian Pacific Kansas City", "Canada")
}
MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"]

def num(v):
    try:
        x=float(v)
        return round(x, 4) if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None

def rsi(close, period=14):
    delta=close.diff()
    gain=delta.clip(lower=0).ewm(alpha=1/period, adjust=False).mean()
    loss=(-delta.clip(upper=0)).ewm(alpha=1/period, adjust=False).mean()
    rs=gain/loss.replace(0, float("nan"))
    value=100-(100/(1+rs))
    return num(value.iloc[-1]) if len(value) else None

def extract(data, ticker):
    try:
        return stock_picker._extract_ticker_frame(data, ticker)
    except Exception:
        return pd.DataFrame()

def main():
    stamp=datetime.now(timezone.utc).isoformat(timespec="seconds")
    candidates={}
    errors=[]
    try:
        universes, scan_errors, screeners=stock_picker.build_universe()
        errors.extend(scan_errors)
        for market, items in universes.items():
            for item in items:
                candidates[item["ticker"]]=dict(item)
    except Exception as exc:
        screeners=0
        errors.append("Screener scan failed: "+str(exc))
    for ticker,(company,market) in CORE.items():
        candidates.setdefault(ticker, {"ticker":ticker,"company":company,"market":market,
            "currency":"USD" if market=="US" else "CAD","exchange":"tracked reference"})
    try:
        if PICKS.exists():
            old=json.loads(PICKS.read_text(encoding="utf-8"))
            for group in ("main","penny"):
                for item in old.get(group,[]):
                    ticker=item.get("ticker")
                    if ticker:
                        candidates.setdefault(ticker, {
                            "ticker":ticker,"company":item.get("company",ticker),
                            "market":item.get("market","US"),"currency":item.get("currency","USD"),
                            "exchange":item.get("exchange","existing StockPilot pick")
                        })
    except Exception as exc:
        errors.append("Existing picks could not be read: "+str(exc))

    symbols=list(candidates)[:190]
    histories, history_errors=stock_picker.fetch_histories(symbols)
    errors.extend(history_errors[:30])
    unusual=[]
    technical=[]
    setups=[]
    breadth={"US":{"above":0,"count":0,"adv":0,"dec":0},"Canada":{"above":0,"count":0,"adv":0,"dec":0}}
    for ticker, frame in histories.items():
        try:
            close=frame["Close"].dropna()
            volume=frame["Volume"].dropna()
            if len(close)<55 or len(volume)<21: continue
            meta=candidates.get(ticker,{})
            market=meta.get("market","US")
            currency=meta.get("currency","USD" if market=="US" else "CAD")
            company=meta.get("company",ticker)
            last=float(close.iloc[-1]); prev=float(close.iloc[-2])
            change=(last/prev-1)*100 if prev else 0
            avgvol=float(volume.iloc[-21:-1].mean())
            relvol=float(volume.iloc[-1])/avgvol if avgvol>0 else 0
            sma20=float(close.tail(20).mean()); sma50=float(close.tail(50).mean())
            bucket=breadth.setdefault(market,{"above":0,"count":0,"adv":0,"dec":0})
            bucket["count"]+=1
            bucket["above"]+=int(last>sma50)
            bucket["adv"]+=int(change>0)
            bucket["dec"]+=int(change<0)
            if relvol>=1.5 and float(volume.iloc[-1])>0:
                unusual.append({
                    "ticker":ticker,"company":company,"market":market,"currency":currency,
                    "close":num(last),"volume":int(volume.iloc[-1]),"avg_volume":int(avgvol),
                    "relative_volume":num(relvol),"pct_change":num(change),
                    "session_date":str(close.index[-1].date())
                })
            macd=close.ewm(span=12,adjust=False).mean()-close.ewm(span=26,adjust=False).mean()
            signal=macd.ewm(span=9,adjust=False).mean()
            technical.append({
                "ticker":ticker,"company":company,"market":market,"currency":currency,
                "close":num(last),"rsi14":num(rsi(close)),"macd":num(macd.iloc[-1]),
                "macd_signal":("Bullish crossover context" if macd.iloc[-1]>signal.iloc[-1] else "Bearish crossover context"),
                "sma20":num(sma20),"sma50":num(sma50),
                "trend":("Above 20-day and 50-day averages" if last>sma20 and last>sma50 else
                         "Below 20-day and 50-day averages" if last<sma20 and last<sma50 else "Mixed trend")
            })
            high=frame["High"].dropna() if "High" in frame else close
            low=frame["Low"].dropna() if "Low" in frame else close
            prior_high=float(high.iloc[-21:-1].max()) if len(high)>=21 else float(high.max())
            prior_low=float(low.iloc[-21:-1].min()) if len(low)>=21 else float(low.min())
            tr=pd.concat([(high-low).abs(),(high-close.shift()).abs(),(low-close.shift()).abs()],axis=1).max(axis=1)
            atr=float(tr.tail(14).mean())
            context=("Price is above both short- and medium-term averages; wait for independent confirmation." if last>sma20 and last>sma50 else
                     "Price is below both averages; trend risk is elevated and confirmation matters." if last<sma20 and last<sma50 else
                     "Moving-average signals are mixed; avoid treating one level as a standalone signal.")
            setups.append({
                "ticker":ticker,"company":company,"market":market,"currency":currency,
                "close":num(last),"sma20":num(sma20),"sma50":num(sma50),
                "prior20_high":num(prior_high),"prior20_low":num(prior_low),
                "atr14":num(atr),"atr_pct":num((atr/last)*100 if last else None),
                "setup_context":context
            })
        except Exception as exc:
            errors.append(ticker+" metric error: "+str(exc))

    unusual.sort(key=lambda x:(x["relative_volume"],abs(x["pct_change"] or 0)),reverse=True)
    technical.sort(key=lambda x: abs((x["rsi14"] or 50)-50),reverse=True)
    setups.sort(key=lambda x:(x["market"],x["ticker"]))
    unusual=unusual[:30]
    technical=technical[:40]
    setups=setups[:40]

    index_symbols=["SPY","QQQ","IWM","XIU.TO"]
    try:
        index_data=yf.download(tickers=index_symbols,period="6mo",interval="1d",auto_adjust=True,
            group_by="ticker",threads=2,progress=False,timeout=30,multi_level_index=True)
    except Exception as exc:
        index_data=pd.DataFrame()
        errors.append("Index data error: "+str(exc))
    try:
        vix_data=yf.download("^VIX",period="3mo",interval="1d",auto_adjust=True,progress=False,threads=False)
        vix_frame=extract(vix_data,"^VIX")
        vix=float(vix_frame["Close"].dropna().iloc[-1]) if not vix_frame.empty else None
    except Exception:
        vix=None
    index_rows=[]
    for ticker,name,market in [("SPY","S&P 500 proxy","US"),("QQQ","Nasdaq-100 proxy","US"),("IWM","Russell 2000 proxy","US"),("XIU.TO","S&P/TSX 60 proxy","Canada")]:
        f=extract(index_data,ticker)
        if f.empty or "Close" not in f: continue
        c=f["Close"].dropna()
        if len(c)<2: continue
        last=float(c.iloc[-1]); prev=float(c.iloc[-2]); avg=float(c.tail(50).mean())
        index_rows.append({"ticker":ticker,"name":name,"market":market,"close":num(last),
            "pct_change":num((last/prev-1)*100 if prev else 0),"above_sma50":bool(last>avg)})
    sentiment_markets=[]
    for market in ("US","Canada"):
        b=breadth.get(market,{"above":0,"count":0,"adv":0,"dec":0})
        pct=(100*b["above"]/b["count"]) if b["count"] else None
        if pct is None: label="Insufficient breadth data"
        elif pct>=65 and (vix is None or vix<25): label="Broadly constructive"
        elif pct<=35 or (vix is not None and vix>=30): label="Defensive / risk elevated"
        else: label="Mixed / neutral"
        sentiment_markets.append({"market":market,"stocks_scanned":b["count"],
            "above_sma50_pct":num(pct),"advancers":b["adv"],"decliners":b["dec"],
            "vix":num(vix),"label":label})
    sentiment={"markets":sentiment_markets,"indexes":index_rows,
        "method":"An educational breadth snapshot built from the screened candidate universe and index proxies. It is not an official Fear & Greed Index or a prediction."}

    seasonality=[]
    season_symbols=["NVDA","MSFT","AAPL","AMZN","TSLA","AMD","RY.TO","TD.TO","CNQ.TO","ENB.TO","SHOP.TO","SU.TO"]
    try:
        long_data=yf.download(tickers=season_symbols,period="10y",interval="1d",auto_adjust=True,
            group_by="ticker",threads=4,progress=False,timeout=45,multi_level_index=True)
    except Exception as exc:
        long_data=pd.DataFrame()
        errors.append("Seasonality history error: "+str(exc))
    for ticker in season_symbols:
        f=extract(long_data,ticker)
        if f.empty or "Close" not in f: continue
        c=f["Close"].dropna()
        monthly=[]
        try:
            monthly_close=c.resample("ME").last().dropna()
        except Exception:
            monthly_close=c.resample("M").last().dropna()
        monthly_returns=monthly_close.pct_change().dropna()
        for m in range(1,13):
            values=monthly_returns[monthly_returns.index.month==m]
            if len(values):
                monthly.append({"month":MONTHS[m-1],"avg_return_pct":num(values.mean()*100),
                    "positive_years":int((values>0).sum()),"years":int(len(values))})
        if monthly:
            best=max(monthly,key=lambda x:x["avg_return_pct"])
            worst=min(monthly,key=lambda x:x["avg_return_pct"])
            company,market=CORE.get(ticker,(ticker,"Canada" if ticker.endswith(".TO") else "US"))
            seasonality.append({"ticker":ticker,"company":company,"market":market,
                "best_month":best["month"],"best_avg_pct":best["avg_return_pct"],
                "weakest_month":worst["month"],"weakest_avg_pct":worst["avg_return_pct"],
                "monthly":monthly,"years_of_data":int((c.index[-1]-c.index[0]).days/365.25)})
    payload={
        "status":"ok" if histories else "partial",
        "updated_at":stamp,
        "snapshot_date":datetime.now(timezone.utc).date().isoformat(),
        "data_source":"Yahoo Finance public screeners and daily price history accessed through yfinance.",
        "data_note":"Data may be delayed, incomplete or revised. Yahoo Finance public screener/history interfaces are unofficial and may change. The candidate universe is not every listed security. Price/volume observations are not exchange-certified consolidated data.",
        "coverage":{"candidate_symbols":len(candidates),"history_symbols":len(histories),
            "screeners_completed":screeners,"errors_count":len(errors)},
        "unusual_volume":unusual,"technical_indicators":technical,
        "sentiment":sentiment,"trade_setups":setups,"seasonality":seasonality,
        "errors":errors[:25]
    }
    OUT.parent.mkdir(parents=True,exist_ok=True)
    OUT.write_text(json.dumps(payload,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print("Wrote",OUT,"with",len(unusual),"unusual-volume rows,",len(technical),"indicator rows,",
          len(setups),"strategy examples and",len(seasonality),"seasonality profiles.")

if __name__=="__main__":
    main()
