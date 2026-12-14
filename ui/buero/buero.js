/* XENON · Das Büro – begehbare 3D-Startseite (Three.js, lokal unter /ui/lib/three).
   Maus ziehen = umsehen, WASD/Pfeile/Joystick = gehen, Klick auf Boden = hingehen, Klick auf Mitarbeiter = ansprechen
   und auf seinen Tisch schauen. Daten: /api/unternehmen (Status), /api/grabber/last (PC-Last, parallele Videos). */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/RoundedBoxGeometry.js";

const $ = (id) => document.getElementById(id);
const ROLLE = await fetch("/api/rolle").then((r) => r.json()).catch(() => ({ rolle: "besucher" }));   // Rolle kommt vom Server
const BESUCHER = ROLLE.rolle !== "admin";
document.body.classList.toggle("besucher", BESUCHER);
{ const a = $("rolle"); a.hidden = !ROLLE.vorschau; a.textContent = BESUCHER ? "👤" : "🔑"; a.href = BESUCHER ? "/admin" : "/besucher"; a.title = BESUCHER ? "Admin" : "Besucher"; }
const ROLLEN = {
  grabber:          { symbol: "🧠", farbe: "#2ee59d", platz: [0, -1.2] },
  immobiliensucher: { symbol: "🏠", farbe: "#ff1f3d", platz: [-6.6, -1.2] },
  autosucher:       { symbol: "🚗", farbe: "#4aa8ff", platz: [6.6, -1.2] },
  webseite:         { symbol: "📰", farbe: "#ffb02e", platz: [6.6, 9.6] },
};
const FREI = [[0, 5.4], [-6.6, 9.5], [0, 9.5]];
const ZAHL_SYMBOL = { "Kaufobjekte": "🏠", "Mietobjekte": "🔑", "neu im Lauf": "✨", "Seiten abgerufen": "🌐", "Autos in der Datenbank": "🚗",
  "Quellen": "📡", "Videos gelernt": "🎬", "Stunden": "⏱", "Wissenseinträge": "🧠", "Warteschlange": "⏳", "Seiten": "📄" };
const PHASE = { metadaten: "📋", untertitel: "💬", audio: "🎧", whisper: "🗣", transkribieren: "🗣", auswerten: "🧠", ki: "🤖", warten: "⏸", liste: "📜" };
const RAUM = { x0: -12, x1: 12, z0: -8, z1: 21 };
const AUGE = 1.7, HOEHE = 4.6;

/* ---------- Grundgerüst ---------- */
const canvas = $("welt");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch (e) {
  ohne3d();
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const szene = new THREE.Scene();
szene.background = new THREE.Color(0x07070a);
szene.fog = new THREE.Fog(0x07070a, 22, 60);
const pmrem = new THREE.PMREMGenerator(renderer);
szene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
szene.environmentIntensity = 0.28;

const kamera = new THREE.PerspectiveCamera(62, 1, 0.05, 900);

function groesse() {
  renderer.setSize(innerWidth, innerHeight, false);
  kamera.aspect = innerWidth / innerHeight;
  kamera.fov = kamera.aspect >= 1 ? 62 : Math.min(92, 2 * Math.atan(Math.tan(31 * Math.PI / 180) * Math.min(1.9, 1.15 / kamera.aspect)) * 180 / Math.PI);   // hochkant: mehr Sichtfeld
  kamera.updateProjectionMatrix();
}
addEventListener("resize", groesse);
groesse();

/* ---------- Materialien & Helfer ---------- */
const M = {
  boden: new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.32, metalness: 0.2 }),
  wand: new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.9 }),
  tisch: new THREE.MeshStandardMaterial({ color: 0x2a2b31, roughness: 0.45, metalness: 0.15 }),
  holz: new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.6 }),
  metall: new THREE.MeshStandardMaterial({ color: 0x8a8d96, roughness: 0.3, metalness: 0.9 }),
  dunkel: new THREE.MeshStandardMaterial({ color: 0x0c0c0f, roughness: 0.5, metalness: 0.3 }),
  stoff: new THREE.MeshStandardMaterial({ color: 0x1e1f25, roughness: 0.95 }),
  haut: new THREE.MeshStandardMaterial({ color: 0xd9dce3, roughness: 0.45, metalness: 0.05 }),
  koerper: new THREE.MeshStandardMaterial({ color: 0x2c2e36, roughness: 0.7 }),
  pflanze: new THREE.MeshStandardMaterial({ color: 0x2f7d4a, roughness: 0.8, flatShading: true }),
  topf: new THREE.MeshStandardMaterial({ color: 0xd8d2c8, roughness: 0.8 }),
};
const leucht = (farbe, staerke = 2) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(farbe), emissiveIntensity: staerke, roughness: 1 });

function box(b, h, t, mat, r = 0.02) {
  const m = new THREE.Mesh(r > 0 ? new RoundedBoxGeometry(b, h, t, 2, r) : new THREE.BoxGeometry(b, h, t), mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}
function zyl(r1, r2, h, mat, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}
function kapsel(r, l, mat) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 14), mat);
  m.castShadow = true;
  return m;
}
function setze(o, x, y, z) { o.position.set(x, y, z); return o; }

function leinwand(b, h) {
  const c = document.createElement("canvas");
  c.width = b; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { c, g: c.getContext("2d"), tex };
}
function rrect(g, x, y, b, h, r) { g.beginPath(); g.roundRect(x, y, b, h, r); }
const SCHRIFT = '"Bahnschrift", "Segoe UI", sans-serif';
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const kurz = (n) => { n = Number(n) || 0; return n >= 1e6 ? (n / 1e6).toFixed(1).replace(".", ",") + " Mio" : n >= 1e4 ? Math.round(n / 1000) + "k" : n.toLocaleString("de-DE"); };

/* ---------- Raum ---------- */
const pickbar = [];
{
  const breite = RAUM.x1 - RAUM.x0, tiefe = RAUM.z1 - RAUM.z0, mx = (RAUM.x0 + RAUM.x1) / 2, mz = (RAUM.z0 + RAUM.z1) / 2;
  // Boden mit Fliesenfugen
  const f = leinwand(512, 512);
  f.g.fillStyle = "#16171c"; f.g.fillRect(0, 0, 512, 512);
  f.g.strokeStyle = "rgba(255,255,255,.05)"; f.g.lineWidth = 3; f.g.strokeRect(0, 0, 512, 512);
  f.tex.wrapS = f.tex.wrapT = THREE.RepeatWrapping; f.tex.repeat.set(breite / 2, tiefe / 2);
  M.boden.map = f.tex;
  const boden = new THREE.Mesh(new THREE.PlaneGeometry(breite, tiefe), M.boden);
  boden.rotation.x = -Math.PI / 2; boden.position.set(mx, 0, mz); boden.receiveShadow = true;
  boden.userData.ziel = { art: "boden" };
  szene.add(boden); pickbar.push(boden);

  // Wände: hinten (Logo) und rechts (Board) fest, links und vorne Glas bis zur Decke
  const hoehe = HOEHE;
  const hinten = new THREE.Mesh(new THREE.PlaneGeometry(breite, hoehe), M.wand);
  hinten.position.set(mx, hoehe / 2, RAUM.z0); hinten.receiveShadow = true; szene.add(hinten);
  const rechts = new THREE.Mesh(new THREE.PlaneGeometry(tiefe, hoehe), M.wand);
  rechts.rotation.y = -Math.PI / 2; rechts.position.set(RAUM.x1, hoehe / 2, mz); rechts.receiveShadow = true; szene.add(rechts);
  const decke = new THREE.Mesh(new THREE.PlaneGeometry(breite, tiefe), new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 1 }));
  decke.rotation.x = Math.PI / 2; decke.position.set(mx, hoehe, mz); szene.add(decke);
  const glas = new THREE.MeshStandardMaterial({ color: 0x2a3a4a, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.9, depthWrite: false });
  const glasL = new THREE.Mesh(new THREE.PlaneGeometry(tiefe, hoehe), glas);
  glasL.rotation.y = Math.PI / 2; glasL.position.set(RAUM.x0, hoehe / 2, mz); szene.add(glasL);
  const glasV = new THREE.Mesh(new THREE.PlaneGeometry(breite, hoehe), glas);
  glasV.rotation.y = Math.PI; glasV.position.set(mx, hoehe / 2, RAUM.z1); szene.add(glasV);
  for (let z = RAUM.z0; z <= RAUM.z1 + 0.01; z += tiefe / 8) szene.add(setze(box(0.08, hoehe, 0.08, M.dunkel, 0), RAUM.x0, hoehe / 2, z));
  for (let x = RAUM.x0; x <= RAUM.x1 + 0.01; x += breite / 9) szene.add(setze(box(0.08, hoehe, 0.08, M.dunkel, 0), x, hoehe / 2, RAUM.z1));
  szene.add(setze(box(0.14, 0.12, tiefe, M.dunkel, 0), RAUM.x0, 0.06, mz), setze(box(breite, 0.12, 0.14, M.dunkel, 0), mx, 0.06, RAUM.z1));
  stadt();

  // Logo an der Rückwand
  const l = leinwand(1024, 256);
  l.g.font = `900 190px ${SCHRIFT}`; l.g.textBaseline = "middle"; l.g.textAlign = "center";
  l.g.shadowColor = "#ff1f3d"; l.g.shadowBlur = 40; l.g.fillStyle = "#ff1f3d"; l.g.fillText("X", 330, 135);
  l.g.shadowColor = "rgba(255,255,255,.6)"; l.g.shadowBlur = 24; l.g.fillStyle = "#f5f5f7"; l.g.fillText("ENON", 590, 135);
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshBasicMaterial({ map: l.tex, transparent: true, toneMapped: false }));
  logo.position.set(0, 3.75, RAUM.z0 + 0.03); logo.scale.setScalar(0.75); szene.add(logo);
  const logoLicht = new THREE.PointLight(0xff1f3d, 6, 9, 1.6); logoLicht.position.set(0, 3.6, RAUM.z0 + 1.2); szene.add(logoLicht);
  szene.add(setze(box(0.06, 0.06, tiefe, leucht("#ff1f3d", 3), 0), RAUM.x1 - 0.05, hoehe - 0.25, mz));

  // Pflanzen & Sofa
  pflanze(-11, -7); pflanze(11, -7); pflanze(-11, 12); pflanze(11.1, 11.8, 1.3); pflanze(3.2, -7.1, 0.9); pflanze(-3.2, -7.1, 0.9);
}


/* ---------- Stadt draußen: Etage hoch oben in einem Turm, Nacht ---------- */
function stadt() {
  let zufall = 11; const rnd = () => ((zufall = (zufall * 16807) % 2147483647) / 2147483647);
  // Fenster-Textur für die Türme (eine, gekachelt)
  const ft = leinwand(256, 512), fg = ft.g;
  fg.fillStyle = "#06070b"; fg.fillRect(0, 0, 256, 512);
  for (let y = 3; y < 512; y += 20) {
    const etageAn = rnd() < 0.75;
    for (let x = 3; x < 256; x += 16) {
      const r = rnd(); if (!etageAn || r < 0.72) continue;
      fg.fillStyle = r > 0.985 ? "rgba(140,200,255,.8)" : `rgba(255,${185 + rnd() * 45},${110 + rnd() * 60},${0.25 + rnd() * 0.45})`;
      fg.fillRect(x, y, 10, 12);
    }
  }
  ft.tex.wrapS = ft.tex.wrapT = THREE.RepeatWrapping;
  const turmGeo = new THREE.BoxGeometry(1, 1, 1);
  const blink = [];
  for (let i = 0; i < 110; i++) {
    const w = rnd() * Math.PI * 2, d = 85 + rnd() * 260;
    const x = Math.cos(w) * d, z = 1 + Math.sin(w) * d;
    if (x > RAUM.x1 + 20 && Math.abs(z) < 60) continue;          // hinter der Board-Wand sieht man nichts
    const b = 16 + rnd() * 30, t = 16 + rnd() * 30, oben = -70 + rnd() * 110, unten = -260;
    const mat = new THREE.MeshBasicMaterial({ map: ft.tex.clone(), fog: false, color: new THREE.Color().setHSL(0.6, 0.1, 0.35 + rnd() * 0.35) });
    mat.map.needsUpdate = true; mat.map.repeat.set(b / 13, (oben - unten) / 48); mat.map.offset.set(rnd(), rnd());
    const turm = new THREE.Mesh(turmGeo, mat);
    turm.scale.set(b, oben - unten, t); turm.position.set(x, (oben + unten) / 2, z); turm.rotation.y = rnd() * 0.6;
    szene.add(turm);
    if (oben > 5) {
      const lampe = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2030, fog: false, toneMapped: false }));
      lampe.position.set(x, oben + 1, z); szene.add(lampe); blink.push(lampe);
      if (rnd() < 0.35) {                                            // Spitze wie bei alten Wolkenkratzern
        const spitze = new THREE.Mesh(new THREE.ConeGeometry(b * 0.25, 14 + rnd() * 18, 4), new THREE.MeshBasicMaterial({ color: 0x1a1c24, fog: false }));
        spitze.position.set(x, oben + 8, z); szene.add(spitze); lampe.position.y = oben + 18;
      }
    }
  }
  // Stadtteppich unten: Straßenraster aus Licht
  const bt = leinwand(1024, 1024), bg = bt.g;
  bg.fillStyle = "#040406"; bg.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 26000; i++) { bg.fillStyle = `rgba(255,${170 + rnd() * 70},${90 + rnd() * 80},${rnd() * 0.5})`; bg.fillRect(rnd() * 1024, rnd() * 1024, 1.5, 1.5); }
  bg.strokeStyle = "rgba(255,170,80,.55)"; bg.lineWidth = 2;
  for (let p = 0; p < 1024; p += 32 + rnd() * 30) { bg.beginPath(); bg.moveTo(p, 0); bg.lineTo(p, 1024); bg.stroke(); bg.beginPath(); bg.moveTo(0, p); bg.lineTo(1024, p); bg.stroke(); }
  bt.tex.wrapS = bt.tex.wrapT = THREE.RepeatWrapping; bt.tex.repeat.set(6, 6);
  const teppich = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshBasicMaterial({ map: bt.tex, fog: false }));
  teppich.rotation.x = -Math.PI / 2; teppich.position.y = -240; szene.add(teppich);
  // Himmel
  const ht = leinwand(1024, 512), hg = ht.g;
  const verlauf = hg.createLinearGradient(0, 0, 0, 512);
  verlauf.addColorStop(0, "#020208"); verlauf.addColorStop(0.55, "#0c0a1c"); verlauf.addColorStop(0.8, "#2a1328"); verlauf.addColorStop(1, "#4a1a22");
  hg.fillStyle = verlauf; hg.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 400; i++) { hg.fillStyle = `rgba(255,255,255,${rnd() * 0.7})`; hg.fillRect(rnd() * 1024, rnd() * 280, 1.2, 1.2); }
  const himmel = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16, 0, Math.PI * 2, 0, Math.PI / 1.6), new THREE.MeshBasicMaterial({ map: ht.tex, side: THREE.BackSide, fog: false }));
  szene.add(himmel);
  stadt.blink = blink;
}

function pflanze(x, z, s = 1.1) {
  const g = new THREE.Group();
  g.add(setze(zyl(0.28, 0.22, 0.55, M.topf), 0, 0.275, 0));
  for (let i = 0; i < 7; i++) {
    const blatt = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28 + Math.random() * 0.12, 0), M.pflanze);
    blatt.position.set((Math.random() - 0.5) * 0.45, 0.75 + Math.random() * 0.7, (Math.random() - 0.5) * 0.45);
    blatt.castShadow = true; g.add(blatt);
  }
  g.scale.setScalar(s); g.position.set(x, 0, z); szene.add(g);
}
function sofa(x, z) {
  const g = new THREE.Group(), stoff = new THREE.MeshStandardMaterial({ color: 0x3a2030, roughness: 0.95 });
  g.add(setze(box(2.6, 0.42, 0.95, stoff, 0.12), 0, 0.3, 0));
  g.add(setze(box(2.6, 0.55, 0.25, stoff, 0.1), 0, 0.7, 0.38));
  g.add(setze(box(0.25, 0.45, 0.95, stoff, 0.1), -1.3, 0.55, 0));
  g.add(setze(box(0.25, 0.45, 0.95, stoff, 0.1), 1.3, 0.55, 0));
  g.add(setze(box(1.2, 0.05, 0.6, M.holz, 0.02), 0, 0.42, -1.1));
  g.add(setze(zyl(0.04, 0.04, 0.4, M.metall), 0, 0.2, -1.1));
  g.position.set(x, 0, z); szene.add(g);
}

/* ---------- Licht ---------- */
szene.add(new THREE.HemisphereLight(0x8a90ff, 0x100808, 0.5));
const sonne = new THREE.DirectionalLight(0xfff1e6, 1.1);
sonne.position.set(-6, 12, 8);
sonne.castShadow = true;
sonne.shadow.mapSize.set(1536, 1536);
Object.assign(sonne.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 40 });
sonne.shadow.bias = -0.0005; sonne.shadow.normalBias = 0.02;
szene.add(sonne);

/* ---------- Mitarbeiter-Arbeitsplätze ---------- */
const plaetze = {};     // id → Arbeitsplatz-Objekt
let daten = {};          // id → letzter Status aus /api/unternehmen
let last = null;         // /api/grabber/last

function arbeitsplatz(m, index) {
  const rolle = ROLLEN[m.id] || { symbol: "👤", farbe: "#b58cff", platz: FREI[index % FREI.length] };
  const farbe = new THREE.Color(rolle.farbe);
  const gruppe = new THREE.Group();
  gruppe.position.set(rolle.platz[0], 0, rolle.platz[1]);
  szene.add(gruppe);

  // Tisch
  gruppe.add(setze(box(2.3, 0.06, 1.05, M.tisch, 0.025), 0, 0.75, 0));
  gruppe.add(setze(box(0.06, 0.72, 0.9, M.metall, 0.01), -1.05, 0.37, 0));
  gruppe.add(setze(box(0.06, 0.72, 0.9, M.metall, 0.01), 1.05, 0.37, 0));
  gruppe.add(setze(box(2.1, 0.25, 0.03, M.dunkel, 0.01), 0, 0.55, -0.42));
  const led = setze(box(2.2, 0.015, 0.02, leucht(rolle.farbe, 2.5), 0), 0, 0.715, 0.52); gruppe.add(led);

  // Monitor
  const mon = new THREE.Group(); mon.position.set(0, 0.78, -0.3); gruppe.add(mon);
  mon.add(setze(box(0.3, 0.02, 0.2, M.metall, 0.01), 0, 0.01, 0));
  mon.add(setze(box(0.05, 0.36, 0.04, M.metall, 0.01), 0, 0.19, 0));
  mon.add(setze(box(1.12, 0.66, 0.04, M.dunkel, 0.015), 0, 0.62, -0.01));
  const schirm = leinwand(720, 420);
  const bild = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.6), new THREE.MeshBasicMaterial({ map: schirm.tex, toneMapped: false }));
  bild.position.set(0, 0.62, 0.012); mon.add(bild);
  const schirmLicht = new THREE.PointLight(farbe, 0.8, 2.6, 2); schirmLicht.position.set(0, 0.6, 0.4); mon.add(schirmLicht);

  // Tastatur, Maus, Tasse
  gruppe.add(setze(box(0.5, 0.02, 0.16, M.dunkel, 0.008), 0, 0.79, 0.12));
  gruppe.add(setze(box(0.07, 0.025, 0.11, M.dunkel, 0.012), 0.42, 0.79, 0.15));
  const tasse = setze(zyl(0.045, 0.04, 0.1, M.topf), -0.75, 0.83, 0.15); gruppe.add(tasse);

  // Stuhl + Person (dreht sich zum Besucher)
  const stuhl = new THREE.Group(); stuhl.position.set(0, 0, 0.82); gruppe.add(stuhl);
  stuhl.add(setze(zyl(0.3, 0.3, 0.04, M.dunkel, 5), 0, 0.03, 0));
  stuhl.add(setze(zyl(0.03, 0.03, 0.4, M.metall), 0, 0.24, 0));
  stuhl.add(setze(box(0.56, 0.08, 0.52, M.stoff, 0.04), 0, 0.47, 0));
  stuhl.add(setze(box(0.56, 0.62, 0.08, M.stoff, 0.04), 0, 0.85, 0.27));
  const person = new THREE.Group(); stuhl.add(person);
  const koerperMat = M.koerper.clone(); koerperMat.color.lerp(farbe, 0.18);
  person.add(setze(kapsel(0.2, 0.32, koerperMat), 0, 0.86, 0.06));
  const brust = setze(box(0.2, 0.025, 0.01, leucht(rolle.farbe, 3), 0), 0, 0.98, -0.135); person.add(brust);
  for (const s of [-1, 1]) {                                         // Beine
    const ob = setze(kapsel(0.085, 0.3, koerperMat), s * 0.11, 0.56, -0.12); ob.rotation.x = Math.PI / 2; person.add(ob);
    person.add(setze(kapsel(0.075, 0.32, koerperMat), s * 0.11, 0.28, -0.32));
  }
  const arme = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.25, 1.04, 0.04); person.add(arm);
    const oa = setze(kapsel(0.06, 0.26, koerperMat), 0, -0.13, 0); arm.add(oa);
    const unter = new THREE.Group(); unter.position.set(0, -0.27, 0); arm.add(unter);
    const ua = setze(kapsel(0.055, 0.24, koerperMat), 0, 0, -0.14); ua.rotation.x = Math.PI / 2; unter.add(ua);
    const hand = setze(new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), M.haut), 0, 0, -0.3); unter.add(hand);
    arm.rotation.x = 0.25; arm.rotation.z = s * 0.08;
    arme.push({ arm, unter, s });
  }
  const kopf = new THREE.Group(); kopf.position.set(0, 1.34, 0.04); person.add(kopf);
  const schaedel = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 18), M.haut); schaedel.castShadow = true; schaedel.scale.set(1, 1.08, 1); kopf.add(schaedel);
  const visier = setze(box(0.27, 0.075, 0.06, leucht(rolle.farbe, 3.2), 0.03), 0, 0.02, -0.135); kopf.add(visier);
  const ohr1 = setze(zyl(0.04, 0.04, 0.03, M.dunkel), -0.17, 0, 0), ohr2 = setze(zyl(0.04, 0.04, 0.03, M.dunkel), 0.17, 0, 0);
  ohr1.rotation.z = ohr2.rotation.z = Math.PI / 2; kopf.add(ohr1, ohr2);
  person.add(setze(zyl(0.05, 0.06, 0.1, M.haut), 0, 1.19, 0.04));

  // Statusring am Boden
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 48), new THREE.MeshBasicMaterial({ color: 0x55555d, transparent: true, opacity: 0.8, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.012, 0.82); gruppe.add(ring);

  // Namensschild (hängt über dem Platz)
  const sch = leinwand(512, 140);
  sch.g.font = `110px ${EMOJI}`; sch.g.textBaseline = "middle"; sch.g.fillText(rolle.symbol, 8, 74);
  let fs = 50; sch.g.font = `800 ${fs}px ${SCHRIFT}`;
  while (sch.g.measureText(m.name.toUpperCase()).width > 360 && fs > 24) sch.g.font = `800 ${--fs}px ${SCHRIFT}`;
  sch.g.fillStyle = "#f5f5f7"; sch.g.fillText(m.name.toUpperCase(), 140, 76);
  const schild = new THREE.Sprite(new THREE.SpriteMaterial({ map: sch.tex, transparent: true, depthWrite: false, toneMapped: false }));
  schild.scale.set(1.9, 0.52, 1); schild.position.set(0, 2.3, 0); gruppe.add(schild);

  // Deckenlampe
  const lampe = new THREE.SpotLight(0xfff0dd, 9, 7, 0.75, 0.6, 1.6); lampe.position.set(0, HOEHE - 0.2, 0.4); lampe.target.position.set(0, 0.7, 0);
  gruppe.add(lampe, lampe.target);
  gruppe.add(setze(box(1.4, 0.03, 0.5, leucht("#fff4e6", 1.6), 0), 0, HOEHE - 0.03, 0.4));

  // Rollen-Deko
  const extra = {};
  if (m.id === "grabber") grabberDeko(gruppe, extra, rolle);
  if (m.id === "immobiliensucher") hausDeko(gruppe, extra);
  if (m.id === "autosucher") autoDeko(gruppe, extra);
  if (m.id === "webseite") papierDeko(gruppe, extra);

  const p = { id: m.id, rolle, farbe, gruppe, schild, stuhl, person, kopf, arme, ring, schirm, schirmLicht, extra, dreh: 0, kopfDreh: 0, phase: Math.random() * 9 };
  gruppe.traverse((o) => { if (o.isMesh) { o.userData.ziel = { art: "mitarbeiter", id: m.id }; pickbar.push(o); } });
  plaetze[m.id] = p;
  return p;
}

function grabberDeko(gruppe, extra, rolle) {
  // Serverschrank: eine LED-Spalte je CPU-Kern, Lüfter dreht mit der GPU
  const schrank = new THREE.Group(); schrank.position.set(1.65, 0, -0.15); gruppe.add(schrank);
  schrank.add(setze(box(0.7, 1.95, 0.75, M.dunkel, 0.03), 0, 0.975, 0));
  const leds = [];
  const ledGeo = new THREE.BoxGeometry(0.022, 0.05, 0.01);
  for (let k = 0; k < 16; k++) for (let r = 0; r < 10; r++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x1a1a1f, toneMapped: false });
    const led = new THREE.Mesh(ledGeo, mat); led.position.set(-0.27 + k * 0.036, 0.45 + r * 0.075, 0.38); schrank.add(led);
    leds.push({ led, k, r });
  }
  const luefter = new THREE.Group(); luefter.position.set(0, 1.55, 0.38); schrank.add(luefter);
  luefter.add(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 8, 32), M.metall));
  for (let i = 0; i < 5; i++) {
    const fl = setze(box(0.14, 0.05, 0.01, leucht(rolle.farbe, 1.2), 0), 0, 0, 0);
    fl.geometry.translate(0.08, 0, 0); fl.rotation.z = (i / 5) * Math.PI * 2; luefter.add(fl);
  }
  extra.leds = leds; extra.luefter = luefter;
  // Mini-Bildschirme: einer je parallelem Video (Anzahl folgt der Lastregelung)
  const leiste = new THREE.Group(); leiste.position.set(0, 1.92, -0.36); gruppe.add(leiste);
  extra.leiste = leiste; extra.minis = [];
}
function grabberMinis(p, anzahl) {
  const e = p.extra;
  anzahl = Math.max(0, Math.min(8, anzahl | 0));
  if (e.minis.length === anzahl) return;
  while (e.minis.length > anzahl) { const m = e.minis.pop(); e.leiste.remove(m.gruppe); }
  while (e.minis.length < anzahl) {
    const g = new THREE.Group();
    g.add(setze(box(0.44, 0.27, 0.025, M.dunkel, 0.01), 0, 0, 0));
    const lw = leinwand(320, 190);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.24), new THREE.MeshBasicMaterial({ map: lw.tex, toneMapped: false }));
    fl.position.z = 0.014; g.add(fl);
    g.scale.setScalar(0.01);
    e.leiste.add(g); e.minis.push({ gruppe: g, lw, wachsen: 0 });
  }
  const b = 0.48, start = -((anzahl - 1) * b) / 2;
  e.minis.forEach((m, i) => { m.gruppe.position.set(start + i * b, 0, 0); m.gruppe.rotation.y = -(start + i * b) * 0.22; m.gruppe.userData.x = i; });
}
function hausDeko(gruppe, extra) {
  const haeuser = [];
  const farben = [0xe8e2d6, 0xd8cfc0, 0xc9d3dc, 0xf0e6dc, 0xdcd6e8, 0xe6d0c8];
  for (let i = 0; i < 6; i++) {
    const h = new THREE.Group();
    h.add(setze(box(0.12, 0.1, 0.12, new THREE.MeshStandardMaterial({ color: farben[i], roughness: 0.8 }), 0.008), 0, 0.05, 0));
    const dach = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.08, 4), new THREE.MeshStandardMaterial({ color: 0x9b3b33, roughness: 0.7 }));
    dach.position.y = 0.14; dach.rotation.y = Math.PI / 4; dach.castShadow = true; h.add(dach);
    h.position.set(-0.95 + (i % 3) * 0.17, 0.78, -0.25 + Math.floor(i / 3) * 0.2);
    gruppe.add(h); haeuser.push(h);
  }
  const karte = setze(box(0.5, 0.005, 0.36, new THREE.MeshStandardMaterial({ color: 0xcfd9c4, roughness: 0.9 }), 0), 0.75, 0.785, -0.1);
  karte.rotation.y = 0.15; gruppe.add(karte);
  const nadel = setze(new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), leucht("#ff1f3d", 2)), 0.78, 0.83, -0.12); gruppe.add(nadel);
  extra.haeuser = haeuser; extra.nadel = nadel;
}
function autoDeko(gruppe, extra) {
  const autos = [];
  const farben = [0x4aa8ff, 0xff1f3d, 0xf5f5f7, 0x2ee59d, 0xffb02e];
  for (let i = 0; i < 5; i++) {
    const a = new THREE.Group();
    const lack = new THREE.MeshStandardMaterial({ color: farben[i], roughness: 0.25, metalness: 0.6 });
    a.add(setze(box(0.2, 0.05, 0.09, lack, 0.02), 0, 0.045, 0));
    a.add(setze(box(0.11, 0.04, 0.08, M.dunkel, 0.015), -0.01, 0.085, 0));
    for (const [x, z] of [[-0.065, -0.045], [0.065, -0.045], [-0.065, 0.045], [0.065, 0.045]]) {
      const r = zyl(0.022, 0.022, 0.015, M.dunkel, 12); r.rotation.x = Math.PI / 2; r.position.set(x, 0.022, z); a.add(r);
    }
    a.position.set(-0.95 + (i % 3) * 0.24, 0.78, -0.25 + Math.floor(i / 3) * 0.22); a.rotation.y = (i - 2) * 0.3;
    gruppe.add(a); autos.push(a);
  }
  extra.autos = autos;
}
function papierDeko(gruppe, extra) {
  for (let i = 0; i < 8; i++) {
    const b = setze(box(0.3, 0.012, 0.42, new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.9 }), 0), -0.8 + Math.sin(i) * 0.01, 0.785 + i * 0.013, -0.1);
    b.rotation.y = Math.sin(i * 3) * 0.06; gruppe.add(b);
  }
  const fb = [0xff1f3d, 0x2ee59d, 0x4aa8ff, 0xffb02e, 0xb58cff];
  for (let i = 0; i < 5; i++) gruppe.add(setze(box(0.06, 0.3, 0.22, new THREE.MeshStandardMaterial({ color: fb[i], roughness: 0.7 }), 0.01), 0.7 + i * 0.065, 0.93, -0.3));
}

/* ---------- Wissenskern (wächst mit dem Wissen, Teilchen fliegen vom Data Grabber hinein) ---------- */
const kern = new THREE.Group(); kern.position.set(-5.6, 0, 6.2); szene.add(kern);
kern.add(setze(zyl(0.7, 0.85, 0.5, M.dunkel, 40), 0, 0.25, 0));
const kernRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.025, 8, 64), leucht("#2ee59d", 2.5)); kernRing.rotation.x = Math.PI / 2; kernRing.position.y = 0.5; kern.add(kernRing);
const kernKugel = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 3), new THREE.MeshStandardMaterial({ color: 0x062a1c, emissive: 0x2ee59d, emissiveIntensity: 1.3, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.9 }));
kernKugel.position.y = 1.55; kern.add(kernKugel);
const kernNetz = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), new THREE.MeshBasicMaterial({ color: 0x2ee59d, wireframe: true, transparent: true, opacity: 0.35, toneMapped: false }));
kernNetz.position.y = 1.55; kern.add(kernNetz);
const kernLicht = new THREE.PointLight(0x2ee59d, 4, 7, 1.8); kernLicht.position.y = 1.6; kern.add(kernLicht);
kern.traverse((o) => { if (o.isMesh) { o.userData.ziel = { art: "kern" }; pickbar.push(o); } });
const kernSchild = (() => {
  const s = leinwand(512, 140); s.g.textBaseline = "middle"; s.g.textAlign = "center";
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: s.tex, transparent: true, depthWrite: false, toneMapped: false }));
  sp.scale.set(1.9, 0.52, 1); sp.position.y = 2.55; kern.add(sp);
  return (n) => { s.g.clearRect(0, 0, 512, 140); s.g.font = `90px ${EMOJI}`; s.g.fillText("🧠", 120, 72); s.g.font = `800 64px ${SCHRIFT}`; s.g.fillStyle = "#2ee59d"; s.g.fillText(kurz(n), 310, 76); s.tex.needsUpdate = true; };
})();
kernSchild(0);
const teilchen = [];
const teilchenGeo = new THREE.SphereGeometry(0.035, 8, 6);
function teilchenStarten(von) {
  const t = new THREE.Mesh(teilchenGeo, new THREE.MeshBasicMaterial({ color: 0x2ee59d, toneMapped: false, transparent: true }));
  const ziel = kern.localToWorld(new THREE.Vector3(0, 1.55, 0));
  const mitte = von.clone().lerp(ziel, 0.5); mitte.y += 1.4 + Math.random(); mitte.x += (Math.random() - 0.5) * 2;
  t.userData = { kurve: new THREE.QuadraticBezierCurve3(von.clone(), mitte, ziel), t: 0, v: 0.35 + Math.random() * 0.25 };
  szene.add(t); teilchen.push(t);
}

/* ---------- Bildschirme zeichnen ---------- */
function schirmZeichnen(p) {
  const m = daten[p.id] || {}, { g, c, tex } = p.schirm, f = p.rolle.farbe;
  const grad = g.createLinearGradient(0, 0, 0, c.height); grad.addColorStop(0, "#0d0e13"); grad.addColorStop(1, "#050507");
  g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = f; g.globalAlpha = 0.9; g.fillRect(0, 0, c.width, 8); g.globalAlpha = 1;
  g.textBaseline = "alphabetic";
  g.font = `64px ${EMOJI}`; g.fillText(p.rolle.symbol, 28, 92);
  const st = m.status || "aus", farbeSt = st === "laeuft" ? "#ff1f3d" : st === "pausiert" ? "#ffb02e" : st === "bereit" || st === "wartet" ? "#2ee59d" : "#55555d";
  g.beginPath(); g.arc(c.width - 40, 52, 14, 0, 7); g.fillStyle = farbeSt; g.shadowColor = farbeSt; g.shadowBlur = 20; g.fill(); g.shadowBlur = 0;
  const z = Object.entries(m.zahlen || {});
  if (p.id === "grabber" && m.gesperrt) {
    g.textAlign = "center"; g.font = `190px ${EMOJI}`; g.fillText("🔒", c.width / 2, 270); g.font = `90px ${EMOJI}`; g.globalAlpha = 0.7; g.fillText("🦙", c.width / 2, 380); g.globalAlpha = 1; g.textAlign = "left";
    tex.needsUpdate = true; return;
  }
  if (p.id === "grabber") return grabberSchirm(p, m, g, c, tex);
  if (BEREICH[p.id] && projektSchirm(p, g, c, tex)) return;
  z.slice(0, 2).forEach(([k, v], i) => {
    const y = 210 + i * 150;
    g.font = `70px ${EMOJI}`; g.fillStyle = "#fff"; g.fillText(ZAHL_SYMBOL[k] || "•", 40, y);
    g.font = `800 120px ${SCHRIFT}`; g.fillStyle = "#f5f5f7"; g.fillText(kurz(v), 150, y + 6);
  });
  if (!z.length && m.links) { g.font = `800 110px ${SCHRIFT}`; g.fillStyle = "#f5f5f7"; g.fillText(String(m.links.length), 150, 230); g.font = `70px ${EMOJI}`; g.fillText("📄", 40, 225); }
  tex.needsUpdate = true;
}
function balken(g, x, y, b, h, wert, farbe) {
  rrect(g, x, y, b, h, h / 2); g.fillStyle = "#1c1d23"; g.fill();
  if (wert > 0) { rrect(g, x, y, Math.max(h, b * Math.min(1, wert / 100)), h, h / 2); g.fillStyle = farbe; g.fill(); }
}
function grabberSchirm(p, m, g, c, tex) {
  const z = m.zahlen || {};
  const gelernt = z["Videos gelernt"] || 0, offen = z["Warteschlange"] || 0, gesamt = gelernt + offen;
  // Fortschrittsring
  const cx = 150, cy = 255, r = 95;
  g.lineWidth = 22; g.strokeStyle = "#1c1d23"; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
  g.strokeStyle = "#2ee59d"; g.lineCap = "round"; g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.max(0.03, (gesamt ? gelernt / gesamt : 0)) * Math.PI * 2); g.stroke();
  g.textAlign = "center"; g.font = `800 58px ${SCHRIFT}`; g.fillStyle = "#fff"; g.fillText(kurz(gelernt), cx, cy + 8);
  g.font = `600 26px ${SCHRIFT}`; g.fillStyle = "#9a9aa3"; g.fillText("/ " + kurz(gesamt), cx, cy + 44); g.textAlign = "left";
  // Last
  const L = last || {};
  const zeilen = [["CPU", L.cpu, "#ff1f3d"], ["GPU", L.gpu, "#b58cff"], ["RAM", L.ram_prozent, "#4aa8ff"]];
  zeilen.forEach(([n, w, fa], i) => {
    const y = 150 + i * 62;
    g.font = `700 26px ${SCHRIFT}`; g.fillStyle = "#9a9aa3"; g.fillText(n, 300, y + 20);
    balken(g, 370, y, 250, 24, w || 0, fa);
    g.fillStyle = "#fff"; g.font = `700 26px ${SCHRIFT}`; g.fillText(w == null ? "–" : Math.round(w) + "%", 632, y + 21);
  });
  g.font = `40px ${EMOJI}`; g.fillText("⚡", 300, 372);
  g.font = `800 50px ${SCHRIFT}`; g.fillStyle = "#2ee59d"; g.fillText(`${L.aktive_videos ?? 0}`, 352, 375);
  g.fillStyle = "#55555d"; g.font = `700 34px ${SCHRIFT}`; g.fillText(`/ ${L.ziel_parallel ?? L.maximal ?? "–"}`, 392, 374);
  const eta = L.eta && L.eta.rest_stunden;
  if (eta) { g.font = `40px ${EMOJI}`; g.fillText("⏳", 490, 372); g.fillStyle = "#fff"; g.font = `800 40px ${SCHRIFT}`; g.fillText(eta >= 48 ? Math.round(eta / 24) + " T" : Math.round(eta) + " h", 545, 374); }
  tex.needsUpdate = true;
}
function minisZeichnen(p) {
  const sp = (last && last.spuren) || [];
  p.extra.minis.forEach((mini, i) => {
    const s = sp[i], { g, c, tex } = mini.lw;
    g.fillStyle = s ? "#0a1a13" : "#0a0a0d"; g.fillRect(0, 0, c.width, c.height);
    if (s) {
      g.font = `64px ${EMOJI}`; g.fillText(PHASE[s.phase] || "•", 18, 82);
      g.font = `800 50px ${SCHRIFT}`; g.fillStyle = "#fff"; g.fillText(Math.round(s.prozent || 0) + "%", 110, 78);
      g.font = `600 22px ${SCHRIFT}`; g.fillStyle = "#9a9aa3";
      const t = (s.video && s.video.titel) || ""; g.fillText(t.length > 24 ? t.slice(0, 23) + "…" : t, 18, 128);
      balken(g, 18, 150, c.width - 36, 18, s.prozent || 0, "#2ee59d");
    } else { g.font = `60px ${EMOJI}`; g.globalAlpha = 0.25; g.fillText("💤", 125, 115); g.globalAlpha = 1; }
    tex.needsUpdate = true;
  });
}

/* ---------- Kamera: gehen, umsehen, fokussieren ---------- */
const blick = { pos: new THREE.Vector3(-6, 14, 55), yaw: -0.1, pitch: -0.2 };
const ziel = { pos: new THREE.Vector3(1.2, AUGE, 10.6), yaw: 0.12, pitch: -0.1 };
let fokus = null, vorFokus = null, flug = null, bewegt = false;
const weg = [];                                  // Zwischenziele (z. B. durch die Tür)
const tasten = new Set();
window.xenonPos = () => ziel.pos.toArray();                 // nur zum Testen (Position des Besuchers)

function quatAus(yaw, pitch) { return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ")); }
function fliegen(pos, quat, dauer = 1.1) { flug = { von: kamera.position.clone(), vonQ: kamera.quaternion.clone(), nach: pos, nachQ: quat, t: 0, dauer }; }

function fokussieren(id) {
  if (id === "board") return board.fokus();
  if (id === "kilager") return kiLager.fokus();
  if (id === "praesentation") return praesentation.fokus();
  if (id === "immoraum") return BESUCHER ? fx.toast("🚧", "fehler", 1800) : immoRaum.fokus("monitor");
  ordnerZu();
  const p = plaetze[id]; if (!p) return;
  if (!fokus) vorFokus = { pos: ziel.pos.clone(), yaw: ziel.yaw, pitch: ziel.pitch };
  fokus = id;
  const weit = Math.max(1, 1.55 / kamera.aspect);
  const pos = p.gruppe.localToWorld(BESUCHER && id === "grabber" ? new THREE.Vector3(1.8 * weit, 1.7 + 0.6 * weit, 4.3 * weit)    // vor der Glaswand bleiben
    : new THREE.Vector3(1.25 * weit, 0.85 + 1.5 * weit, 1.35 * weit));
  const auf = p.gruppe.localToWorld(new THREE.Vector3(-0.15, 0.85, -0.2));
  const m = new THREE.Matrix4().lookAt(pos, auf, new THREE.Vector3(0, 1, 0));
  fliegen(pos, new THREE.Quaternion().setFromRotationMatrix(m), 1.2);
  $("zurueck").hidden = false;
  blaseFuellen();
  document.querySelectorAll("#team button").forEach((b) => b.classList.toggle("aktiv", b.dataset.id === id));
}
function fokusLoesen() {
  fokus = null; $("blase").hidden = true; $("zurueck").hidden = true;
  document.querySelectorAll("#team button").forEach((b) => b.classList.remove("aktiv"));
}
function blickAusKamera() {                          // aus der aktuellen Kameraposition frei weiterlaufen
  const e = new THREE.Euler().setFromQuaternion(kamera.quaternion, "YXZ");
  ziel.pos.set(kamera.position.x, AUGE, kamera.position.z); begrenzen(ziel.pos);
  ziel.yaw = e.y; ziel.pitch = Math.max(-1.2, Math.min(0.6, e.x));
  blick.pos.copy(kamera.position); blick.yaw = e.y; blick.pitch = e.x;
  vorFokus = null;
}
function zurueck() {
  ordnerZu();
  if (!fokus) return;
  fokusLoesen();
  if (vorFokus) { Object.assign(ziel, { pos: vorFokus.pos, yaw: vorFokus.yaw, pitch: vorFokus.pitch }); }
  fliegen(ziel.pos.clone(), quatAus(ziel.yaw, ziel.pitch), 0.9);
}
function hingehen(punkt) {
  if (fokus) zurueck();
  const p = new THREE.Vector3(punkt.x, AUGE, punkt.z);
  const richtung = p.clone().sub(ziel.pos); richtung.y = 0;
  const weite = richtung.length();
  if (weite > 1.6) p.sub(richtung.normalize().multiplyScalar(1.2));      // nicht in Dinge hineinlaufen
  begrenzen(p);
  if (BESUCHER) {
    if (p.z > IMMO.z0 - 0.6 && p.x > IMMO.x0 - 0.4) p.z = IMMO.z0 - 0.6;                  // Kreppband
    const G = SPERR_GRABBER; if (p.x > G.x0 - 0.3 && p.x < G.x1 + 0.3 && p.z > G.z0 - 0.3 && p.z < G.z1 + 0.3) return fx.toast("🔒", "fehler", 1200);   // Glaswand
  }
  ziel.pos.copy(p);
}
function begrenzen(v, alt) {
  v.x = Math.max(RAUM.x0 + 0.7, Math.min(RAUM.x1 - 0.9, v.x)); v.z = Math.max(RAUM.z0 + 0.8, Math.min(RAUM.z1 - 0.7, v.z));
  if (!alt) return;
  // Glaswände der Nebenräume: nur durch die Türen
  const r = 0.35;
  const WAENDE = [
    { z: PRAES.z0, von: PRAES.x0, bis: PRAES.x1, tuer: PRAES.tuer }, { z: IMMO.z0, von: IMMO.x0, bis: IMMO.x1, tuer: BESUCHER ? null : IMMO.tuer },
    { x: PRAES.x1, von: PRAES.z0, bis: PRAES.z1 },
  ];
  for (const w of WAENDE) {
    if (w.z !== undefined) {
      const quer = (alt.z < w.z) !== (v.z < w.z) || Math.abs(v.z - w.z) < r;
      const imTor = w.tuer && v.x > w.tuer[0] + 0.15 && v.x < w.tuer[1] - 0.15;
      if (quer && v.x > w.von - r && v.x < w.bis + r && !imTor) v.z = alt.z < w.z ? Math.min(alt.z, w.z - r) : Math.max(alt.z, w.z + r);
    } else {
      const quer = (alt.x < w.x) !== (v.x < w.x) || Math.abs(v.x - w.x) < r;
      if (quer && v.z > w.von && v.z < w.bis + r) v.x = alt.x < w.x ? Math.min(alt.x, w.x - r) : Math.max(alt.x, w.x + r);
    }
  }
  if (BESUCHER) {                                      // Glaswand um den Data Grabber: nicht betretbar
    const G = SPERR_GRABBER, drin = (x, z) => x > G.x0 && x < G.x1 && z > G.z0 && z < G.z1;
    if (drin(v.x, v.z)) { if (!drin(v.x, alt.z)) v.z = alt.z; else if (!drin(alt.x, v.z)) v.x = alt.x; else { v.x = alt.x; v.z = alt.z; } }
  }
}

// Maus: ziehen = umsehen, Klick = Ziel wählen
let ziehen = null, maus = new THREE.Vector2(), ueber = null;
const strahl = new THREE.Raycaster();
addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => { ziehen = { x: e.clientX, y: e.clientY, bewegt: 0, taste: e.button }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", (e) => {
  maus.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  if (!ziehen) return;
  const dx = e.clientX - ziehen.x, dy = e.clientY - ziehen.y;
  ziehen.bewegt += Math.abs(dx) + Math.abs(dy); ziehen.x = e.clientX; ziehen.y = e.clientY;
  if (ziehen.bewegt > 4) {
    if (fokus && !flug) { blickAusKamera(); fokusLoesen(); }
    if (fokus) return;
    canvas.classList.add("zieht");
    ziel.yaw -= dx * 0.0042; ziel.pitch = Math.max(-1.2, Math.min(0.6, ziel.pitch - dy * 0.0034));
  }
});
canvas.addEventListener("pointerup", () => {
  canvas.classList.remove("zieht");
  const klick = ziehen && ziehen.bewegt <= 4 && ziehen.taste === 0; ziehen = null;
  if (!klick) return;
  const t = treffer();
  if (!t) { wissenBlaseZu(); return; }
  if (t.art !== "thema") wissenBlaseZu();
  if (t.art === "mitarbeiter") fokus === t.id ? zurueck() : fokussieren(t.id);
  else if (t.art === "kern") karte.umschalten();
  else if (t.art === "thema") { if (!BESUCHER) themaZeigen(t); }          // Besucher sehen den Baum, gehen aber nicht hinein
  else if (t.art === "board") board.klick(t.uv);
  else if (t.art === "schrank") fokus === "schrank:" + t.bereich ? (ordnerZu(), zurueck()) : schrankOeffnen(t.bereich);
  else if (t.art === "kilager") fokus === "kilager" ? zurueck() : kiLager.fokus();
  else if (t.art === "besucherbox") fokus === "box:" + t.bereich ? (boxZu(), zurueck()) : boxOeffnen(t.bereich);
  else if (t.art === "kreppband") fx.toast("🚧", "fehler", 1800);
  else if (BESUCHER && (t.art === "immowand" || t.art === "immomonitor")) fx.toast("🚧", "fehler", 1800);
  else if (t.art === "immowand") immoRaum.wandKlick(t.uv);
  else if (t.art === "immomonitor") { if (fokus === "immoraum") immoKarteOeffnen(); else { immoRaum.fokus("monitor"); setTimeout(() => { if (fokus === "immoraum") immoKarteOeffnen(); }, 1400); } }
  else if (t.art === "praesentation") fokus === "praesentation" ? praesentation.weiter() : praesentation.fokus();
  else if (t.art === "boden") hingehen(t.punkt);
});
canvas.addEventListener("dblclick", () => { if (BESUCHER) return; const t = treffer(); if (t && t.art === "mitarbeiter") ohneProjekt(t.id) ? schrankOeffnen(BEREICH[t.id]) : oeffnen(t.id); });
canvas.addEventListener("wheel", (e) => { if (fokus && e.deltaY > 0) zurueck(); }, { passive: true });          // Mausrad bewegt nicht mehr (nur: aus dem Fokus zurück)
/* ---------- Touch: Joystick links zum Laufen, Wischen im Bild zum Umsehen ---------- */
const TOUCH = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
const stick = { x: 0, y: 0, id: null };           // x: rechts +, y: vorwärts +
if (TOUCH) {
  document.body.classList.add("touch");
  const feld = $("stick"), knopf = feld.firstElementChild; feld.hidden = false;
  const setzen = (e) => {
    const r = feld.getBoundingClientRect(), R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R); const l = Math.hypot(dx, dy), m = R * 0.8;
    if (l > m) { dx *= m / l; dy *= m / l; }
    knopf.style.transform = `translate(${dx}px, ${dy}px)`;
    const k = Math.hypot(dx, dy) / m; stick.x = k > 0.12 ? (dx / m) : 0; stick.y = k > 0.12 ? (-dy / m) : 0;
  };
  const los = () => { stick.x = stick.y = 0; stick.id = null; knopf.style.transform = ""; feld.classList.remove("an"); };
  feld.addEventListener("pointerdown", (e) => { e.preventDefault(); stick.id = e.pointerId; feld.setPointerCapture(e.pointerId); feld.classList.add("an"); setzen(e); });
  feld.addEventListener("pointermove", (e) => { if (e.pointerId === stick.id) setzen(e); });
  for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) feld.addEventListener(n, (e) => { if (e.pointerId === stick.id) los(); });
  addEventListener("blur", los);
}
addEventListener("keydown", (e) => {
  if (e.key === "Escape") { ordnerZu(); zurueck(); wissenBlaseZu(); $("anlernen").hidden = true; }
  const n = Number(e.key); if (n >= 1 && n <= 9) { const id = Object.keys(plaetze)[n - 1]; if (id) fokussieren(id); }
  if (e.target && /^(input|textarea)$/i.test(e.target.tagName)) return;
  tasten.add(e.key.toLowerCase());
});
addEventListener("keyup", (e) => tasten.delete(e.key.toLowerCase()));
addEventListener("blur", () => tasten.clear());

function treffer() {
  strahl.setFromCamera(maus, kamera);
  const h = strahl.intersectObjects(pickbar, false)[0];
  return h ? { ...h.object.userData.ziel, punkt: h.point, uv: h.uv, objekt: h.object } : null;
}

/* ---------- Sprechblase, Team-Leiste, Aktionen ---------- */
function blaseFuellen() {
  const m = daten[fokus]; if (!m || !plaetze[fokus]) return;
  const r = plaetze[fokus].rolle;
  $("b_symbol").textContent = r.symbol;
  $("b_name").textContent = m.name + (m.gesperrt ? " 🔒" : "");
  $("b_punkt").className = m.status || "";
  $("b_punkt").title = m.text || m.status || "";
  const zahlen = Object.entries(m.zahlen || {}).filter(([k]) => k !== "Quellen").slice(0, 4);
  const html = zahlen.map(([k, v]) => `<div title="${k}">${ZAHL_SYMBOL[k] || "•"}<b>${kurz(v)}</b></div>`).join("");
  if ($("b_zahlen").dataset.h !== html) { $("b_zahlen").dataset.h = html; $("b_zahlen").innerHTML = html; }
  const laeuft = m.status === "laeuft" || m.status === "pausiert";
  $("b_los").hidden = $("b_stopp").hidden = BESUCHER || !m.losschickbar;
  $("b_los").disabled = laeuft; $("b_stopp").disabled = !laeuft;
  const url = m.werkzeug || (m.links && m.links[0] && m.links[0].url) || "";
  $("b_platz").hidden = BESUCHER || !url; $("b_platz").href = url || "#";
  if (m.links && !m.werkzeug) $("b_platz").target = "_blank";
  $("blase").hidden = false;
}
async function aktion(was) {
  if (!fokus) return;
  try {
    const r = await fetch(`/api/unternehmen/${fokus}/${was}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const d = await r.json();
    if (d.fehler) { fx.toast(d.fehler, "fehler", 6000); fx.schuetteln($("blase")); }
    else { fx.toast(d.meldung || "ok", "ok", 3500); if (was === "los") fx.konfetti($(was === "los" ? "b_los" : "b_stopp")); }
    if (d.mitarbeiter) datenSetzen(d.mitarbeiter);
  } catch (e) { fx.toast(e.message, "fehler"); }
}
$("b_los").onclick = () => (ohneProjekt(fokus) ? (fx.schuetteln($("b_los")), schrankOeffnen(BEREICH[fokus])) : aktion("los"));
$("b_stopp").onclick = () => aktion("stopp");
$("zurueck").onclick = zurueck;
function oeffnen(id) {
  if (BESUCHER) return;
  const m = daten[id], p = plaetze[id];
  const url = m && (m.werkzeug || (m.links && m.links[0] && m.links[0].url));
  if (!url || !p) return;
  if (!fokus) vorFokus = { pos: ziel.pos.clone(), yaw: ziel.yaw, pitch: ziel.pitch };
  fokus = id; $("blase").hidden = true;
  const [pos, quat] = bildschirmPose(p);
  fliegen(pos, quat, 1.0);
  sessionStorage.setItem("xenon_aus_bildschirm", id);
  setTimeout(() => $("vorhang").classList.add("an"), 750);
  setTimeout(() => { location.href = url; }, 1050);
}
function bildschirmPose(p, abstand = 0.5) {
  const mitte = p.gruppe.localToWorld(new THREE.Vector3(0, 1.4, -0.29));
  const pos = p.gruppe.localToWorld(new THREE.Vector3(0, 1.4, -0.29 + abstand));
  return [pos, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, mitte, new THREE.Vector3(0, 1, 0)))];
}
$("b_platz").onclick = (e) => { e.preventDefault(); if (!fokus) return; if (ohneProjekt(fokus)) { fx.schuetteln($("b_platz")); return schrankOeffnen(BEREICH[fokus]); } oeffnen(fokus); };

function teamLeiste() {
  const ids = Object.keys(plaetze);
  if ($("team").dataset.ids !== ids.join()) {
    $("team").dataset.ids = ids.join();
    $("team").innerHTML = ids.map((id) => `<button data-id="${id}" data-name="${(daten[id] || {}).name || id}" style="--f:${plaetze[id].rolle.farbe}">${plaetze[id].rolle.symbol}<i></i></button>`).join("")
      + `<button data-id="kilager" data-name="Ollama" style="--f:#2ee59d">🦙</button><button data-id="board" data-name="Board" style="--f:#4aa8ff">📋</button><button data-id="karte" data-name="Wissen" style="--f:#2ee59d">🕸</button><button data-id="immoraum" data-name="Immo-Raum" style="--f:#ff1f3d">🏘</button><button data-id="praesentation" data-name="Besprechung" style="--f:#ffb02e">🎤</button>`;
    $("team").querySelectorAll("button").forEach((b) => (b.onclick = () => b.dataset.id === "karte" ? (zurueck(), karte.umschalten(true)) : fokussieren(b.dataset.id)));
  }
  $("team").querySelectorAll("button").forEach((b) => { if (b.querySelector("i")) b.querySelector("i").className = (daten[b.dataset.id] || {}).status || ""; });
}

function datenSetzen(liste) {
  liste.forEach((m, i) => { daten[m.id] = m; if (!plaetze[m.id]) { arbeitsplatz(m, i); if (BEREICH[m.id]) { if (!BESUCHER) schrankBauen(plaetze[m.id]); boxBauen(plaetze[m.id]); } } });
  Object.values(plaetze).forEach(schirmZeichnen);
  const w = (daten.grabber && daten.grabber.zahlen && daten.grabber.zahlen["Wissenseinträge"]) || 0;
  kernSchild(w); kern.userData.groesse = 0.6 + Math.min(0.7, Math.log10(1 + w) * 0.12);
  teamLeiste();
  if (fokus) blaseFuellen();
}
async function laden() {
  try { datenSetzen((await (await fetch("/api/unternehmen")).json()).mitarbeiter || []); } catch (e) { /* XENON startet noch */ }
}
async function lastLaden() {
  try {
    const r = await fetch("/api/grabber/last");
    last = r.ok ? await r.json() : null;
  } catch (e) { last = null; }
  const p = plaetze.grabber;
  if (p) {
    const an = (daten.grabber || {}).status === "laeuft";
    grabberMinis(p, an ? Math.max(last ? (last.ziel_parallel || last.aktive_videos || 0) : 1, (last && last.spuren || []).length) : 0);
    minisZeichnen(p); schirmZeichnen(p);
  }
  kiLaden();
  board.zeichnen();
}

/* ---------- Steuer-Board an der rechten Wand ---------- */
let grabberVoll = null, kanalListe = [], neuGelernt = [];
const PF_SYMBOL = { youtube: ["▶", "#ff0033"], tiktok: ["♪", "#25f4ee"], instagram: ["◎", "#e1306c"], web: ["🌐", "#9a9aa3"] };
const board = (() => {
  const B = 2048, H = 1152, lw = leinwand(B, H), g = lw.g;
  const breite = 7.4, hoehe = (breite * H) / B, mitte = new THREE.Vector3(RAUM.x1 - 0.07, 2.35, 3.2);
  const rahmen = setze(box(0.08, hoehe + 0.16, breite + 0.16, M.dunkel, 0.03), mitte.x + 0.02, mitte.y, mitte.z); szene.add(rahmen);
  const flaeche = new THREE.Mesh(new THREE.PlaneGeometry(breite, hoehe), new THREE.MeshBasicMaterial({ map: lw.tex, toneMapped: false }));
  flaeche.rotation.y = -Math.PI / 2; flaeche.position.copy(mitte).x -= 0.03; szene.add(flaeche);
  flaeche.userData.ziel = { art: "board" }; pickbar.push(flaeche);
  const licht = new THREE.PointLight(0x4aa8ff, 2.5, 7, 2); licht.position.set(mitte.x - 1.5, mitte.y, mitte.z); szene.add(licht);
  let knoepfe = [], seite = "wissen";
  const ART = { code: ["💻", "#4aa8ff"], ui: ["🎨", "#b58cff"], daten: ["🗄", "#2ee59d"], wissen: ["🧠", "#13a36c"], sicherung: ["💾", "#ffb02e"], modell: ["🤖", "#ff1f3d"], sonstiges: ["📦", "#55555d"] };
  const gross = (b) => { b = Number(b) || 0; return b >= 1e9 ? (b / 1e9).toFixed(1).replace(".", ",") + " GB" : b >= 1e6 ? Math.round(b / 1e6) + " MB" : Math.round(b / 1e3) + " KB"; };
  function ordnerZeichnen() {
    const o = ordnerInfo;
    if (!o || !o.gesamt_bytes) { g.font = `160px ${EMOJI}`; g.globalAlpha = 0.4; g.fillText("📁", 860, 640); g.globalAlpha = 1; g.font = `90px ${EMOJI}`; g.fillText("⏳", 1050, 640); return; }
    // Gesamtgröße
    g.font = `110px ${EMOJI}`; g.fillText("📁", 50, 330);
    g.font = `900 130px ${SCHRIFT}`; g.fillStyle = "#f5f5f7"; g.fillText(gross(o.gesamt_bytes), 190, 335);
    g.font = `52px ${EMOJI}`; g.fillText("📄", 60, 440); g.font = `800 56px ${SCHRIFT}`; g.fillStyle = "#c9c9d1"; g.fillText(kurz(o.dateien), 135, 445);
    g.font = `52px ${EMOJI}`; g.fillText("🗂", 420, 440); g.font = `800 56px ${SCHRIFT}`; g.fillStyle = "#c9c9d1"; g.fillText(kurz(o.ordner), 495, 445);
    // Aufteilung als Kachelband (Fläche = Größe)
    const teile = (o.teile || []).slice().sort((a, b) => b.bytes - a.bytes), summe = teile.reduce((s_, t_) => s_ + (t_.bytes || 0), 0) || 1;
    let x = 50; const y = 500, w = 1220, h = 210;
    teile.forEach((t_) => {
      const b = Math.max(0, (t_.bytes / summe) * w); if (b < 2) return;
      const [sym, fa] = ART[t_.art] || ART.sonstiges;
      rrect(g, x + 2, y, b - 4, h, 16); g.fillStyle = fa; g.globalAlpha = 0.85; g.fill(); g.globalAlpha = 1;
      if (b > 90) { g.font = `60px ${EMOJI}`; g.fillText(sym, x + 18, y + 80); }
      if (b > 170) { g.font = `800 40px ${SCHRIFT}`; g.fillStyle = "#fff"; g.fillText(gross(t_.bytes), x + 18, y + 160); }
      x += b;
    });
    // Legende als Symbol + Größe
    teile.slice(0, 6).forEach((t_, i) => {
      const [sym, fa] = ART[t_.art] || ART.sonstiges, lx = 50 + (i % 3) * 410, ly = 790 + Math.floor(i / 3) * 80;
      g.beginPath(); g.arc(lx + 14, ly - 14, 14, 0, 7); g.fillStyle = fa; g.fill();
      g.font = `40px ${EMOJI}`; g.fillText(sym, lx + 40, ly); g.font = `700 34px ${SCHRIFT}`; g.fillStyle = "#c9c9d1";
      let n = String(t_.name || "").split(/[\\/]/).pop(); while (g.measureText(n).width > 150 && n.length > 3) n = n.slice(0, -1);
      g.fillText(n, lx + 95, ly - 2); g.fillStyle = "#fff"; g.textAlign = "right"; g.fillText(gross(t_.bytes), lx + 385, ly - 2); g.textAlign = "left";
    });
    // Größte Posten
    const x0 = 1320, top = (o.groesste || []).slice(0, 7), max = Math.max(1, ...top.map((t_) => t_.bytes || 0));
    g.font = `60px ${EMOJI}`; g.fillText("🐘", x0, 260);
    top.forEach((t_, i) => {
      const yy = 300 + i * 62, [, fa] = ART[t_.art] || ART.sonstiges;
      rrect(g, x0, yy, 660, 48, 12); g.fillStyle = "rgba(255,255,255,.04)"; g.fill();
      rrect(g, x0, yy, Math.max(20, 660 * (t_.bytes / max)), 48, 12); g.fillStyle = fa; g.globalAlpha = 0.45; g.fill(); g.globalAlpha = 1;
      let n = String(t_.pfad || "").split(/[\\/]/).pop(); g.font = `700 30px ${SCHRIFT}`; g.fillStyle = "#f5f5f7";
      while (g.measureText(n).width > 440 && n.length > 3) n = n.slice(0, -1);
      g.fillText(n, x0 + 16, yy + 34); g.textAlign = "right"; g.fillText(gross(t_.bytes), x0 + 645, yy + 34); g.textAlign = "left";
    });
    // Wachstum
    const v = o.verlauf || [];
    if (v.length > 1) {
      const y0 = 760, hh = 170, mn = Math.min(...v.map((r_) => r_[1])), mx = Math.max(...v.map((r_) => r_[1])), sp = Math.max(1, mx - mn);
      rrect(g, x0, y0, 660, hh + 20, 16); g.fillStyle = "rgba(255,255,255,.03)"; g.fill();
      g.beginPath(); v.forEach((r_, i) => { const xx = x0 + 10 + (i * 640) / (v.length - 1), yy = y0 + hh + 5 - ((r_[1] - mn) / sp) * (hh - 20); i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); });
      g.strokeStyle = "#ffb02e"; g.lineWidth = 6; g.stroke();
      const d_ = v[v.length - 1][1] - v[0][1];
      g.font = `800 40px ${SCHRIFT}`; g.fillStyle = d_ >= 0 ? "#ffb02e" : "#2ee59d"; g.fillText((d_ >= 0 ? "▲ " : "▼ ") + gross(Math.abs(d_)), x0 + 20, y0 + 50);
    }
  }

  function knopf(id, x, y, r, symbol, farbe, aus) {
    g.beginPath(); g.arc(x, y, r, 0, 7);
    g.fillStyle = aus ? "#16171c" : farbe; g.globalAlpha = aus ? 0.6 : 1; g.fill();
    g.font = `${Math.round(r * 0.9)}px ${EMOJI}`; g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(symbol, x, y + 4);
    g.globalAlpha = 1; g.textAlign = "left"; g.textBaseline = "alphabetic";
    if (!aus) knoepfe.push({ id, x, y, r });
  }
  function zeichnen() {
    knoepfe = [];
    const z = grabberVoll || {}, k = z.kennzahlen || {}, st = z.status || (daten.grabber || {}).status || "aus", L = last || {};
    const grad = g.createLinearGradient(0, 0, B, H); grad.addColorStop(0, "#0b0d14"); grad.addColorStop(1, "#050507");
    g.fillStyle = grad; g.fillRect(0, 0, B, H);
    g.fillStyle = "#2ee59d"; g.fillRect(0, 0, B, 10);
    // Kopf
    g.font = `100px ${EMOJI}`; g.fillText(seite === "ordner" ? "📁" : "🧠", 50, 125);
    g.font = `900 84px ${SCHRIFT}`; g.fillStyle = "#f5f5f7"; g.fillText(seite === "ordner" ? "XENON" : "WISSEN", 185, 118);
    const stF = st === "laeuft" ? "#ff1f3d" : st === "pausiert" ? "#ffb02e" : st === "wartet" ? "#2ee59d" : "#55555d";
    g.beginPath(); g.arc(600, 90, 22, 0, 7); g.fillStyle = stF; g.shadowColor = stF; g.shadowBlur = 30; g.fill(); g.shadowBlur = 0;
    // Kennzahlen
    [["🎬", kurz(k.videos), "/ " + kurz(k.videos_gesamt)], ["⏱", (k.stunden ?? 0).toLocaleString("de-DE"), "h"], ["🧠", kurz(k.wissen), ""], ["🕸", kurz(k.themen), ""]].forEach(([s, w, n], i) => {
      const x = 760 + i * 320;
      g.font = `64px ${EMOJI}`; g.fillStyle = "#fff"; g.fillText(s, x, 115);
      g.font = `800 76px ${SCHRIFT}`; g.fillText(w ?? "–", x + 85, 118);
      g.font = `700 32px ${SCHRIFT}`; g.fillStyle = "#55555d"; g.fillText(n, x + 90 + g.measureText(String(w)).width * 2.3, 118);
    });
    if (seite === "ordner") ordnerZeichnen(); else {
    // Kanäle
    const ks = kanalListe.slice().sort((a, b) => (b.gesamt || 0) - (a.gesamt || 0)).slice(0, 6);
    const etaK = (L.eta && L.eta.kanaele) || [];
    ks.forEach((kn, i) => {
      const y = 210 + i * 128;
      rrect(g, 40, y, 1230, 112, 20); g.fillStyle = "rgba(255,255,255,.035)"; g.fill();
      g.beginPath(); g.arc(105, y + 56, 40, 0, 7); g.fillStyle = kn.komplett ? "#13a36c" : "#23262b"; g.fill();
      g.font = `800 34px ${SCHRIFT}`; g.fillStyle = "#fff"; g.textAlign = "center"; g.fillText((kn.name || "?").slice(0, 2).toUpperCase(), 105, y + 68); g.textAlign = "left";
      g.font = `700 40px ${SCHRIFT}`; g.fillStyle = "#f5f5f7";
      let name = kn.name || ""; while (g.measureText(name).width > 420 && name.length > 3) name = name.slice(0, -2);
      g.fillText(name !== kn.name ? name + "…" : name, 170, y + 52);
      (kn.plattformen || []).forEach((p, j) => {
        const q = (kn.quellen || []).filter((x) => x.plattform === p), kaputt = q.length && q.every((x) => x.status === "fehler" || x.status === "gesperrt");
        const [sy, fa] = PF_SYMBOL[p] || ["•", "#999"];
        g.globalAlpha = kaputt ? 0.25 : 1; g.font = `700 32px ${SCHRIFT}`; g.fillStyle = fa; g.fillText(sy, 172 + j * 46, y + 95); g.globalAlpha = 1;
      });
      const p = kn.prozent || 0;
      g.lineCap = "round";
      rrect(g, 620, y + 44, 430, 24, 12); g.fillStyle = "#16171c"; g.fill();
      rrect(g, 620, y + 44, Math.max(24, 430 * Math.min(1, p / 100)), 24, 12); g.fillStyle = kn.komplett ? "#2ee59d" : "#ff1f3d"; g.fill();
      g.font = `800 40px ${SCHRIFT}`; g.fillStyle = "#fff";
      g.fillText(kn.komplett ? "✓" : (p < 10 ? p.toFixed(1).replace(".", ",") : Math.round(p)) + "%", 1075, y + 70);
      const e = etaK.find((x) => x.schluessel === kn.schluessel);
      if (e && e.rest_stunden && !kn.komplett) { g.font = `600 28px ${SCHRIFT}`; g.fillStyle = "#9a9aa3"; g.fillText("⏳ " + (e.rest_stunden >= 48 ? Math.round(e.rest_stunden / 24) + " T" : Math.round(e.rest_stunden) + " h"), 620, y + 104); }
      g.font = `600 28px ${SCHRIFT}`; g.fillStyle = "#9a9aa3"; g.fillText(`${kurz(kn.fertig)} / ${kurz(kn.gesamt)}`, 880, y + 104);
    });
    if (!ks.length) { g.font = `120px ${EMOJI}`; g.fillText("🔗", 560, 560); }
    // Last + Verlauf
    const x0 = 1320;
    [["CPU", L.cpu, "#ff1f3d"], ["GPU", L.gpu, "#b58cff"], ["RAM", L.ram_prozent, "#4aa8ff"]].forEach(([n, w, fa], i) => {
      const y = 215 + i * 78;
      g.font = `700 34px ${SCHRIFT}`; g.fillStyle = "#9a9aa3"; g.fillText(n, x0, y + 34);
      rrect(g, x0 + 100, y + 8, 440, 30, 15); g.fillStyle = "#16171c"; g.fill();
      if (w > 0) { rrect(g, x0 + 100, y + 8, Math.max(30, 440 * Math.min(1, w / 100)), 30, 15); g.fillStyle = fa; g.fill(); }
      g.fillStyle = "#fff"; g.font = `800 36px ${SCHRIFT}`; g.fillText(w == null ? "–" : Math.round(w) + "%", x0 + 560, y + 37);
    });
    g.font = `70px ${EMOJI}`; g.fillText("⚡", x0, 545);
    g.font = `900 100px ${SCHRIFT}`; g.fillStyle = "#2ee59d"; g.fillText(String(L.aktive_videos ?? 0), x0 + 90, 552);
    g.font = `800 50px ${SCHRIFT}`; g.fillStyle = "#55555d"; g.fillText("/ " + (L.ziel_parallel || "–"), x0 + 160 + (String(L.aktive_videos ?? 0).length - 1) * 55, 550);
    const tempo = L.eta && L.eta.videos_pro_stunde;
    if (tempo) { g.font = `50px ${EMOJI}`; g.fillText("🚀", x0 + 380, 545); g.font = `800 50px ${SCHRIFT}`; g.fillStyle = "#fff"; g.fillText(tempo + "/h", x0 + 450, 548); }
    const v = L.verlauf || [];
    rrect(g, x0, 590, 680, 300, 18); g.fillStyle = "rgba(255,255,255,.03)"; g.fill();
    if (v.length > 1) {
      const sx = 680 / (v.length - 1), maxZ = Math.max(4, ...v.map((r) => r[2] || 0));
      g.beginPath(); v.forEach((r, i) => { const x = x0 + i * sx, y = 880 - (r[1] / 100) * 270; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.strokeStyle = "#ff1f3d"; g.lineWidth = 5; g.stroke();
      g.beginPath(); v.forEach((r, i) => { const x = x0 + i * sx, y = 880 - ((r[3] || 0) / maxZ) * 270; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.strokeStyle = "#2ee59d"; g.lineWidth = 5; g.stroke();
    }
    }
    // Knöpfe
    const an = st !== "aus" && st !== "stoppt";
    if (BESUCHER) knopf("karte", 140, 1040, 64, "🕸", "#1d3a5a", false);            // Besucher: nur der Wissens-Baum
    else {
    knopf("start", 140, 1040, 64, "▶", "#ff1f3d", an && st !== "pausiert");
    knopf(st === "pausiert" ? "weiter" : "pause", 300, 1040, 64, st === "pausiert" ? "▶" : "⏸", "#b0841e", !an);
    knopf("stopp", 460, 1040, 64, "⏹", "#3a3d45", !an);
    knopf("neu", 660, 1040, 64, "➕", "#13a36c", false);
    knopf("karte", 820, 1040, 64, "🕸", "#1d3a5a", false);
    knopf("oeffnen", 980, 1040, 64, "🖥", "#2a2d35", false);
    knopf("ordner", 1200, 1040, 64, seite === "ordner" ? "🧠" : "📁", seite === "ordner" ? "#13a36c" : "#6b4a10", false);
    if (seite === "ordner") knopf("explorer", 1360, 1040, 64, "↗", "#2a2d35", false);
    }
    lw.tex.needsUpdate = true;
  }
  async function klick(uv) {
    if (fokus !== "board") return api.fokus();
    if (!uv) return;
    const x = uv.x * B, y = (1 - uv.y) * H;
    const k = knoepfe.find((k) => Math.hypot(k.x - x, k.y - y) < k.r + 10);
    if (!k) return;
    if (BESUCHER && k.id !== "karte") return fx.toast("🔒", "fehler", 1500);
    if (k.id === "neu") return anlernenZeigen();
    if (k.id === "ordner") { seite = seite === "ordner" ? "wissen" : "ordner"; if (seite === "ordner") projektordnerLaden(); return zeichnen(); }
    if (k.id === "explorer") {
      try { const r = await fetch("/api/projektordner/oeffnen", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); if (!r.ok) throw new Error(r.status); fx.toast("📁 ↗", "ok", 2000); }
      catch (e) { fx.toast("📁 ✕", "fehler", 2500); }
      return;
    }
    if (k.id === "karte") { zurueck(); return karte.umschalten(true); }
    if (k.id === "oeffnen") { zurueck(); return setTimeout(() => oeffnen("grabber"), 900); }
    try {
      const r = await fetch("/api/grabber/" + k.id, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = await r.json();
      fx.toast(d.fehler || d.meldung || "ok", d.fehler ? "fehler" : "ok", 3500);
      if (d.zustand) grabberVoll = { ...grabberVoll, ...d.zustand };
      zeichnen();
    } catch (e) { fx.toast(e.message, "fehler"); }
  }
  const api = {
    zeichnen, klick,
    fokus() {
      if (!fokus) vorFokus = { pos: ziel.pos.clone(), yaw: ziel.yaw, pitch: ziel.pitch };
      fokus = "board"; $("blase").hidden = true; $("zurueck").hidden = false;
      const abstand = Math.max(5.4, 5.4 * 1.6 / kamera.aspect);
      const pos = new THREE.Vector3(mitte.x - abstand, mitte.y, mitte.z);
      fliegen(pos, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, mitte, new THREE.Vector3(0, 1, 0))), 1.1);
    },
  };
  return api;
})();

function anlernenZeigen() {
  $("anlernen").hidden = false; $("a_feld").value = ""; setTimeout(() => $("a_feld").focus(), 50);
}
async function anlernen() {
  const text = $("a_feld").value.trim();
  if (!text) return fx.schuetteln($("a_feld"));
  try {
    const r = await fetch("/api/grabber/quelle", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, fachbereich: "", transkript: "auto" }) });
    const d = await r.json();
    if (d.fehler) throw new Error(d.fehler);
    fx.toast(d.meldung, "ok", 6000); $("anlernen").hidden = true; fx.konfetti($("a_los"));
    kanaeleLaden();
  } catch (e) { fx.schuetteln($("a_feld")); fx.toast(e.message, "fehler", 7000); }
}
$("a_los").onclick = anlernen;
$("a_feld").addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") anlernen(); if (e.key === "Escape") $("anlernen").hidden = true; });
$("anlernen").addEventListener("pointerdown", (e) => { if (e.target.id === "anlernen") $("anlernen").hidden = true; });

/* ---------- Wissens-Mindmap im Raum (aus dem Wissenskern) ---------- */
const FB_FARBE = { immobilien: "#ff1f3d", finanzen: "#2ee59d", steuern: "#ffb02e", auto: "#4aa8ff", versicherung: "#b58cff", recht: "#ff7ac6", unternehmen: "#00d4c8", allgemein: "#9a9aa3" };
const FB_SYMBOL = { immobilien: "🏠", finanzen: "💶", steuern: "🧾", auto: "🚗", versicherung: "🛡", recht: "⚖", unternehmen: "🏢", allgemein: "💡" };
const karte = (() => {
  const wurzel = new THREE.Group(); wurzel.position.set(kern.position.x, 2.75, kern.position.z); szene.add(wurzel);
  wurzel.scale.setScalar(0.001); wurzel.visible = false;
  const knoten = new Map(), kanten = [];
  const kugel = new THREE.SphereGeometry(1, 24, 16), mats = {}, halos = {};
  const mat = (f) => (mats[f] = mats[f] || new THREE.MeshStandardMaterial({ color: new THREE.Color(f).multiplyScalar(0.35), emissive: new THREE.Color(f), emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.1 }));
  const glanz = (() => { const c = leinwand(128, 128), gr = c.g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,.9)"); gr.addColorStop(0.25, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    c.g.fillStyle = gr; c.g.fillRect(0, 0, 128, 128); c.tex.needsUpdate = true; return c.tex; })();
  const haloMat = (f) => (halos[f] = halos[f] || new THREE.SpriteMaterial({ map: glanz, color: new THREE.Color(f), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const linienGeo = new THREE.BufferGeometry(); linienGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3000 * 6), 3));
  linienGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(3000 * 6), 3));
  const linien = new THREE.LineSegments(linienGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, toneMapped: false }));
  linien.frustumCulled = false; wurzel.add(linien);
  let offen = false, alpha = 0;

  function etikett(text, farbe, gross, symbol) {
    const c = leinwand(768, 112); c.g.textBaseline = "middle";
    let x = 10;
    if (symbol) { c.g.font = `80px ${EMOJI}`; c.g.fillText(symbol, 6, 60); x = 104; }
    c.g.font = `${gross ? 800 : 600} ${gross ? 62 : 52}px ${SCHRIFT}`;
    const tw = c.g.measureText(text).width;
    if (text) { rrect(c.g, x - 14, 14, tw + 28, 88, 44); c.g.fillStyle = "rgba(6,7,10,.72)"; c.g.fill(); }
    c.g.shadowColor = "#000"; c.g.shadowBlur = 8; c.g.fillStyle = farbe; c.g.fillText(text, x, 60);
    const w = Math.min(768, x + tw + 20);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: c.tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
    sp.renderOrder = 10;
    sp.center.set(0, 0.5); sp.userData.b = w / 512;
    c.tex.repeat.set(w / 768, 1);
    return sp;
  }
  function holen(id, d) {
    let k = knoten.get(id);
    if (!k) {
      const e = d.eltern && knoten.get(d.eltern);
      const w = d.winkel ?? Math.random() * Math.PI * 2, h = (Math.random() - 0.5) * 0.8;
      const abst = d.art === "fach" ? 2.4 : 0.9;
      const basis = e ? e.p : new THREE.Vector3();
      k = { id, p: basis.clone().add(new THREE.Vector3(Math.cos(w) * abst, h, Math.sin(w) * abst)), v: new THREE.Vector3(), auf: 0 };
      k.mesh = new THREE.Mesh(kugel, mat(d.farbe));
      k.halo = new THREE.Sprite(haloMat(d.farbe)); wurzel.add(k.halo);
      k.phase = Math.random() * 6.3;
      k.mesh.userData.ziel = d.art === "thema" ? { art: "thema", name: d.name, farbe: d.farbe } : { art: "kern" };
      wurzel.add(k.mesh); pickbar.push(k.mesh);
      k.schild = etikett(d.art === "wurzel" ? "" : d.name, d.art === "fach" ? d.farbe : "#e8eaed", d.art !== "thema", d.art === "fach" ? d.symbol : null);
      wurzel.add(k.schild);
      knoten.set(id, k);
    }
    Object.assign(k, d, { lebt: true });
    return k;
  }
  function setzen(themen, fbs) {
    knoten.forEach((k) => (k.lebt = false)); kanten.length = 0;
    holen("x", { art: "wurzel", name: "", r: 0.001, farbe: "#2ee59d" });
    const maxV = Math.max(1, ...themen.map((t) => t.videos)), maxG = Math.max(1, ...themen.map((t) => t.gewicht || 0));
    const fach = [...new Set(themen.map((t) => t.fachbereich || "allgemein"))];
    fach.forEach((f, i) => {
      const n = themen.filter((t) => (t.fachbereich || "allgemein") === f).length;
      holen("f:" + f, { art: "fach", name: f.toUpperCase(), eltern: "x", winkel: (i / fach.length) * Math.PI * 2, ring: i, r: 0.16 + Math.min(0.12, Math.sqrt(n) * 0.015), farbe: FB_FARBE[f] || FB_FARBE.allgemein, symbol: FB_SYMBOL[f] || "•", n });
      kanten.push(["x", "f:" + f]);
    });
    themen.forEach((t) => {
      const f = t.fachbereich || "allgemein", s = 0.5 * (t.videos / maxV) + 0.5 * ((t.gewicht || 0) / maxG);
      holen("t:" + f + ":" + t.name, { art: "thema", name: t.name, eltern: "f:" + f, r: 0.05 + s * 0.1, s, farbe: FB_FARBE[f] || FB_FARBE.allgemein });
      kanten.push(["f:" + f, "t:" + f + ":" + t.name]);
    });
    knoten.forEach((k, id) => {
      if (k.lebt) return;
      wurzel.remove(k.mesh, k.schild, k.halo); pickbar.splice(pickbar.indexOf(k.mesh), 1); k.schild.material.map.dispose(); k.schild.material.dispose(); knoten.delete(id);
    });
    alpha = Math.max(alpha, 0.5);
  }
  function simulieren() {
    if (alpha < 0.004) return;
    const ks = [...knoten.values()], d = new THREE.Vector3();
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j];
      d.subVectors(b.p, a.p); const l2 = Math.max(0.04, d.lengthSq());
      const f = ((a.art === "fach" && b.art === "fach") ? 1.6 : a.art === "thema" && b.art === "thema" ? 0.05 : 0.16) / l2 * alpha;
      d.normalize().multiplyScalar(f); a.v.sub(d); b.v.add(d);
    }
    for (const [ia, ib] of kanten) {
      const a = knoten.get(ia), b = knoten.get(ib); if (!a || !b) continue;
      const soll = b.art === "fach" ? 1.7 + Math.sqrt(b.n || 1) * 0.08 : 0.45 + b.r * 3;
      d.subVectors(b.p, a.p); const l = d.length() || 0.01; d.multiplyScalar(((l - soll) / l) * 0.04 * alpha);
      b.v.sub(d); if (a.art !== "wurzel") a.v.addScaledVector(d, 0.3);
    }
    for (const k of ks) {
      if (k.art === "wurzel") { k.p.set(0, 0, 0); k.v.set(0, 0, 0); continue; }
      if (k.art === "fach") {                           // Fachbereiche: fester Ring um den Kern
        const soll = new THREE.Vector3(Math.cos(k.winkel) * 2.9, (k.ring % 2 ? 0.55 : -0.15), Math.sin(k.winkel) * 2.2);
        k.p.lerp(soll, 0.08); k.v.set(0, 0, 0); continue;
      }
      k.v.y -= k.p.y * 0.02 * alpha;                     // flach halten: passt unter die Decke
      k.v.multiplyScalar(0.8); k.p.add(k.v);
      if (k.art === "thema") {                          // Themen bleiben als Wolke bei ihrem Fachbereich
        const e = knoten.get(k.eltern);
        if (e) { d.subVectors(k.p, e.p); const l = d.length(), max = 0.7 + Math.sqrt(e.n || 1) * 0.14; if (l > max) k.p.copy(e.p).addScaledVector(d, max / l); }
      }
      const hor = Math.hypot(k.p.x, k.p.z); if (hor > 4) { k.p.x *= 4 / hor; k.p.z *= 4 / hor; }
      k.p.y = Math.max(-1.7, Math.min(1.5, k.p.y));
    }
    alpha *= 0.985;
  }
  function zeichnen(dt, t) {
    const soll = offen ? 1 : 0;
    const s = wurzel.scale.x + (soll - wurzel.scale.x) * Math.min(1, dt * 3.5);
    wurzel.scale.setScalar(Math.max(0.001, s)); wurzel.visible = s > 0.01;
    if (!wurzel.visible) return;
    simulieren(); simulieren();
    wurzel.rotation.y += dt * 0.035;
    const pos = linienGeo.attributes.position.array, col = linienGeo.attributes.color.array, c = new THREE.Color();
    let n = 0;
    for (const [ia, ib] of kanten) {
      const a = knoten.get(ia), b = knoten.get(ib); if (!a || !b || n >= 3000) continue;
      pos.set([a.p.x, a.p.y, a.p.z, b.p.x, b.p.y, b.p.z], n * 6);
      c.set(b.farbe).multiplyScalar(b.art === "fach" ? 1 : 0.55 * Math.min(1, b.auf));
      col.set([c.r, c.g, c.b, c.r, c.g, c.b], n * 6); n++;
    }
    linienGeo.setDrawRange(0, n * 2); linienGeo.attributes.position.needsUpdate = true; linienGeo.attributes.color.needsUpdate = true;
    for (const k of knoten.values()) {
      k.auf = Math.min(1, k.auf + dt * 1.1);
      const blitz = k.blitz ? Math.max(0, k.blitz -= dt) : 0;
      const u = k.auf, feder = u >= 1 ? 1 : 1 + Math.sin(u * Math.PI * 2.5) * Math.exp(-u * 4) * 0.9 - Math.exp(-u * 7) ;
      const r = k.r * Math.max(0, feder) * (1 + blitz * 0.8);
      const schweben = Math.sin(t * 0.9 + (k.phase || 0)) * (k.art === "thema" ? 0.035 : 0.02);
      k.mesh.position.set(k.p.x, k.p.y + schweben, k.p.z); k.mesh.scale.setScalar(Math.max(0.0001, r));
      k.mesh.rotation.y += dt * 0.4;
      if (k.halo) {
        k.halo.visible = k.art !== "wurzel" && r > 0.001;
        k.halo.position.copy(k.mesh.position);
        const atem = 1 + Math.sin(t * 1.8 + (k.phase || 0)) * 0.12 + blitz * 2.2;
        k.halo.scale.setScalar(r * 4.2 * atem);
        k.halo.material.opacity = 0.5;
      }
      const zeigeSchild = k.art === "fach" || (k.s || 0) > 0.18 || blitz > 0 || markiert === k.id;
      k.schild.visible = zeigeSchild && k.art !== "wurzel";
      if (k.schild.visible) {
        const h = k.art === "fach" ? 0.3 : 0.13 + (k.s || 0) * 0.09;
        const sb = h * (512 / 112) * k.schild.userData.b;
        k.schild.scale.set(sb, h, 1);
        k.schild.center.set(-(r * 1.15 + 0.05) / sb, 0.5);          // bildschirmfest rechts neben der Kugel, nie hindurch
        k.schild.position.copy(k.mesh.position);
      }
    }
  }
  let markiert = null;
  return {
    setzen, zeichnen,
    offen: () => offen,
    umschalten(an, hin = true) {
      offen = an === undefined ? !offen : an;
      if (offen && hin) { alpha = Math.max(alpha, 0.3); if (!fokus) { const p = wurzel.position; hingehen({ x: p.x + 4.8, z: p.z + 3.2 }); ziel_ausrichten(p); } }
    },
    blitzen(thema) { for (const k of knoten.values()) if (k.art === "thema" && k.name.toLowerCase() === String(thema).toLowerCase()) k.blitz = 1.6; },
    markieren(id) { markiert = id; },
  };
})();
function ziel_ausrichten(p) {
  const dx = p.x - ziel.pos.x, dz = p.z - ziel.pos.z;
  ziel.yaw = Math.atan2(-dx, -dz); ziel.pitch = 0.08;
}

async function themaZeigen(t) {
  const bl = $("wissen_blase"), k = t.objekt.getWorldPosition(new THREE.Vector3());
  bl.dataset.welt = JSON.stringify([k.x, k.y, k.z]);
  bl.style.setProperty("--f", t.farbe);
  $("w_titel").textContent = t.name; $("w_liste").innerHTML = "<li class='fx-skelett'></li><li class='fx-skelett'></li>";
  bl.hidden = false;
  try {
    const d = await (await fetch("/api/grabber/suche?q=" + encodeURIComponent(t.name))).json();
    const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const w = (d.wissen || []).slice(0, 5).map((x) => `<li><i class="typ ${esc(x.typ)}"></i>${x.typ === "kennzahl" && x.wert != null ? `<b>${Number(x.wert).toLocaleString("de-DE")} ${esc(x.einheit || "")}</b> ` : ""}${esc(x.inhalt)}</li>`);
    $("w_liste").innerHTML = w.join("") || "<li>∅</li>";
    $("w_mehr").href = "/ui/grabber.html#mindmap";
  } catch (e) { $("w_liste").innerHTML = "<li>∅</li>"; }
}
function wissenBlaseZu() { $("wissen_blase").hidden = true; }

async function grabberLaden(voll) {
  try {
    const r = await fetch("/api/grabber" + (voll ? "" : "?kurz=1")); if (!r.ok) return;
    const z = await r.json();
    grabberVoll = { ...(grabberVoll || {}), ...z };
    if (z.themen) karte.setzen(z.themen, z.fachbereiche);
    (z.neu_gelernt || []).forEach((w) => { if (w.id > (grabberLaden.max || 0) && grabberLaden.max) karte.blitzen(w.thema); });
    grabberLaden.max = Math.max(grabberLaden.max || 0, ...(z.neu_gelernt || []).map((w) => w.id));
    board.zeichnen();
  } catch (e) { /* XENON startet noch */ }
}
async function kanaeleLaden() {
  try { const r = await fetch("/api/grabber/kanaele"); if (r.ok) { kanalListe = await r.json(); board.zeichnen(); } } catch (e) { /* alt */ }
}

/* ---------- Präsentationsraum (Nebenraum vorne links: langer Tisch, großes Board zum Pitchen) ---------- */
const PRAES = { x0: RAUM.x0, x1: 1, z0: 13, z1: RAUM.z1, tuer: [-1.7, -0.2] };
const praesentation = (() => {
  const { x0, x1, z0, z1 } = PRAES, h = HOEHE;
  const glas = new THREE.MeshStandardMaterial({ color: 0x3a4a5a, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.9, depthWrite: false });
  // Glaswand zum Büro mit Türöffnung, Seitenwand
  const [t0, t1] = PRAES.tuer;
  const w1 = new THREE.Mesh(new THREE.PlaneGeometry(t0 - x0, h), glas); w1.position.set((x0 + t0) / 2, h / 2, z0); szene.add(w1);
  const w2 = new THREE.Mesh(new THREE.PlaneGeometry(x1 - t1, h), glas); w2.position.set((t1 + x1) / 2, h / 2, z0); szene.add(w2);
  const w3 = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, h), glas); w3.rotation.y = Math.PI / 2; w3.position.set(x1, h / 2, (z0 + z1) / 2); szene.add(w3);
  szene.add(setze(box(t1 - t0, h - 2.5, 0.1, glas, 0), (t0 + t1) / 2, 2.5 + (h - 2.5) / 2, z0));
  for (const x of [x0, t0, t1, x1]) szene.add(setze(box(0.07, h, 0.07, M.dunkel, 0), x, h / 2, z0));
  for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 3) szene.add(setze(box(0.07, h, 0.07, M.dunkel, 0), x1, h / 2, z));
  szene.add(setze(box(x1 - x0, 0.05, 0.05, leucht("#ffb02e", 2.2), 0), (x0 + x1) / 2, 2.52, z0 + 0.02));
  // Teppich
  const teppich = setze(box(x1 - x0 - 0.6, 0.012, z1 - z0 - 0.8, new THREE.MeshStandardMaterial({ color: 0x1b1712, roughness: 1 }), 0), (x0 + x1) / 2, 0.006, (z0 + z1) / 2);
  teppich.receiveShadow = true; szene.add(teppich);
  // Langer Tisch mit Stühlen
  const mz = (z0 + z1) / 2, tx0 = x0 + 3.6, tx1 = x1 - 1.6, tl = tx1 - tx0, tm = (tx0 + tx1) / 2;
  const platte = setze(box(tl, 0.07, 1.5, new THREE.MeshStandardMaterial({ color: 0x1a1a1f, roughness: 0.25, metalness: 0.4 }), 0.03), tm, 0.76, mz); szene.add(platte);
  szene.add(setze(box(tl - 0.2, 0.012, 0.05, leucht("#ffb02e", 2), 0), tm, 0.8, mz));
  for (const x of [tx0 + 0.5, tx1 - 0.5]) szene.add(setze(box(0.12, 0.72, 1.1, M.metall, 0.02), x, 0.38, mz));
  const stuhl = (x, z, dreh) => {
    const g = new THREE.Group();
    g.add(setze(box(0.5, 0.08, 0.5, M.stoff, 0.04), 0, 0.48, 0));
    g.add(setze(box(0.5, 0.62, 0.08, M.stoff, 0.04), 0, 0.82, 0.22));
    g.add(setze(zyl(0.03, 0.03, 0.44, M.metall), 0, 0.23, 0));
    g.add(setze(zyl(0.25, 0.25, 0.03, M.metall), 0, 0.02, 0));
    g.position.set(x, 0, z); g.rotation.y = dreh; szene.add(g);
  };
  const n = Math.max(3, Math.floor(tl / 1.15));
  for (let i = 0; i < n; i++) { const x = tx0 + 0.6 + (i * (tl - 1.2)) / (n - 1); stuhl(x, mz - 1.15, Math.PI); stuhl(x, mz + 1.15, 0); }
  stuhl(tx1 + 0.85, mz, -Math.PI / 2);
  // Großes Board am Kopfende
  const B = 1920, H = 1080, lw = leinwand(B, H), g = lw.g;
  const breite = 5.6, hoehe = (breite * H) / B, mitte = new THREE.Vector3(x0 + 0.45, 2.05, mz);
  szene.add(setze(box(0.14, hoehe + 0.2, breite + 0.2, M.dunkel, 0.04), mitte.x - 0.05, mitte.y, mitte.z));
  szene.add(setze(box(0.5, 0.04, 2.2, M.metall, 0.01), mitte.x + 0.1, 0.02, mitte.z));
  const flaeche = new THREE.Mesh(new THREE.PlaneGeometry(breite, hoehe), new THREE.MeshBasicMaterial({ map: lw.tex, toneMapped: false }));
  flaeche.rotation.y = Math.PI / 2; flaeche.position.set(mitte.x + 0.03, mitte.y, mitte.z); szene.add(flaeche);
  flaeche.userData.ziel = { art: "praesentation" }; pickbar.push(flaeche);
  const licht = new THREE.PointLight(0xffb02e, 2.2, 8, 2); licht.position.set(mitte.x + 2, 2.4, mz); szene.add(licht);
  const decke = new THREE.SpotLight(0xfff0dd, 6, 9, 0.9, 0.6, 1.6); decke.position.set(tm, HOEHE - 0.2, mz); decke.target.position.set(tm, 0.7, mz); szene.add(decke, decke.target);
  pflanze(x0 + 0.8, z1 - 0.8, 1.2); pflanze(x1 - 0.7, z1 - 0.8, 1.0);
  // Folien: Logo → Seite der Webseite → Mitarbeiter am Tisch (passiv, später: Beratung)
  let folie = 0, folieT = 0;
  function zeichnen() {
    const grad = g.createLinearGradient(0, 0, B, H); grad.addColorStop(0, "#120d06"); grad.addColorStop(1, "#050507");
    g.fillStyle = grad; g.fillRect(0, 0, B, H);
    g.fillStyle = "#ffb02e"; g.fillRect(0, 0, B, 10);
    g.textAlign = "center"; g.textBaseline = "middle";
    if (folie === 0) {
      g.font = `900 260px ${SCHRIFT}`; g.shadowColor = "#ff1f3d"; g.shadowBlur = 50; g.fillStyle = "#ff1f3d"; g.fillText("X", B / 2 - 330, H / 2 - 40);
      g.shadowColor = "rgba(255,255,255,.5)"; g.fillStyle = "#f5f5f7"; g.fillText("ENON", B / 2 + 130, H / 2 - 40); g.shadowBlur = 0;
      g.font = `110px ${EMOJI}`; ["📰", "🏠", "🚗", "🧠"].forEach((s, i) => g.fillText(s, B / 2 - 330 + i * 220, H / 2 + 230));
    } else if (folie === 1) {
      g.font = `200px ${EMOJI}`; g.fillText("📰", B / 2, H / 2 - 150);
      g.font = `800 90px ${SCHRIFT}`; g.fillStyle = "#f5f5f7"; g.fillText("financial-awareness", B / 2, H / 2 + 60);
      rrect(g, B / 2 - 520, H / 2 + 160, 1040, 30, 15); g.fillStyle = "#23262b"; g.fill();
      rrect(g, B / 2 - 520, H / 2 + 160, 1040 * 0.35, 30, 15); g.fillStyle = "#ffb02e"; g.fill();
    } else {
      const ids = Object.keys(plaetze);
      g.font = `150px ${EMOJI}`;
      ids.forEach((id, i) => { const x = B / 2 + (i - (ids.length - 1) / 2) * 300; g.beginPath(); g.arc(x, H / 2 - 40, 120, 0, 7); g.fillStyle = "rgba(255,255,255,.05)"; g.fill(); g.fillText(plaetze[id].rolle.symbol, x, H / 2 - 30); });
      g.font = `90px ${EMOJI}`; g.fillText("💬", B / 2, H / 2 + 220);
    }
    g.textAlign = "left"; g.textBaseline = "alphabetic";
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(B / 2 - 40 + i * 40, H - 50, 10, 0, 7); g.fillStyle = i === folie ? "#ffb02e" : "#3a3d45"; g.fill(); }
    lw.tex.needsUpdate = true;
  }
  zeichnen();
  return {
    takt(dt) { folieT += dt; if (folieT > 9) { folieT = 0; folie = (folie + 1) % 3; zeichnen(); } },
    weiter() { folieT = 0; folie = (folie + 1) % 3; zeichnen(); },
    fokus() {
      if (!fokus) vorFokus = { pos: ziel.pos.clone(), yaw: ziel.yaw, pitch: ziel.pitch };
      fokus = "praesentation"; $("blase").hidden = true; $("zurueck").hidden = false;
      const pos = new THREE.Vector3(tx1 + 0.85, 1.75, mz);
      fliegen(pos, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, mitte, new THREE.Vector3(0, 1, 0))), 1.4);
    },
  };
})();

/* ---------- Immobilien-Raum (Nebenraum vorne rechts): Einstellungswand + großer Monitor für den laufenden Lauf ---------- */
const IMMO = { x0: 1, x1: RAUM.x1, z0: 13, z1: RAUM.z1, tuer: [3.2, 4.8] };
let immoStand = null;
const immoRaum = (() => {
  const { x0, x1, z0, z1 } = IMMO, h = HOEHE, rot = "#ff1f3d";
  const glas = new THREE.MeshStandardMaterial({ color: 0x4a2a30, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.9, depthWrite: false });
  const [t0, t1] = IMMO.tuer;
  const w1 = new THREE.Mesh(new THREE.PlaneGeometry(t0 - x0, h), glas); w1.position.set((x0 + t0) / 2, h / 2, z0); szene.add(w1);
  const w2 = new THREE.Mesh(new THREE.PlaneGeometry(x1 - t1, h), glas); w2.position.set((t1 + x1) / 2, h / 2, z0); szene.add(w2);
  szene.add(setze(box(t1 - t0, h - 2.5, 0.1, glas, 0), (t0 + t1) / 2, 2.5 + (h - 2.5) / 2, z0));
  for (const x of [t0, t1, x1]) szene.add(setze(box(0.07, h, 0.07, M.dunkel, 0), x, h / 2, z0));
  szene.add(setze(box(x1 - x0, 0.05, 0.05, leucht(rot, 2.2), 0), (x0 + x1) / 2, 2.52, z0 + 0.02));
  const teppich = setze(box(x1 - x0 - 0.6, 0.012, z1 - z0 - 0.8, new THREE.MeshStandardMaterial({ color: 0x1c1012, roughness: 1 }), 0), (x0 + x1) / 2, 0.006, (z0 + z1) / 2);
  teppich.receiveShadow = true; szene.add(teppich);
  // Symbol über der Tür
  const tuerS = leinwand(256, 256); tuerS.g.font = `190px ${EMOJI}`; tuerS.g.textAlign = "center"; tuerS.g.textBaseline = "middle"; tuerS.g.fillText("🏠", 128, 140); tuerS.tex.needsUpdate = true;
  const tuerSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tuerS.tex, transparent: true, toneMapped: false })); tuerSp.scale.set(0.55, 0.55, 1); tuerSp.position.set((t0 + t1) / 2, 2.85, z0 - 0.1); szene.add(tuerSp);

  // Einstellungswand (rechte Außenwand, innen)
  const WB = 2048, WH = 1152, wl = leinwand(WB, WH), wg = wl.g;
  const wBreite = 6.4, wHoehe = (wBreite * WH) / WB, wMitte = new THREE.Vector3(x1 - 0.07, 2.15, (z0 + z1) / 2);
  szene.add(setze(box(0.08, wHoehe + 0.16, wBreite + 0.16, M.dunkel, 0.03), wMitte.x + 0.02, wMitte.y, wMitte.z));
  const wand = new THREE.Mesh(new THREE.PlaneGeometry(wBreite, wHoehe), new THREE.MeshBasicMaterial({ map: wl.tex, toneMapped: false }));
  wand.rotation.y = -Math.PI / 2; wand.position.copy(wMitte).x -= 0.03; szene.add(wand);
  wand.userData.ziel = { art: "immowand" }; pickbar.push(wand);
  // Großer Monitor (Rückseite zur Stadt, Blick zur Tür)
  const MB = 1920, MH = 1080, ml = leinwand(MB, MH), mg = ml.g;
  const mBreite = 4.4, mHoehe = (mBreite * MH) / MB, mMitte = new THREE.Vector3((x0 + x1) / 2 - 1.2, 1.95, z1 - 0.9);
  const mon = new THREE.Group(); mon.position.copy(mMitte); mon.rotation.y = Math.PI; szene.add(mon);
  mon.add(setze(box(mBreite + 0.18, mHoehe + 0.18, 0.12, M.dunkel, 0.04), 0, 0, -0.07));
  mon.add(setze(box(0.14, mMitte.y, 0.14, M.metall, 0.02), 0, -mMitte.y / 2 - mHoehe / 2 + 0.2, -0.1));
  mon.add(setze(box(1.4, 0.05, 0.7, M.metall, 0.02), 0, -mMitte.y + 0.03, -0.1));
  const schirm = new THREE.Mesh(new THREE.PlaneGeometry(mBreite, mHoehe), new THREE.MeshBasicMaterial({ map: ml.tex, toneMapped: false }));
  schirm.position.z = 0.0; mon.add(schirm);
  schirm.userData.ziel = { art: "immomonitor" }; pickbar.push(schirm);
  const monLicht = new THREE.PointLight(0xff1f3d, 1.6, 7, 2); monLicht.position.set(mMitte.x, 2, mMitte.z - 1.6); szene.add(monLicht);
  // Sitzgruppe vor dem Monitor
  sofa(mMitte.x, mMitte.z - 3.4); 
  pflanze(x1 - 0.7, z1 - 0.7, 1.2); pflanze(x0 + 0.7, z1 - 0.7, 1.0);

  const kachel = (g, x, y, b, hh, sym, wert, farbe = "#f5f5f7", aus = false) => {
    rrect(g, x, y, b, hh, 26); g.fillStyle = aus ? "rgba(255,255,255,.02)" : "rgba(255,255,255,.05)"; g.fill();
    g.globalAlpha = aus ? 0.35 : 1;
    g.font = `${Math.round(hh * 0.42)}px ${EMOJI}`; g.textBaseline = "middle"; g.fillText(sym, x + 26, y + hh / 2 + 4);
    g.font = `800 ${Math.round(hh * 0.4)}px ${SCHRIFT}`; g.fillStyle = farbe;
    let t = String(wert ?? "–"); while (g.measureText(t).width > b - hh * 0.62 - 36 && t.length > 2) t = t.slice(0, -2) + "…";
    g.fillText(t, x + 26 + hh * 0.62, y + hh / 2 + 4); g.globalAlpha = 1; g.textBaseline = "alphabetic";
  };
  const leer = (g, B, H, farbe) => {
    g.textAlign = "center"; g.font = `260px ${EMOJI}`; g.globalAlpha = 0.45; g.fillText("📁", B / 2, H / 2 + 60); g.globalAlpha = 1;
    g.font = `900 160px ${SCHRIFT}`; g.fillStyle = farbe; g.fillText("?", B / 2 + 170, H / 2 + 140); g.textAlign = "left";
  };
  function wandZeichnen() {
    const d = immoStand || {}, g = wg;
    const grad = g.createLinearGradient(0, 0, WB, WH); grad.addColorStop(0, "#14080a"); grad.addColorStop(1, "#050507");
    g.fillStyle = grad; g.fillRect(0, 0, WB, WH); g.fillStyle = rot; g.fillRect(0, 0, WB, 10);
    g.font = `100px ${EMOJI}`; g.fillText("⚙", 50, 130); g.font = `100px ${EMOJI}`; g.fillText("🏠", 170, 130);
    if (!d.projekt) { leer(g, WB, WH, rot); wl.tex.needsUpdate = true; return; }
    const pn = typeof d.projekt === "object" ? d.projekt.name : d.projekt;
    g.font = `800 72px ${SCHRIFT}`; g.fillStyle = "#f5f5f7"; g.fillText("📂 " + (pn || ""), 320, 118);
    const ge = d.gebiet || {}, o = d.optionen || {}, a = d.annahmen || {};
    const ort = ge.name || ge.stadt || ge.ort || [ge.plz, ge.radius_km && ge.radius_km + " km"].filter(Boolean).join(" · ") || "–";
    kachel(g, 50, 200, 920, 150, "📍", ort, "#fff");
    kachel(g, 50, 380, 440, 150, d.typ === "haus" ? "🏡" : "🏢", (d.typen || {})[d.typ] || d.typ);
    kachel(g, 530, 380, 440, 150, "🔑", o.mieten ? "✓" : "✕", o.mieten ? "#2ee59d" : "#55555d");
    kachel(g, 50, 560, 440, 150, "📄", o.seiten); kachel(g, 530, 560, 440, 150, "🔍", o.exposes);
    kachel(g, 1030, 200, 460, 150, "💶", a.ek_modus === "betrag" ? kurz(a.ek_betrag) + " €" : (a.ek_quote ?? "–") + " %");
    kachel(g, 1530, 200, 460, 150, "🏦", (a.zins ?? "–") + " %");
    kachel(g, 1030, 380, 460, 150, "📉", (a.tilgung ?? "–") + " %");
    kachel(g, 1530, 380, 460, 150, "🗺", a.land || "–");
    // Portale als Lampen
    (d.portale || []).forEach((p, i) => {
      const x = 1030 + (i % 3) * 320, y = 590 + Math.floor(i / 3) * 120;
      const f = p.gesperrt ? "#ffb02e" : p.nutzbar ? "#2ee59d" : "#55555d";
      rrect(g, x, y, 300, 96, 48); g.fillStyle = "rgba(255,255,255,.04)"; g.fill();
      g.beginPath(); g.arc(x + 48, y + 48, 18, 0, 7); g.fillStyle = f; g.shadowColor = f; g.shadowBlur = p.nutzbar ? 24 : 0; g.fill(); g.shadowBlur = 0;
      g.font = `700 34px ${SCHRIFT}`; g.fillStyle = p.nutzbar ? "#f5f5f7" : "#77777f"; let n = p.name; while (g.measureText(n).width > 210 && n.length > 3) n = n.slice(0, -1);
      g.fillText(n, x + 84, y + 60);
    });
    // Knopf: Einstellungen bearbeiten
    g.beginPath(); g.arc(WB - 130, WH - 120, 70, 0, 7); g.fillStyle = rot; g.fill();
    g.font = `70px ${EMOJI}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.fillText("✎", WB - 130, WH - 115); g.textAlign = "left"; g.textBaseline = "alphabetic";
    wl.tex.needsUpdate = true;
  }
  let laufT = 0;
  function monitorZeichnen() {
    const d = immoStand || {}, g = mg;
    g.fillStyle = "#060607"; g.fillRect(0, 0, MB, MH); g.fillStyle = rot; g.fillRect(0, 0, MB, 10);
    if (!d.projekt) { leer(g, MB, MH, rot); ml.tex.needsUpdate = true; return; }
    const st = d.status || "aus", an = st === "laeuft";
    const f = an ? rot : st === "pausiert" ? "#ffb02e" : "#55555d";
    g.beginPath(); g.arc(90, 90, 34, 0, 7); g.fillStyle = f; g.shadowColor = f; g.shadowBlur = an ? 40 : 0; g.fill(); g.shadowBlur = 0;
    g.font = `800 64px ${SCHRIFT}`; g.fillStyle = "#f5f5f7";
    const min = Math.round((d.dauer || 0) / 60); g.fillText("⏱ " + (min >= 60 ? Math.floor(min / 60) + " h " + (min % 60) : min) + " min", 160, 112);
    const db = d.db || {}, z = d.zaehler || {};
    [["🏠", db.kauf], ["🔑", db.miete], ["⭐", db.gemerkt]].forEach(([s, w], i) => {
      const x = 80 + i * 600;
      g.font = `120px ${EMOJI}`; g.fillText(s, x, 340);
      g.font = `900 150px ${SCHRIFT}`; g.fillStyle = "#fff"; g.fillText(kurz(w || 0), x + 160, 350); g.fillStyle = "#f5f5f7";
    });
    // Abrufe als Balken
    const ab = d.abruf || {}, summe = Math.max(1, (ab.direkt || 0) + (ab.browser || 0) + (ab.fehler || 0));
    let x = 80; [["direkt", "#2ee59d"], ["browser", "#4aa8ff"], ["fehler", rot]].forEach(([k, fa]) => {
      const b = 1760 * ((ab[k] || 0) / summe); if (b < 2) return; rrect(g, x, 430, b, 40, 20); g.fillStyle = fa; g.fill(); x += b;
    });
    if (x === 80) { rrect(g, 80, 430, 1760, 40, 20); g.fillStyle = "#16171c"; g.fill(); }
    // Zähler je Portal / neu
    const zs = Object.entries(z).filter(([, w]) => typeof w === "number").slice(0, 8);
    zs.forEach(([k, w], i) => { const xx = 80 + (i % 4) * 450, yy = 540 + Math.floor(i / 4) * 130;
      rrect(g, xx, yy, 420, 110, 22); g.fillStyle = "rgba(255,255,255,.04)"; g.fill();
      g.font = `600 34px ${SCHRIFT}`; g.fillStyle = "#9a9aa3"; let n = k; while (g.measureText(n).width > 230 && n.length > 3) n = n.slice(0, -1); g.fillText(n, xx + 24, yy + 66);
      g.font = `800 56px ${SCHRIFT}`; g.fillStyle = "#fff"; g.textAlign = "right"; g.fillText(kurz(w), xx + 396, yy + 74); g.textAlign = "left"; });
    // Lauf-Puls
    if (an) { laufT += 0.08; for (let i = 0; i < 24; i++) { const h = 30 + Math.abs(Math.sin(laufT * 2 + i * 0.6)) * 110; rrect(g, 80 + i * 74, MH - 60 - h, 50, h, 12); g.fillStyle = rot; g.globalAlpha = 0.25 + (h / 140) * 0.6; g.fill(); } g.globalAlpha = 1; }
    else { g.font = `120px ${EMOJI}`; g.globalAlpha = 0.3; g.fillText("💤", MB / 2 - 60, MH - 90); g.globalAlpha = 1; }
    ml.tex.needsUpdate = true;
  }
  wandZeichnen(); monitorZeichnen();
  const api = {
    zeichnen() { wandZeichnen(); monitorZeichnen(); },
    takt() { if (immoStand && immoStand.status === "laeuft") monitorZeichnen(); },
    fokus(was) {
      if (!fokus) vorFokus = { pos: ziel.pos.clone(), yaw: ziel.yaw, pitch: ziel.pitch };
      fokus = "immoraum"; $("blase").hidden = true; $("zurueck").hidden = false;
      let pos, auf;
      if (was === "wand") { auf = wMitte.clone(); pos = new THREE.Vector3(wMitte.x - Math.max(4.6, 4.6 * 1.6 / kamera.aspect), wMitte.y, wMitte.z); }
      else { auf = mMitte.clone(); pos = new THREE.Vector3(mMitte.x, mMitte.y, mMitte.z - Math.max(3.6, 3.6 * 1.6 / kamera.aspect)); }
      fliegen(pos, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, auf, new THREE.Vector3(0, 1, 0))), 1.3);
    },
    wandKlick(uv) {
      if (fokus !== "immoraum") return api.fokus("wand");
      if (!uv) return;
      const x = uv.x * WB, y = (1 - uv.y) * WH;
      if (!immoStand || !immoStand.projekt) return schrankOeffnen("immo");
      if (Math.hypot(x - (WB - 130), y - (WH - 120)) < 90) { zurueck(); setTimeout(() => oeffnen("immobiliensucher"), 900); }
    },
  };
  return api;
})();
function immoKarteOeffnen() {            // Hineinfliegen in den Monitor → neue Immobilienkarte (Zurück: ⌂ auf der Karte)
  const m = daten.immobiliensucher, url = (m && m.werkzeug) || "/ui/immo/index.html";
  sessionStorage.setItem("xenon_aus_bildschirm", "immobiliensucher");
  $("vorhang").classList.add("an");
  setTimeout(() => { location.href = url; }, 350);
}
async function immoLaden() {
  if (BESUCHER) return;
  try { const r = await fetch("/api/immo"); if (!r.ok) return; const d = await r.json(); const neu = JSON.stringify([d.status, d.projekt, d.db, d.zaehler, d.abruf, d.gebiet, d.optionen, d.annahmen, d.typ, d.portale, Math.round((d.dauer || 0) / 60)]);
    immoStand = d; if (neu !== immoLaden.alt) { immoLaden.alt = neu; immoRaum.zeichnen(); } } catch (e) { /* alt */ }
}

/* ---------- KI-Lager neben dem Data Grabber: Ollama mit den KIs, Datenpunkte fließen hinein und heraus ---------- */
const kiLager = (() => {
  const gp = ROLLEN.grabber.platz, mitte = new THREE.Vector3(gp[0] + 3.15, 0, gp[1] - 0.55);
  const gruppe = new THREE.Group(); gruppe.position.copy(mitte); szene.add(gruppe);
  const B = 1.8, T = 1.2, H = 1.45;
  gruppe.add(setze(box(B + 0.1, 0.12, T + 0.1, M.dunkel, 0.03), 0, 0.06, 0));
  const glas = new THREE.Mesh(new THREE.BoxGeometry(B, H, T), new THREE.MeshStandardMaterial({ color: 0x1a2a3a, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.8, depthWrite: false }));
  glas.position.y = 0.12 + H / 2; gruppe.add(glas);
  const kanten = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(B, H, T)), new THREE.LineBasicMaterial({ color: 0x2ee59d, transparent: true, opacity: 0.55 }));
  kanten.position.copy(glas.position); gruppe.add(kanten);
  gruppe.add(setze(box(B + 0.1, 0.06, T + 0.1, M.dunkel, 0.02), 0, 0.12 + H + 0.03, 0));
  // Ollama-Block hinten in der Mitte
  const ollama = setze(box(0.5, 0.9, 0.36, M.dunkel, 0.04), 0, 0.12 + 0.45, -0.3); gruppe.add(ollama);
  const ol = leinwand(256, 256); ol.g.font = `170px ${EMOJI}`; ol.g.textAlign = "center"; ol.g.textBaseline = "middle"; ol.g.fillText("🦙", 128, 140); ol.tex.needsUpdate = true;
  const olBild = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), new THREE.MeshBasicMaterial({ map: ol.tex, transparent: true, toneMapped: false }));
  olBild.position.set(0, 0.12 + 0.62, -0.115); gruppe.add(olBild);
  const olLed = setze(box(0.4, 0.02, 0.01, leucht("#2ee59d", 3), 0), 0, 0.12 + 0.2, -0.115); gruppe.add(olLed);
  // Zwei Plätze für KIs (es können mehr werden)
  const PL = [[-0.52, 0.22], [0.52, 0.22], [-0.52, -0.2], [0.52, -0.2]];
  const kis = [];
  function kiBauen(i) {
    const [x, z] = PL[i % PL.length], k = { gruppe: new THREE.Group() };
    k.gruppe.position.set(x, 0.12, z); gruppe.add(k.gruppe);
    k.gruppe.add(setze(zyl(0.16, 0.2, 0.22, M.dunkel, 24), 0, 0.11, 0));
    k.ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 8, 40), new THREE.MeshBasicMaterial({ color: 0x2ee59d, toneMapped: false }));
    k.ring.rotation.x = Math.PI / 2; k.ring.position.y = 0.23; k.gruppe.add(k.ring);
    k.kugel = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 2), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0x2ee59d, emissiveIntensity: 1.2, roughness: 0.3, flatShading: true }));
    k.kugel.position.y = 0.48; k.gruppe.add(k.kugel);
    k.netz = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshBasicMaterial({ color: 0x2ee59d, wireframe: true, transparent: true, opacity: 0.35, toneMapped: false }));
    k.netz.position.y = 0.48; k.gruppe.add(k.netz);
    const lw = leinwand(512, 192); k.schild = lw;
    k.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: lw.tex, transparent: true, toneMapped: false, depthTest: false }));
    k.sprite.scale.set(0.7, 0.26, 1); k.sprite.position.y = 0.86; k.gruppe.add(k.sprite);
    // Leitung vom Ollama-Block
    const kurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.6, -0.12), new THREE.Vector3(x * 0.6, 0.9, z), new THREE.Vector3(x, 0.6, z));
    k.leitung = new THREE.Mesh(new THREE.TubeGeometry(kurve, 16, 0.008, 6), new THREE.MeshBasicMaterial({ color: 0x2ee59d, transparent: true, opacity: 0.35, toneMapped: false }));
    gruppe.add(k.leitung);
    k.gruppe.traverse((o) => { if (o.isMesh) { o.userData.ziel = { art: "kilager" }; pickbar.push(o); } });
    kis.push(k); return k;
  }
  [glas, ollama].forEach((o) => { o.userData.ziel = { art: "kilager" }; pickbar.push(o); });
  // Schild oben
  const titel = leinwand(640, 176); titel.g.font = `90px ${EMOJI}`; titel.g.textBaseline = "middle"; titel.g.fillText("🦙", 20, 70);
  titel.g.font = `800 70px ${SCHRIFT}`; titel.g.fillStyle = "#f5f5f7"; titel.g.fillText("OLLAMA", 140, 70); titel.tex.needsUpdate = true;
  const titelS = new THREE.Sprite(new THREE.SpriteMaterial({ map: titel.tex, transparent: true, toneMapped: false })); titelS.scale.set(1.2, 0.33, 1);
  titelS.position.y = 0.12 + H + 0.28; gruppe.add(titelS);

  let stand = null, letztesEreignis = 0, titelW = null;
  function titelZeichnen(w, modell = "") {
    if (w + "|" + modell === titelW) return; titelW = w + "|" + modell;
    const { g, c, tex } = titel; g.clearRect(0, 0, c.width, c.height);
    g.font = `90px ${EMOJI}`; g.textBaseline = "middle"; g.fillText("🦙", 20, 70);
    g.font = `800 70px ${SCHRIFT}`; g.fillStyle = "#f5f5f7"; g.fillText("OLLAMA", 140, 70);
    if (modell) { g.font = `700 44px ${SCHRIFT}`; g.fillStyle = "#2ee59d"; g.fillText("▸ " + String(modell).slice(0, 26), 20, 150); g.fillStyle = "#f5f5f7"; }
    if (w) { g.font = `56px ${EMOJI}`; g.fillText("⏳", 455, 70); g.font = `800 56px ${SCHRIFT}`; g.fillStyle = "#ffb02e"; g.fillText(kurz(w), 515, 72); }
    g.textBaseline = "alphabetic"; tex.needsUpdate = true;
  }
  const punkte = [], punktGeo = new THREE.SphereGeometry(0.022, 8, 6);
  const quelle = () => gruppe.worldToLocal(new THREE.Vector3(gp[0] + 1.65, 1.2 + Math.random() * 0.5, gp[1] + 0.25));
  function punkt(von, nach, farbe, dann) {
    const m = new THREE.Mesh(punktGeo, new THREE.MeshBasicMaterial({ color: farbe, toneMapped: false }));
    const mitteK = von.clone().lerp(nach, 0.5); mitteK.y += 0.35;
    m.userData = { kurve: new THREE.QuadraticBezierCurve3(von, mitteK, nach), t: 0, v: 0.7 + Math.random() * 0.4, dann };
    gruppe.add(m); punkte.push(m);
  }
  // Ein Platz je KI-Slot: ki_gpu, ki_cpu1, ki_cpu2 … (so sieht man jede laufende KI einzeln)
  function instanzen(d) {
    const out = [];
    for (const x of (d && d.instanzen) || []) {
      const n = Math.max(1, x.slots || 1), auftraege = x.aktive_auftraege || [];
      for (let i = 0; i < n; i++) {
        const platz = n > 1 ? x.name + (i + 1) : x.name;
        const eigen = auftraege.filter((a) => a.platz === platz || (!a.platz && i === 0));
        out.push({ ...x, platz, aktive_auftraege: eigen, auslastung: eigen.length ? Math.max(60, x.auslastung || 0) : 0, tokens_pro_s_schnitt: x.tokens_pro_s_schnitt });
      }
    }
    return out;
  }
  function schildZeichnen(k, x) {
    const { g, c, tex } = k.schild; g.clearRect(0, 0, c.width, c.height);
    rrect(g, 6, 6, c.width - 12, c.height - 12, 40); g.fillStyle = "rgba(8,9,12,.82)"; g.fill();
    const gpu = (x.geraet || "").toLowerCase() === "gpu";
    g.font = `800 50px ${SCHRIFT}`; g.fillStyle = "#f5f5f7"; g.textBaseline = "middle";
    let n = String(x.modell || x.name || "KI").split(":")[0]; while (g.measureText(n).width > 300 && n.length > 3) n = n.slice(0, -1);
    g.fillText(n, 30, 66);
    rrect(g, 360, 34, 120, 64, 20); g.fillStyle = gpu ? "#4b2a8a" : "#7a4a10"; g.fill();
    g.font = `800 40px ${SCHRIFT}`; g.fillStyle = "#fff"; g.textAlign = "center"; g.fillText(gpu ? "GPU" : "CPU", 420, 68); g.textAlign = "left";
    const tps = (x.aktive_auftraege || []).reduce((s, a) => s + (a.tokens_pro_s || 0), 0) || x.tokens_pro_s_schnitt;
    g.font = `44px ${EMOJI}`; g.fillText("⚡", 30, 142);
    g.font = `800 46px ${SCHRIFT}`; g.fillStyle = "#2ee59d"; g.fillText(tps ? Math.round(tps) + "/s" : "–", 90, 144);
    const a = (x.aktive_auftraege || [])[0];
    if (a && a.von) { g.font = `44px ${EMOJI}`; g.fillStyle = "#fff"; g.fillText("📄", 280, 142); g.font = `800 46px ${SCHRIFT}`; g.fillText(`${a.abschnitt || 0}/${a.von}`, 340, 144); }
    else if (a && a.phase === "synthese") { g.font = `50px ${EMOJI}`; g.fillText("🧩", 300, 142); }
    g.textBaseline = "alphabetic"; tex.needsUpdate = true;
  }
  return {
    setzen(d) {
      stand = d || null; titelZeichnen((d && d.warteschlange) || 0, (d && (d.modell || ((d.instanzen || []).find((i) => i.modell) || {}).modell)) || "");
      const liste = instanzen(d);
      while (kis.length < Math.min(4, liste.length)) kiBauen(kis.length);
      kis.forEach((k, i) => { k.gruppe.visible = k.leitung.visible = !!liste[i]; if (liste[i]) schildZeichnen(k, liste[i]); });
      olLed.material.emissive.set(!d ? "#55555d" : d.ollama === false ? "#ff1f3d" : "#2ee59d");
      // Ereignisse → Punkte
      const ev = (d && d.ereignisse) || [];
      const neu = ev.filter((e) => (e.zeit || 0) > letztesEreignis).slice(-12);
      if (ev.length) letztesEreignis = Math.max(letztesEreignis, ...ev.map((e) => e.zeit || 0));
      if (letztesEreignis && neu.length === ev.length && neu.length > 6) neu.splice(0, neu.length - 3);   // erster Abruf: nicht alles auf einmal
      neu.forEach((e, j) => setTimeout(() => {
        const i = liste.findIndex((x) => x.platz === e.instanz || x.name === e.instanz); const k = kis[i < 0 ? 0 : i]; if (!k) return;
        const ziel = k.gruppe.position.clone(); ziel.y += 0.48;
        if (e.art === "fehler") { k.puls = 1; k.fehler = 1.5; return; }
        if (e.art === "raus") punkt(ziel, new THREE.Vector3(0, 0.12 + H + 0.1, 0), 0xffb02e, () => teilchenStarten(gruppe.localToWorld(new THREE.Vector3(0, 0.12 + H + 0.1, 0))));
        else punkt(quelle(), ziel, 0x4aa8ff, () => { k.puls = 1; });
      }, j * 220));
    },
    takt(dt, t) {
      const liste = instanzen(stand);
      kis.forEach((k, i) => {
        const x = liste[i]; if (!x) return;
        const aktiv = (x.aktive_auftraege || []).length > 0, last_ = Math.min(1, (x.auslastung || 0) / 100);
        k.puls = Math.max(0, (k.puls || 0) - dt * 2);
        const farbe = (x.geraet || "").toLowerCase() === "gpu" ? 0xb58cff : 0x2ee59d;
        k.fehler = Math.max(0, (k.fehler || 0) - dt);
        k.kugel.material.emissive.setHex(k.fehler ? 0xff1f3d : x.laeuft === false ? 0x55555d : farbe); k.netz.material.color.setHex(farbe); k.ring.material.color.setHex(aktiv ? 0xff1f3d : farbe);
        k.kugel.material.emissiveIntensity = 0.6 + last_ * 1.4 + k.puls * 1.5 + (aktiv ? Math.sin(t * 8) * 0.2 : 0);
        k.kugel.rotation.y += dt * (0.3 + last_ * 3); k.netz.rotation.y -= dt * (0.2 + last_ * 1.5); k.netz.rotation.x += dt * 0.3;
        k.kugel.scale.setScalar(1 + k.puls * 0.15);
        k.leitung.material.opacity = aktiv ? 0.4 + Math.sin(t * 6 + i) * 0.25 : 0.2;
        // ohne Ereignisse: aus Fluss-Zählern weiter Punkte zeigen
        if (aktiv && !(stand.ereignisse || []).length) { k.takt = (k.takt || 0) - dt; if (k.takt <= 0) { k.takt = 1.2; const z = k.gruppe.position.clone(); z.y += 0.48; punkt(quelle(), z, 0x4aa8ff, () => { k.puls = 1; }); } }
      });
      for (let i = punkte.length - 1; i >= 0; i--) {
        const p = punkte[i], u = p.userData; u.t += dt * u.v;
        if (u.t >= 1) { gruppe.remove(p); p.material.dispose(); punkte.splice(i, 1); if (u.dann) u.dann(); continue; }
        p.position.copy(u.kurve.getPoint(u.t));
      }
    },
    fokus() {
      if (!fokus) vorFokus = { pos: ziel.pos.clone(), yaw: ziel.yaw, pitch: ziel.pitch };
      fokus = "kilager"; $("blase").hidden = true; $("zurueck").hidden = false;
      const auf = mitte.clone(); auf.y = 0.8;
      const pos = mitte.clone().add(new THREE.Vector3(0.2, 1.55, (BESUCHER ? 3.2 : 2.3) * Math.max(1, 1.55 / kamera.aspect)));
      fliegen(pos, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, auf, new THREE.Vector3(0, 1, 0))), 1.1);
    },
  };
})();

async function kiLaden() {
  try { const r = await fetch("/api/grabber/ki"); if (r.ok) return kiLager.setzen(await r.json()); } catch (e) { /* alt */ }
  kiLager.setzen(null);
}

/* ---------- Projekt-Schränke am Autosucher und Immobiliensucher ---------- */
const BEREICH = { autosucher: "autos", immobiliensucher: "immo" };
const projekte = { autos: null, immo: null };
const schraenke = {};
function schrankBauen(p) {
  const bereich = BEREICH[p.id]; if (!bereich || schraenke[bereich]) return;
  const seite = p.id === "autosucher" ? 1 : -1;
  const s = { bereich, p, gruppe: new THREE.Group(), auf: 0, soll: 0, ordner: [] };
  s.gruppe.position.set(seite * 1.75, 0, -0.05); s.gruppe.rotation.y = -seite * 0.35; p.gruppe.add(s.gruppe);
  const b = 0.66, h = 1.3, t = 0.5;
  s.gruppe.add(setze(box(b, 0.04, t, M.dunkel, 0.01), 0, 0.02, 0));
  s.gruppe.add(setze(box(0.03, h, t, M.tisch, 0.01), -b / 2, h / 2, 0), setze(box(0.03, h, t, M.tisch, 0.01), b / 2, h / 2, 0));
  s.gruppe.add(setze(box(b, 0.03, t, M.tisch, 0.01), 0, h, 0), setze(box(b, h, 0.03, M.dunkel, 0.01), 0, h / 2, -t / 2));
  for (const y of [0.42, 0.85]) s.gruppe.add(setze(box(b - 0.04, 0.02, t - 0.04, M.tisch, 0.005), 0, y, 0));
  const innen = new THREE.PointLight(p.rolle.farbe, 0, 1.2, 2); innen.position.set(0, 0.9, 0.1); s.gruppe.add(innen); s.licht = innen;
  s.tueren = [-1, 1].map((r) => {
    const angel = new THREE.Group(); angel.position.set(r * b / 2, 0, t / 2); s.gruppe.add(angel);
    const tuer = setze(box(b / 2 - 0.01, h - 0.04, 0.025, M.tisch, 0.01), -r * (b / 4), h / 2, 0); angel.add(tuer);
    angel.add(setze(box(0.015, 0.18, 0.03, M.metall, 0.005), -r * (b / 2 - 0.06), h / 2, 0.03));
    angel.add(setze(box(b / 2 - 0.06, 0.012, 0.01, leucht(p.rolle.farbe, 2), 0), -r * (b / 4), h - 0.12, 0.015));
    angel.userData.r = r; return angel;
  });
  const lw = leinwand(256, 128); s.schild = lw;
  s.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: lw.tex, transparent: true, toneMapped: false }));
  s.sprite.scale.set(0.5, 0.25, 1); s.sprite.position.y = h + 0.22; s.gruppe.add(s.sprite);
  s.gruppe.traverse((o) => { if (o.isMesh) { o.userData.ziel = { art: "schrank", bereich }; pickbar.push(o); } });
  schraenke[bereich] = s; schrankZeichnen(bereich);
}
function schrankZeichnen(bereich) {
  const s = schraenke[bereich], d = projekte[bereich]; if (!s) return;
  const liste = (d && d.projekte) || [];
  const { g, c, tex } = s.schild; g.clearRect(0, 0, c.width, c.height);
  rrect(g, 4, 4, c.width - 8, c.height - 8, 30); g.fillStyle = "rgba(8,9,12,.8)"; g.fill();
  g.font = `70px ${EMOJI}`; g.textBaseline = "middle"; g.fillText("📁", 22, 68);
  g.font = `800 66px ${SCHRIFT}`; g.fillStyle = "#f5f5f7"; g.fillText(String(liste.length), 120, 70);
  if (d && d.aktiv) { g.beginPath(); g.arc(225, 64, 13, 0, 7); g.fillStyle = s.p.rolle.farbe; g.fill(); }
  g.textBaseline = "alphabetic"; tex.needsUpdate = true;
  // Ordner im Schrank: einer je Projekt (max. 10)
  while (s.ordner.length) s.gruppe.remove(s.ordner.pop());
  const fb = [0xff1f3d, 0x4aa8ff, 0x2ee59d, 0xffb02e, 0xb58cff];
  liste.slice(0, 10).forEach((pr, i) => {
    const aktiv = d.aktiv === pr.id;
    const o = setze(box(0.05, 0.3, 0.32, new THREE.MeshStandardMaterial({ color: fb[i % fb.length], roughness: 0.6, emissive: aktiv ? fb[i % fb.length] : 0, emissiveIntensity: aktiv ? 0.8 : 0 }), 0.008),
      -0.27 + (i % 5) * 0.12, (i < 5 ? 0.6 : 0.17) + 0.02, 0);
    o.rotation.z = (i % 2 ? 0.06 : -0.04); s.gruppe.add(o); s.ordner.push(o);
  });
}
async function projekteLaden() {
  if (BESUCHER) return;
  for (const bereich of Object.values(BEREICH)) {
    try {
      const r = await fetch("/api/projekte?bereich=" + bereich); if (!r.ok) continue;
      const d = await r.json(), alt = JSON.stringify(projekte[bereich]);
      projekte[bereich] = d;
      if (JSON.stringify(d) !== alt) { schrankZeichnen(bereich); const id = Object.keys(BEREICH).find((k) => BEREICH[k] === bereich); if (plaetze[id]) schirmZeichnen(plaetze[id]); if (ordnerOffen === bereich) ordnerFuellen(); }
    } catch (e) { /* Backend noch ohne Projekte */ }
  }
}
async function projektAktion(aktion, daten_) {
  const r = await fetch("/api/projekte/" + aktion, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(daten_) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.fehler) throw new Error(d.fehler || r.status);
  await projekteLaden(); return d;
}
let ordnerOffen = null;
function schrankOeffnen(bereich) {
  const s = schraenke[bereich]; if (!s) return;
  if (!fokus) vorFokus = { pos: ziel.pos.clone(), yaw: ziel.yaw, pitch: ziel.pitch };
  fokus = "schrank:" + bereich; $("blase").hidden = true; $("zurueck").hidden = false;
  Object.values(schraenke).forEach((x) => (x.soll = 0)); s.soll = 1;
  const auf = s.gruppe.localToWorld(new THREE.Vector3(0, 0.75, 0));
  const pos = s.gruppe.localToWorld(new THREE.Vector3(0.35, 1.45, 1.75 * Math.max(1, 1.55 / kamera.aspect)));
  fliegen(pos, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, auf, new THREE.Vector3(0, 1, 0))), 1.1);
  ordnerOffen = bereich; ordnerFuellen();
  setTimeout(() => { if (ordnerOffen === bereich) { $("ordner").hidden = false; $("ordner").classList.add("auf"); } }, 450);
}
function ordnerZu() {
  boxZu();
  if (!ordnerOffen) return;
  const s = schraenke[ordnerOffen]; if (s) s.soll = 0;
  ordnerOffen = null; $("ordner").hidden = true; $("ordner").classList.remove("auf");
}
const escH = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function ordnerFuellen() {
  const bereich = ordnerOffen; if (!bereich) return;
  const d = projekte[bereich], s = schraenke[bereich], sym = bereich === "autos" ? "🚗" : "🏠";
  $("ordner").style.setProperty("--f", s ? s.p.rolle.farbe : "#4aa8ff");
  $("o_kopf").innerHTML = `<span>${sym}</span><span>📁</span>`;
  if (!d) { $("o_liste").innerHTML = `<div class="o-leer">⏳</div>`; return; }
  $("o_liste").innerHTML = `<button class="o-karte neu" data-a="neu"><b>＋</b></button>` + (d.projekte || []).map((pr) => `
    <div class="o-karte ${d.aktiv === pr.id ? "aktiv" : ""}" data-id="${escH(pr.id)}" data-a="laden" title="${escH(pr.profil_titel || "")}">
      <i>📁</i><span class="o-name">${escH(pr.name)}</span>
      <span class="o-zahl">${sym} ${kurz(pr.anzahl || 0)}</span>
      <span class="o-knoepfe">${d.aktiv === pr.id ? `<button data-a="schliessen" title="⏏">⏏</button>` : ""}<button data-a="umbenennen">✎</button><button data-a="loeschen">🗑</button></span>
    </div>`).join("");
}
$("ordner").addEventListener("click", async (e) => {
  const knopf = e.target.closest("[data-a]"); if (!knopf || !ordnerOffen) return;
  e.stopPropagation();
  const bereich = ordnerOffen, karte_ = knopf.closest(".o-karte"), id = karte_ && karte_.dataset.id, a = knopf.dataset.a;
  try {
    if (a === "neu") {
      if (knopf.querySelector("input")) return;
      knopf.innerHTML = `<input maxlength="60" placeholder="📁">`; const inp = knopf.querySelector("input"); inp.focus();
      inp.addEventListener("keydown", async (ev) => {
        ev.stopPropagation();
        if (ev.key === "Escape") return ordnerFuellen();
        if (ev.key !== "Enter") return;
        const name = inp.value.trim(); if (!name) return fx.schuetteln(inp);
        try { await projektAktion("neu", { bereich, name }); fx.konfetti(knopf); fx.toast("📁 " + name, "ok", 2500); setTimeout(() => (ordnerZu(), zurueck()), 900); }
        catch (err) { fx.schuetteln(inp); fx.toast(err.message, "fehler"); }
      });
      inp.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== inp && ordnerOffen) ordnerFuellen(); }, 200));
      return;
    }
    if (a === "laden") { const name = karte_.querySelector(".o-name").textContent; await projektAktion("laden", { bereich, id }); fx.toast("📂 " + name, "ok", 2500); setTimeout(() => (ordnerZu(), zurueck()), 700); return; }
    if (a === "schliessen") { await projektAktion("schliessen", { bereich }); return; }
    if (a === "umbenennen") {
      const n = karte_.querySelector(".o-name"); n.contentEditable = "true"; n.focus();
      document.getSelection().selectAllChildren(n);
      n.onkeydown = async (ev) => { ev.stopPropagation(); if (ev.key === "Escape") return ordnerFuellen(); if (ev.key === "Enter") { ev.preventDefault(); const name = n.textContent.trim(); if (!name) return fx.schuetteln(n); try { await projektAktion("umbenennen", { bereich, id, name }); } catch (err) { fx.schuetteln(n); fx.toast(err.message, "fehler"); } } };
      n.onclick = (ev) => ev.stopPropagation();
      return;
    }
    if (a === "loeschen") {
      if (!knopf.classList.contains("sicher")) { knopf.classList.add("sicher"); fx.schuetteln(knopf); setTimeout(() => knopf.classList.remove("sicher"), 3000); return; }
      fx.aufloesen ? fx.aufloesen(karte_) : null;
      await projektAktion("loeschen", { bereich, id });
    }
  } catch (err) { fx.schuetteln(karte_ || knopf); fx.toast(err.message === "kein_projekt" ? "📁 ?" : err.message, "fehler", 4000); }
});
$("ordner").addEventListener("pointerdown", (e) => e.stopPropagation());
$("o_zu").onclick = () => { ordnerZu(); zurueck(); };
function schraenkeTakt(dt) {
  for (const s of Object.values(schraenke)) {
    s.auf += (s.soll - s.auf) * Math.min(1, dt * 5);
    s.tueren.forEach((t) => (t.rotation.y = t.userData.r * s.auf * 1.9));
    s.licht.intensity = s.auf * 2.5;
  }
}
/* Projekt-Schirm: ohne geladenes Projekt bleibt der Bildschirm leer */
function projektSchirm(p, g, c, tex) {
  const bereich = BEREICH[p.id], d = projekte[bereich]; if (!d) return false;
  const pr = (d.projekte || []).find((x) => x.id === d.aktiv);
  if (pr) {
    g.font = `800 46px ${SCHRIFT}`; g.fillStyle = p.rolle.farbe; let n = pr.name; while (g.measureText(n).width > 520 && n.length > 3) n = n.slice(0, -1);
    g.fillText("📂 " + n, 120, 86);
    g.font = `70px ${EMOJI}`; g.fillStyle = "#fff"; g.fillText(p.rolle.symbol, 40, 250);
    g.font = `800 130px ${SCHRIFT}`; g.fillStyle = "#f5f5f7"; g.fillText(kurz(pr.anzahl || 0), 150, 258);
    tex.needsUpdate = true; return true;
  }
  g.fillStyle = "rgba(0,0,0,.55)"; g.fillRect(0, 10, c.width, c.height);
  g.textAlign = "center"; g.font = `150px ${EMOJI}`; g.globalAlpha = 0.5; g.fillText("📁", c.width / 2, c.height / 2 + 40); g.globalAlpha = 1;
  g.font = `800 80px ${SCHRIFT}`; g.fillStyle = p.rolle.farbe; g.fillText("?", c.width / 2 + 95, c.height / 2 + 90); g.textAlign = "left";
  tex.needsUpdate = true; return true;
}
function ohneProjekt(id) {
  const bereich = BEREICH[id]; if (!bereich || !projekte[bereich]) return false;
  return !projekte[bereich].aktiv;
}

/* ---------- Projektordner-Überblick (für das Board) ---------- */
let ordnerInfo = null;
async function projektordnerLaden() {
  if (BESUCHER) return;
  try { const r = await fetch("/api/projektordner"); if (r.ok) { ordnerInfo = await r.json(); board.zeichnen(); } } catch (e) { /* noch nicht da */ }
}

/* ---------- Besuchermodus: Glaswand um den Data Grabber, Kreppband vor dem Immobilienraum ---------- */
const SPERR_GRABBER = { x0: -2.6, x1: 4.45, z0: -3.7, z1: 1.05 };      // Data Grabber + Ollama-Lager (lokales Modell) hinter Glas
if (BESUCHER) {
  const G = SPERR_GRABBER, h = 3.3;
  const glas = new THREE.MeshStandardMaterial({ color: 0x8fc9e8, transparent: true, opacity: 0.13, roughness: 0.05, metalness: 0.6, side: THREE.DoubleSide, depthWrite: false });
  const rahmen = new THREE.MeshStandardMaterial({ color: 0x9fb4c4, roughness: 0.3, metalness: 0.8 });
  const wand = (b, x, z, ry) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(b, h), glas); w.position.set(x, h / 2, z); w.rotation.y = ry; w.userData.ziel = { art: "mitarbeiter", id: "grabber" }; pickbar.push(w); szene.add(w); };
  const bx = G.x1 - G.x0, bz = G.z1 - G.z0, mx = (G.x0 + G.x1) / 2, mz = (G.z0 + G.z1) / 2;
  wand(bx, mx, G.z1, 0); wand(bx, mx, G.z0, 0); wand(bz, G.x0, mz, Math.PI / 2); wand(bz, G.x1, mz, Math.PI / 2);
  const dach = new THREE.Mesh(new THREE.PlaneGeometry(bx, bz), glas); dach.rotation.x = Math.PI / 2; dach.position.set(mx, h, mz); szene.add(dach);
  for (const x of [G.x0, G.x1]) for (const z of [G.z0, G.z1]) szene.add(setze(box(0.07, h, 0.07, rahmen, 0.01), x, h / 2, z));
  for (const y of [0.04, h]) {
    szene.add(setze(box(bx, 0.05, 0.05, rahmen, 0), mx, y, G.z1), setze(box(bx, 0.05, 0.05, rahmen, 0), mx, y, G.z0));
    szene.add(setze(box(0.05, 0.05, bz, rahmen, 0), G.x0, y, mz), setze(box(0.05, 0.05, bz, rahmen, 0), G.x1, y, mz));
  }
  szene.add(setze(box(bx, 0.03, 0.03, leucht("#2ee59d", 2.2), 0), mx, h - 0.12, G.z1 + 0.02));
  const sch = leinwand(512, 256); sch.g.textAlign = "center"; sch.g.textBaseline = "middle";
  rrect(sch.g, 6, 6, 500, 244, 40); sch.g.fillStyle = "rgba(8,9,12,.78)"; sch.g.fill();
  sch.g.font = `150px ${EMOJI}`; sch.g.fillText("🔒", 150, 135); sch.g.font = `130px ${EMOJI}`; sch.g.fillText("🦙", 360, 135); sch.tex.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sch.tex, transparent: true, toneMapped: false })); sp.scale.set(1.5, 0.75, 1); sp.position.set(mx, 2.55, G.z1 + 0.1); szene.add(sp);
  sp.userData.ziel = { art: "mitarbeiter", id: "grabber" }; pickbar.push(sp);

  // Kreppband quer und über Kreuz vor der Tür des Immobilienraums
  const band = new THREE.MeshStandardMaterial({ color: 0xe0cf9f, roughness: 0.95, side: THREE.DoubleSide, emissive: 0x3a3320, emissiveIntensity: 0.5 });
  const [t0, t1] = IMMO.tuer, tz = IMMO.z0 - 0.04, tb = t1 - t0, tm = (t0 + t1) / 2;
  const streifen = (laenge, x, y, rz, dz = 0) => {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(laenge, 0.075), band); b.position.set(x, y, tz + dz); b.rotation.z = rz;
    b.userData.ziel = { art: "kreppband" }; pickbar.push(b); szene.add(b);
  };
  [[0.45, 0.02], [0.95, -0.015], [1.5, 0.025], [2.05, -0.02]].forEach(([y, r], i) => streifen(tb + 0.12, tm, y, r, i * 0.004));
  const dg = Math.hypot(tb, 2.4), wi = Math.atan2(2.4, tb);
  streifen(dg, tm, 1.2, wi, 0.02); streifen(dg, tm, 1.2, -wi, 0.024);
  const ks = leinwand(256, 256); ks.g.textAlign = "center"; ks.g.textBaseline = "middle";
  rrect(ks.g, 14, 14, 228, 228, 44); ks.g.fillStyle = "rgba(224,207,159,.92)"; ks.g.fill();
  ks.g.font = `150px ${EMOJI}`; ks.g.fillText("🚧", 128, 138); ks.tex.needsUpdate = true;
  const ksp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ks.tex, transparent: true, toneMapped: false })); ksp.scale.set(0.62, 0.62, 1); ksp.position.set(tm, 1.2, tz - 0.06); szene.add(ksp);
  ksp.userData.ziel = { art: "kreppband" }; pickbar.push(ksp);
}

/* ---------- Besucher-Boxen: je eine am roten (Immobilien) und blauen (Autos) Mitarbeiter ---------- */
const boxen = {}, boxDaten = { autos: [], immo: [] };
let boxOffen = null;
function boxBauen(p) {
  const bereich = BEREICH[p.id]; if (!bereich || boxen[bereich]) return;
  const s_ = p.id === "autosucher" ? 1 : -1;                                // der Projektschrank steht auf Seite s_, die Box gegenüber
  const g = new THREE.Group(); g.position.set(-s_ * 1.5, 0, 1.25); g.rotation.y = s_ * 0.2; p.gruppe.add(g);
  const farbe = p.rolle.farbe;
  g.add(setze(box(0.5, 0.9, 0.42, M.tisch, 0.02), 0, 0.45, 0));
  g.add(setze(box(0.56, 0.05, 0.48, M.dunkel, 0.015), 0, 0.925, 0));
  const schlitz = setze(box(0.34, 0.02, 0.04, leucht(farbe, 2.6), 0), 0, 0.955, 0.06); g.add(schlitz);
  g.add(setze(box(0.38, 0.025, 0.012, leucht(farbe, 1.8), 0), 0, 0.62, 0.213));
  const licht = new THREE.PointLight(farbe, 0.5, 1.8, 2); licht.position.set(0, 1.1, 0.2); g.add(licht);
  const lw = leinwand(256, 128);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: lw.tex, transparent: true, toneMapped: false }));
  sprite.scale.set(0.62, 0.31, 1); sprite.position.set(0, 1.33, 0); g.add(sprite);
  g.traverse((o) => { if (o.isMesh || o.isSprite) { o.userData.ziel = { art: "besucherbox", bereich }; pickbar.push(o); } });
  boxen[bereich] = { g, p, schlitz, licht, sprite, lw, n: -1 }; boxZeichnen(bereich);
}
function boxZeichnen(bereich) {
  const b = boxen[bereich]; if (!b) return;
  const n = (boxDaten[bereich] || []).filter((a) => a.status === "wartet").length;
  if (b.n === n) return; b.n = n;
  const { g, c, tex } = b.lw; g.clearRect(0, 0, c.width, c.height);
  rrect(g, 4, 4, c.width - 8, c.height - 8, 30); g.fillStyle = "rgba(8,9,12,.8)"; g.fill();
  g.textBaseline = "middle"; g.font = `70px ${EMOJI}`; g.fillText("👤", 20, 68); g.fillText("📥", 100, 68);
  if (n) { g.beginPath(); g.arc(205, 64, 36, 0, 7); g.fillStyle = "#ff1f3d"; g.fill(); g.fillStyle = "#fff"; g.textAlign = "center"; g.font = `800 48px ${SCHRIFT}`; g.fillText(String(n), 205, 68); g.textAlign = "left"; }
  g.textBaseline = "alphabetic"; tex.needsUpdate = true;
}
function boxTakt(t) {
  for (const b of Object.values(boxen)) {
    const warten = b.n > 0;
    b.licht.intensity = (warten ? 0.9 + Math.sin(t * 4) * 0.5 : 0.35) + (boxOffen ? 0.6 : 0);
    b.sprite.position.y = 1.33 + (warten ? Math.abs(Math.sin(t * 3)) * 0.05 : 0);
  }
}
async function boxLaden() {
  for (const bereich of Object.keys(boxDaten)) {
    if (!boxen[bereich]) continue;
    try {
      const r = await fetch("/api/besucher/auftraege?bereich=" + bereich); if (!r.ok) continue;
      const d = await r.json(), alt = JSON.stringify(boxDaten[bereich]);
      boxDaten[bereich] = d.auftraege || [];
      if (JSON.stringify(boxDaten[bereich]) !== alt) { boxZeichnen(bereich); if (boxOffen === bereich) boxFuellen(); }
    } catch (e) { /* Server noch nicht da */ }
  }
}
function boxOeffnen(bereich) {
  const b = boxen[bereich]; if (!b) return;
  ordnerZu();
  if (!fokus) vorFokus = { pos: ziel.pos.clone(), yaw: ziel.yaw, pitch: ziel.pitch };
  fokus = "box:" + bereich; $("blase").hidden = true; $("zurueck").hidden = false;
  const weit = Math.max(1, 1.55 / kamera.aspect);
  const auf = b.g.localToWorld(new THREE.Vector3(0.55, 0.8, 0));
  const pos = b.g.localToWorld(new THREE.Vector3(0, 1.45, 2.1 * weit));
  fliegen(pos, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, auf, new THREE.Vector3(0, 1, 0))), 1.1);
  boxOffen = bereich; boxFuellen();
  $("besucherbox").style.setProperty("--f", b.p.rolle.farbe);
  setTimeout(() => { if (boxOffen === bereich) { $("besucherbox").hidden = false; $("besucherbox").classList.add("auf"); } }, 450);
}
function boxZu() {
  if (!boxOffen) return;
  boxOffen = null; $("besucherbox").hidden = true; $("besucherbox").classList.remove("auf");
}
const BOX_STATUS = { wartet: "⏳", bestaetigt: "✅", abgelehnt: "✖" };
function boxFuellen() {
  const bereich = boxOffen; if (!bereich) return;
  $("bb_kopf").innerHTML = `<span>${bereich === "autos" ? "🚗" : "🏠"}</span><span>📥</span>`;
  const liste = boxDaten[bereich] || [];
  $("bb_liste").innerHTML = liste.map((a) => `
    <div class="bb-eintrag ${a.status}" data-id="${escH(a.id)}">
      <i>${BOX_STATUS[a.status] || "•"}</i>
      <span class="bb-name">${a.datei ? (BESUCHER ? "📄 " + escH(a.datei) : `<a href="/api/besucher/datei/${escH(a.id)}" title="⬇">📄 ${escH(a.datei)}</a>`) : "✎"} ${a.notiz ? `<em>${escH(a.notiz)}</em>` : ""}</span>
      ${!BESUCHER && a.status === "wartet" ? `<span class="bb-knoepfe"><button data-a="bestaetigen" title="✔">✔</button><button data-a="ablehnen" title="✖">✖</button></span>` : (a.meldung ? `<small title="${escH(a.meldung)}">ⓘ</small>` : "")}
    </div>`).join("") || `<div class="bb-leer">📭</div>`;
}
const dateiLesen = (f) => new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = nein; r.readAsDataURL(f); });
async function boxSenden(notiz, datei) {
  const bereich = boxOffen; if (!bereich) return;
  const body = { bereich, notiz };
  if (datei) { if (datei.size > 10e6) throw new Error("10 MB"); body.name = datei.name; body.daten = await dateiLesen(datei); }
  const r = await fetch("/api/besucher/auftrag", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.fehler) throw new Error(d.fehler || r.status);
}
async function boxDateien(dateien) {
  const notiz = $("bb_notiz").value.trim(); let ok = 0;
  for (const f of dateien) {
    try { await boxSenden(ok ? "" : notiz, f); ok++; } catch (e) { fx.toast(f.name + ": " + e.message, "fehler", 4000); }
  }
  if (ok) { $("bb_notiz").value = ""; fx.toast("📥 ✓", "ok", 2000); fx.konfetti($("bb_ablage")); }
  boxLaden();
}
$("bb_datei").onchange = (e) => { boxDateien([...e.target.files]); e.target.value = ""; };
for (const ev of ["dragenter", "dragover"]) $("besucherbox").addEventListener(ev, (e) => { e.preventDefault(); $("bb_ablage").classList.add("ueber"); });
for (const ev of ["dragleave", "drop"]) $("besucherbox").addEventListener(ev, (e) => { if (ev === "drop" || e.target === $("bb_ablage")) $("bb_ablage").classList.remove("ueber"); });
$("besucherbox").addEventListener("drop", (e) => { e.preventDefault(); const f = [...(e.dataTransfer.files || [])]; if (f.length) boxDateien(f); });
$("bb_senden").onclick = async () => {
  const t = $("bb_notiz").value.trim(); if (!t) return fx.schuetteln($("bb_notiz"));
  try { await boxSenden(t, null); $("bb_notiz").value = ""; fx.toast("📥 ✓", "ok", 2000); boxLaden(); } catch (e) { fx.toast(e.message, "fehler", 4000); }
};
$("bb_notiz").addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Enter") $("bb_senden").click(); if (ev.key === "Escape") { boxZu(); zurueck(); } });
$("bb_notiz").addEventListener("keyup", (ev) => ev.stopPropagation());
$("bb_liste").addEventListener("click", async (e) => {
  const k = e.target.closest("[data-a]"); if (!k || BESUCHER) return;
  const id = k.closest(".bb-eintrag").dataset.id;
  try {
    const r = await fetch("/api/besucher/entscheid", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, was: k.dataset.a }) });
    const d = await r.json(); if (!r.ok || d.fehler) throw new Error(d.fehler || r.status);
    fx.toast(d.auftrag.status === "bestaetigt" ? "✅ " + (d.auftrag.meldung || "") : "✖", "ok", 4000); boxLaden();
  } catch (err) { fx.toast(err.message, "fehler", 4000); }
});
$("besucherbox").addEventListener("pointerdown", (e) => e.stopPropagation());
$("bb_zu").onclick = () => { boxZu(); zurueck(); };

/* ---------- Schleife ---------- */
const uhr = new THREE.Timer();
let teilchenTakt = 0;
const tmpV = new THREE.Vector3();
let zielAlt = null;

/* ---------- Leistung: Qualität passt sich an, wenn die GPU (z. B. beim Anlernen) ausgelastet ist ---------- */
const STUFEN = [
  { pr: Math.min(devicePixelRatio, 1.25), schatten: true, fps: 0 },
  { pr: 1, schatten: true, fps: 0 },
  { pr: 0.85, schatten: false, fps: 40 },
  { pr: 0.7, schatten: false, fps: 30 },
  { pr: 0.55, schatten: false, fps: 24 },
];
const leistung = { stufe: 0, n: 0, ticks: 0, fenster: 0, ruhe: 0, naechstes: 0, gut: 0, warte: 3, zuletztRunter: 0, schattenT: 0, bild: 0, fps: 0 };
window.xenonLeistung = leistung;
renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
function stufeSetzen(s) {
  s = Math.max(0, Math.min(STUFEN.length - 1, s)); if (s === leistung.stufe) return;
  const alt = STUFEN[leistung.stufe], neu = STUFEN[s];
  leistung.stufe = s;
  renderer.setPixelRatio(neu.pr); groesse();
  if (alt.schatten !== neu.schatten) {
    renderer.shadowMap.enabled = neu.schatten;
    szene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); });
    renderer.shadowMap.needsUpdate = true;
  }
  leistung.ruhe = performance.now() + 1500;          // Umbau (Shader neu) nicht mitmessen
  leistung.fenster = 0; leistung.n = leistung.ticks = 0;
}
function leistungMessen(jetzt) {
  const st = STUFEN[leistung.stufe];
  leistung.ticks++;
  if (st.fps) {                                       // Bildrate deckeln, ohne bei 30-Hz-Takt jedes zweite Bild zu verlieren
    if (jetzt < leistung.naechstes - 6) return false;
    leistung.naechstes = Math.max(leistung.naechstes + 1000 / st.fps, jetzt);
  }
  if (jetzt < leistung.ruhe) { leistung.fenster = 0; return true; }
  if (!leistung.fenster) { leistung.fenster = jetzt; leistung.n = leistung.ticks = 0; return true; }
  leistung.n++;
  const dauer = jetzt - leistung.fenster;
  if (dauer > 2500) {
    const fps = (1000 * leistung.n) / dauer, takt = (1000 * leistung.ticks) / dauer;
    const soll = Math.min(st.fps || 60, takt * 0.98);     // mehr als der Bildschirmtakt geht nicht
    leistung.fps = Math.round(fps); leistung.fenster = 0;
    if (fps < soll * 0.7 || fps < 20) {
      if (jetzt - leistung.zuletztRunter < 6000) leistung.warte = Math.min(40, leistung.warte * 2);   // Hochschalten hat nicht gehalten
      leistung.gut = 0; stufeSetzen(leistung.stufe + 1);
    } else if (fps > soll * 0.9 && leistung.stufe > 0 && ++leistung.gut >= leistung.warte) {
      leistung.gut = 0; leistung.zuletztRunter = jetzt; stufeSetzen(leistung.stufe - 1);
    } else if (fps <= soll * 0.9) leistung.gut = 0;
  }
  return true;
}

function schritt(jetzt) {
  if (!leistungMessen(jetzt || performance.now())) return;
  const t0 = performance.now();
  uhr.update(); const dt = Math.min(0.1, uhr.getDelta()), t = uhr.getElapsed();
  leistung.bild++;
  leistung.schattenT += dt; if (leistung.schattenT > 0.25 && renderer.shadowMap.enabled) { leistung.schattenT = 0; renderer.shadowMap.needsUpdate = true; }

  // Gehen
  if (!fokus) {
    if (!zielAlt) zielAlt = ziel.pos.clone();
    const vor = new THREE.Vector3(-Math.sin(ziel.yaw), 0, -Math.cos(ziel.yaw)), seite = new THREE.Vector3(Math.cos(ziel.yaw), 0, -Math.sin(ziel.yaw));
    const tempo = (tasten.has("shift") ? 7 : 3.6) * dt;
    let vx = 0, vz = 0;                                                   // vorwärts / seitwärts (-1…1)
    if (tasten.has("w") || tasten.has("arrowup")) vz += 1;
    if (tasten.has("s") || tasten.has("arrowdown")) vz -= 1;
    if (tasten.has("d")) vx += 1;
    if (tasten.has("a")) vx -= 1;
    vx += stick.x; vz += stick.y;
    const l = Math.hypot(vx, vz); if (l > 1) { vx /= l; vz /= l; }          // diagonal nicht schneller
    bewegt = l > 0.05;
    if (bewegt) { if (fokus && !flug) zurueck(); ziel.pos.addScaledVector(vor, vz * tempo * (TOUCH ? 1.25 : 1)).addScaledVector(seite, vx * tempo * (TOUCH ? 1.25 : 1)); weg.length = 0; }
    if (tasten.has("arrowleft")) ziel.yaw += 1.8 * dt;
    if (tasten.has("arrowright")) ziel.yaw -= 1.8 * dt;
    begrenzen(ziel.pos, zielAlt); zielAlt.copy(ziel.pos);
  }
  if (weg.length && !fokus && blick.pos.distanceTo(ziel.pos) < 0.8) ziel.pos.copy(weg.shift());
  if (flug) {
    flug.t = Math.min(1, flug.t + dt / flug.dauer);
    const k = flug.t < 0.5 ? 4 * flug.t ** 3 : 1 - (-2 * flug.t + 2) ** 3 / 2;
    kamera.position.lerpVectors(flug.von, flug.nach, k);
    kamera.quaternion.slerpQuaternions(flug.vonQ, flug.nachQ, k);
    if (flug.t >= 1) { flug = null; if (!fokus) { blick.pos.copy(ziel.pos); blick.yaw = ziel.yaw; blick.pitch = ziel.pitch; } }
  } else if (!fokus) {
    const a = 1 - Math.exp(-dt * 6);
    blick.pos.lerp(ziel.pos, a);
    blick.yaw += (ziel.yaw - blick.yaw) * Math.min(1, a * 2);
    blick.pitch += (ziel.pitch - blick.pitch) * Math.min(1, a * 2);
    const wippen = bewegt ? Math.sin(t * 9) * 0.025 : 0;
    kamera.position.set(blick.pos.x, blick.pos.y + wippen, blick.pos.z);
    kamera.quaternion.copy(quatAus(blick.yaw, blick.pitch));
  }

  // Mitarbeiter lebendig machen
  for (const p of Object.values(plaetze)) {
    const m = daten[p.id] || {}, arbeitet = m.status === "laeuft";
    p.gruppe.worldToLocal(tmpV.copy(kamera.position));
    const zuMir = Math.atan2(tmpV.x - p.stuhl.position.x, tmpV.z - p.stuhl.position.z);   // 0 = Rücken zum Besucher
    const nah = fokus === p.id || (Math.hypot(tmpV.x, tmpV.z) < 3.6 && !arbeitet);
    const zuMirN = ((Math.PI + zuMir + Math.PI) % (Math.PI * 2)) - Math.PI;
    const sollDreh = nah ? (fokus === p.id ? Math.max(-1.1, Math.min(1.1, zuMirN)) : zuMirN) : (arbeitet ? 0 : Math.sin(t * 0.3 + p.phase) * 0.35);
    let d = ((sollDreh - p.dreh + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    p.dreh += d * Math.min(1, dt * 3.2);
    p.stuhl.rotation.y = p.dreh;
    p.kopf.rotation.y = nah ? Math.max(-0.5, Math.min(0.5, d)) : Math.sin(t * 0.7 + p.phase) * 0.25;
    p.kopf.rotation.x = nah ? -0.12 : arbeitet ? 0.18 : Math.sin(t * 0.5 + p.phase) * 0.06;
    p.person.position.y = Math.sin(t * 1.6 + p.phase) * 0.006;
    p.arme.forEach(({ arm, unter, s }, i) => {
      const tippen = arbeitet && !nah ? Math.max(0, Math.sin(t * 16 + i * 2.1 + p.phase)) * 0.12 : 0;
      arm.rotation.x = (nah ? 0.05 : 0.35) + tippen;
      unter.rotation.x = nah ? -0.5 + Math.sin(t * 2 + i) * 0.05 : 0.1 - tippen * 0.8;
    });
    const fa = arbeitet ? 0xff1f3d : m.status === "pausiert" ? 0xffb02e : m.status === "bereit" || m.status === "wartet" ? 0x2ee59d : m.status === "fehler" ? 0xffb02e : 0x55555d;
    p.ring.material.color.setHex(fa);
    p.ring.material.opacity = arbeitet ? 0.55 + Math.sin(t * 5) * 0.35 : 0.7;
    p.ring.scale.setScalar(ueber === p.id || fokus === p.id ? 1.12 : 1);
    p.schild.visible = fokus !== p.id;
    p.schirmLicht.intensity = arbeitet ? 1.2 + Math.sin(t * 7) * 0.25 : 0.6;
  }

  // Data Grabber: LEDs je Kern, Lüfter, Mini-Bildschirme, Teilchen zum Wissenskern
  const gp = plaetze.grabber;
  if (gp) {
    const kerne = (last && last.kerne) || [];
    for (const { led, k, r } of gp.extra.leds) {
      const w = kerne.length ? kerne[k % kerne.length] : 0, an = r < Math.round((w / 100) * 10);
      led.material.color.setHex(an ? (r > 7 ? 0xff1f3d : r > 4 ? 0xffb02e : 0x2ee59d) : 0x16161a);
    }
    gp.extra.luefter.rotation.z -= dt * (1 + ((last && last.gpu) || 0) / 6);
    gp.extra.minis.forEach((mi) => { mi.wachsen = Math.min(1, mi.wachsen + dt * 2.5); mi.gruppe.scale.setScalar(0.01 + mi.wachsen * 0.99); mi.gruppe.position.y = Math.sin(t * 1.5 + mi.gruppe.userData.x) * 0.015; });
    const lernt = (daten.grabber || {}).status === "laeuft";
    teilchenTakt -= dt;
    if (lernt && teilchenTakt <= 0) { teilchenTakt = 0.5 / Math.max(1, (last && last.aktive_videos) || 1); teilchenStarten(gp.gruppe.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 1.6, 1.95, -0.36))); }
  }
  for (let i = teilchen.length - 1; i >= 0; i--) {
    const tl = teilchen[i], u = tl.userData; u.t += dt * u.v;
    if (u.t >= 1) { szene.remove(tl); tl.material.dispose(); teilchen.splice(i, 1); kern.userData.puls = 1; continue; }
    tl.position.copy(u.kurve.getPoint(u.t));
  }
  // Wissenskern
  kern.userData.puls = Math.max(0, (kern.userData.puls || 0) - dt * 2);
  const gr = (kern.userData.groesse || 0.8) * (1 + kern.userData.puls * 0.08);
  kernKugel.scale.setScalar(gr); kernNetz.scale.setScalar(gr);
  kernKugel.rotation.y += dt * 0.3; kernNetz.rotation.y -= dt * 0.18; kernNetz.rotation.x += dt * 0.07;
  kernKugel.position.y = kernNetz.position.y = 1.55 + Math.sin(t * 1.2) * 0.06;
  kernKugel.material.emissiveIntensity = 1.1 + kern.userData.puls * 1.5 + Math.sin(t * 2) * 0.15;
  kernLicht.intensity = 3 + kern.userData.puls * 4;
  kernRing.rotation.z += dt * 0.5;
  karte.zeichnen(dt, t);
  kiLager.takt(dt, t); praesentation.takt(dt); schraenkeTakt(dt); boxTakt(t);
  if (leistung.bild % 6 === 0) immoRaum.takt();
  if (stadt.blink) { const an = Math.sin(t * 2.2) > 0.2; for (const b of stadt.blink) b.visible = an; }
  if (!$("wissen_blase").hidden) {
    const w = JSON.parse($("wissen_blase").dataset.welt || "[0,0,0]"), k = tmpV.set(w[0], w[1], w[2]).project(kamera);
    $("wissen_blase").style.left = Math.max(170, Math.min(innerWidth - 170, ((k.x + 1) / 2) * innerWidth)) + "px";
    $("wissen_blase").style.top = Math.max(40, ((1 - k.y) / 2) * innerHeight) + "px";
    if (k.z > 1) wissenBlaseZu();
  }
  if (plaetze.immobiliensucher) plaetze.immobiliensucher.extra.nadel.position.y = 0.83 + Math.abs(Math.sin(t * 2)) * 0.04;
  if (plaetze.autosucher && daten.autosucher && daten.autosucher.status === "laeuft") plaetze.autosucher.extra.autos.forEach((a, i) => (a.rotation.y += dt * (0.6 + i * 0.1)));

  // Hover
  if (!ziehen && leistung.bild % 3 === 0) {
    const h = treffer();
    ueber = h && h.art === "mitarbeiter" ? h.id : null;
    canvas.classList.toggle("zeigt", !!h && h.art !== "boden");
  }
  // Sprechblase über dem Kopf halten
  if (fokus && plaetze[fokus]) {
    const k = plaetze[fokus].kopf.getWorldPosition(tmpV); k.y += 0.1; k.project(kamera);
    const bl = $("blase"), bw = bl.offsetWidth + 80, bh = bl.offsetHeight / 2 + 10;
    bl.style.left = Math.max(bw, Math.min(innerWidth - 10, ((k.x + 1) / 2) * innerWidth)) + "px";
    bl.style.top = Math.max(bh + 60, Math.min(innerHeight - bh, ((1 - k.y) / 2) * innerHeight)) + "px";
  }
  const t1 = performance.now();
  renderer.render(szene, kamera);
  const t2 = performance.now();
  leistung.ms = [Math.round((t1 - t0) * 10) / 10, Math.round((t2 - t1) * 10) / 10, renderer.info.render.calls, renderer.info.render.triangles];
}

function ohne3d() {
  $("welt").hidden = true; $("ohne3d").hidden = false;
  $("ohne3d").innerHTML = [["/ui/grabber.html", "🧠"], ["/ui/immo/index.html", "🏠"], ["/ui/auto.html", "🚗"]].map(([u, s]) => `<a href="${u}">${s}</a>`).join("");
}

// Start: von draußen aus der Stadt durchs Fenster ins Büro – oder, wenn man aus einem Arbeitsplatz zurückkommt, aus dessen Bildschirm heraus
await laden();
const ausBildschirm = sessionStorage.getItem("xenon_aus_bildschirm");
sessionStorage.removeItem("xenon_aus_bildschirm");
if (ausBildschirm && plaetze[ausBildschirm]) {
  szene.updateMatrixWorld(true);
  const [pos, quat] = bildschirmPose(plaetze[ausBildschirm], 0.32);
  kamera.position.copy(pos); kamera.quaternion.copy(quat);
  vorFokus = { pos: ziel.pos.clone(), yaw: ziel.yaw, pitch: ziel.pitch };
  blick.pos.copy(ziel.pos); blick.yaw = ziel.yaw; blick.pitch = ziel.pitch;
  fokus = ausBildschirm;
  setTimeout(() => fokussieren(ausBildschirm), 250);
} else {
  kamera.position.copy(blick.pos); kamera.quaternion.copy(quatAus(blick.yaw, blick.pitch));
  fliegen(ziel.pos.clone(), quatAus(ziel.yaw, ziel.pitch), 3.2);
  if (location.hash.length > 1 && plaetze[location.hash.slice(1)]) setTimeout(() => fokussieren(location.hash.slice(1)), 3300);
}
lastLaden(); grabberLaden(true); kanaeleLaden(); projektordnerLaden();
// Beim Betreten des Büros ist kein Projekt geladen (außer man kommt gerade aus einem Arbeitsplatz zurück)
(async () => {
  if (!ausBildschirm && !BESUCHER) for (const [id, bereich] of Object.entries(BEREICH)) {
    if ((daten[id] || {}).status === "laeuft") continue;
    try { await fetch("/api/projekte/schliessen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bereich }) }); } catch (e) { /* alt */ }
  }
  projekteLaden();
})();
setInterval(projekteLaden, 5000);
boxLaden(); setInterval(boxLaden, 6000);
immoLaden(); setInterval(immoLaden, 4000);
// Herzschlag: solange das Büro sichtbar ist, lässt die GPU-KI der Grafik Luft
async function herzschlag() { if (document.hidden || BESUCHER) return; try { await fetch("/api/grabber/ui_sichtbar", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"sichtbar":true}' }); } catch (e) { /* alt */ } }
herzschlag(); setInterval(herzschlag, 5000);
document.addEventListener("visibilitychange", herzschlag);
setInterval(projektordnerLaden, 60000);
setInterval(laden, 4000);
setInterval(lastLaden, 3000);
setInterval(() => grabberLaden(++grabberLaden.n % 5 === 0), 5000); grabberLaden.n = 0;
setInterval(kanaeleLaden, 10000);
setTimeout(() => { karte.umschalten(true, false); }, 3600);
setTimeout(() => $("tasten").classList.add("weg"), 7000);
document.addEventListener("visibilitychange", () => renderer.setAnimationLoop(document.hidden ? null : schritt));
renderer.setAnimationLoop(schritt);
