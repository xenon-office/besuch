"""Finanzblatt · Kursleiste (DAX, Dow, Nasdaq, S&P 500, Gold, Öl, Euro, Bitcoin ...).
Quellen ohne Schlüssel und ohne Anmeldung: Yahoo-Finance-Chartdaten (öffentlich, robots.txt wird geprüft) und CoinGecko.
Fällt eine Quelle aus, bleibt der letzte Wert mit seinem Zeitstempel stehen.
Diese Datei ist auch die Grundlage für den späteren Portfolio-Raum (eigene Werte verfolgen).
"""
import json
import os
import time
import urllib.request

from finanzblatt import KENNUNG, darf, iso, jetzt, lade, schreibe

WERTE = [
    ("dax", "DAX", "^GDAXI"), ("dow", "Dow", "^DJI"), ("nasdaq", "Nasdaq", "^IXIC"), ("sp500", "S&P 500", "^GSPC"),
    ("stoxx", "Euro Stoxx 50", "^STOXX50E"), ("nikkei", "Nikkei", "^N225"), ("gold", "Gold", "GC=F"),
    ("brent", "Öl Brent", "BZ=F"), ("eurusd", "EUR/USD", "EURUSD=X"), ("us10y", "US 10J", "^TNX"),
]
KRYPTO = [("btc", "Bitcoin", "bitcoin"), ("eth", "Ether", "ethereum")]


def _json(url):
    req = urllib.request.Request(url, headers={"User-Agent": KENNUNG, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read(2_000_000))


def yahoo(symbol):
    """→ (Kurs, Schluss Vortag, Zeit). range=1d: chartPreviousClose = Schlusskurs des letzten Handelstags davor."""
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.request.quote(symbol)}?range=1d&interval=15m"
    if not darf(url):
        raise PermissionError("robots.txt")
    m = _json(url)["chart"]["result"][0]["meta"]
    return m.get("regularMarketPrice"), m.get("chartPreviousClose") or m.get("previousClose"), m.get("regularMarketTime")


def aktualisieren(ordner, protokoll):
    pfad = os.path.join(ordner, "kurse.json")
    alt = {w["id"]: w for w in lade(pfad, {}).get("werte", [])}
    werte, fehler = [], []
    for wid, name, sym in WERTE:
        try:
            kurs, vor, t = yahoo(sym)
            d = (kurs / vor - 1) * 100 if kurs and vor else None
            werte.append({"id": wid, "name": name, "kurs": round(kurs, 4), "d": round(d, 2) if d is not None else None,
                          "zeit": iso(jetzt()) if not t else time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t)), "quelle": "Yahoo"})
        except Exception as e:
            fehler.append(f"{wid}: {type(e).__name__}")
            if wid in alt:
                werte.append(alt[wid])
        time.sleep(0.6)
    try:
        url = ("https://api.coingecko.com/api/v3/simple/price?ids=" + ",".join(k[2] for k in KRYPTO)
               + "&vs_currencies=usd,eur&include_24hr_change=true&include_last_updated_at=true")
        if not darf(url):
            raise PermissionError("robots.txt")
        cg = _json(url)
        for wid, name, cid in KRYPTO:
            c = cg[cid]
            werte.append({"id": wid, "name": name, "kurs": c["usd"], "eur": c.get("eur"), "d": round(c.get("usd_24h_change") or 0, 2),
                          "zeit": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(c.get("last_updated_at") or time.time())),
                          "quelle": "CoinGecko"})
    except Exception as e:
        fehler.append(f"krypto: {type(e).__name__}")
        werte += [alt[k[0]] for k in KRYPTO if k[0] in alt]
    schreibe(pfad, {"stand": iso(jetzt()), "werte": werte})
    if fehler:
        protokoll.append("kurse: " + ", ".join(fehler))
