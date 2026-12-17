"""Finanzblatt · Regeln: bewertet eine Schlagzeile rein algorithmisch (kein KI-Modell).

Punkte entstehen aus
  - Themen (Indizes, Quartalszahlen, Zinsen, Konjunktur, Politik mit Marktwirkung, Rohstoffe, Krypto, Übernahmen, Krisen)
  - Größe der Bewegung (Prozent, Indexpunkte, "verdoppelt", Milliarden)
  - starken Verben (stürzt ab, springt, Rekord ...)
  - großen Namen (Nvidia, Apple, DAX-Konzerne ...)
  - Abzügen für Ratgeber, Sport, Promis, Meinung, Video
Mehrere Quellen zur selben Geschichte geben später einen Bonus (finanzblatt.py).
"""
import re

AUFNEHMEN = 4.0      # ab hier steht die Meldung im Blatt
PUSH = 7.0           # ab hier geht eine Push-Nachricht raus
EXTREM = 9.0         # darf auch nachts pushen

# Thema → (Symbol, Grundpunkte, Wörter). Wörter klein, Wortanfang zählt ("zins" trifft "zinsen", "zinssenkung").
THEMEN = {
    "index": ("📈", 3.0, [
        "dow", "dow jones", "nasdaq", "s&p 500", "s&p", "sp500", "dax", "mdax", "tecdax", "euro stoxx", "stoxx 600",
        "nikkei", "hang seng", "ftse", "russell 2000", "wall street", "stock market", "stocks", "börse*", "aktienmarkt",
        "leitindex", "märkte", "markets", "futures", "vix", "sell-off", "selloff", "ausverkauf"]),
    "zahlen": ("💰", 3.0, [
        "earnings", "quarterly", "quarter", "revenue", "guidance", "outlook", "forecast", "eps", "profit warning",
        "quartalszahl*", "quartal", "umsatz*", "gewinn", "gewinnwarnung*", "prognose", "bilanz", "ausblick", "jahreszahlen"]),
    "zinsen": ("🏦", 3.5, [
        "fed", "federal reserve", "fomc", "powell", "rate cut", "rate hike", "interest rate", "rates", "treasury yields",
        "yields", "bond", "ezb", "ecb", "lagarde", "leitzins*", "zins*", "notenbank*", "zentralbank", "anleihe", "rendite",
        "bank of japan", "boj", "bank of england"]),
    "konjunktur": ("🌡", 3.0, [
        "inflation*", "cpi", "ppi", "pce", "jobs report", "payrolls", "nonfarm", "unemployment", "jobless", "gdp",
        "recession", "consumer confidence", "retail sales", "pmi", "ifo", "zew", "inflationsrate", "verbraucherpreise",
        "arbeitslos*", "arbeitsmarkt*", "bip", "wirtschaftsleistung", "rezession", "konjunktur*", "einkaufsmanager*",
        "geschäftsklima*", "exporte", "industrieproduktion"]),
    "politik": ("🏛", 2.0, [
        "tariff", "zoll", "zölle", "strafzöll*", "strafzoll*", "trade war", "handelskrieg", "handelsstreit", "sanction*",
        "sanktion*", "shutdown", "debt ceiling", "schuldenbremse", "schuldengrenze", "haushalt", "budget", "veto",
        "override", "overrides", "congress", "senate", "kongress", "white house", "weißes haus", "executive order",
        "election", "wahl", "impeach*", "supreme court", "verfassungsgericht", "embargo", "export ban", "exportverbot",
        "opec", "g7", "g20", "stimulus", "konjunkturpaket", "subsid*", "subvent*"]),
    "rohstoffe": ("🛢", 2.5, [
        "oil", "crude", "brent", "wti", "öl", "ölpreis*", "gas", "gaspreis*", "lng", "gold", "goldpreis*", "silver", "silber",
        "copper", "kupfer", "opec", "commodit*", "rohstoff*", "lithium", "uranium", "uran"]),
    "krypto": ("₿", 2.5, ["bitcoin", "btc", "ether", "ethereum", "crypto", "krypto", "stablecoin", "coinbase", "binance", "etf"]),
    "deal": ("🤝", 2.5, [
        "merger", "acqui*", "buyout", "takeover", "deal", "ipo", "spin-off", "spinoff",
        "übernahm*", "übernimmt", "fusion", "börsengang*", "aufspaltung", "abspaltung", "kauft", "buys", "stake", "beteiligung"]),
    "krise": ("💥", 3.0, [
        "bankrupt*", "chapter 11", "insolven*", "pleite", "default", "zahlungsausfall", "bank run",
        "layoffs", "lays off", "job cuts", "stellenabbau", "entlass*", "kurzarbeit", "recall", "rückruf",
        "fraud", "betrug", "probe", "ermittlung", "antitrust", "kartell", "lawsuit", "klage", "sec charges", "hack",
        "cyberangriff*", "krieg*", "airstrike*", "missile*", "rakete*", "invasion", "ceasefire", "waffenruhe", "blackout", "streik", "strike"]),
}

# Bewegungs-Verben (EN/DE)
STARK = [
    "plunge", "plunges", "plummet", "soar", "soars", "surge", "surges", "skyrocket", "tumble", "tumbles", "crash", "crashes",
    "rally", "rallies", "rebound", "pops", "jumps", "jump", "sinks", "sink", "slides", "slumps", "slump", "spikes", "spike",
    "tanks", "rockets", "record", "all-time high", "record high", "worst day", "best day", "biggest", "historic",
    "beats", "beat", "misses", "miss", "tops", "falls short", "cuts", "raises", "slashes", "halts", "bans",
    "stürzt", "absturz*", "bricht ein", "einbruch*", "kurssturz*", "kurssprung*", "springt", "schießt", "rekord*",
    "allzeithoch*", "erholt", "erholung", "bebt", "beben", "brechen ein", "senkt", "erhöht", "hebt", "kappt", "verfehlt",
    "übertrifft", "schlägt erwartungen", "überrascht", "stoppt", "verbietet", "historisch*",
]

# große Namen (Börsenwert, Indexgewicht, Marktwirkung)
NAMEN = [
    "nvidia", "apple", "microsoft", "alphabet", "google", "amazon", "meta", "tesla", "broadcom", "berkshire", "jpmorgan",
    "goldman", "morgan stanley", "visa", "mastercard", "exxon", "chevron", "walmart", "costco", "eli lilly", "novo nordisk",
    "unitedhealth", "netflix", "oracle", "amd", "intel", "micron", "qualcomm", "tsmc", "asml", "palantir", "openai",
    "anthropic", "boeing", "nike", "disney", "starbucks", "mcdonald*", "coca-cola", "pepsi", "pfizer", "moderna",
    "salesforce", "adobe", "ibm", "uber", "airbnb", "coinbase", "blackrock", "citigroup", "bank of america", "wells fargo",
    "sap", "siemens", "allianz", "deutsche bank", "commerzbank", "mercedes", "bmw", "volkswagen", "vw", "porsche",
    "rheinmetall", "airbus", "basf", "bayer", "deutsche telekom", "telekom", "infineon", "adidas", "puma", "lufthansa",
    "munich re", "münchener rück", "eon", "e.on", "rwe", "henkel", "zalando", "hensoldt", "thyssenkrupp", "continental",
    "shell", "bp", "totalenergies", "lvmh", "nestle", "nestlé", "roche", "novartis", "samsung", "toyota", "alibaba",
    "tencent", "byd", "saudi aramco", "aramco", "trump", "powell", "lagarde", "musk", "huang", "buffett", "merz", "xi",
]

# Abzüge: Ratgeber, Unterhaltung, Meinung, Lokales
WEG = [
    ("ratgeber", 4.0, ["how to", "tips", "best credit card", "credit cards", "savings account", "what to know before",
                        "retire*", "personal finance", "make it", "here's how", "so sparen", "so geht",
                        "tipps", "ratgeber", "verbraucher-tipp", "steuer-tipp", "checkliste", "quiz", "rezept"]),
    ("sport", 6.0, ["fußball", "bundesliga", "nfl", "nba", "mlb", "nhl", "super bowl", "olympia", "olympic", "tennis",
                    "formel 1", "formula 1", "champions league", "trainer", "torwart", "weltmeister*", "bayern münchen", "bvb", "dortmund", "schalke", "gewinnt gegen"]),
    ("promi", 5.0, ["royal", "prinz", "prince", "königin", "celebrity", "promi", "hochzeit", "wedding", "oscar", "grammy",
                    "dschungelcamp", "taylor swift", "kardashian"]),
    ("meinung", 3.0, ["opinion", "kommentar", "meinung", "podcast", "video:", "watch:", "livestream", "liveblog", "interview",
                      "commentary", "analysis:", "newsletter", "the week ahead"]),
    ("vermischtes", 4.0, ["wetter", "unwetter", "sturm", "glätte", "schnee", "verkehr", "unfall", "polizei", "festnahme",
                          "mord*", "feuerwehr", "lotto", "horoskop", "tier", "zoo"]),
]

FLAGGE = {"DE": "🇩🇪", "US": "🇺🇸", "EU": "🇪🇺"}

_WORT = re.compile(r"[a-zäöüß0-9&.\-']+", re.I)


def _norm(t):
    return " " + re.sub(r"\s+", " ", t.lower().replace("’", "'")).strip() + " "


_ENDUNG = r"(?:s|es|e|en|er|'s)?"


def _hat(txt, wort):
    """Ganzes Wort (mit kleinen Endungen: Zins/Zinsen, Tariff/Tariffs). Ein * am Ende = Wortanfang ("subvent*")."""
    w = wort.lower()
    if w.endswith("*"):
        muster = r"(?<![a-zäöüß0-9])" + re.escape(w[:-1])
    else:
        muster = r"(?<![a-zäöüß0-9])" + re.escape(w) + _ENDUNG + r"(?![a-zäöüß0-9])"
    return re.search(muster, txt) is not None


def _treffer(txt, woerter):
    return [w for w in woerter if _hat(txt, w)]


_PROZ = re.compile(r"(\d{1,3}(?:[.,]\d{1,2})?)\s?(?:%|prozent|percent|per cent)", re.I)
_PUNKTE = re.compile(r"(\d{1,2}[.,]?\d{3}|\d{3,4})\s?(?:points|punkte|pts)", re.I)
_MILLIARDEN = re.compile(r"(\d+(?:[.,]\d+)?)\s?(?:billion|trillion|milliarden|mrd|billionen|bn\b)", re.I)
_FAKTOR = re.compile(r"\b(doubles|triples|quadruples|verdoppelt|verdreifacht|vervierfacht|halbiert|halves|more than double)", re.I)


def _zahl(s):
    s = re.sub(r"[.,]", "", s) if re.fullmatch(r"\d{1,3}[.,]\d{3}", s) else s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return 0.0


def bewerte(titel, text="", quelle_gewicht=1.0, amtlich=False):
    """→ dict(punkte, thema, symbol, gruende[], aktie_d) — gruende sind Stichworte, keine Sätze."""
    t = _norm(titel)
    tt = _norm(titel + " " + (text or "")[:300])
    gruende = []

    # Themen: stärkstes Thema voll, weitere halb (aus der Schlagzeile), Teaser zählt nur ein Drittel
    themen = []
    for name, (sym, grund, woerter) in THEMEN.items():
        im_titel = _treffer(t, woerter)
        im_text = _treffer(tt, woerter) if not im_titel else []
        if im_titel:
            themen.append((grund, name, sym, im_titel[0].rstrip("*")))
        elif im_text:
            themen.append((grund / 3, name, sym, im_text[0].rstrip("*")))
    themen.sort(reverse=True)
    punkte = 0.0
    thema, symbol = "sonstiges", "•"
    if themen:
        punkte += themen[0][0]
        thema, symbol = themen[0][1], themen[0][2]
        gruende.append(themen[0][3])
        for g, _, _, w in themen[1:3]:
            punkte += g / 2
            gruende.append(w)

    ist_index = any(n == "index" for _, n, _, _ in themen)

    # Größe der Bewegung
    prozente = [_zahl(m.group(1)) for m in _PROZ.finditer(titel)]
    aktie_d = None
    if prozente:
        p = max(prozente)
        if ist_index:
            punkte += 3.5 if p >= 4 else 2.5 if p >= 2.5 else 1.0 if p >= 1.5 else 0.3
        elif thema in ("rohstoffe", "krypto"):
            punkte += 3.0 if p >= 10 else 2.5 if p >= 5 else 1.5 if p >= 3 else 0.3
        else:
            punkte += 3.0 if p >= 20 else 2.0 if p >= 10 else 1.0 if p >= 5 else 0.3
        gruende.append(f"{p:g} %")
        aktie_d = p
    for m in _PUNKTE.finditer(titel):
        n = _zahl(m.group(1))
        if n >= 400:
            punkte += 3.0 if n >= 1000 else 2.0
            gruende.append(f"{int(n)} Pkt")
            break
    if _FAKTOR.search(titel):
        punkte += 2.0
        gruende.append(_FAKTOR.search(titel).group(1).lower())
    mrd = [_zahl(m.group(1)) for m in _MILLIARDEN.finditer(titel)]
    if mrd and max(mrd) >= 5:
        punkte += 1.0

    # starke Verben (höchstens zweimal)
    st = _treffer(t, STARK)[:2]
    punkte += 1.5 * len(st)
    gruende += [x.rstrip("*") for x in st[:1]]

    # große Namen
    na = _treffer(t, NAMEN)
    if na:
        punkte += 1.0 + (0.5 if len(na) > 1 else 0)
        gruende.append(na[0])

    # Zinsentscheid / Konjunkturdaten mit Zahl / harte Politik / große Deals
    if thema == "zinsen" and _treffer(t, ["cut", "cuts", "hike", "hikes", "raises", "lowers", "holds", "senkt", "erhöht",
                                         "hebt", "belässt", "zinswende", "zinssenkung*", "zinserhöhung*", "rate decision"]):
        punkte += 2.0
        gruende.append("Entscheid")
    if thema in ("zinsen", "konjunktur") and prozente:
        punkte += 1.5
    if re.search(r"overrid\w*\b.{0,30}\bveto|veto.{0,25}overrid", t) or _treffer(t, ["overrides veto", "override veto", "veto override", "government shutdown", "shutdown", "default",
                    "debt ceiling", "martial law", "kriegsrecht", "notstand", "state of emergency"]):
        punkte += 1.5
    if mrd and max(mrd) >= 10 and thema == "deal":
        punkte += 1.0

    if thema == "sonstiges" and na:
        thema, symbol = "aktie", "📊"

    # Richtung (für ▲/▼ an der Meldung)
    hoch = _treffer(t, ["gains", "gain", "rises", "rise", "jumps", "pops", "soars", "surges", "rallies", "rally", "rebound",
                        "climbs", "beats", "tops", "record high", "steigt", "springt", "legt zu", "zieht an", "erholt",
                        "rekordhoch", "allzeithoch", "hebt"])
    runter = _treffer(t, ["falls", "fall", "drops", "drop", "slides", "sinks", "plunges", "tumbles", "slumps", "tanks",
                          "crash", "misses", "cuts guidance", "fällt", "sinkt", "stürzt", "bricht ein", "verliert", "rutscht",
                          "kurssturz", "einbruch", "gewinnwarnung", "senkt prognose"])
    richtung = 1 if hoch and not runter else -1 if runter and not hoch else 0

    # Abzüge
    for art, minus, woerter in WEG:
        if _treffer(t, woerter):
            punkte -= minus
            gruende.append("−" + art)

    # Fragen/Listen sind selten Eil-Meldungen
    if titel.strip().endswith("?"):
        punkte -= 1.0
    if re.match(r"^\s*\d+\s+(stocks|aktien|things|ways|dinge|gründe)", titel, re.I):
        punkte -= 3.0

    # Politik ohne Marktbezug bleibt klein (z.B. "Präsident von X ist jetzt Y")
    if thema == "politik" and len(themen) == 1 and not prozente and not na:
        punkte -= 0.5

    # amtliche Quelle (Fed/EZB): nur Zinsentscheide/Geldpolitik zählen
    if amtlich:
        if thema == "zinsen" or _treffer(t, ["monetary policy", "geldpolitik", "statement", "decision", "beschl"]):
            punkte += 2.0
        else:
            punkte -= 3.0

    punkte = max(0.0, punkte * (0.75 + 0.25 * quelle_gewicht))
    return {"punkte": round(punkte, 2), "thema": thema, "symbol": symbol, "gruende": gruende[:5], "prozent": aktie_d, "richtung": richtung}


# ---------- Gleiche Geschichte erkennen ----------
_STOP = set("""a an the of to in on for and or as at by with from is are was be after before over amid into its it this that
new says said will may could more than his her their up down out off
der die das den dem des ein eine einer und oder mit von für auf im in am an zu zum zur nach vor über bei aus wie wird werden
ist sind hat haben nicht auch noch neue neuer neues mehr als um sich""".split())


def merkmale(titel):
    """Kennwörter einer Schlagzeile (ohne Füllwörter, grob gestutzt) + Zahlen."""
    w = [x.strip(".-'") for x in _WORT.findall(titel.lower())]
    out = set()
    for x in w:
        if not x or x in _STOP or len(x) < 3 and not x.isdigit():
            continue
        out.add(x[:6])
    return out


def gleich(a, b):
    """Zwei Merkmalsmengen beschreiben dieselbe Geschichte?"""
    if not a or not b:
        return False
    gemeinsam = len(a & b)
    return gemeinsam >= 3 and gemeinsam / min(len(a), len(b)) >= 0.5
