"""Finanzblatt · Push-Abos (Web Push, VAPID). Kein Fremddienst: die Push-Zustellung macht der Browser-Hersteller
(Apple/Google/Mozilla) für installierte Web-Apps ohnehin.

Geheimnis FB_GEHEIM (GitHub-Secret, später Datei auf dem Oracle-Server), JSON:
  {"vapid": "<32 Byte privat, base64url>", "rsa": "<RSA-Privatschlüssel PEM>"}
- vapid: signiert die Pushes (öffentlicher Teil steht in der App)
- rsa:   entschlüsselt die Anmeldung, die das Handy verschlüsselt als GitHub-Issue schickt
Abos liegen verschlüsselt in <daten>/abos.enc (AES-GCM, Schlüssel aus dem Geheimnis abgeleitet).

  python abo.py --schluessel                         neue Schlüssel erzeugen (einmalig)
  python abo.py --eintragen <daten> (Body/Autor aus ISSUE_BODY / ISSUE_AUTOR)
  python abo.py --test <daten>                       Test-Push an alle Abos
"""
import base64
import hashlib
import json
import os
import sys

ERLAUBT = {"xenon-office", "keyzzsoftware", "tobias-stock"}   # nur diese GitHub-Konten dürfen ein Handy anmelden
MAX_ABOS = 8
KONTAKT = "https://xenon-office.github.io/besuch/finanzblatt/"


def _b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def _unb64(s):
    s = s.strip().replace("-", "+").replace("_", "/")
    return base64.b64decode(s + "=" * (-len(s) % 4))


def geheimnis():
    roh = os.environ.get("FB_GEHEIM", "")
    if not roh:
        raise RuntimeError("FB_GEHEIM fehlt")
    return json.loads(roh)


def bereit(app_js):
    """Passt das Geheimnis zu den öffentlichen Schlüsseln der App? → "ok" | "fehlt" | "ungültig" | "passt nicht" (für status.json)."""
    from cryptography.hazmat.primitives import serialization as S
    from cryptography.hazmat.primitives.asymmetric import ec
    if not os.environ.get("FB_GEHEIM"):
        return "fehlt"
    try:
        g = geheimnis()
        v = ec.derive_private_key(int.from_bytes(_unb64(g["vapid"]), "big"), ec.SECP256R1()).public_key()
        r = S.load_pem_private_key(g["rsa"].encode(), None).public_key()
        vpub = _b64u(v.public_bytes(S.Encoding.X962, S.PublicFormat.UncompressedPoint))
        rpub = base64.b64encode(r.public_bytes(S.Encoding.DER, S.PublicFormat.SubjectPublicKeyInfo)).decode()
    except Exception:
        return "ungültig"
    with open(app_js, encoding="utf-8") as f:
        js = f.read()
    return "ok" if f'"{vpub}"' in js and f'"{rpub}"' in js else "passt nicht"


def _aes_schluessel(g):
    return hashlib.sha256(b"xenon-finanzblatt-abos|" + _unb64(g["vapid"])).digest()


def abos_laden(ordner, g):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    p = os.path.join(ordner, "abos.enc")
    if not os.path.exists(p):
        return []
    with open(p, "rb") as f:
        roh = base64.b64decode(f.read())
    return json.loads(AESGCM(_aes_schluessel(g)).decrypt(roh[:12], roh[12:], None))


def abos_speichern(ordner, g, abos):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    n = os.urandom(12)
    ct = AESGCM(_aes_schluessel(g)).encrypt(n, json.dumps(abos).encode(), None)
    with open(os.path.join(ordner, "abos.enc"), "wb") as f:
        f.write(base64.b64encode(n + ct))


def _vapid(g):
    from py_vapid import Vapid01
    from cryptography.hazmat.primitives.asymmetric import ec
    priv = ec.derive_private_key(int.from_bytes(_unb64(g["vapid"]), "big"), ec.SECP256R1())
    return Vapid01(private_key=priv)


def entschluesseln(text, g):
    """Format aus der App: XFB1.<RSA-OAEP(AES-Schlüssel)>.<IV>.<AES-GCM(JSON)> – alles base64url."""
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    import re
    m = re.search(r"XFB1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)", text or "")
    if not m:
        raise ValueError("kein Anmeldecode im Text")
    rsa = serialization.load_pem_private_key(g["rsa"].encode(), password=None)
    k = rsa.decrypt(_unb64(m.group(1)), padding.OAEP(mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None))
    daten = AESGCM(k).decrypt(_unb64(m.group(2)), _unb64(m.group(3)), None)
    abo = json.loads(daten)
    ep = abo.get("endpoint", "")
    if not ep.startswith("https://") or not abo.get("keys", {}).get("p256dh") or not abo["keys"].get("auth"):
        raise ValueError("Anmeldung unvollständig")
    return {"endpoint": ep, "keys": {"p256dh": abo["keys"]["p256dh"], "auth": abo["keys"]["auth"]},
            "geraet": str(abo.get("geraet", ""))[:40]}


def eintragen(ordner, text, autor):
    if (autor or "").lower() not in ERLAUBT:
        print(f"Abo abgelehnt: {autor} nicht erlaubt")
        return False
    g = geheimnis()
    neu = entschluesseln(text, g)
    abos = [a for a in abos_laden(ordner, g) if a["endpoint"] != neu["endpoint"]]
    abos = (abos + [neu])[-MAX_ABOS:]
    abos_speichern(ordner, g, abos)
    print(f"Abo eingetragen ({len(abos)} Geräte)")
    senden(ordner, [{"titel": "✓ Finanzblatt verbunden", "text": "Ab jetzt kommen wichtige Meldungen hierher.", "id": "test", "url": ""}], [])
    return True


def senden(ordner, nachrichten, protokoll):
    """Schickt jede Nachricht an jedes Abo. Tote Abos (404/410) fliegen raus. → Anzahl erfolgreicher Zustellungen."""
    try:
        g = geheimnis()
    except RuntimeError as e:
        protokoll.append(f"push: {e}")
        return 0
    from pywebpush import webpush, WebPushException
    abos = abos_laden(ordner, g)
    if not abos:
        protokoll.append("push: noch kein Handy angemeldet")
        return 0
    vv = _vapid(g)
    ok, tot = 0, set()
    for n in nachrichten:
        for a in abos:
            if a["endpoint"] in tot:
                continue
            try:
                webpush(subscription_info={"endpoint": a["endpoint"], "keys": a["keys"]}, data=json.dumps(n, ensure_ascii=False),
                        vapid_private_key=vv, vapid_claims={"sub": KONTAKT}, ttl=6 * 3600, timeout=15,
                        headers={"Urgency": "high"})
                ok += 1
            except WebPushException as e:
                code = getattr(e.response, "status_code", 0)
                if code in (404, 410):
                    tot.add(a["endpoint"])
                protokoll.append(f"push {code}: {str(e)[:80]}")
    if tot:
        abos_speichern(ordner, g, [a for a in abos if a["endpoint"] not in tot])
    protokoll.append(f"push: {ok} zugestellt")
    return ok


def schluessel_erzeugen():
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec, rsa
    v = ec.generate_private_key(ec.SECP256R1())
    vraw = v.private_numbers().private_value.to_bytes(32, "big")
    vpub = v.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    r = rsa.generate_private_key(public_exponent=65537, key_size=3072)
    rpem = r.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()
    rpub = r.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    return ({"vapid": _b64u(vraw), "rsa": rpem}, {"vapid": _b64u(vpub), "rsa": base64.b64encode(rpub).decode()})


if __name__ == "__main__":
    if sys.argv[1:2] == ["--schluessel"]:
        geheim, oeffentlich = schluessel_erzeugen()
        print("FB_GEHEIM (als Secret speichern, NIE ins Repo):")
        print(json.dumps(geheim))
        print("\nÖffentlich (für app/schluessel.js):")
        print(json.dumps(oeffentlich))
    elif sys.argv[1:2] == ["--eintragen"]:
        sys.exit(0 if eintragen(sys.argv[2], os.environ.get("ISSUE_BODY", ""), os.environ.get("ISSUE_AUTOR", "")) else 1)
    elif sys.argv[1:2] == ["--test"]:
        p = []
        senden(sys.argv[2], [{"titel": "📈 Test", "text": "Finanzblatt-Push", "id": "test", "url": ""}], p)
        print(p)
    else:
        print(__doc__)
