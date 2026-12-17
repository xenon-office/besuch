// Finanzblatt · Handy-App (PWA). Liest blatt.json/kurse.json aus dem Daten-Zweig, meldet das Handy für Push an.
import { VAPID, RSA, DATEN, ANMELDEN } from "./schluessel.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const FLAGGE = { DE: "🇩🇪", US: "🇺🇸", EU: "🇪🇺" };
const THEMEN = [["alle", "●"], ["index", "📈"], ["zahlen", "💰"], ["zinsen", "🏦"], ["konjunktur", "🌡"], ["politik", "🏛"],
  ["rohstoffe", "🛢"], ["krypto", "₿"], ["deal", "🤝"], ["krise", "💥"], ["aktie", "📊"]];
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installiert = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let filter = localStorage.getItem("fb_filter") || "alle";
let blatt = null;
const gesehen = new Set(JSON.parse(localStorage.getItem("fb_gesehen") || "[]"));

function vor(iso) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  return m < 1 ? "jetzt" : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} T`;
}
const zahl = (x, n = 2) => Number(x).toLocaleString("de-DE", { minimumFractionDigits: n, maximumFractionDigits: n });

/* ---------- Daten ---------- */
async function holen(datei) {
  const url = DATEN + datei + "?m=" + Math.floor(Date.now() / 60000);
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    localStorage.setItem("fb_" + datei, JSON.stringify(d));
    return d;
  } catch (e) {
    const alt = localStorage.getItem("fb_" + datei);
    return alt ? JSON.parse(alt) : null;
  }
}

async function laden() {
  const [b, k] = await Promise.all([holen("blatt.json"), holen("kurse.json")]);
  if (k) zeigeKurse(k);
  if (b) { blatt = b; zeigeBlatt(); }
  else if (!blatt) $("leer").innerHTML = '<div class="nix">⌁</div>';
  if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {});
}

function zeigeKurse(k) {
  $("kurse").innerHTML = (k.werte || []).filter((w) => w.kurs != null).map((w) => {
    const d = w.d ?? 0, kl = d > 0.005 ? "hoch" : d < -0.005 ? "tief" : "";
    const nk = w.id === "eurusd" ? 4 : w.kurs >= 1000 ? 0 : 2;
    return `<div class="kurs ${kl}"><small>${esc(w.name)}</small><b>${zahl(w.kurs, nk)}</b><i>${d >= 0 ? "▲" : "▼"} ${zahl(Math.abs(d), 1)} %</i></div>`;
  }).join("");
}

function zeigeFilter() {
  const anz = {};
  for (const m of blatt?.meldungen || []) anz[m.thema] = (anz[m.thema] || 0) + 1;
  $("filter").innerHTML = THEMEN.filter(([t]) => t === "alle" || anz[t]).map(([t, s]) =>
    `<button data-t="${t}" class="${t === filter ? "an" : ""}">${s}${t !== "alle" ? `<sup>${anz[t]}</sup>` : ""}</button>`).join("");
}
$("filter").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  filter = b.dataset.t; localStorage.setItem("fb_filter", filter); zeigeFilter(); zeigeBlatt();
});

function zeigeBlatt() {
  const d = new Date(blatt.stand);
  $("datum").textContent = d.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
  $("stand").textContent = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  $("live").classList.toggle("alt", Date.now() - d > 40 * 60000);
  zeigeFilter();
  const liste = (blatt.meldungen || []).filter((m) => filter === "alle" || m.thema === filter);
  if (!liste.length) { $("blatt").innerHTML = '<div class="leer"><div class="nix">∅</div></div>'; return; }
  $("blatt").innerHTML = liste.map((m, i) => {
    const neu = !gesehen.has(m.id) && gesehen.size > 0;
    const hitze = `<span class="fn-hitze s${m.stufe}">${[1, 2, 3].map((n) => `<i class="${n <= m.stufe ? "an" : ""}"></i>`).join("")}</span>`;
    const ak = m.prozent != null && m.richtung ? `<span class="fn-aktie ${m.richtung > 0 ? "hoch" : "tief"}">${m.richtung > 0 ? "▲" : "▼"} ${zahl(m.prozent, m.prozent % 1 ? 1 : 0)} %</span>` : "";
    const quellen = [...new Set(m.quellen.map((q) => q[0]))].map((q) => `<span>${esc(q)}</span>`).join("");
    const link = (m.quellen[0] || [])[1] || "#";
    return `<a class="fn ${i === 0 ? "lead" : ""} ${neu ? "neu" : ""}" href="${esc(link)}" target="_blank" rel="noopener" style="--d:${Math.min(i, 12) * 0.03}s">
      <div class="fn-meta"><span class="fn-sym">${m.symbol}</span>${m.laender.map((l) => `<span class="fn-flag">${FLAGGE[l] || ""}</span>`).join("")}
        <time>${vor(m.zeit)}</time>${ak}${m.push ? '<span class="fn-push">🔔</span>' : ""}${hitze}</div>
      <h2>${esc(m.titel)}</h2>${m.text && m.text !== m.titel ? `<p>${esc(m.text)}</p>` : ""}
      <div class="fn-q">${quellen}</div></a>`;
  }).join("");
  for (const m of blatt.meldungen || []) gesehen.add(m.id);
  localStorage.setItem("fb_gesehen", JSON.stringify([...gesehen].slice(-300)));
}

/* ---------- Installieren ---------- */
let installEreignis = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEreignis = e; });
function installZeigen() {
  const s = $("install"); s.className = "sheet " + (ios ? "ios" : "android"); s.hidden = false;
}
$("install").addEventListener("click", (e) => { if (e.target.id === "install") $("install").hidden = true; });
$("installieren").onclick = async () => {
  if (installEreignis) { installEreignis.prompt(); await installEreignis.userChoice; installEreignis = null; }
  $("install").hidden = true;
};

/* ---------- Push anmelden ---------- */
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const vonB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const vonB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function verschluesseln(text) {
  const pub = await crypto.subtle.importKey("spki", vonB64(RSA), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
  const k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(text));
  const wk = await crypto.subtle.encrypt({ name: "RSA-OAEP" }, pub, await crypto.subtle.exportKey("raw", k));
  return `XFB1.${b64u(wk)}.${b64u(iv)}.${b64u(ct)}`;
}

function glockeZeigen() {
  const g = $("glocke"), st = localStorage.getItem("fb_push");
  g.classList.toggle("an", st === "an"); g.classList.toggle("wartet", st === "wartet");
}

async function anmelden() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    if (!installiert) return installZeigen();
    return toast("Push wird hier nicht unterstützt");
  }
  if (ios && !installiert) return installZeigen();                          // iPhone: Push nur in der installierten App
  const erlaubt = await Notification.requestPermission();
  if (erlaubt !== "granted") return toast("🔕");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vonB64u(VAPID) });
  const j = sub.toJSON();
  const geraet = ios ? "iPhone" : /android/i.test(navigator.userAgent) ? "Android" : "Browser";
  const code = await verschluesseln(JSON.stringify({ endpoint: j.endpoint, keys: j.keys, geraet }));
  localStorage.setItem("fb_push", "wartet"); glockeZeigen();
  // Einmalig: Anmeldung als GitHub-Issue (verschlüsselt). Der Agent trägt das Handy ein und schickt einen Test-Push.
  const url = `${ANMELDEN}?title=${encodeURIComponent("abo " + geraet)}&body=${encodeURIComponent(code)}`;
  window.open(url, "_blank");
}
$("glocke").onclick = () => {
  if (localStorage.getItem("fb_push") === "an") return toast("🔔 ✓");
  anmelden().catch((e) => toast("⚠ " + e.message));
};

function toast(t) {
  const el = $("toast"); el.textContent = t; el.hidden = false;
  clearTimeout(toast.u); toast.u = setTimeout(() => (el.hidden = true), 2600);
}

/* ---------- Start ---------- */
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js");
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.art === "push") { localStorage.setItem("fb_push", "an"); glockeZeigen(); laden(); }
  });
}
if (!installiert && !sessionStorage.getItem("fb_hinweis") && (ios || /android/i.test(navigator.userAgent))) {
  sessionStorage.setItem("fb_hinweis", "1"); setTimeout(installZeigen, 900);
}
glockeZeigen();
laden();
setInterval(laden, 2 * 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) laden(); });
