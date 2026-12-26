"""XENON · Finanzblatt-Agent. Läuft ohne KI-Modell: RSS lesen → Punkte vergeben → gleiche Geschichten bündeln →
Blatt schreiben → bei sehr wichtigen Meldungen Push aufs Handy.

Aufruf:  python finanzblatt.py --daten <ordner> [--ohne-push] [--ohne-kurse]
Der Ordner hält den Zustand zwischen den Läufen (zustand.json) und das Ergebnis (blatt.json, kurse.json, status.json).
Heute: GitHub Actions (alle 10 min bestellt, GitHub startet real etwa alle 30–70 min). Später: gleicher Aufruf per cron auf dem Oracle-Server.
"""
import argparse
import email.utils
import hashlib
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
import urllib.robotparser
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import regeln  # noqa: E402

KENNUNG = "XENON-Finanzblatt/1.0 (+https://xenon-office.github.io/besuch/finanzblatt/; RSS-Leser, privat)"
HIER = os.path.dirname(os.path.abspath(__file__))
TAKT_MIN = 45         # realer Takt bei GitHub (Median 42 min); auf dem Oracle-Server wieder 10
FENSTER_H = 36           # so lange bleibt eine Meldung im Blatt
MAX_BLATT = 40
MAX_PUSH_TAG = 10
BERLIN = timezone(timedelta(hours=1))  # Winterzeit genügt für Ruhezeiten; genaue Zeit steht als UTC im Blatt


def jetzt():
    return datetime.now(timezone.utc)


def iso(d):
    return d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def von_iso(s):
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


def lade(pfad, leer):
    try:
        with open(pfad, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return leer


def schreibe(pfad, daten):
    tmp = pfad + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(daten, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, pfad)


# ---------------- Abruf (ehrlich, robots.txt, bedingte Anfragen) ----------------
_robots = {}


def darf(url):
    u = urlparse(url)
    basis = f"{u.scheme}://{u.netloc}"
    if basis not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(basis + "/robots.txt", headers={"User-Agent": KENNUNG})
            with urllib.request.urlopen(req, timeout=10) as r:
                rp.parse(r.read().decode("utf-8", "replace").splitlines())
        except urllib.error.HTTPError as e:
            # 4xx = keine robots.txt → erlaubt; 5xx = vorsichtshalber gesperrt
            rp.parse([] if 400 <= e.code < 500 else ["User-agent: *", "Disallow: /"])
        except Exception:
            rp.parse([])
        _robots[basis] = rp
    return _robots[basis].can_fetch(KENNUNG, url)


def hole(url, merk):
    """→ (status, bytes|None). merk = {etag, lm} je Quelle, wird aktualisiert."""
    kopf = {"User-Agent": KENNUNG, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5"}
    if merk.get("etag"):
        kopf["If-None-Match"] = merk["etag"]
    if merk.get("lm"):
        kopf["If-Modified-Since"] = merk["lm"]
    req = urllib.request.Request(url, headers=kopf)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            daten = r.read(3_000_000)
            merk["etag"] = r.headers.get("ETag") or ""
            merk["lm"] = r.headers.get("Last-Modified") or ""
            return r.status, daten
    except urllib.error.HTTPError as e:
        return e.code, None


# ---------------- RSS / Atom lesen ----------------
_TAG = re.compile(r"<[^>]+>")


def klartext(s, n=260):
    s = html.unescape(_TAG.sub(" ", s or ""))
    s = re.sub(r"\s+", " ", s).strip()
    return s if len(s) <= n else s[: n - 1].rsplit(" ", 1)[0] + "…"


def _zeit(s):
    if not s:
        return None
    s = s.strip()
    try:
        d = email.utils.parsedate_to_datetime(s)
    except (TypeError, ValueError):
        d = None
    if d is None:
        try:
            d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except ValueError:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.astimezone(timezone.utc)


def lies_feed(roh):
    """→ Liste von dict(titel, link, zeit, text). Versteht RSS 2.0, RSS 1.0 (RDF) und Atom."""
    try:
        wurzel = ET.fromstring(roh)
    except ET.ParseError:
        roh = re.sub(rb"&(?!(?:[a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);)", b"&amp;", roh)
        wurzel = ET.fromstring(roh)
    out = []

    def kind(e, *namen):
        for c in e:
            tag = c.tag.rsplit("}", 1)[-1]
            if tag in namen:
                return c
        return None

    for e in wurzel.iter():
        tag = e.tag.rsplit("}", 1)[-1]
        if tag not in ("item", "entry"):
            continue
        t = kind(e, "title")
        titel = klartext(t.text if t is not None else "", 300)
        if not titel:
            continue
        link = ""
        l = kind(e, "link")
        if l is not None:
            link = (l.get("href") or l.text or "").strip()
        if not link:
            g = kind(e, "guid")
            if g is not None and (g.text or "").startswith("http"):
                link = g.text.strip()
        z = kind(e, "pubDate", "published", "updated", "date")
        d = kind(e, "description", "summary", "content")
        out.append({"titel": titel, "link": link, "zeit": _zeit(z.text if z is not None else ""),
                    "text": klartext(d.text if d is not None else "")})
    return out


# ---------------- Geschichten bündeln ----------------
def gid(titel):
    return hashlib.sha1(titel.lower().encode()).hexdigest()[:10]


def stufe(p):
    return 3 if p >= regeln.PUSH else 2 if p >= regeln.AUFNEHMEN + 1.5 else 1


def einordnen(geschichten, meldung, quelle, nun):
    b = regeln.bewerte(meldung["titel"], meldung["text"], quelle.get("gewicht", 1.0), quelle.get("amtlich", False))
    if b["punkte"] < 2.0:          # Rauschen gar nicht erst merken
        return None
    mk = regeln.merkmale(meldung["titel"])
    ak = regeln.anker(meldung["titel"], b)
    zeit = meldung["zeit"] or nun
    for g in geschichten.values():
        abstand = abs((von_iso(g["zeit"]) - zeit).total_seconds())
        if abstand > 24 * 3600:
            continue
        if g["titel"] == meldung["titel"] or regeln.gleich(set(g["mk"]), mk) or (ak and g.get("anker") == ak and abstand < 12 * 3600):
            namen = {q[0] for q in g["quellen"]}
            if quelle["name"] not in namen:
                g["quellen"].append([quelle["name"], meldung["link"]])
                if quelle["land"] not in g["laender"]:
                    g["laender"].append(quelle["land"])
            if b["punkte"] > g["basis"]:      # bessere Schlagzeile übernimmt
                g.update(titel=meldung["titel"], text=meldung["text"] or g["text"], basis=b["punkte"], thema=b["thema"], anker=ak or g.get("anker"),
                         symbol=b["symbol"], gruende=b["gruende"], prozent=b["prozent"], richtung=b["richtung"])
            return g
    g = {"id": gid(meldung["titel"]), "titel": meldung["titel"], "text": meldung["text"], "zeit": iso(zeit), "erst": iso(nun),
         "quellen": [[quelle["name"], meldung["link"]]], "laender": [quelle["land"]], "basis": b["punkte"],
         "thema": b["thema"], "symbol": b["symbol"], "gruende": b["gruende"], "prozent": b["prozent"],
         "richtung": b["richtung"], "mk": sorted(mk), "anker": ak, "gepusht": False}
    geschichten[g["id"]] = g
    return g


def punkte(g):
    """Grundpunkte + Bonus, wenn mehrere unabhängige Häuser berichten (max +3)."""
    return round(g["basis"] + min(3.0, 1.0 * (len({q[0] for q in g["quellen"]}) - 1)), 2)


# ---------------- Push ----------------
def pushen(daten_ordner, geschichten_neu, zustand, nun, ohne_push, protokoll):
    if ohne_push or not geschichten_neu:
        return 0
    try:
        import abo
    except ImportError as e:
        protokoll.append(f"push: {e}")
        return 0
    tag = nun.astimezone(BERLIN).strftime("%Y-%m-%d")
    zaehler = zustand.setdefault("push_tag", {})
    for k in list(zaehler):
        if k != tag:
            del zaehler[k]
    schon = zaehler.get(tag, 0)
    stunde = nun.astimezone(BERLIN).hour
    nacht = stunde >= 23 or stunde < 6
    kandidaten = [g for g in geschichten_neu if (punkte(g) >= regeln.EXTREM or not nacht)]
    kandidaten.sort(key=punkte, reverse=True)
    frei = max(0, MAX_PUSH_TAG - schon)
    if not kandidaten or not frei:
        return 0
    if len(kandidaten) <= 2 or frei < 2:
        nachrichten = [{"titel": f"{g['symbol']} {g['titel']}", "text": " · ".join(q[0] for q in g["quellen"][:3]),
                        "id": g["id"], "url": g["quellen"][0][1]} for g in kandidaten[:min(2, frei)]]
    else:  # mehrere auf einmal → eine Sammelnachricht
        nachrichten = [{"titel": f"{kandidaten[0]['symbol']} {kandidaten[0]['titel']}",
                        "text": f"+{len(kandidaten) - 1} weitere wichtige Meldungen", "id": kandidaten[0]["id"], "url": ""}]
    gesendet = abo.senden(daten_ordner, nachrichten, protokoll)
    if gesendet:
        for g in kandidaten:
            g["gepusht"] = True
        zaehler[tag] = schon + len(nachrichten)
    return gesendet


# ---------------- Hauptlauf ----------------
AMTLICH = {"Federal Reserve", "EZB"}


def lauf(daten_ordner, ohne_push=False, ohne_kurse=False, quellen_datei=None):
    nun = jetzt()
    os.makedirs(daten_ordner, exist_ok=True)
    zpfad = os.path.join(daten_ordner, "zustand.json")
    zustand = lade(zpfad, {})
    merk = zustand.setdefault("merk", {})
    geschichten = zustand.setdefault("geschichten", {})
    if zustand.get("regeln") != regeln.STAND:          # neue Regeln → gemerkte Geschichten neu bewerten
        for g in geschichten.values():
            b = regeln.bewerte(g["titel"], g.get("text", ""), 1.0, g["quellen"][0][0] in AMTLICH)
            g.update(basis=b["punkte"], thema=b["thema"], symbol=b["symbol"], gruende=b["gruende"], anker=regeln.anker(g["titel"], b))
        reihe = sorted(geschichten.values(), key=lambda g: -g["basis"])
        for i, a in enumerate(reihe):                 # gleiche Ereignisse zusammenlegen (die stärkste Schlagzeile bleibt)
            if a["id"] not in geschichten or not a.get("anker"):
                continue
            for b2 in reihe[i + 1:]:
                if b2["id"] in geschichten and b2.get("anker") == a["anker"] \
                        and abs((von_iso(a["zeit"]) - von_iso(b2["zeit"])).total_seconds()) < 12 * 3600:
                    for q in b2["quellen"]:
                        if q[0] not in {x[0] for x in a["quellen"]}:
                            a["quellen"].append(q)
                    a["laender"] = sorted(set(a["laender"]) | set(b2["laender"]))
                    a["gepusht"] = a.get("gepusht") or b2.get("gepusht")
                    del geschichten[b2["id"]]
        zustand["regeln"] = regeln.STAND
    quellen = lade(quellen_datei or os.path.join(HIER, "quellen.json"), {"quellen": []})["quellen"]
    status = {"stand": iso(nun), "quellen": []}
    protokoll = []
    neu = []
    vorher = set(geschichten)
    letzter_host, letzte_zeit = None, 0.0

    for q in quellen:
        s = {"id": q["id"], "name": q["name"], "land": q["land"], "ok": False}
        try:
            if not darf(q["url"]):
                s["fehler"] = "robots.txt"
                status["quellen"].append(s)
                continue
            host = urlparse(q["url"]).netloc
            if host == letzter_host and time.time() - letzte_zeit < 1.5:      # ruhiges Tempo je Host
                time.sleep(1.5)
            code, roh = hole(q["url"], merk.setdefault(q["id"], {}))
            letzter_host, letzte_zeit = host, time.time()
            s["http"] = code
            if code == 304:
                s["ok"] = True
                s["neu"] = 0
            elif roh:
                eintraege = lies_feed(roh)
                s["ok"] = True
                s["eintraege"] = len(eintraege)
                n = 0
                for m in eintraege:
                    if m["zeit"] and m["zeit"] < nun - timedelta(hours=FENSTER_H):
                        continue
                    if m["zeit"] and m["zeit"] > nun + timedelta(hours=1):
                        m["zeit"] = nun
                    if einordnen(geschichten, m, q, nun):
                        n += 1
                s["treffer"] = n
            else:
                s["fehler"] = f"HTTP {code}"
        except Exception as e:  # eine kaputte Quelle hält den Lauf nicht auf
            s["fehler"] = type(e).__name__ + ": " + str(e)[:120]
        status["quellen"].append(s)

    # alte Geschichten raus
    grenze = nun - timedelta(hours=FENSTER_H + 12)
    for k in [k for k, g in geschichten.items() if von_iso(g["zeit"]) < grenze]:
        del geschichten[k]

    # Push-Kandidaten: neu in diesem Lauf, frisch (≤ 3 h), noch nicht gepusht, sehr wichtig
    for g in geschichten.values():
        frisch = von_iso(g["zeit"]) > nun - timedelta(hours=3)
        if not g["gepusht"] and frisch and punkte(g) >= regeln.PUSH and (g["id"] not in vorher or g.get("push_offen")):
            neu.append(g)
    erster_lauf = not vorher
    gesendet = 0 if erster_lauf else pushen(daten_ordner, neu, zustand, nun, ohne_push, protokoll)
    if erster_lauf:          # beim allerersten Lauf nichts pushen, sonst kommt alles auf einmal
        for g in neu:
            g["gepusht"] = True

    # Blatt
    def wert(g):
        alter_h = (nun - von_iso(g["zeit"])).total_seconds() / 3600
        return punkte(g) - 0.12 * alter_h

    im_blatt = [g for g in geschichten.values() if punkte(g) >= regeln.AUFNEHMEN
                and von_iso(g["zeit"]) > nun - timedelta(hours=FENSTER_H)]
    im_blatt.sort(key=wert, reverse=True)
    blatt = {
        "stand": iso(nun),
        "naechstes": iso(nun + timedelta(minutes=TAKT_MIN)),
        "datum": nun.astimezone(BERLIN).strftime("%Y-%m-%d"),
        "meldungen": [{
            "id": g["id"], "zeit": g["zeit"], "titel": g["titel"], "text": g["text"], "quellen": g["quellen"][:5],
            "laender": g["laender"], "thema": g["thema"], "symbol": g["symbol"], "punkte": punkte(g),
            "stufe": stufe(punkte(g)), "richtung": g.get("richtung", 0), "prozent": g.get("prozent"),
            "gruende": g["gruende"], "push": g["gepusht"] and punkte(g) >= regeln.PUSH,
        } for g in im_blatt[:MAX_BLATT]],
    }
    schreibe(os.path.join(daten_ordner, "blatt.json"), blatt)

    if not ohne_kurse:
        try:
            import kurse
            kurse.aktualisieren(daten_ordner, protokoll)
        except Exception as e:
            protokoll.append(f"kurse: {type(e).__name__}: {e}")

    status.update(meldungen=len(blatt["meldungen"]), geschichten=len(geschichten), push=gesendet,
                  protokoll=protokoll[-20:], takt_min=TAKT_MIN)
    try:
        import abo
        js = [q for q in (os.path.join(HIER, "..", "schluessel.js"), os.path.join(HIER, "..", "app", "schluessel.js")) if os.path.exists(q)]
        status["push_schluessel"] = abo.bereit(js[0]) if js else "?"
    except Exception as e:
        status["push_schluessel"] = type(e).__name__
    schreibe(os.path.join(daten_ordner, "status.json"), status)
    schreibe(zpfad, zustand)
    ok = sum(1 for s in status["quellen"] if s["ok"])
    print(f"Finanzblatt {iso(nun)}: {ok}/{len(quellen)} Quellen ok, {len(blatt['meldungen'])} im Blatt, {gesendet} Push")
    for s in status["quellen"]:
        if not s["ok"]:
            print("  ✗", s["id"], s.get("fehler"))
    for p in protokoll:
        print("  ·", p)
    return blatt


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--daten", required=True)
    a.add_argument("--ohne-push", action="store_true")
    a.add_argument("--ohne-kurse", action="store_true")
    a.add_argument("--quellen")
    x = a.parse_args()
    lauf(x.daten, x.ohne_push, x.ohne_kurse, x.quellen)
