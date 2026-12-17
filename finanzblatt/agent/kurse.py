"""Finanzblatt · Kursleiste (DAX, Dow, Nasdaq, S&P 500, Gold, Öl, Euro, Bitcoin ...).
Quellen ohne Schlüssel und ohne Anmeldung, der Reihe nach (robots.txt wird je Quelle geprüft):
Yahoo-Chartdaten, CNBC-Kursdienst, EZB-Referenzkurs; Krypto: CoinGecko, Kraken, Coinbase.
Fällt eine Quelle aus, bleibt der letzte Wert mit seinem Zeitstempel stehen.
Diese Datei ist auch die Grundlage für den späteren Portfolio-Raum (eigene Werte verfolgen).
"""
import json
import os
import time
import urllib.request

from finanzblatt import KENNUNG, darf, iso, jetzt, lade, schreibe

# id, Name, Yahoo-Symbol, CNBC-Symbol
WERTE = [
    ("dax", "DAX", "^GDAXI", ".GDAXI"), ("dow", "Dow", "^DJI", ".DJI"), ("nasdaq", "Nasdaq", "^IXIC", ".IXIC"),
    ("sp500", "S&P 500", "^GSPC", ".SPX"), ("stoxx", "Euro Stoxx 50", "^STOXX50E", ".STOXX50E"), ("nikkei", "Nikkei", "^N225", ".N225"),
    ("gold", "Gold", "GC=F", "@GC.1"), ("brent", "Öl Brent", "BZ=F", "@LCO.1"), ("eurusd", "EUR/USD", "EURUSD=X", "EUR="),
    ("us10y", "US 10J", "^TNX", "US10Y"),
]
KRYPTO = [("btc", "Bitcoin", "bitcoin", "XBTUSD", "BTC-USD"), ("eth", "Ether", "ethereum", "ETHUSD", "ETH-USD")]


def _holen(url, roh=False):
    if not darf(url):
        raise PermissionError("robots.txt")
    req = urllib.request.Request(url, headers={"User-Agent": KENNUNG, "Accept": "application/json, text/xml"})
    with urllib.request.urlopen(req, timeout=15) as r:
        d = r.read(3_000_000)
    return d if roh else json.loads(d)


def _f(x):
    try:
        return float(str(x).replace(",", "").replace("%", "").replace("+", ""))
    except (TypeError, ValueError):
        return None


def _zeit(t=None):
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t or time.time()))


# ---- Anbieter: jeder liefert {id: (Kurs, Δ%, Zeit)} oder wirft. Reihenfolge = Vorrang. ----
def von_yahoo():
    out = {}
    for wid, _, sym, _ in WERTE:
        m = _holen(f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.request.quote(sym)}?range=1d&interval=15m")["chart"]["result"][0]["meta"]
        k, v = m.get("regularMarketPrice"), m.get("chartPreviousClose") or m.get("previousClose")
        out[wid] = (k, (k / v - 1) * 100 if k and v else None, _zeit(m.get("regularMarketTime")))
        time.sleep(0.6)
    return out


def von_cnbc():
    syms = "|".join(w[3] for w in WERTE)
    d = _holen("https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=" + urllib.request.quote(syms)
               + "&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json")
    qs = d["FormattedQuoteResult"]["FormattedQuote"]
    nach = {q.get("symbol"): q for q in qs}
    out = {}
    for wid, _, _, sym in WERTE:
        q = nach.get(sym)
        if q and _f(q.get("last")) is not None:
            k, d, ch = _f(q.get("last")), _f(q.get("change_pct")), _f(q.get("change"))
            vor = _f(q.get("previous_day_closing"))
            if d is None and ch is not None and k and k != ch:
                d = ch / (k - ch) * 100
            elif d is None and vor:
                d = (k / vor - 1) * 100
            out[wid] = (k, d, _zeit())
    return out


def von_ezb():
    """EUR/USD amtlich (EZB-Referenzkurs, werktags ~16 Uhr), Δ gegen den Vortag."""
    import xml.etree.ElementTree as ET
    x = ET.fromstring(_holen("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml", roh=True))
    tage = [c for c in x.iter() if c.get("time")]
    usd = [float(r.get("rate")) for t in tage[:2] for r in t if r.get("currency") == "USD"]
    return {"eurusd": (usd[0], (usd[0] / usd[1] - 1) * 100 if len(usd) > 1 else None, tage[0].get("time") + "T15:00:00Z")}


def krypto_coingecko():
    d = _holen("https://api.coingecko.com/api/v3/simple/price?ids=" + ",".join(k[2] for k in KRYPTO)
               + "&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true")
    return {wid: (d[cid]["usd"], d[cid].get("usd_24h_change"), _zeit(d[cid].get("last_updated_at"))) for wid, _, cid, _, _ in KRYPTO}


def krypto_kraken():
    d = _holen("https://api.kraken.com/0/public/Ticker?pair=" + ",".join(k[3] for k in KRYPTO))["result"]
    out = {}
    for wid, _, _, paar, _ in KRYPTO:
        r = next((v for k, v in d.items() if k.endswith(paar[-3:]) and paar[:3] in k), None)
        if r:
            k, o = float(r["c"][0]), float(r["o"])
            out[wid] = (k, (k / o - 1) * 100 if o else None, _zeit())
    return out


def krypto_coinbase():
    out = {}
    for wid, _, _, _, prod in KRYPTO:
        d = _holen(f"https://api.exchange.coinbase.com/products/{prod}/stats")
        k, o = float(d["last"]), float(d["open"])
        out[wid] = (k, (k / o - 1) * 100 if o else None, _zeit())
    return out


ANBIETER = [("Yahoo", von_yahoo), ("CNBC", von_cnbc), ("EZB", von_ezb),
            ("CoinGecko", krypto_coingecko), ("Kraken", krypto_kraken), ("Coinbase", krypto_coinbase)]


def aktualisieren(ordner, protokoll):
    pfad = os.path.join(ordner, "kurse.json")
    alt = {w["id"]: w for w in lade(pfad, {}).get("werte", [])}
    alle = [(w[0], w[1]) for w in WERTE] + [(k[0], k[1]) for k in KRYPTO]
    neu, fehler = {}, []
    for name, f in ANBIETER:
        offen = [wid for wid, _ in alle if wid not in neu]
        if not offen:
            break
        try:
            for wid, (k, d, z) in f().items():
                if wid in offen and k is not None:
                    neu[wid] = {"kurs": round(k, 4), "d": round(d, 2) if d is not None else None, "zeit": z, "quelle": name}
        except Exception as e:
            fehler.append(f"{name}: {e if isinstance(e, PermissionError) else type(e).__name__}")
    werte = []
    for wid, nm in alle:
        if wid in neu:
            werte.append({"id": wid, "name": nm, **neu[wid]})
        elif wid in alt:
            werte.append(alt[wid])
    schreibe(pfad, {"stand": iso(jetzt()), "werte": werte, "quellen": sorted({w["quelle"] for w in neu.values()})})
    if fehler:
        protokoll.append("kurse: " + ", ".join(fehler))
    return werte
