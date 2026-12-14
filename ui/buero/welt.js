/* XENON · Büro – Außenwelt: Straße, Gehweg, Eingang, Stadt bei Abenddämmerung, Autos, Laternen, Bäume.
   Wird von buero.js mit den gemeinsamen Helfern aufgerufen. Alles ohne Schatten und mit wenigen Draw-Calls (Telefon-tauglich). */
import * as THREE from "three";

export const STRASSE = { gehweg0: 21, strasse0: 29, strasse1: 43, gehweg1: 51, fassade1: 52 };

export function weltBauen(c) {
  const { szene, setze, leucht, leinwand, M, RAUM, HOEHE, SCHRIFT, EMOJI, pickbar, tuer } = c;
  const box = (...a) => { const m = c.box(...a); m.castShadow = m.receiveShadow = false; return m; };
  let zf = 7; const rnd = () => ((zf = (zf * 16807) % 2147483647) / 2147483647);
  const S = STRASSE, [t0, t1] = tuer, tm = (t0 + t1) / 2;
  const ticker = [];                                           // Funktionen (t, dt), die jedes Bild laufen
  const add = (o) => { szene.add(o); return o; };
  const boden = (obj) => { obj.userData.ziel = { art: "boden" }; pickbar.push(obj); return obj; };
  const flach = (b, t, x, z, y, mat, pick) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(b, t), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); szene.add(m); if (pick) boden(m); return m; };

  /* ---------- Himmel (Abenddämmerung) + Dunst ---------- */
  const HORIZONT = 0xb8718a;
  szene.background = new THREE.Color(0x2a2f66);
  szene.fog = new THREE.Fog(0x6a5078, 70, 420);
  {
    const h = leinwand(16, 512), g = h.g, v = g.createLinearGradient(0, 0, 0, 512);
    v.addColorStop(0, "#0a1030"); v.addColorStop(0.35, "#1d2a63"); v.addColorStop(0.6, "#4b4a8a"); v.addColorStop(0.78, "#b06a8c"); v.addColorStop(0.9, "#f29a6c"); v.addColorStop(1, "#ffd08a");
    g.fillStyle = v; g.fillRect(0, 0, 16, 512);
    const himmel = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ map: h.tex, side: THREE.BackSide, fog: false }));
    himmel.position.y = -6; himmel.rotation.y = 0; add(himmel);
    // Sterne
    const pos = new Float32Array(300 * 3);
    for (let i = 0; i < 300; i++) { const a = rnd() * 6.283, e = 0.35 + rnd() * 1.1, r = 850; pos[i * 3] = Math.cos(a) * Math.cos(e) * r; pos[i * 3 + 1] = Math.sin(e) * r; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7 })));
    // Sonne tief am Horizont hinter dem Haus
    const sl = leinwand(256, 256), sgr = sl.g.createRadialGradient(128, 128, 0, 128, 128, 128);
    sgr.addColorStop(0, "rgba(255,230,170,1)"); sgr.addColorStop(0.2, "rgba(255,170,110,.65)"); sgr.addColorStop(1, "rgba(255,120,90,0)");
    sl.g.fillStyle = sgr; sl.g.fillRect(0, 0, 256, 256); sl.tex.needsUpdate = true;
    const sonne = new THREE.Sprite(new THREE.SpriteMaterial({ map: sl.tex, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sonne.scale.set(420, 420, 1); sonne.position.set(-260, 40, -520); add(sonne);
  }

  /* ---------- Texturen ---------- */
  const tex = (w, h, f, wrap = true) => { const l = leinwand(w, h); f(l.g, w, h); l.tex.colorSpace = THREE.SRGBColorSpace; if (wrap) l.tex.wrapS = l.tex.wrapT = THREE.RepeatWrapping; l.tex.anisotropy = 4; l.tex.needsUpdate = true; return l.tex; };
  const T = {};
  T.asphalt = tex(256, 256, (g, w, h) => { g.fillStyle = "#26272d"; g.fillRect(0, 0, w, h); for (let i = 0; i < 3200; i++) { const v = 30 + rnd() * 34; g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } });
  T.pflaster = tex(256, 256, (g, w, h) => {
    g.fillStyle = "#5a5560"; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 96 + rnd() * 30; g.fillStyle = `rgb(${v},${v - 4},${v + 8})`; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); }
  });
  T.gras = tex(256, 256, (g, w, h) => { g.fillStyle = "#2c4a34"; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${40 + rnd() * 40},${90 + rnd() * 60},${50 + rnd() * 30},.6)`; g.fillRect(rnd() * w, rnd() * h, 2, 4); } });
  T.zebra = tex(256, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = "rgba(235,235,240,.88)"; for (let i = 0; i < 8; i++) g.fillRect(i * 32 + 4, 0, 18, h); }, false);
  const fensterTex = (seed, hell) => tex(256, 256, (g, w, h) => {
    let z = seed; const r = () => ((z = (z * 16807) % 2147483647) / 2147483647);
    g.fillStyle = hell ? "#4c5262" : "#2a2e3d"; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) { const reihe = r() < 0.7; for (let x = 0; x < 8; x++) {
      const an = reihe && r() < 0.5, k = r();
      g.fillStyle = an ? `rgba(255,${190 + r() * 50},${110 + r() * 70},${0.75 + r() * 0.25})` : (k < 0.5 ? "#171b2a" : "#222a42");
      g.fillRect(x * 32 + 5, y * 32 + 6, 22, 21);
      if (an) { g.fillStyle = "rgba(255,230,180,.25)"; g.fillRect(x * 32 + 5, y * 32 + 6, 22, 5); }
    } }
    g.fillStyle = "rgba(255,255,255,.05)"; for (let x = 0; x < 8; x++) g.fillRect(x * 32, 0, 2, h);
  });
  const fensterT = [fensterTex(11, false), fensterTex(23, true), fensterTex(37, false), fensterTex(59, true)];
  const ladenTex = tex(512, 64, (g, w, h) => {
    g.fillStyle = "#16181f"; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 128) {
      const f = ["#ffd9a0", "#bfe6ff", "#ffb8c8", "#d8ffd0", "#ffe9a0"][Math.floor(rnd() * 5)];
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, f); gr.addColorStop(1, "rgba(255,220,170,.55)");
      g.fillStyle = gr; g.fillRect(x + 8, 10, 112, 48);
      g.fillStyle = "rgba(0,0,0,.45)"; for (let i = 0; i < 6; i++) g.fillRect(x + 14 + rnd() * 96, 22 + rnd() * 24, 6 + rnd() * 10, 18);
    }
  });

  /* ---------- Boden: Straße, Gehwege, Park, Platz ---------- */
  const kachel = (basis, b, t, pro, rau = 0.75, met = 0) => { const tx = basis.clone(); tx.repeat.set(b / pro, t / pro); tx.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: tx, roughness: rau, metalness: met }); };
  // Grundplatte (alles unterhalb) – dunkler Asphalt, damit nie ein Loch zu sehen ist
  flach(1600, 1600, 0, 0, -0.2, new THREE.MeshBasicMaterial({ color: 0x1a1b22 }));
  flach(260, S.strasse1 - S.strasse0, 0, (S.strasse0 + S.strasse1) / 2, -0.15, kachel(T.asphalt, 260, S.strasse1 - S.strasse0, 8, 0.55, 0.15), true);
  flach(260, S.strasse0 - S.gehweg0, 0, (S.gehweg0 + S.strasse0) / 2, 0, kachel(T.pflaster, 260, S.strasse0 - S.gehweg0, 4), true);
  flach(260, S.gehweg1 - S.strasse1, 0, (S.strasse1 + S.gehweg1) / 2, 0, kachel(T.pflaster, 260, S.gehweg1 - S.strasse1, 4), true);
  // Bordsteine
  for (const z of [S.strasse0, S.strasse1]) add(setze(box(260, 0.15, 0.25, new THREE.MeshStandardMaterial({ color: 0x8a8790, roughness: 0.8 }), 0), 0, -0.075, z));
  // Platz vor dem Haus (rechts/links des Eingangs) und Park links, Hof rechts
  flach(60, 35, -42, 3.5, 0.003, kachel(T.gras, 60, 35, 10, 1), true);
  flach(64, 40, 44, 1, 0, kachel(T.pflaster, 64, 40, 4), true);
  // Fahrbahnmarkierung
  const mWeiss = new THREE.MeshBasicMaterial({ color: 0xe9e6dc });
  for (let x = -120; x < 120; x += 6) add(setze(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.18), mWeiss), x, -0.145, 36)).rotation.x = -Math.PI / 2;
  for (const z of [S.strasse0 + 0.3, S.strasse1 - 0.3]) { const l = flach(260, 0.12, 0, z, -0.145, mWeiss); }
  // Zebrastreifen genau vor dem Eingang
  const zebra = new THREE.Mesh(new THREE.PlaneGeometry(S.strasse1 - S.strasse0, 5.2), new THREE.MeshBasicMaterial({ map: T.zebra, transparent: true, depthWrite: false }));
  zebra.rotation.x = -Math.PI / 2; zebra.rotation.z = Math.PI / 2; zebra.position.set(tm, -0.14, 36); add(zebra);
  // Weg vom Eingang durch den Gehweg (heller Läufer)
  flach(3.2, S.strasse0 - S.gehweg0, tm, (S.gehweg0 + S.strasse0) / 2, 0.004, new THREE.MeshStandardMaterial({ color: 0x9a8f86, roughness: 0.6 }));

  /* ---------- Gebäudehülle: Fassade mit Eingang, Dach, Turm ---------- */
  const hoehe = HOEHE, bx = RAUM.x1 - RAUM.x0, mx = (RAUM.x0 + RAUM.x1) / 2, z1 = RAUM.z1;
  const rahmen = new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.35, metalness: 0.8 });
  const glas = new THREE.MeshStandardMaterial({ color: 0x4d6c8c, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.9, depthWrite: false, side: THREE.DoubleSide });
  {
    // Sockel aus Stein, Glas darüber, Sturz oben
    const stein = new THREE.MeshStandardMaterial({ color: 0x2b2a31, roughness: 0.6, metalness: 0.1 });
    const sockelH = 0.5, sturzY = 3.55;
    const teile = [[RAUM.x0, t0], [t1, RAUM.x1]];
    for (const [a, b] of teile) {
      add(setze(box(b - a, sockelH, 0.3, stein, 0), (a + b) / 2, sockelH / 2, z1));
      const g = new THREE.Mesh(new THREE.PlaneGeometry(b - a, sturzY - sockelH), glas); g.position.set((a + b) / 2, (sockelH + sturzY) / 2, z1); add(g);
      const n = Math.max(1, Math.round((b - a) / 2.6));
      for (let i = 0; i <= n; i++) add(setze(box(0.08, sturzY, 0.1, rahmen, 0), a + ((b - a) * i) / n, sturzY / 2, z1));
    }
    add(setze(box(bx + 0.5, hoehe - sturzY + 0.1, 0.5, new THREE.MeshStandardMaterial({ color: 0x1b1c22, roughness: 0.4, metalness: 0.6 }), 0.02), mx, (sturzY + hoehe) / 2 + 0.05, z1 + 0.05));
    add(setze(box(bx + 0.5, 0.06, 0.06, leucht("#ff1f3d", 2.6), 0), mx, sturzY - 0.03, z1 + 0.32));
    // Türrahmen + Schwelle + Matte
    for (const x of [t0, t1]) add(setze(box(0.1, sturzY, 0.16, rahmen, 0), x, sturzY / 2, z1));
    add(setze(box(t1 - t0, 0.08, 0.16, rahmen, 0), tm, sturzY, z1));
    add(setze(box(t1 - t0 - 0.2, 0.02, 1.4, new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 1 }), 0), tm, 0.012, z1 - 0.1));
    // Vordach über dem Eingang
    add(setze(box(5.2, 0.12, 2.6, new THREE.MeshStandardMaterial({ color: 0x202128, roughness: 0.3, metalness: 0.7 }), 0.02), tm, sturzY + 0.35, z1 + 1.3));
    add(setze(box(4.9, 0.03, 0.05, leucht("#fff0d8", 3), 0), tm, sturzY + 0.27, z1 + 2.55));
    for (const dx of [-1, 1]) add(setze(box(0.08, sturzY + 0.3, 0.08, rahmen, 0), tm + dx * 2.45, (sturzY + 0.3) / 2, z1 + 2.5));
    const warm = new THREE.PointLight(0xffd9a8, 5, 11, 1.8); warm.position.set(tm, 3.1, z1 + 1.6); add(warm);
    // Leuchtschild „XENON“ über dem Eingang
    const l = leinwand(1024, 256); l.g.font = `900 190px ${SCHRIFT}`; l.g.textBaseline = "middle"; l.g.textAlign = "center";
    l.g.shadowColor = "#ff1f3d"; l.g.shadowBlur = 40; l.g.fillStyle = "#ff1f3d"; l.g.fillText("X", 330, 135);
    l.g.shadowColor = "rgba(255,255,255,.6)"; l.g.shadowBlur = 24; l.g.fillStyle = "#f5f5f7"; l.g.fillText("ENON", 590, 135);
    const sch = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), new THREE.MeshBasicMaterial({ map: l.tex, transparent: true, toneMapped: false }));
    sch.position.set(tm, 4.28, z1 + 0.32); add(sch);
    // Große Pflanzkübel neben dem Eingang
    for (const dx of [-3.3, 3.3]) {
      const k = add(setze(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.7, 20), new THREE.MeshStandardMaterial({ color: 0x24252b, roughness: 0.5, metalness: 0.4 })), tm + dx, 0.35, z1 + 1.6));
      for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3 + rnd() * 0.15, 0), M.pflanze); b.position.set(tm + dx + (rnd() - 0.5) * 0.6, 1 + rnd() * 0.8, z1 + 1.6 + (rnd() - 0.5) * 0.6); add(b); }
    }
  }
  // Rückseite/Seiten/Dach von außen
  const beton = tex(512, 512, (g, w, h) => {
    g.fillStyle = "#34353c"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2000; i++) { const v = 44 + rnd() * 20; g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(rnd() * w, rnd() * h, 3, 3); }
    g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 3; for (let x = 0; x <= w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  beton.repeat.set(10, 2);
  const mBeton = new THREE.MeshStandardMaterial({ map: beton, roughness: 0.85 });
  const tiefe = RAUM.z1 - RAUM.z0, mz = (RAUM.z0 + RAUM.z1) / 2;
  const aussen = new THREE.Mesh(new THREE.PlaneGeometry(tiefe, hoehe), mBeton); aussen.rotation.y = Math.PI / 2; aussen.position.set(RAUM.x1 + 0.04, hoehe / 2, mz); add(aussen);
  const aussenH = new THREE.Mesh(new THREE.PlaneGeometry(bx, hoehe), mBeton); aussenH.rotation.y = Math.PI; aussenH.position.set(mx, hoehe / 2, RAUM.z0 - 0.04); add(aussenH);
  const dach = new THREE.Mesh(new THREE.PlaneGeometry(bx + 0.5, tiefe + 0.5), new THREE.MeshStandardMaterial({ color: 0x2a2b31, roughness: 1 })); dach.rotation.x = -Math.PI / 2; dach.position.set(mx, hoehe + 0.01, mz); add(dach);
  // Turm über dem Büro (Glasfassade, leuchtende Fenster)
  {
    const th = 62, tb = 22, td = 20, tx = mx, tz = mz - 3;
    const fm = (seite, rx, ry) => { const t = fensterT[seite % 4].clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshBasicMaterial({ map: t, color: 0xbfc4d8 }); };
    const mats = [fm(0, td / 3.2 / 8, th / 3.6 / 8), fm(1, td / 3.2 / 8, th / 3.6 / 8), new THREE.MeshBasicMaterial({ color: 0x15161b }), new THREE.MeshBasicMaterial({ color: 0x15161b }), fm(2, tb / 3.2 / 8, th / 3.6 / 8), fm(3, tb / 3.2 / 8, th / 3.6 / 8)];
    const turm = new THREE.Mesh(new THREE.BoxGeometry(tb, th, td), mats); turm.position.set(tx, hoehe + th / 2, tz); add(turm);
    const kr = new THREE.Mesh(new THREE.BoxGeometry(tb + 0.8, 0.5, td + 0.8), rahmen); kr.position.set(tx, hoehe + th + 0.2, tz); add(kr);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 12, 6), rahmen); ant.position.set(tx + 4, hoehe + th + 6, tz); add(ant);
    const lampe = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2030, fog: false })); lampe.position.set(tx + 4, hoehe + th + 12, tz); add(lampe);
    ticker.push((t) => { lampe.visible = Math.sin(t * 2.2) > 0.2; });
  }

  /* ---------- Stadt: Häuser gegenüber, links/rechts, Skyline ---------- */
  const geoBox = new THREE.BoxGeometry(1, 1, 1);
  function haus(x, z, b, t, h, o = {}) {
    const k = Math.floor(rnd() * 4), rb = Math.max(1, Math.round(b / 3.2 / 8)), rh = Math.max(1, Math.round(h / 3.6 / 8));
    const front = fensterT[k].clone(); front.repeat.set(rb, rh); front.offset.set(rnd(), 0); front.needsUpdate = true;
    const ton = new THREE.Color().setHSL(0.6 + rnd() * 0.1, 0.12, 0.62 + rnd() * 0.3);
    const mesh = new THREE.Mesh(geoBox, new THREE.MeshBasicMaterial({ map: front, color: ton }));
    mesh.scale.set(b, h, t); mesh.position.set(x, h / 2 - 0.2, z); add(mesh);
    if (o.laden) {                                                    // beleuchtete Erdgeschoss-Läden (Seite zur Straße)
      const lt = ladenTex.clone(); lt.repeat.set(Math.max(1, Math.round(b / 8)), 1); lt.needsUpdate = true;
      const l = new THREE.Mesh(new THREE.PlaneGeometry(b, 3.4), new THREE.MeshBasicMaterial({ map: lt, toneMapped: false }));
      l.position.set(x, 1.7, z - t / 2 - 0.03); l.rotation.y = Math.PI; add(l);
      add(setze(box(b, 0.25, 0.7, new THREE.MeshStandardMaterial({ color: 0x1f2027, roughness: 0.5 }), 0), x, 3.5, z - t / 2 - 0.3));
      add(setze(box(b - 0.3, 0.05, 0.05, leucht(o.neon || "#ffb02e", 2.2), 0), x, 3.65, z - t / 2 - 0.62));
    }
    return mesh;
  }
  // gegenüber der Straße, geschlossene Häuserzeile
  for (let x = -150; x < 150; ) {
    const b = 11 + rnd() * 14, h = 16 + rnd() * 34, t = 14 + rnd() * 6;
    haus(x + b / 2, S.fassade1 + t / 2, b, t, h, { laden: true, neon: ["#ffb02e", "#4aa8ff", "#ff7ac6", "#2ee59d", "#ff1f3d"][Math.floor(rnd() * 5)] });
    x += b + 0.6;
  }
  // links hinter dem Park und rechts neben dem Haus
  for (let z = -60; z < 40; ) { const t = 12 + rnd() * 10, b = 18 + rnd() * 12, h = 18 + rnd() * 40; haus(-82 - b / 2, z + t / 2, b, t, h, { zuStrasse: false }); z += t + 1; }
  for (let z = -60; z < 40; ) { const t = 12 + rnd() * 10, b = 14 + rnd() * 10, h = 14 + rnd() * 30; haus(28 + b / 2, z + t / 2, b, t, h, { zuStrasse: false }); z += t + 1; }
  // hinter dem Haus + Skyline
  for (let i = 0; i < 34; i++) {
    const w = rnd() * 6.283, d = 150 + rnd() * 380, x = Math.cos(w) * d, z = Math.sin(w) * d - 40;
    if (z > -20 && Math.abs(x) < 220) continue;
    const b = 14 + rnd() * 26, t = 14 + rnd() * 26, h = 40 + rnd() * 160;
    haus(x, z, b, t, h, {});
  }

  /* ---------- Laternen, Bäume, Bänke, Poller ---------- */
  const mMast = new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.4, metalness: 0.8 });
  const kopfMat = new THREE.MeshBasicMaterial({ color: 0xfff0d0, toneMapped: false });
  const gl = leinwand(128, 128), gg = gl.g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gg.addColorStop(0, "rgba(255,225,170,.95)"); gg.addColorStop(0.3, "rgba(255,200,130,.35)"); gg.addColorStop(1, "rgba(255,180,100,0)");
  gl.g.fillStyle = gg; gl.g.fillRect(0, 0, 128, 128); gl.tex.needsUpdate = true;
  const glimm = new THREE.SpriteMaterial({ map: gl.tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pfuetze = new THREE.MeshBasicMaterial({ map: gl.tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 });
  const lampen = [];
  for (let x = -54; x <= 54; x += 9) { lampen.push([x, S.strasse0 - 0.9, 1]); lampen.push([x + 4.5, S.strasse1 + 0.9, -1]); }
  {
    const n = lampen.length, d = new THREE.Object3D();
    const mastI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, 5.4, 8), mMast, n), armI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 1.4), mMast, n);
    const kopfI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.08, 0.7), kopfMat, n), pfI = new THREE.InstancedMesh(new THREE.PlaneGeometry(8, 8), pfuetze, n);
    lampen.forEach(([x, z, r], i) => {
      d.rotation.set(0, 0, 0); d.scale.setScalar(1);
      d.position.set(x, 2.7, z); d.updateMatrix(); mastI.setMatrixAt(i, d.matrix);
      d.position.set(x, 5.35, z + r * 0.7); d.updateMatrix(); armI.setMatrixAt(i, d.matrix);
      d.position.set(x, 5.28, z + r * 1.25); d.updateMatrix(); kopfI.setMatrixAt(i, d.matrix);
      d.rotation.set(-Math.PI / 2, 0, 0); d.position.set(x, 0.015, z + r * 1.25); d.updateMatrix(); pfI.setMatrixAt(i, d.matrix);
      const sp = new THREE.Sprite(glimm); sp.scale.set(3.4, 3.4, 1); sp.position.set(x, 5.1, z + r * 1.25); szene.add(sp);
    });
    for (const m of [mastI, armI, kopfI, pfI]) { m.frustumCulled = false; add(m); }
  }
  // Bäume (instanziert: wenige Draw-Calls)
  const baeume = [];
  const baum = (x, z, sk = 1) => baeume.push([x, z, sk]);
  for (let x = -54; x <= 54; x += 9) if (Math.abs(x - tm) > 4) { baum(x + 3, S.strasse0 - 1.6, 0.9 + rnd() * 0.3); baum(x + 7.5, S.strasse1 + 1.6, 0.9 + rnd() * 0.3); }
  for (let i = 0; i < 22; i++) baum(-16 - rnd() * 50, -6 + rnd() * 26, 1.1 + rnd() * 0.9);                     // Park links
  {
    const stammG = new THREE.CylinderGeometry(0.12, 0.2, 2.6, 7), blobG = new THREE.IcosahedronGeometry(1, 1);
    const stamm = new THREE.InstancedMesh(stammG, new THREE.MeshStandardMaterial({ color: 0x3a2b22, roughness: 1 }), baeume.length);
    const laub = [0x2f6b45, 0x3b7a4b, 0x275a3c].map((c2) => new THREE.InstancedMesh(blobG, new THREE.MeshStandardMaterial({ color: c2, roughness: 0.9, flatShading: true }), baeume.length * 2));
    const d = new THREE.Object3D(); let nb = [0, 0, 0];
    baeume.forEach(([x, z, sk], i) => {
      d.position.set(x, 1.3 * sk, z); d.scale.setScalar(sk); d.rotation.set(0, 0, 0); d.updateMatrix(); stamm.setMatrixAt(i, d.matrix);
      for (let j = 0; j < 4; j++) { const q = (i + j) % 3, r = 1.0 + rnd() * 0.5; d.position.set(x + (rnd() - 0.5) * 1.3 * sk, (3.2 + rnd() * 1.4) * sk, z + (rnd() - 0.5) * 1.3 * sk); d.scale.setScalar(r * sk); d.updateMatrix(); if (nb[q] < laub[q].count) laub[q].setMatrixAt(nb[q]++, d.matrix); }
    });
    laub.forEach((m, q) => { m.count = nb[q]; m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; add(m); });
    stamm.frustumCulled = false; add(stamm);
  }
  // Parkweg + Teich-Fläche
  flach(44, 2.2, -38, 14, 0.008, new THREE.MeshStandardMaterial({ color: 0x9a8f86, roughness: 0.7 }), true);
  flach(2.2, 28, -30, 4, 0.008, new THREE.MeshStandardMaterial({ color: 0x9a8f86, roughness: 0.7 }), true);
  const bank = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    g.add(setze(box(1.8, 0.07, 0.5, M.holz, 0.02), 0, 0.46, 0)); g.add(setze(box(1.8, 0.45, 0.06, M.holz, 0.02), 0, 0.75, 0.24));
    g.add(setze(box(0.06, 0.45, 0.45, M.metall, 0), -0.8, 0.22, 0)); g.add(setze(box(0.06, 0.45, 0.45, M.metall, 0), 0.8, 0.22, 0)); szene.add(g); };
  bank(-22, 12.2, 0); bank(-34, 15.7, Math.PI); bank(-14.5, S.gehweg0 + 1.2, Math.PI);
  for (let x = tm - 7; x <= tm + 7; x += 1.75) if (Math.abs(x - tm) > 2.2) add(setze(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 10), mMast), x, 0.4, S.strasse0 - 0.35));   // Poller vor der Zufahrt
  // Hof rechts: Fahrradständer & Pflanzen
  for (let i = 0; i < 5; i++) add(setze(box(0.04, 0.9, 1.4, rahmen, 0), 16 + i * 0.7, 0.45, 18));

  /* ---------- Autos & Passanten ---------- */
  const farben = [0xb02030, 0x2a5aa8, 0xd8d8de, 0x1a1a20, 0xd0a020, 0x2e8a5a, 0x7a3a9a];
  const mFront = new THREE.MeshBasicMaterial({ color: 0xfff3d0, toneMapped: false }), mHeck = new THREE.MeshBasicMaterial({ color: 0xff2030, toneMapped: false });
  const mScheibe = new THREE.MeshStandardMaterial({ color: 0x0c1018, roughness: 0.1, metalness: 0.8 });
  const mReifen = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.9 });
  const lichtkegel = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.6), pfuetze);
  const autos = [];
  function auto(spur, rich, v) {
    const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: farben[Math.floor(rnd() * farben.length)], roughness: 0.4, metalness: 0.2 });
    const gross = rnd() < 0.25, L = gross ? 5.4 : 4.3;
    g.add(setze(box(L, 0.62, 1.8, mat, 0.08), 0, 0.62, 0));
    g.add(setze(box(L * 0.52, 0.42, 1.62, mScheibe, 0.16), -0.15, 1.08 + (gross ? 0.15 : 0), 0));
    g.add(setze(box(L * 0.5, 0.07, 1.5, mat, 0.03), -0.15, 1.3 + (gross ? 0.15 : 0), 0));
    for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.9, 12), mReifen); r.rotation.x = Math.PI / 2; r.position.set(sx * L * 0.33, 0.34, 0); g.add(r); }
    g.add(setze(box(0.05, 0.12, 1.3, mFront, 0), L / 2 + 0.01, 0.7, 0)); g.add(setze(box(0.05, 0.12, 1.3, mHeck, 0), -L / 2 - 0.01, 0.7, 0));
    const k = lichtkegel.clone(); k.rotation.x = -Math.PI / 2; k.position.set(L / 2 + 2.4, 0.03, 0); g.add(k);
    g.position.set(0, -0.15, spur); g.rotation.y = rich > 0 ? 0 : Math.PI; g.userData = { rich, v, spur, L };
    szene.add(g); autos.push(g); return g;
  }
  for (let i = 0; i < 5; i++) { const a = auto(33.2, 1, 6 + rnd() * 3); a.position.x = -110 + i * 48 + rnd() * 14; }
  for (let i = 0; i < 5; i++) { const a = auto(39.2, -1, 5 + rnd() * 3); a.position.x = 105 - i * 48 - rnd() * 14; }
  ticker.push((t, dt) => { for (const a of autos) { a.position.x += a.userData.rich * a.userData.v * dt; if (a.position.x > 125) a.position.x = -125; if (a.position.x < -125) a.position.x = 125; } });
  const leute = [];
  const mKoerper = [0xc43a4a, 0x3a6ac4, 0xd8d8de, 0x2a2a32, 0xd8a030, 0x3aa070].map((c2) => new THREE.MeshStandardMaterial({ color: c2, roughness: 0.8 }));
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group(); const k = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.85, 4, 8), mKoerper[i % 6]); k.position.y = 1.0; g.add(k);
    const kopf = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), M.haut); kopf.position.y = 1.78; g.add(kopf);
    const unten = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.5, 8), M.dunkel); unten.position.y = 0.28; g.add(unten);
    const rich = i % 2 ? 1 : -1, zz = i < 5 ? S.gehweg0 + 3 + rnd() * 4 : S.strasse1 + 1 + rnd() * 5;
    g.position.set(-45 + rnd() * 90, 0, zz); g.rotation.y = rich > 0 ? Math.PI / 2 : -Math.PI / 2; g.userData = { rich, v: 0.9 + rnd() * 0.5, p: rnd() * 6, k, y: 1.0 };
    szene.add(g); leute.push(g);
  }
  ticker.push((t, dt) => { for (const g of leute) { const u = g.userData; g.position.x += u.rich * u.v * dt; if (g.position.x > 55) g.position.x = -55; if (g.position.x < -55) g.position.x = 55; u.k.position.y = u.y + Math.abs(Math.sin(t * 5 * u.v + u.p)) * 0.05; g.rotation.z = Math.sin(t * 5 * u.v + u.p) * 0.04; } });

  /* ---------- Lichtstimmung ---------- */
  szene.environmentIntensity = 0.45;
  return {
    takt(t, dt) { for (const f of ticker) f(t, dt); },
    startPos: new THREE.Vector3(tm + 1.5, 1.7, 47.5),
    tuerMitte: tm,
  };
}

/* ---------- Innenausbau: Boden, Decke, Wände, Eingangshalle, Lounge ---------- */
export function innenBauen(c) {
  const { szene, box, setze, leucht, leinwand, M, RAUM, HOEHE, SCHRIFT, tuer, pflanze, boden } = c;
  let zf = 99; const rnd = () => ((zf = (zf * 16807) % 2147483647) / 2147483647);
  const breite = RAUM.x1 - RAUM.x0, tiefe = RAUM.z1 - RAUM.z0, mx = (RAUM.x0 + RAUM.x1) / 2, mz = (RAUM.z0 + RAUM.z1) / 2;
  const tex = (w, h, f) => { const l = leinwand(w, h); f(l.g, w, h); l.tex.colorSpace = THREE.SRGBColorSpace; l.tex.wrapS = l.tex.wrapT = THREE.RepeatWrapping; l.tex.anisotropy = 4; l.tex.needsUpdate = true; return l.tex; };
  // Boden: Eichenparkett
  const parkett = tex(512, 512, (g, w, h) => {
    g.fillStyle = "#4a3a30"; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) { let x = -rnd() * 200; while (x < w) { const l = 160 + rnd() * 140, v = 0.82 + rnd() * 0.3;
      g.fillStyle = `rgb(${110 * v | 0},${82 * v | 0},${58 * v | 0})`; g.fillRect(x + 1, y * 64 + 1, l - 2, 62);
      g.fillStyle = "rgba(0,0,0,.12)"; for (let i = 0; i < 5; i++) g.fillRect(x + rnd() * l, y * 64 + 4 + rnd() * 54, 30 + rnd() * 50, 1);
      x += l; } }
  });
  parkett.repeat.set(breite / 4, tiefe / 4);
  M.boden.map = parkett; M.boden.color.set(0xffffff); M.boden.roughness = 0.42; M.boden.metalness = 0.05; M.boden.needsUpdate = true;
  // Rückwand: Lamellen mit Hinterleuchtung
  const lamellen = tex(512, 256, (g, w, h) => {
    g.fillStyle = "#120d0a"; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) { const gr = g.createLinearGradient(x, 0, x + 26, 0); gr.addColorStop(0, "#4a3426"); gr.addColorStop(0.5, "#7a5638"); gr.addColorStop(1, "#4a3426"); g.fillStyle = gr; g.fillRect(x + 3, 0, 26, h); }
  });
  lamellen.repeat.set(breite / 4, 1);
  M.wand.map = lamellen; M.wand.color.set(0xffffff); M.wand.roughness = 0.6; M.wand.needsUpdate = true;
  // Wandleuchte entlang der Rückwand + Sockelleiste
  szene.add(setze(box(breite - 0.4, 0.05, 0.05, leucht("#ffb26a", 2.4), 0), mx, 0.28, RAUM.z0 + 0.04));
  szene.add(setze(box(breite - 0.4, 0.05, 0.05, leucht("#ffb26a", 2), 0), mx, HOEHE - 0.55, RAUM.z0 + 0.04));
  // Decke: helle Paneele + Lichtbänder
  const deckeM = new THREE.MeshStandardMaterial({ color: 0x3a3c46, roughness: 0.9 });
  const decke = new THREE.Mesh(new THREE.PlaneGeometry(breite, tiefe), deckeM); decke.rotation.x = Math.PI / 2; decke.position.set(mx, HOEHE - 0.02, mz); szene.add(decke);
  const band = leucht("#fff1dc", 2.4);
  for (let z = RAUM.z0 + 3; z < RAUM.z1; z += 5.5) szene.add(setze(box(breite - 5, 0.05, 0.4, band, 0), mx, HOEHE - 0.05, z));
  for (let x = RAUM.x0 + 2; x <= RAUM.x1 - 1; x += 5.5) szene.add(setze(box(0.14, 0.18, tiefe, M.dunkel, 0), x, HOEHE - 0.1, mz));     // Deckenbalken
  // Zonen: Teppich im Arbeitsbereich
  const teppich = new THREE.MeshStandardMaterial({ color: 0x23252d, roughness: 1 });
  szene.add(setze(box(20, 0.014, 6.4, teppich, 0.01), 0, 0.008, -1.2));
  szene.add(setze(box(20.3, 0.012, 0.08, leucht("#ff1f3d", 1.6), 0), 0, 0.012, 2.05), setze(box(20.3, 0.012, 0.08, leucht("#ff1f3d", 1.6), 0), 0, 0.012, -4.45));
  // Eingangshalle (Gang zwischen den beiden Nebenräumen): Marmor, Lichtstreifen, Pendelleuchte
  const [t0, t1] = tuer, tm = (t0 + t1) / 2, hx0 = -1.5, hx1 = 1;
  const marmor = tex(256, 256, (g, w, h) => { g.fillStyle = "#cfcac6"; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(110,105,120,${0.08 + rnd() * 0.15})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); g.moveTo(rnd() * w, rnd() * h); g.bezierCurveTo(rnd() * w, rnd() * h, rnd() * w, rnd() * h, rnd() * w, rnd() * h); g.stroke(); } g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 2; g.strokeRect(0, 0, w, h); });
  marmor.repeat.set((hx1 - hx0) / 1.2, 8 / 1.2);
  const halle = new THREE.Mesh(new THREE.PlaneGeometry(hx1 - hx0, 8), new THREE.MeshStandardMaterial({ map: marmor, roughness: 0.18, metalness: 0.1 }));
  halle.rotation.x = -Math.PI / 2; halle.position.set((hx0 + hx1) / 2, 0.016, 17); halle.receiveShadow = true; szene.add(halle); boden(halle);
  for (const x of [hx0 + 0.05, hx1 - 0.05]) szene.add(setze(box(0.05, 0.02, 8, leucht("#ff1f3d", 2.2), 0), x, 0.02, 17));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.035, 8, 40), leucht("#fff0d8", 3)); ring.rotation.x = Math.PI / 2; ring.position.set((hx0 + hx1) / 2, HOEHE - 0.9, 16); szene.add(ring);
  szene.add(setze(box(0.02, 0.9, 0.02, M.metall, 0), (hx0 + hx1) / 2, HOEHE - 0.45, 16));
  pflanze(hx0 + 0.35, 13.7, 1.0); pflanze(hx1 - 0.35, 13.7, 1.0);

  // Lounge an der Fensterfront links: Teppich, Sofa, Sessel, Tisch, Stehlampe, Regal
  const lx = -9.4, lz = 6.2;
  const rug = new THREE.MeshStandardMaterial({ color: 0x3a1f2a, roughness: 1 });
  szene.add(setze(box(4.6, 0.016, 4.0, rug, 0.01), lx + 0.3, 0.009, lz));
  szene.add(setze(box(4.1, 0.018, 3.5, new THREE.MeshStandardMaterial({ color: 0x24161d, roughness: 1 }), 0.01), lx + 0.3, 0.011, lz));
  const stoff = new THREE.MeshStandardMaterial({ color: 0x4a2a3c, roughness: 0.95 }), stoff2 = new THREE.MeshStandardMaterial({ color: 0x2f3a4a, roughness: 0.95 });
  const sofa = (x, z, ry, st, b = 2.6) => {
    const g = new THREE.Group();
    g.add(setze(box(b, 0.42, 0.95, st, 0.12), 0, 0.3, 0)); g.add(setze(box(b, 0.55, 0.25, st, 0.1), 0, 0.7, 0.38));
    g.add(setze(box(0.25, 0.45, 0.95, st, 0.1), -b / 2, 0.55, 0)); g.add(setze(box(0.25, 0.45, 0.95, st, 0.1), b / 2, 0.55, 0));
    g.position.set(x, 0, z); g.rotation.y = ry; szene.add(g); return g;
  };
  sofa(lx - 1.4, lz, Math.PI / 2, stoff);                    // Rücken zum Fenster, schaut in den Raum
  sofa(lx + 0.4, lz - 1.8, 0, stoff2, 1.1); sofa(lx + 0.4, lz + 1.8, Math.PI, stoff2, 1.1);
  szene.add(setze(box(1.0, 0.06, 1.0, M.holz, 0.02), lx + 0.4, 0.4, lz), setze(box(0.08, 0.38, 0.08, M.metall, 0), lx + 0.4, 0.2, lz));
  const lampe = new THREE.Group(); lampe.position.set(lx - 1.6, 0, lz - 2.1);
  lampe.add(setze(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.7, 6), M.metall), 0, 0.85, 0), setze(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 14), leucht("#ffd9a0", 2.2)), 0, 1.75, 0), setze(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 14), M.dunkel), 0, 0.02, 0));
  szene.add(lampe);
  // Regal an der Rückwand (Bücher als bunte Quader)
  const regal = new THREE.Group(); regal.position.set(-9.3, 0, RAUM.z0 + 0.3);
  regal.add(setze(box(2.8, 2.2, 0.4, M.holz, 0.02), 0, 1.1, 0));
  for (let r = 0; r < 4; r++) { regal.add(setze(box(2.7, 0.04, 0.38, M.dunkel, 0), 0, 0.4 + r * 0.5, 0.02)); let x = -1.25; while (x < 1.25) { const w = 0.05 + rnd() * 0.07, h = 0.25 + rnd() * 0.15; regal.add(setze(box(w, h, 0.26, new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(rnd(), 0.5, 0.35), roughness: 0.8 }), 0), x, 0.44 + r * 0.5 + h / 2, 0.04)); x += w + 0.01; } }
  szene.add(regal);
  pflanze(RAUM.x0 + 0.9, 2.2, 1.3); pflanze(RAUM.x0 + 0.9, 10.2, 1.1);
}
