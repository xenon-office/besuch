/* XENON Effekte – kleine Micro-Interactions ohne externe Abhängigkeiten. API: window.fx
   Automatisch aktiv (nur Klasse/Attribut setzen): data-fx="tilt", .fx-icon, .fx-like, .fx-leeren, .fx-gooey[data-fx-ziel], .fx-check (reines CSS)
   Per Aufruf: fx.zahl, fx.textTausch, fx.konfetti, fx.haken, fx.schuetteln, fx.skelett, fx.enthuellen, fx.textEnthuellen,
               fx.morphMenue, fx.toast. Übersicht: /ui/effekte/vorschau.html */
(function () {
  "use strict";
  const ruhig = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const neuStart = (el, klasse) => { el.classList.remove(klasse); void el.offsetWidth; el.classList.add(klasse); };
  const fx = { ruhig };

  /* SVG-Filter für Gooey einmalig einhängen */
  function gooFilter() {
    if (document.getElementById("fx-goo")) return;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "0"); svg.setAttribute("height", "0"); svg.style.position = "absolute";
    svg.innerHTML = '<defs><filter id="fx-goo"><feGaussianBlur in="SourceGraphic" stdDeviation="8" result="b"/>' +
      '<feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" result="g"/>' +
      '<feComposite in="SourceGraphic" in2="g" operator="atop"/></filter></defs>';
    document.body.appendChild(svg);
  }

  /* 1 · 3D Tilt */
  let tiltEl = null;
  document.addEventListener("pointermove", (e) => {
    const el = e.target.closest && e.target.closest('[data-fx~="tilt"]');
    if (tiltEl && tiltEl !== el) { tiltEl.style.transform = ""; tiltEl.classList.remove("fx-tilt-an"); tiltEl = null; }
    if (!el || ruhig() || e.pointerType === "touch") return;
    tiltEl = el;
    if (!el.querySelector(":scope > .fx-tilt-glanz")) {
      if (getComputedStyle(el).position === "static") el.style.position = "relative";
      const g = document.createElement("span"); g.className = "fx-tilt-glanz"; el.appendChild(g);
    }
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const staerke = parseFloat(el.dataset.fxStaerke || "7");
    el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * staerke}deg) rotateY(${(x - 0.5) * staerke}deg) translateZ(0)`;
    el.style.setProperty("--fx-x", x * 100 + "%"); el.style.setProperty("--fx-y", y * 100 + "%");
    el.classList.add("fx-tilt-an");
  }, { passive: true });
  document.addEventListener("pointerleave", () => { if (tiltEl) { tiltEl.style.transform = ""; tiltEl.classList.remove("fx-tilt-an"); tiltEl = null; } });

  /* 2 · Number Pop-In: zählt sanft auf den neuen Wert, „plus“-Glimmen bei Zuwachs */
  fx.zahl = function (el, wert, opt = {}) {
    if (!el) return;
    el.classList.add("fx-zahl");
    const format = opt.format || ((n) => Math.round(n).toLocaleString("de-DE"));
    const alt = el.dataset.fxWert === undefined ? null : parseFloat(el.dataset.fxWert);
    wert = Number(wert) || 0;
    if (alt === wert) return;
    el.dataset.fxWert = wert;
    if (alt === null || ruhig()) { el.textContent = format(wert); if (alt === null && !ruhig()) neuStart(el, "fx-pop"); return; }
    const start = performance.now(), dauer = Math.min(1200, 300 + Math.abs(wert - alt) * 8);
    cancelAnimationFrame(el._fxRaf);
    const schritt = (t) => {
      const p = Math.min(1, (t - start) / dauer), k = 1 - Math.pow(1 - p, 3);
      el.textContent = format(alt + (wert - alt) * k);
      if (p < 1) el._fxRaf = requestAnimationFrame(schritt);
    };
    el._fxRaf = requestAnimationFrame(schritt);
    if (wert > alt) neuStart(el, "fx-plus");
  };

  /* 3 · Text State Swaps */
  fx.textTausch = function (el, text) {
    if (!el) return;
    text = String(text ?? "");
    if (el.dataset.fxText === text) return;
    el.dataset.fxText = text;
    el.classList.add("fx-tausch");
    if (ruhig()) { el.innerHTML = ""; const s = document.createElement("span"); s.textContent = text; el.appendChild(s); return; }
    [...el.children].forEach((c) => { c.classList.add("fx-raus"); setTimeout(() => c.remove(), 500); });
    const s = document.createElement("span"); s.textContent = text; s.className = "fx-rein"; el.appendChild(s);
    requestAnimationFrame(() => requestAnimationFrame(() => s.classList.remove("fx-rein")));
  };

  /* 4 · Confetti Burst */
  fx.konfetti = function (x, y, opt = {}) {
    if (ruhig()) return;
    if (x === undefined) { x = innerWidth / 2; y = innerHeight / 2; }
    if (x && x.getBoundingClientRect) { const r = x.getBoundingClientRect(); y = r.top + r.height / 2; x = r.left + r.width / 2; }
    const c = document.createElement("canvas"); c.className = "fx-konfetti-flaeche";
    c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio; document.body.appendChild(c);
    const g = c.getContext("2d"); g.scale(devicePixelRatio, devicePixelRatio);
    const farben = opt.farben || ["#ff1f3d", "#ffffff", "#2ee59d", "#ffb02e", "#b58cff"];
    const teile = Array.from({ length: opt.anzahl || 120 }, () => {
      const w = Math.random() * Math.PI * 2, v = 4 + Math.random() * 9;
      return { x, y, vx: Math.cos(w) * v, vy: Math.sin(w) * v - 6, r: Math.random() * 6, dr: (Math.random() - .5) * .4,
               w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, f: farben[(Math.random() * farben.length) | 0], a: 1 };
    });
    const ende = performance.now() + 2200;
    (function bild(t) {
      g.clearRect(0, 0, innerWidth, innerHeight);
      teile.forEach((p) => {
        p.vy += 0.28; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.dr; p.a = Math.max(0, (ende - t) / 900);
        g.save(); g.globalAlpha = Math.min(1, p.a); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.f;
        g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 3))); g.restore();
      });
      if (t < ende) requestAnimationFrame(bild); else c.remove();
    })(performance.now());
  };

  /* 5 · Gooey Reveal: Klick auf .fx-gooey öffnet Blasen + Inhalt (data-fx-ziel = Selektor) */
  document.addEventListener("click", (e) => {
    const g = e.target.closest && e.target.closest(".fx-gooey");
    if (!g || !e.target.closest("button")) return;
    gooFilter();
    const offen = g.classList.toggle("fx-offen");
    const ziel = g.dataset.fxZiel && document.querySelector(g.dataset.fxZiel);
    if (ziel) ziel.classList.toggle("fx-offen", offen);
  });

  /* 6 · Icon Swap (Klick schaltet, außer data-fx-manuell) */
  document.addEventListener("click", (e) => {
    const i = e.target.closest && e.target.closest(".fx-icon");
    if (i && !i.hasAttribute("data-fx-manuell")) i.classList.toggle("fx-an");
  });
  fx.icon = (el, an) => el && el.classList.toggle("fx-an", !!an);

  /* 7 · Success Check */
  fx.haken = function (el) {
    const svg = '<svg class="fx-haken" viewBox="0 0 26 26"><circle cx="13" cy="13" r="12"/><path d="M7.5 13.5l3.6 3.6 7.4-8"/></svg>';
    if (el) el.innerHTML = svg;
    return svg;
  };

  /* 10 · Error State Shake */
  fx.schuetteln = function (el) {
    if (!el) return;
    neuStart(el, "fx-schuetteln");
    clearTimeout(el._fxS); el._fxS = setTimeout(() => el.classList.remove("fx-schuetteln"), 1400);
  };

  /* 11 · Input Clear with Dissolve */
  function leerenInit(box) {
    if (box._fx) return; box._fx = 1;
    const inp = box.querySelector("input");
    let x = box.querySelector(".fx-leeren-x");
    if (!x) { x = document.createElement("button"); x.type = "button"; x.className = "fx-leeren-x"; x.title = "leeren"; x.textContent = "×"; box.appendChild(x); }
    const pruefen = () => box.classList.toggle("fx-voll", !!inp.value);
    inp.addEventListener("input", pruefen); pruefen();
    x.addEventListener("click", () => { fx.aufloesen(inp); inp.focus(); });
  }
  fx.aufloesen = function (inp) {
    const text = inp.value; if (!text) return;
    if (!ruhig()) {
      const r = inp.getBoundingClientRect(), st = getComputedStyle(inp);
      const mess = document.createElement("canvas").getContext("2d"); mess.font = `${st.fontSize} ${st.fontFamily}`;
      let x = r.left + parseFloat(st.paddingLeft) - inp.scrollLeft;
      [...text].slice(0, 120).forEach((ch, i) => {
        const s = document.createElement("span"); s.className = "fx-staub"; s.textContent = ch;
        s.style.cssText = `left:${x}px;top:${r.top + (r.height - parseFloat(st.fontSize) * 1.25) / 2}px;font-size:${st.fontSize};font-family:${st.fontFamily};` +
          `color:${st.color};animation-delay:${i * 8}ms;--dx:${(Math.random() * 40 - 10).toFixed(0)}px;--dy:${(-10 - Math.random() * 30).toFixed(0)}px;` +
          `--dr:${(Math.random() * 90 - 45).toFixed(0)}deg`;
        x += mess.measureText(ch).width; document.body.appendChild(s); setTimeout(() => s.remove(), 900 + i * 8);
      });
    }
    inp.value = ""; inp.dispatchEvent(new Event("input", { bubbles: true }));
  };

  /* 12 · Skeleton Loader and Reveal */
  fx.skelett = (el, an = true) => el && el.classList.toggle("fx-skelett", an);
  fx.enthuellen = function (el) { if (!el) return; el.classList.remove("fx-skelett"); neuStart(el, "fx-enthuellt"); };

  /* 13 · Text Reveal (Wort für Wort) */
  fx.textEnthuellen = function (el, text, tempo = 45) {
    if (!el) return;
    text = text === undefined ? el.textContent : text;
    if (ruhig()) { el.textContent = text; return; }
    el.innerHTML = "";
    text.split(/(\s+)/).forEach((w, i) => {
      if (/^\s+$/.test(w)) { el.appendChild(document.createTextNode(w)); return; }
      const s = document.createElement("span"); s.className = "fx-wort"; s.textContent = w; s.style.animationDelay = (i / 2) * tempo + "ms"; el.appendChild(s);
    });
  };

  /* 16 · Dropdown Menu Morph: macht aus einem <select> ein Morph-Menü (select bleibt Quelle der Wahrheit) */
  fx.morphMenue = function (sel, beschriftung) {
    if (!sel || sel._fxMorph) return sel && sel._fxMorph;
    const box = document.createElement("div"); box.className = "fx-morph";
    const knopf = document.createElement("button"); knopf.type = "button"; knopf.className = "fx-morph-knopf";
    const liste = document.createElement("ul"); liste.className = "fx-morph-liste";
    box.append(knopf, liste); sel.style.display = "none"; sel.after(box); sel._fxMorph = box;
    const bauen = () => {
      const o = sel.options[sel.selectedIndex]; knopf.innerHTML = `<span>${o ? o.textContent : ""}</span>`;
      liste.innerHTML = "";
      [...sel.options].forEach((op, i) => {
        const li = document.createElement("li");
        li.innerHTML = `<span>${op.textContent}</span>${op.dataset.info ? `<small>${op.dataset.info}</small>` : ""}`;
        li.style.transitionDelay = i * 35 + "ms";
        if (op.disabled) li.classList.add("fx-aus"); if (i === sel.selectedIndex) li.classList.add("fx-aktiv");
        li.onclick = () => { if (op.disabled) { fx.schuetteln(li); return; } sel.selectedIndex = i; sel.dispatchEvent(new Event("change", { bubbles: true })); box.classList.remove("fx-offen"); bauen(); };
        liste.appendChild(li);
      });
    };
    knopf.onclick = (e) => { e.stopPropagation(); box.classList.toggle("fx-offen"); };
    document.addEventListener("click", (e) => { if (!box.contains(e.target)) box.classList.remove("fx-offen"); });
    sel.addEventListener("fx-neu", bauen); bauen();
    box.neu = bauen;
    return box;
  };

  /* 17 · Toast Open/Close */
  fx.toast = function (text, art = "", dauer = 5000) {
    let stapel = document.querySelector(".fx-toasts");
    if (!stapel) { stapel = document.createElement("div"); stapel.className = "fx-toasts"; document.body.appendChild(stapel); }
    const t = document.createElement("div"); t.className = "fx-toast " + art;
    const s = document.createElement("div"); s.textContent = text; t.appendChild(s);
    stapel.appendChild(t);
    while (stapel.children.length > 4) stapel.firstChild.remove();
    const zu = () => { t.classList.add("fx-weg"); setTimeout(() => t.remove(), 360); };
    t.onclick = zu; setTimeout(zu, dauer);
    return t;
  };

  /* 18 · Like Button */
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest(".fx-like");
    if (!b) return;
    if (!b.querySelector("svg")) b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 4.3 2.6.7-1.4 2.2-2.6 4.3-2.6 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"/></svg>';
    b.classList.toggle("fx-an");
    b.dispatchEvent(new CustomEvent("fx-like", { bubbles: true, detail: b.classList.contains("fx-an") }));
  });
  fx.like = () => '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 4.3 2.6.7-1.4 2.2-2.6 4.3-2.6 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"/></svg>';

  /* 20 · Checkbox Check: Markup-Helfer */
  fx.checkbox = (name, text, an) => `<label class="fx-check"><input type="checkbox" name="${name}" ${an ? "checked" : ""}><span class="fx-box">` +
    `<svg viewBox="0 0 12 12"><path d="M2 6.5l2.6 2.6L10 3.5"/></svg></span><span>${text}</span></label>`;

  /* automatische Einrichtung */
  fx.init = function (wurzel = document) {
    wurzel.querySelectorAll(".fx-leeren").forEach(leerenInit);
    if (wurzel.querySelector(".fx-gooey")) gooFilter();
  };
  document.addEventListener("DOMContentLoaded", () => fx.init());
  window.fx = fx;
})();
