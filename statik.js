/* XENON · Besucherbüro (statisch). Ersetzt die Live-Abrufe der Büro-Oberfläche durch daten.json und
   schickt Besucher-Aufträge an das Postfach (window.XENON_POSTFACH, aus config.js). Es gibt hier keinen Server und keinen Admin. */
(() => {
  const echt = window.fetch.bind(window);
  const daten = echt("./daten.json", { cache: "no-store" }).then((r) => r.json());
  const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json" } });
  const POSTFACH = (window.XENON_POSTFACH || "").replace(/\/$/, "");
  const KEY = "xenon_besucher_auftraege";
  const meine = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { return []; } };
  const merken = (l) => localStorage.setItem(KEY, JSON.stringify(l.slice(0, 60)));

  async function api(pfad, abfrage, opts) {
    const D = await daten;
    if (pfad === "/api/rolle") return json({ rolle: "besucher", vorschau: false });
    if (pfad === "/api/unternehmen") return json({ mitarbeiter: D.unternehmen });
    if (pfad === "/api/grabber") return json(D.grabber);
    if (pfad === "/api/grabber/kanaele") return json(D.kanaele);
    if (pfad === "/api/grabber/ki") return json(D.ki);
    if (pfad === "/api/grabber/suche") return json({ wissen: [], segmente: [] });
    if (pfad === "/api/besucher/auftraege") {
      const bereich = abfrage.get("bereich"); let liste = meine().filter((a) => !bereich || a.bereich === bereich);
      if (POSTFACH && liste.length) {                                  // Entscheidungen des Admins vom Postfach holen
        try {
          const r = await echt(POSTFACH + "/status?ids=" + liste.map((a) => a.id).join(","));
          if (r.ok) { const st = await r.json(); liste = liste.map((a) => ({ ...a, status: (st[a.id] || {}).status || a.status, meldung: (st[a.id] || {}).meldung || "" })); }
        } catch (e) { /* offline: lokalen Stand zeigen */ }
      }
      return json({ rolle: "besucher", auftraege: liste });
    }
    if (pfad === "/api/besucher/auftrag" && opts && opts.method === "POST") {
      if (!POSTFACH) return json({ fehler: "Postfach noch nicht eingerichtet" }, 503);
      const body = JSON.parse(opts.body || "{}");
      const r = await echt(POSTFACH + "/auftrag", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.fehler) return json({ fehler: d.fehler || "Postfach nicht erreichbar" }, r.ok ? 400 : r.status || 502);
      merken([{ id: d.id, bereich: body.bereich, datei: body.name || "", notiz: body.notiz || "", status: "wartet", erstellt: new Date().toISOString() }, ...meine()]);
      return json({ ok: true, id: d.id });
    }
    return json({ fehler: "gesperrt" }, pfad === "/api/grabber/last" ? 404 : 403);
  }

  window.fetch = (url, opts) => {
    const u = new URL(typeof url === "string" ? url : url.url, location.href);
    const i = u.pathname.indexOf("/api/");
    if (i < 0) return echt(url, opts);
    return api(u.pathname.slice(i), u.searchParams, opts).catch(() => json({ fehler: "nicht erreichbar" }, 502));
  };
})();
