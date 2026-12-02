"use strict";
/* ShowUp client: vanilla JS. Talks to server.py over /api. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
let pendingTiny = false, quietState = false;
let TOKEN = localStorage.getItem("showup_token") || "", S = null, WORLD = null, tab = "village", cat = "nature", sel = null, selected = null, pendingHabit = null, flash = null, prevLevel = 0, prevJourney = -1, fetchedAt = 0;

async function api(path, body) {
  const res = await fetch("/api" + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(TOKEN ? { Authorization: "Bearer " + TOKEN } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (res.status === 401 && TOKEN) { logout(); throw new Error(j.error || "Please log in."); }
  if (!res.ok) throw new Error(j.error || "Something went wrong.");
  return j;
}
function toast(msg, ms = 3200) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, ms); }
function modal(html) { $("#mcard").innerHTML = html; $("#modal").classList.remove("solid"); $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; }
$("#modal").addEventListener("click", e => { if (e.target.id === "modal") closeModal(); });
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function confetti(n = 46) { const cols = ["#4d8dff", "#f5b83d", "#3ddc84", "#ff5b5b", "#fff"]; for (let i = 0; i < n; i++) { const e = document.createElement("i"); e.className = "conf"; e.style.left = Math.random() * 100 + "vw"; e.style.background = cols[i % 5]; e.style.animationDelay = Math.random() * .5 + "s"; document.body.appendChild(e); setTimeout(() => e.remove(), 2600); } }
function fmtTime(sec) { sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return h + "h " + String(m).padStart(2, "0") + "m"; }

/* ------------------------------------------------------------ animals: chibi pixel art (24x24), drawn in code with poses */
const SPNAME = { sheep: "Sheep", fox: "Fox", owl: "Owl", monkey: "Monkey", giraffe: "Giraffe", lion: "Lion", panda: "Panda", rabbit: "Rabbit", frog: "Frog", bear: "Bear", croc: "Croc", penguin: "Penguin", elephant: "Elephant", chicken: "Chicken", pig: "Pig", duck: "Duck", deer: "Deer", flamingo: "Flamingo", tiger: "Tiger" };
function shadeHex(h, k) { const n = parseInt(h.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255;
  if (k < 0) { r *= 1 + k; g *= 1 + k; b *= 1 + k; } else { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
  return "#" + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join(""); }
// body colours per animal: B body, H head, E ears, I inner ear, M muzzle, L belly, F feet, N nose, plus extras
const CH = {
  panda:    { B: "#f4f2ec", H: "#f4f2ec", E: "#26252d", F: "#26252d", A: "#26252d", ears: "round", M: "#ffffff", N: "#26252d", L: null, x: "panda" },
  bear:     { B: "#a8723f", H: "#b67d46", E: "#8a5a2e", I: "#d9a774", F: "#6e4524", ears: "round", M: "#e6c296", N: "#3a2414", L: "#d39d68" },
  rabbit:   { B: "#f5f0ea", H: "#f7f3ee", E: "#f5f0ea", I: "#f7a6c4", F: "#e7dfd6", ears: "long", M: "#ffffff", N: "#f07aa3", L: "#ffffff" },
  sheep:    { B: "#fbf8f1", H: "#3f3a44", E: "#3f3a44", F: "#3f3a44", ears: "floppy", M: "#57505c", N: "#1d1a20", x: "sheep" },
  fox:      { B: "#ec7a30", H: "#ef7f33", E: "#ec7a30", I: "#3a2418", F: "#3a2418", ears: "point", M: "#fff6ec", N: "#2a1a14", L: "#fff6ec", x: "fox" },
  frog:     { B: "#4fbf5a", H: "#55c862", F: "#3f9e48", ears: "none", L: "#c8f0a0", N: null, x: "frog" },
  owl:      { B: "#8a5a34", H: "#946139", E: "#7a4c2a", F: "#f0a030", ears: "tuft", L: "#d8b88a", x: "owl" },
  monkey:   { B: "#8c5a30", H: "#94603a", E: "#8c5a30", I: "#e9c49c", F: "#6e4524", ears: "side", M: "#efcfa6", N: "#3a2414", L: "#e3bd92", x: "monkey" },
  croc:     { B: "#4cae5c", H: "#52b862", F: "#3d8f4a", ears: "none", L: "#e6efb4", x: "croc" },
  penguin:  { B: "#2f3a5c", H: "#2f3a5c", F: "#f5a623", ears: "none", L: "#ffffff", x: "penguin" },
  giraffe:  { B: "#efc04e", H: "#f1c656", E: "#efc04e", I: "#c98a2c", F: "#7a4f1e", ears: "side", M: "#f7dc96", N: "#5a3a16", x: "giraffe" },
  elephant: { B: "#a3acbf", H: "#a9b2c4", E: "#98a1b5", I: "#e0b7c4", F: "#868fa3", ears: "elephant", N: null, L: "#bcc4d4", x: "elephant" },
  lion:     { B: "#e3aa52", H: "#e8b25a", E: "#e3aa52", F: "#b97d34", ears: "small", M: "#f8e0b0", N: "#6b3d1e", L: "#f2cf8c", x: "lion" },
  chicken:  { B: "#fff9ee", H: "#fff9ee", F: "#f5a623", ears: "none", L: null, x: "chicken" },
  pig:      { B: "#f7a9ba", H: "#f9b1c1", E: "#f08da3", I: "#e57a93", F: "#d9788f", ears: "point", N: null, L: "#fcc6d2", x: "pig" },
  duck:     { B: "#fff3d6", H: "#2f9a58", F: "#f5a623", ears: "none", L: "#ffffff", x: "duck" },
  deer:     { B: "#b8743c", H: "#c07c42", E: "#b8743c", I: "#f0c8a0", F: "#5a3a1c", ears: "side", M: "#f6e2c6", N: "#2a1a0c", L: "#f3dcbc", x: "deer" },
  flamingo: { B: "#f47aa3", H: "#f585ab", F: "#e05a88", ears: "none", L: "#f9a8c3", x: "flamingo" },
  tiger:    { B: "#f28c2a", H: "#f39232", E: "#f28c2a", I: "#fff4e4", F: "#f28c2a", ears: "small", M: "#fff4e4", N: "#e07a93", L: "#fff4e4", x: "tiger" }
};
const OUTFITS = [null, null, "bow", "scarf", "flowers", "shades", "party", "crown"];  // index = bond level that unlocks it
const OUTFIT_NAME = { bow: "Bow", scarf: "Scarf", flowers: "Flower crown", shades: "Sunglasses", party: "Party hat", crown: "Crown" };
function paintAnimal(sp, pose = "idle", outfit = null) {
  const c = CH[sp] || CH.panda, G = Array.from({ length: 24 }, () => Array(24).fill(null)), FLAT = Array.from({ length: 24 }, () => Array(24).fill(false));
  const put = (x, y, col, flat) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < 24 && y >= 0 && y < 24 && col) { G[y][x] = col; FLAT[y][x] = !!flat; } };
  const ell = (cx, cy, rx, ry, col, flat) => { for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1) put(x, y, col, flat); };
  const rect = (x, y, w, h, col, flat) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, col, flat); };
  const tri = (a, b, d, col, flat) => { const s = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const p = [x + .5, y + .5], d1 = s(p, a, b), d2 = s(p, b, d), d3 = s(p, d, a); if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) put(x, y, col, flat); } };
  const M = v => 24 - v;  // mirror a continuous x
  const both = f => { f(v => v, x => x); f(M, x => 23 - x); };  // f(mirrorContinuous, mirrorPixel)
  const walk = pose === "walk1" ? 1 : pose === "walk2" ? 2 : 0, x = c.x;
  const eyesClosed = pose === "blink" || pose === "sleep", happy = pose === "happy" || pose === "eat", mouthOpen = pose === "eat" || pose === "happy";
  // tails and things behind the body
  if (x === "fox") { ell(20, 17, 3, 4.5, c.B); ell(21, 14, 1.8, 2, "#fff6ec"); }
  if (x === "monkey") { rect(19, 15, 2, 5, c.B); rect(20, 13, 3, 2, c.B); }
  if (x === "pig") { put(19, 17, c.E); put(20, 16, c.E); put(21, 17, c.E); }
  if (x === "lion") { ell(20, 20, 1.2, 1.2, "#8a4a22"); }
  if (x === "croc") { tri([16, 17], [16, 21], [23, 21], c.F); }
  // ears behind the head
  const ears = c.ears;
  if (ears === "round") both((m, p) => { ell(m(6.2), 4.4, 2.7, 2.7, c.E); if (c.I) ell(m(6.2), 4.6, 1.3, 1.3, c.I); });
  if (ears === "small") both((m, p) => { ell(m(6), 4.6, 2.2, 2.2, c.E); ell(m(6), 4.8, 1.1, 1.1, c.I || c.E); });
  if (ears === "point") both((m, p) => { tri([m(3.6), 0.4], [m(3.2), 7], [m(10), 4.2], c.E); tri([m(4.4), 2.2], [m(4.2), 6], [m(8), 4.6], c.I || c.E); });
  if (ears === "long") both((m, p) => { ell(m(8.6), 3, 1.9, 5, c.E); ell(m(8.6), 3.4, .9, 3.6, c.I); });
  if (ears === "floppy") both((m, p) => { tri([m(4), 6], [m(9), 5.5], [m(2.6), 11], c.E); });
  if (ears === "side") both((m, p) => { ell(m(3.4), 7.2, 2.6, 1.5, c.E); ell(m(3.6), 7.2, 1.4, .7, c.I || c.E); });
  if (ears === "tuft") both((m, p) => { tri([m(4), 1], [m(5), 6], [m(9), 5], c.E); });
  if (ears === "elephant") both((m, p) => { ell(m(3.6), 10, 3.6, 4.6, c.E); ell(m(3.9), 10, 2.2, 3, c.I); });
  if (x === "giraffe") both((m, p) => { rect(p(9), 0, 1, 4, "#c98a2c"); rect(p(9) - (p(9) > 12 ? 0 : 0), 0, 1, 1, "#7a4f1e"); });
  if (x === "deer") both((m, p) => { rect(p(8), 0, 1, 4, "#7a5230"); put(p(7), 1, "#7a5230"); put(p(6), 0, "#7a5230"); put(p(9), 1, "#7a5230"); });
  if (x === "lion") { ell(12, 10, 10.6, 9.6, "#a5562a"); for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; put(12 + Math.cos(a) * 10.6, 10 + Math.sin(a) * 9.6, "#8a4422"); } }
  if (x === "sheep") { for (const [a, b] of [[6, 16], [9, 14], [12, 13.4], [15, 14], [18, 16], [6, 19.5], [18, 19.5], [9, 21], [15, 21], [12, 21.4]]) ell(a, b, 2.6, 2.4, c.B); }
  // body, arms, feet
  const fy = [[21, 21], [20, 21], [21, 20]][walk];
  if (x === "flamingo") { rect(10, 19, 1, 4, "#c94a78"); rect(13, 19, 1, 4, "#c94a78"); rect(9 - (walk === 1 ? 1 : 0), 22, 2, 1, c.F); rect(13, 22, 2, 1, c.F); }
  else { rect(7, fy[0], 3, 2, c.F); rect(14, fy[1], 3, 2, c.F); }
  if (x !== "sheep") ell(12, x === "flamingo" ? 16.5 : 17.6, x === "flamingo" ? 5.6 : 6.2, x === "flamingo" ? 3.8 : 4.6, c.B);
  else ell(12, 17.6, 6.4, 4.4, c.B);
  if (c.L) ell(12, x === "flamingo" ? 17 : 18.6, 3.6, x === "flamingo" ? 2.4 : 3, c.L);
  if (x === "panda") { rect(6, 14, 12, 2, "#26252d"); ell(12, 18.8, 3.2, 2.6, "#ffffff"); }
  const armc = c.A || shadeHex(c.B, -.06);
  if (x === "owl" || x === "chicken" || x === "duck" || x === "penguin" || x === "flamingo") both((m, p) => ell(m(6), 17.4, 1.8, 3, x === "penguin" ? "#26304d" : x === "duck" ? "#efe2bf" : shadeHex(c.B, -.08)));
  else if (x !== "sheep" && x !== "croc") both((m, p) => ell(m(6.6), 17.8, 1.6, 1.9, armc));
  if (x === "deer") for (const [a, b] of [[9, 16], [15, 17], [11, 19]]) put(a, b, "#fff3dc");
  if (x === "giraffe") for (const [a, b] of [[8, 16], [15, 16], [11, 19], [16, 19]]) rect(a, b, 2, 2, "#c98a2c");
  if (x === "tiger") for (const [a, b] of [[7, 16], [16, 16], [8, 19], [15, 19]]) rect(a, b, 1, 2, "#3a2418");
  // head
  if (x === "elephant") { ell(12, 9.6, 7.2, 6.4, c.H); }
  else if (x === "frog") { ell(12, 10.4, 8, 5.8, c.H); both((m, p) => { ell(m(7.4), 5.6, 3, 2.8, c.H); }); }
  else if (x === "croc") { ell(12, 9.6, 7.4, 5.8, c.H); ell(12, 13, 6.4, 2.6, shadeHex(c.H, .12)); both((m, p) => put(p(10), 11, "#2a4a2a")); for (const a of [8, 10, 13, 15]) put(a, 15, "#ffffff", true); for (const a of [9, 12, 15]) put(a, 3, c.F); }
  else if (x === "sheep") { ell(12, 9.4, 5.6, 5.4, c.H); for (const [a, b] of [[8, 4], [12, 3], [16, 4], [10, 3.6], [14, 3.6]]) ell(a, b, 2.4, 2, "#fbf8f1"); }
  else ell(12, 9.6, 7.6, 6.4, c.H);
  // face markings
  if (x === "panda") both((m, p) => ell(m(8.8), 10.2, 2.2, 2, "#26252d"));
  if (x === "monkey") { ell(12, 11, 5.6, 4.4, c.M); }
  if (x === "fox") { both((m, p) => ell(m(8), 12.4, 3.6, 2.4, c.M)); }
  if (x === "tiger") { both((m, p) => ell(m(8.2), 12.2, 3.2, 2.2, c.M)); for (const [a, b] of [[11, 4], [12, 4], [11, 5], [12, 5], [9, 5], [14, 5]]) put(a, b, "#3a2418"); both((m, p) => { put(p(5), 9, "#3a2418"); put(p(5), 11, "#3a2418"); }); }
  if (x === "owl") { both((m, p) => ell(m(8.6), 10, 3.2, 3.2, "#efd9b2")); }
  if (x === "penguin") { both((m, p) => ell(m(9), 10.8, 3.2, 3.6, "#ffffff")); }
  if (x === "giraffe") for (const [a, b] of [[7, 6], [16, 7], [15, 4]]) rect(a, b, 2, 1, "#c98a2c");
  if (c.M && !["monkey", "fox", "tiger"].includes(x)) ell(12, 12.4, 3.4, 2.3, c.M);
  if (x === "tiger" || x === "fox") ell(12, 12.6, 2.4, 1.8, c.M);
  // eyes
  const eyeY = x === "frog" ? 5 : 9, ink = "#1c1620";
  both((m, p) => {
    const ex = p(8) - (p(8) > 12 ? 1 : 0);  // left eye x 8-9, right x 14-15
    if (x === "owl") { ell(m(8.6), 10, 2.2, 2.2, "#f5d34e", true); }
    if (pose === "sad" || pose === "cry") { rect(ex, eyeY + 1, 2, 1, ink, true); put(p(8) > 12 ? ex + 1 : ex, eyeY, ink, true); if (pose === "cry") { put(ex, eyeY + 2, "#7fc4ff", true); put(ex, eyeY + 3, "#7fc4ff", true); } return; }
    if (eyesClosed) { rect(ex, eyeY + 1, 2, 1, ink, true); return; }
    if (happy) { put(ex - 1, eyeY + 1, ink, true); put(ex, eyeY, ink, true); put(ex + 1, eyeY, ink, true); put(ex + 2, eyeY + 1, ink, true); return; }
    rect(ex, eyeY, 2, 2, ink, true); put(ex, eyeY, "#ffffff", true);
  });
  // blush
  if (!["penguin", "croc", "frog"].includes(x)) both((m, p) => { put(p(6), 12, "#ff8fab", true); put(p(7), 12, "#ff9db6", true); });
  // nose, beaks, mouth
  if (x === "owl") { tri([11, 11], [13, 11], [12, 13.4], "#f0a030"); }
  else if (x === "chicken") { rect(11, 11, 2, 2, "#f5a623"); rect(11, 13, 2, 1, "#e63946"); ell(12, 2.6, 1.5, 1.6, "#e63946"); ell(10, 3.4, 1.2, 1.3, "#e63946"); ell(14, 3.4, 1.2, 1.3, "#e63946"); }
  else if (x === "duck" || x === "penguin") { rect(10, 11, 4, 2, "#f5a623"); rect(10, 12, 4, 1, "#e0901a"); }
  else if (x === "flamingo") { rect(11, 11, 3, 2, "#fff0e0"); rect(13, 12, 2, 2, "#2a2228"); }
  else if (x === "pig") { ell(12, 12.6, 2.8, 1.8, "#f07a96"); put(11, 12, "#a8465e", true); put(12, 12, "#a8465e", true); }
  else if (x === "elephant") { rect(11, 11, 2, 6 + (pose === "happy" ? -1 : 0), shadeHex(c.H, -.06)); put(13, 16 + (pose === "happy" ? -2 : 0), shadeHex(c.H, -.06)); both((m, p) => put(p(9), 14, "#ffffff", true)); }
  else if (c.N) { rect(11, 11, 2, 1, c.N, true); }
  if (!["owl", "chicken", "duck", "penguin", "flamingo", "elephant"].includes(x)) {
    const my = x === "frog" ? 11 : 13;
    if (pose === "eat") { rect(10, my, 4, 2, "#6b1f2a", true); rect(11, my + 1, 2, 1, "#ff6f8a", true); }
    else if (mouthOpen) { rect(11, my, 2, 2, "#6b1f2a", true); put(11, my + 1, "#ff6f8a", true); put(12, my + 1, "#ff6f8a", true); }
    else if (x === "frog") { rect(8, my, 8, 1, ink, true); }
    else if (pose === "sad" || pose === "cry") { put(10, my + 1, ink, true); put(11, my, ink, true); put(12, my, ink, true); put(13, my + 1, ink, true); }
    else { put(10, my, ink, true); put(11, my + 1, ink, true); put(12, my + 1, ink, true); put(13, my, ink, true); }
  } else if (pose === "eat") rect(11, 13, 2, 1, "#6b1f2a", true);
  // outfits
  if (outfit === "scarf") { rect(7, 14, 10, 2, "#e63946"); rect(14, 16, 2, 3, "#e63946"); for (const a of [8, 11, 14]) put(a, 14, "#ffffff", true); }
  if (outfit === "bow") { tri([14, 2], [14, 6], [17, 4], "#ff5c8a"); tri([20, 2], [20, 6], [17, 4], "#ff5c8a"); rect(16, 3, 2, 2, "#d93a6a"); }
  if (outfit === "flowers") for (let k = 0; k < 7; k++) { const a = Math.PI * (1.1 + k * .13); put(12 + Math.cos(a) * 7.2, 9.6 + Math.sin(a) * 6.4, ["#ff7fa8", "#ffe066", "#8fd3ff"][k % 3]); }
  if (outfit === "shades") { rect(7, eyeY, 4, 2, "#141418", true); rect(13, eyeY, 4, 2, "#141418", true); rect(11, eyeY, 2, 1, "#141418", true); put(7, eyeY, "#6a7aa0", true); put(13, eyeY, "#6a7aa0", true); }
  if (outfit === "party") { tri([12, -1], [8.5, 4.6], [15.5, 4.6], "#4d8dff"); put(12, 0, "#ffe066"); put(11, 3, "#ff5c8a"); put(13, 2, "#ffe066"); put(10, 4, "#ffe066"); }
  if (outfit === "crown") { rect(8, 2, 8, 2, "#f5c13d"); for (const a of [8, 11, 12, 15]) put(a, 1, "#f5c13d"); put(11, 2, "#e63946", true); put(14, 2, "#4d8dff", true); }
  // shading + outline
  const out = Array.from({ length: 24 }, () => Array(24).fill(null));
  for (let y = 0; y < 24; y++) for (let xx = 0; xx < 24; xx++) {
    const col = G[y][xx]; if (!col) { const n = (G[y - 1] || [])[xx] || (G[y + 1] || [])[xx] || G[y][xx - 1] || G[y][xx + 1]; if (n) out[y][xx] = "#231a24"; continue; }
    if (FLAT[y][xx]) { out[y][xx] = col; continue; }
    const below = (G[y + 1] || [])[xx], right = G[y][xx + 1], above = (G[y - 1] || [])[xx], left = G[y][xx - 1];
    out[y][xx] = !below || below !== col && y > 12 && !right ? shadeHex(col, -.2) : !right ? shadeHex(col, -.1) : !above || !left ? shadeHex(col, .16) : col;
  }
  return out;
}
const ANIM_CACHE = {};
const shinyHex = h => { if (h === "#231a24") return h; const n = parseInt(h.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255; return "#" + [b, r, g].map(v => v.toString(16).padStart(2, "0")).join(""); };
function animalCanvas(sp, pose = "idle", outfit = null, sil = false, shiny = false) {
  const key = sp + "|" + pose + "|" + outfit + "|" + sil + "|" + shiny; if (ANIM_CACHE[key]) return ANIM_CACHE[key];
  const g = paintAnimal(sp, pose, outfit), c = document.createElement("canvas"); c.width = c.height = 24; const x = c.getContext("2d");
  for (let y = 0; y < 24; y++) for (let i = 0; i < 24; i++) if (g[y][i]) { x.fillStyle = sil ? (g[y][i] === "#231a24" ? "#222d4a" : "#2f3c5e") : shiny ? shinyHex(g[y][i]) : g[y][i]; x.fillRect(i, y, 1, 1); }
  if (shiny && !sil) { x.fillStyle = "#ffe066"; for (const [a, b2] of [[21, 1], [20, 2], [22, 2], [21, 3]]) x.fillRect(a, b2, 1, 1); x.fillStyle = "#ffffff"; x.fillRect(21, 2, 1, 1); x.fillStyle = "#ffe066"; x.fillRect(2, 5, 1, 1); }
  return ANIM_CACHE[key] = c;
}
// draw an animal with its feet at (cx, by). sc is the old 10px-art scale: 2 -> 1x, 3 -> 1x, 5 -> 2x
function sprite(ctx, kind, cx, by, sc = 2, outline = true, sil = false, o = {}) {
  const s = o.scale || Math.max(1, Math.round(sc / 2.5)), img = animalCanvas(kind, o.pose || "idle", o.outfit || null, sil, !!o.shiny);
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(Math.round(cx), Math.round(by));
  if (o.flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -12 * s, -23 * s, 24 * s, 24 * s); ctx.restore();
}
function spriteCanvas(kind, w = 48, sil = false, o = {}) { const c = document.createElement("canvas"); c.width = c.height = 26; c.style.width = w + "px"; c.style.imageRendering = "pixelated"; sprite(c.getContext("2d"), kind, 13, 24, 2, true, sil, o); return c; }

function iconCanvas(kind, size = 72) { const c = document.createElement("canvas"); c.width = c.height = 32; c.style.width = size + "px"; const x = c.getContext("2d"); drawBuilding(x, kind, 0, 0); return c; }
function faceOf(name) { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return ["panda", "rabbit", "bear", "fox", "frog", "penguin"][h % 6]; }
function faceCanvas(name, w = 42) { return spriteCanvas(faceOf(name), w); }

/* ------------------------------------------------------------ buildings (32x32 tile, 2px units) */
const R = (c, ox, oy, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(ox + x * 2, oy + y * 2, w * 2, h * 2); };
const GR = (c, ox, oy) => R(c, ox, oy, 0, 0, 16, 16, "#58a84f");
const DRAW = {
  house(c, ox, oy, roof = "#c0392b") { R(c, ox, oy, 3, 7, 10, 7, "#e8d3a8"); R(c, ox, oy, 3, 13, 10, 1, "#b39b70"); for (let i = 0; i < 5; i++) R(c, ox, oy, 2 + i, 6 - i, 12 - 2 * i, 1, roof); R(c, ox, oy, 7, 10, 2, 4, "#5a3a1c"); R(c, ox, oy, 4, 9, 2, 2, "#f5d76e"); R(c, ox, oy, 10, 9, 2, 2, "#f5d76e"); },
  grove(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#3f8a3c"); for (const [x, b, h] of [[2, 12, 8], [5, 13, 10], [8, 12, 9], [11, 13, 11], [13, 12, 7]]) { for (let j = 0; j < h; j++) R(c, ox, oy, x, b - j, 1, 1, j % 3 ? "#6fcf5a" : "#3f9a3a"); R(c, ox, oy, x - 1, b - h + 1, 1, 1, "#8be07a"); R(c, ox, oy, x + 1, b - h + 2, 1, 1, "#8be07a"); R(c, ox, oy, x, b - h - 1, 1, 1, "#8be07a"); } },
  swamp(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#56673a"); R(c, ox, oy, 2, 3, 6, 4, "#3f5a35"); R(c, ox, oy, 8, 8, 7, 5, "#3f5a35"); R(c, ox, oy, 3, 4, 2, 1, "#8fbf5a"); R(c, ox, oy, 10, 10, 2, 1, "#8fbf5a"); R(c, ox, oy, 5, 12, 1, 1, "#c4d98a"); R(c, ox, oy, 11, 3, 1, 1, "#c4d98a"); R(c, ox, oy, 4, 8, 3, 1, "#2f8f4a"); },
  meadow(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#58a84f"); for (const [x, y, col] of [[2, 3, "#f4e285"], [6, 2, "#f59ac2"], [11, 4, "#fff"], [4, 8, "#f59ac2"], [9, 9, "#f4e285"], [13, 11, "#fff"], [3, 13, "#f4e285"], [7, 12, "#f59ac2"]]) R(c, ox, oy, x, y, 1, 1, col); },
  cave(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#4a9444"); for (let i = 0; i < 10; i++) R(c, ox, oy, 7 - i, 3 + i, 2 * i + 2, 1, i < 3 ? "#fff" : (i % 2 ? "#9aa0a8" : "#868c94")); R(c, ox, oy, 6, 10, 4, 4, "#23262b"); },
  pond(c, ox, oy) { GR(c, ox, oy); R(c, ox, oy, 3, 4, 10, 9, "#2f7fd1"); R(c, ox, oy, 2, 6, 12, 5, "#2f7fd1"); R(c, ox, oy, 4, 3, 8, 1, "#2f7fd1"); R(c, ox, oy, 4, 13, 8, 1, "#2f7fd1"); R(c, ox, oy, 5, 6, 3, 1, "#8fc6ff"); R(c, ox, oy, 9, 8, 2, 2, "#3dc47e"); R(c, ox, oy, 10, 8, 1, 1, "#f59ac2"); R(c, ox, oy, 5, 10, 2, 1, "#3dc47e"); R(c, ox, oy, 13, 3, 1, 4, "#2f7d3a"); R(c, ox, oy, 2, 11, 1, 3, "#2f7d3a"); },
  igloo(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#e4eef5"); R(c, ox, oy, 5, 3, 6, 1, "#fff"); R(c, ox, oy, 4, 4, 8, 1, "#fff"); R(c, ox, oy, 3, 5, 10, 1, "#fff"); R(c, ox, oy, 2, 6, 12, 7, "#fff"); R(c, ox, oy, 3, 8, 10, 1, "#c4d8e6"); R(c, ox, oy, 2, 11, 12, 1, "#c4d8e6"); R(c, ox, oy, 8, 6, 1, 2, "#c4d8e6"); R(c, ox, oy, 5, 9, 1, 2, "#c4d8e6"); R(c, ox, oy, 10, 9, 1, 2, "#c4d8e6"); R(c, ox, oy, 6, 9, 4, 4, "#3a4a5a"); R(c, ox, oy, 7, 8, 2, 1, "#3a4a5a"); },
  savanna(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#d3bf6a"); for (const [x, y] of [[1, 12], [4, 14], [12, 13], [14, 9], [2, 6]]) { R(c, ox, oy, x, y, 1, 2, "#b49a3f"); R(c, ox, oy, x + 1, y + 1, 1, 1, "#b49a3f"); } R(c, ox, oy, 7, 7, 2, 6, "#6b4a2a"); R(c, ox, oy, 2, 4, 12, 2, "#3d8f3f"); R(c, ox, oy, 4, 3, 8, 1, "#3d8f3f"); R(c, ox, oy, 3, 6, 2, 1, "#2f7d3a"); R(c, ox, oy, 11, 6, 2, 1, "#2f7d3a"); R(c, ox, oy, 11, 12, 3, 2, "#9aa0a8"); },
  pasture(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#6cbf5a"); for (const x of [1, 14]) R(c, ox, oy, x, 3, 1, 11, "#8a5a2b"); for (const y of [5, 11]) R(c, ox, oy, 1, y, 14, 1, "#c9a064"); for (const [x, y] of [[4, 8], [9, 7], [11, 9], [6, 13]]) R(c, ox, oy, x, y, 1, 1, "#f4e285"); R(c, ox, oy, 5, 7, 3, 2, "#f4f1ea"); R(c, ox, oy, 8, 7, 1, 1, "#3a3a3a"); },
  foxden(c, ox, oy) { GR(c, ox, oy); R(c, ox, oy, 5, 4, 6, 1, "#7a5a3a"); R(c, ox, oy, 4, 5, 8, 1, "#7a5a3a"); R(c, ox, oy, 3, 6, 10, 7, "#7a5a3a"); R(c, ox, oy, 4, 6, 3, 1, "#9a7a52"); R(c, ox, oy, 7, 8, 2, 1, "#23262b"); R(c, ox, oy, 6, 9, 4, 4, "#23262b"); R(c, ox, oy, 12, 11, 3, 3, "#2f7d3a"); R(c, ox, oy, 1, 12, 2, 2, "#2f7d3a"); },
  owltree(c, ox, oy) { GR(c, ox, oy); R(c, ox, oy, 6, 5, 4, 10, "#6b4a2a"); R(c, ox, oy, 2, 1, 12, 5, "#2f7d3a"); R(c, ox, oy, 4, 0, 8, 1, "#2f7d3a"); R(c, ox, oy, 3, 2, 2, 2, "#3d9a47"); R(c, ox, oy, 7, 7, 2, 3, "#23262b"); R(c, ox, oy, 7, 8, 1, 1, "#f5d76e"); R(c, ox, oy, 8, 8, 1, 1, "#f5d76e"); R(c, ox, oy, 5, 14, 6, 1, "#4a3220"); },
  jungle(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#2f6b34"); R(c, ox, oy, 4, 6, 2, 8, "#6b4a2a"); R(c, ox, oy, 10, 4, 2, 10, "#6b4a2a"); R(c, ox, oy, 1, 3, 8, 3, "#3fae4a"); R(c, ox, oy, 8, 1, 8, 3, "#3fae4a"); R(c, ox, oy, 7, 6, 1, 5, "#3d9a47"); R(c, ox, oy, 13, 4, 1, 4, "#3d9a47"); R(c, ox, oy, 11, 4, 2, 1, "#f5d76e"); R(c, ox, oy, 2, 13, 3, 2, "#4f9d4a"); },
  grassland(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#e0c878"); for (const [x, y] of [[1, 9], [3, 13], [6, 11], [13, 12], [2, 4], [8, 14]]) { R(c, ox, oy, x, y, 1, 3, "#b49a3f"); R(c, ox, oy, x + 1, y + 1, 1, 2, "#c9ae4f"); } R(c, ox, oy, 10, 3, 1, 10, "#6b4a2a"); R(c, ox, oy, 7, 1, 8, 2, "#3d8f3f"); R(c, ox, oy, 8, 0, 5, 1, "#3d8f3f"); },
  pride(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#d3bf6a"); R(c, ox, oy, 2, 6, 12, 8, "#9aa0a8"); R(c, ox, oy, 4, 4, 9, 2, "#9aa0a8"); R(c, ox, oy, 9, 3, 6, 2, "#868c94"); R(c, ox, oy, 2, 12, 12, 2, "#7d848c"); R(c, ox, oy, 5, 7, 2, 1, "#b0b5bc"); R(c, ox, oy, 12, 2, 1, 1, "#e0a84a"); R(c, ox, oy, 11, 2, 1, 1, "#a0522d"); },
  farm(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#58a84f"); R(c, ox, oy, 1, 2, 14, 12, "#8a5a2b"); for (let k = 0; k < 5; k++) R(c, ox, oy, 2, 3 + 2 * k, 12, 1, "#5fbf4a"); },
  treehouse(c, ox, oy) { GR(c, ox, oy); R(c, ox, oy, 6, 7, 4, 8, "#6b4a2a"); R(c, ox, oy, 1, 1, 14, 5, "#2f7d3a"); R(c, ox, oy, 3, 0, 10, 1, "#2f7d3a"); R(c, ox, oy, 2, 6, 2, 1, "#3d9a47"); R(c, ox, oy, 4, 6, 8, 4, "#c9a064"); R(c, ox, oy, 3, 5, 10, 1, "#c0392b"); R(c, ox, oy, 4, 4, 8, 1, "#c0392b"); R(c, ox, oy, 7, 7, 2, 2, "#f5d76e"); R(c, ox, oy, 7, 10, 1, 5, "#8a5a2b"); },
  burrows(c, ox, oy) { GR(c, ox, oy); R(c, ox, oy, 2, 3, 12, 11, "#b9a58a"); R(c, ox, oy, 1, 2, 14, 1, "#7a5a3a"); for (const y of [4, 7]) for (const x of [4, 7, 10]) R(c, ox, oy, x, y, 2, 2, (x + y) % 2 ? "#f5d76e" : "#7fb6ff"); R(c, ox, oy, 7, 11, 2, 3, "#5a3a1c"); R(c, ox, oy, 4, 11, 2, 2, "#f5d76e"); R(c, ox, oy, 10, 11, 2, 2, "#f5d76e"); },
  hospital(c, ox, oy) { R(c, ox, oy, 2, 5, 12, 9, "#f4f6f8"); R(c, ox, oy, 1, 4, 14, 2, "#4a90d9"); R(c, ox, oy, 7, 7, 2, 5, "#e63946"); R(c, ox, oy, 6, 8, 4, 2, "#e63946"); R(c, ox, oy, 7, 12, 2, 2, "#4a3220"); },
  police(c, ox, oy) { R(c, ox, oy, 2, 5, 12, 9, "#3d5a99"); R(c, ox, oy, 1, 4, 14, 2, "#27396b"); R(c, ox, oy, 7, 7, 2, 3, "#f5d76e"); R(c, ox, oy, 6, 8, 4, 1, "#f5d76e"); R(c, ox, oy, 7, 12, 2, 2, "#27200f"); },
  school(c, ox, oy) { R(c, ox, oy, 2, 6, 12, 8, "#b5533c"); R(c, ox, oy, 1, 5, 14, 1, "#e0b13a"); R(c, ox, oy, 6, 1, 4, 4, "#e0b13a"); R(c, ox, oy, 7, 2, 2, 2, "#fff2c4"); R(c, ox, oy, 4, 8, 2, 2, "#cfe6ff"); R(c, ox, oy, 10, 8, 2, 2, "#cfe6ff"); R(c, ox, oy, 7, 11, 2, 3, "#4a3220"); },
  library(c, ox, oy) { R(c, ox, oy, 2, 5, 12, 9, "#6b7fb5"); R(c, ox, oy, 1, 4, 14, 1, "#e0b13a"); R(c, ox, oy, 3, 3, 10, 1, "#e0b13a"); R(c, ox, oy, 3, 6, 1, 8, "#fff"); R(c, ox, oy, 12, 6, 1, 8, "#fff"); R(c, ox, oy, 5, 6, 6, 2, "#f5b83d"); R(c, ox, oy, 6, 6, 1, 2, "#c0392b"); R(c, ox, oy, 8, 6, 1, 2, "#3d5a99"); R(c, ox, oy, 7, 10, 2, 4, "#4a3220"); },
  market(c, ox, oy) { GR(c, ox, oy); for (let i = 0; i < 6; i++) R(c, ox, oy, 2 + 2 * i, 4, 2, 3, i % 2 ? "#fff" : "#e63946"); R(c, ox, oy, 2, 7, 1, 7, "#6b4a2a"); R(c, ox, oy, 13, 7, 1, 7, "#6b4a2a"); R(c, ox, oy, 2, 10, 12, 3, "#c9a064"); R(c, ox, oy, 4, 8, 2, 2, "#e63946"); R(c, ox, oy, 7, 8, 2, 2, "#f5b83d"); R(c, ox, oy, 10, 8, 2, 2, "#3dc47e"); R(c, ox, oy, 7, 11, 2, 1, "#ffe97a"); },
  barracks(c, ox, oy) { R(c, ox, oy, 1, 6, 14, 8, "#7a3b3b"); R(c, ox, oy, 0, 5, 16, 1, "#4a2323"); R(c, ox, oy, 8, 0, 1, 5, "#ccc"); R(c, ox, oy, 9, 0, 4, 2, "#e63946"); R(c, ox, oy, 7, 10, 2, 4, "#27200f"); R(c, ox, oy, 3, 8, 2, 2, "#f5d76e"); R(c, ox, oy, 11, 8, 2, 2, "#f5d76e"); },
  watchtower(c, ox, oy) { R(c, ox, oy, 5, 5, 6, 10, "#9aa0a8"); R(c, ox, oy, 5, 8, 6, 1, "#7d848c"); R(c, ox, oy, 5, 11, 6, 1, "#7d848c"); R(c, ox, oy, 3, 3, 10, 2, "#6b4a2a"); for (const x of [3, 7, 11]) R(c, ox, oy, x, 2, 2, 1, "#6b4a2a"); R(c, ox, oy, 8, 0, 1, 2, "#ccc"); R(c, ox, oy, 9, 0, 2, 1, "#4d8dff"); R(c, ox, oy, 7, 12, 2, 3, "#27200f"); R(c, ox, oy, 7, 7, 2, 1, "#27200f"); },
  bank(c, ox, oy) { R(c, ox, oy, 2, 6, 12, 8, "#ddd6c3"); R(c, ox, oy, 1, 5, 14, 1, "#e0b13a"); R(c, ox, oy, 3, 4, 10, 1, "#e0b13a"); R(c, ox, oy, 5, 3, 6, 1, "#e0b13a"); R(c, ox, oy, 7, 1, 2, 2, "#ffe97a"); for (const x of [3, 5, 10, 12]) R(c, ox, oy, x, 7, 1, 7, "#fff"); R(c, ox, oy, 7, 10, 2, 4, "#4a3220"); },
  palace(c, ox, oy) { R(c, ox, oy, 1, 6, 14, 8, "#d9d4c7"); for (const x of [0, 13]) { R(c, ox, oy, x, 3, 3, 11, "#c9c3b3"); R(c, ox, oy, x, 2, 3, 1, "#e0b13a"); R(c, ox, oy, x + 1, 1, 1, 1, "#e0b13a"); } for (let i = 0; i < 4; i++) R(c, ox, oy, 4 + i, 5 - i, 8 - 2 * i, 1, "#e0b13a"); R(c, ox, oy, 7, 10, 2, 4, "#4a3220"); R(c, ox, oy, 4, 8, 2, 2, "#7fb6ff"); R(c, ox, oy, 10, 8, 2, 2, "#7fb6ff"); R(c, ox, oy, 8, 0, 1, 2, "#5a3a1c"); R(c, ox, oy, 9, 0, 2, 1, "#3dc47e"); },
  coop(c, ox, oy) { GR(c, ox, oy); R(c, ox, oy, 3, 7, 10, 7, "#c0603a"); for (let i = 0; i < 4; i++) R(c, ox, oy, 3 + i, 6 - i, 10 - 2 * i, 1, "#7a3b2a"); R(c, ox, oy, 7, 10, 2, 4, "#3a2410"); R(c, ox, oy, 1, 12, 14, 1, "#e8d3a8"); R(c, ox, oy, 4, 9, 2, 1, "#f5d76e"); R(c, ox, oy, 11, 13, 1, 1, "#fff8ea"); R(c, ox, oy, 13, 13, 1, 1, "#fff8ea"); },
  pigsty(c, ox, oy) { GR(c, ox, oy); R(c, ox, oy, 2, 5, 12, 9, "#7a5a3a"); R(c, ox, oy, 3, 7, 6, 4, "#5e4228"); R(c, ox, oy, 2, 4, 12, 1, "#c9a064"); R(c, ox, oy, 2, 13, 12, 1, "#c9a064"); for (const x of [2, 7, 13]) R(c, ox, oy, x, 3, 1, 11, "#c9a064"); R(c, ox, oy, 10, 9, 2, 1, "#f7a8b8"); },
  duckpond(c, ox, oy) { GR(c, ox, oy); R(c, ox, oy, 2, 4, 12, 9, "#3a8be0"); R(c, ox, oy, 1, 6, 14, 5, "#3a8be0"); R(c, ox, oy, 4, 6, 3, 1, "#8fc6ff"); R(c, ox, oy, 9, 9, 3, 1, "#8fc6ff"); R(c, ox, oy, 10, 6, 2, 1, "#f2eee0"); R(c, ox, oy, 11, 5, 1, 1, "#1f8a4c"); R(c, ox, oy, 1, 3, 1, 3, "#6b8a3a"); R(c, ox, oy, 14, 11, 1, 3, "#6b8a3a"); },
  forest(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#3f8a3c"); for (const [x, y] of [[1, 2], [8, 0], [4, 7], [10, 7]]) { R(c, ox, oy, x + 2, y + 5, 1, 3, "#5a3a1c"); R(c, ox, oy, x + 1, y + 2, 3, 3, "#1f5e2a"); R(c, ox, oy, x, y + 3, 5, 2, "#2a7a36"); R(c, ox, oy, x + 2, y + 1, 1, 1, "#2a7a36"); } R(c, ox, oy, 2, 14, 12, 1, "#4f9d4a"); },
  lagoon(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#e8d9a0"); R(c, ox, oy, 2, 3, 12, 10, "#5fc4d9"); R(c, ox, oy, 1, 5, 14, 6, "#5fc4d9"); R(c, ox, oy, 4, 5, 4, 1, "#bfeaf2"); R(c, ox, oy, 6, 4, 1, 5, "#f26b9a"); R(c, ox, oy, 5, 3, 2, 2, "#f26b9a"); R(c, ox, oy, 11, 6, 1, 5, "#f26b9a"); R(c, ox, oy, 10, 5, 2, 2, "#f26b9a"); R(c, ox, oy, 13, 1, 1, 4, "#3fae4a"); R(c, ox, oy, 12, 0, 3, 1, "#3fae4a"); },
  tigerden(c, ox, oy) { R(c, ox, oy, 0, 0, 16, 16, "#2f6b34"); R(c, ox, oy, 2, 5, 12, 9, "#8a7a5a"); R(c, ox, oy, 4, 3, 8, 2, "#8a7a5a"); R(c, ox, oy, 5, 8, 6, 6, "#1d1f24"); R(c, ox, oy, 6, 10, 1, 1, "#f5d76e"); R(c, ox, oy, 9, 10, 1, 1, "#f5d76e"); R(c, ox, oy, 1, 1, 3, 3, "#3fae4a"); R(c, ox, oy, 12, 1, 3, 3, "#3fae4a"); R(c, ox, oy, 2, 13, 12, 1, "#6a5c40"); },
  statue(c, ox, oy) { GR(c, ox, oy); R(c, ox, oy, 5, 11, 6, 3, "#9aa0a8"); R(c, ox, oy, 4, 13, 8, 1, "#7d848c"); R(c, ox, oy, 7, 3, 2, 2, "#e0b13a"); R(c, ox, oy, 6, 5, 4, 6, "#e0b13a"); R(c, ox, oy, 4, 6, 2, 1, "#e0b13a"); R(c, ox, oy, 4, 4, 1, 3, "#e0b13a"); R(c, ox, oy, 7, 6, 1, 3, "#fff2c4"); }
};
function drawBuilding(c, kind, ox, oy) { (DRAW[kind] || DRAW.house)(c, ox, oy); }
function drawSite(c, q, ox, oy) {
  c.globalAlpha = .35; drawBuilding(c, q.kind, ox, oy); c.globalAlpha = 1;
  for (const x of [2, 13]) R(c, ox, oy, x, 4, 1, 10, "#6b4a2a"); for (const y of [7, 11]) R(c, ox, oy, 2, y, 12, 1, "#6b4a2a");
  R(c, ox, oy, 1, 14, 14, 2, "#1d1f24"); R(c, ox, oy, 1, 14, Math.max(0, 14 * q.work / q.need), 2, "#4d8dff");
}
function drawChest(c, open) {
  R(c, 0, 0, 3, 8, 10, 6, "#8a5a2b"); R(c, 0, 0, 3, 13, 10, 1, "#5a3a1c"); R(c, 0, 0, 7, 8, 2, 6, "#f5b83d");
  if (open) { R(c, 0, 0, 4, 5, 8, 3, "#ffe97a"); R(c, 0, 0, 2, 2, 12, 3, "#a56a30"); R(c, 0, 0, 7, 2, 2, 3, "#f5b83d"); R(c, 0, 0, 1, 1, 1, 1, "#fff"); R(c, 0, 0, 14, 1, 1, 1, "#fff"); R(c, 0, 0, 8, 0, 1, 1, "#fff"); }
  else { R(c, 0, 0, 2, 5, 12, 4, "#a56a30"); R(c, 0, 0, 7, 5, 2, 4, "#f5b83d"); R(c, 0, 0, 7, 8, 2, 2, "#fff2c4"); }
}
function chestCanvas(open, w = 120) { const c = document.createElement("canvas"); c.width = c.height = 32; c.style.width = w + "px"; drawChest(c.getContext("2d"), open); return c; }

/* ------------------------------------------------------------ village canvas: terrain, day and night, living animals */
const TS = 32, cv = $("#village"), cx = cv.getContext("2d");
let terrain = null, terrainFor = 0, animals = [], lastT = 0;
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function noise2(r, w, h, cell) {
  const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2, g = []; for (let i = 0; i < gw * gh; i++) g.push(r());
  const s = t => t * t * (3 - 2 * t);
  return (x, y) => { const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), u = s(fx - ix), v = s(fy - iy), a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
}
const POND = { x: 46, y: 30, rx: 50, ry: 30 };  // lake in the top-left corner (animals never walk there)
const inPond = (x, y, k = 1) => ((x - POND.x) / (POND.rx * k)) ** 2 + ((y - POND.y) / (POND.ry * k)) ** 2 <= 1;
function makeForest(uid, cols, rows) {
  const W = cols * TS, H = rows * TS, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), r = rng(uid * 977 + 13), n = noise2(r, W, H, 44), n2 = noise2(r, W, H, 14);
  const G = ["#469443", "#4fa249", "#58ad50", "#62b858", "#6ec362"];
  for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) { const v = n(i, j) * .72 + n2(i, j) * .28 + (r() - .5) * .1; x.fillStyle = G[Math.max(0, Math.min(4, Math.floor(v * 5)))]; x.fillRect(i, j, 2, 2); }
  // dirt path from the house down to the edge of the map
  let px = 4 * TS + 16; const path = {};
  for (let py = 7 * TS - 2; py < H; py += 2) { px += Math.sin(py / 37) * 1.3; path[py] = px; for (let k = -7; k <= 7; k += 2) { const e = Math.abs(k) >= 6; if (e && r() < .45) continue; x.fillStyle = e ? "#c9ad74" : (r() < .12 ? "#cfb37a" : "#dcc38c"); x.fillRect(Math.round((px + k) / 2) * 2, py, 2, 2); } }
  for (let k = 0; k < 170; k++) { const tx = Math.floor(r() * W / 2) * 2, ty = Math.floor(r() * H / 2) * 2; if (inPond(tx, ty, 1.25)) continue; x.fillStyle = "#3b8438"; x.fillRect(tx, ty, 2, 2); x.fillRect(tx - 2, ty - 2, 2, 2); x.fillRect(tx + 2, ty - 2, 2, 2); }
  for (let k = 0; k < 28; k++) { const fx = r() * W, fy = r() * H, col = ["#ffe066", "#ff8fb1", "#ffffff", "#b69cff"][Math.floor(r() * 4)]; if (inPond(fx, fy, 1.35)) continue;
    for (let m = 0; m < 4; m++) { const a = Math.floor((fx + (r() - .5) * 16) / 2) * 2, b = Math.floor((fy + (r() - .5) * 10) / 2) * 2; x.fillStyle = "#2f7d3a"; x.fillRect(a, b + 2, 2, 2); x.fillStyle = col; x.fillRect(a, b, 2, 2); } }
  for (let k = 0; k < 6; k++) { const a = Math.floor(r() * W / 2) * 2, b = 90 + Math.floor(r() * (H - 100) / 2) * 2; x.fillStyle = "#f4ecd8"; x.fillRect(a, b + 2, 2, 3); x.fillStyle = k % 2 ? "#d9473b" : "#c98a4a"; x.fillRect(a - 2, b, 6, 2); x.fillStyle = "#fff"; x.fillRect(a, b, 1, 1); }
  for (let k = 0; k < 7; k++) { const a = Math.floor(r() * W / 2) * 2, b = Math.floor(r() * H / 2) * 2; if (inPond(a, b, 1.4)) continue; x.fillStyle = "rgba(0,0,0,.18)"; x.fillRect(a, b + 4, 10, 2); x.fillStyle = "#8d939c"; x.fillRect(a, b, 8, 4); x.fillStyle = "#b4bac2"; x.fillRect(a, b, 4, 2); x.fillStyle = "#6b7079"; x.fillRect(a + 2, b + 4, 6, 2); }
  // pond: sand shore, deep and shallow water, lily pads and reeds
  for (let j = 0; j < 100; j += 2) for (let i = 0; i < 124; i += 2) {
    if (inPond(i + 1, j + 1)) { const d = ((i + 1 - POND.x) / POND.rx) ** 2 + ((j + 1 - POND.y) / POND.ry) ** 2; x.fillStyle = d > .78 ? "#5cb3ef" : d > .38 ? "#3d8fdb" : "#3178c6"; x.fillRect(i, j, 2, 2); }
    else if (inPond(i + 1, j + 1, 1.16)) { x.fillStyle = (i * 7 + j * 3) % 5 ? "#ead69e" : "#d9c187"; x.fillRect(i, j, 2, 2); }
  }
  for (const [a, b] of [[28, 20], [62, 40], [54, 14]]) { x.fillStyle = "#3fae4a"; x.fillRect(a, b, 6, 4); x.fillRect(a + 2, b - 2, 4, 2); x.fillStyle = "#2f8a3a"; x.fillRect(a + 4, b, 2, 2); }
  x.fillStyle = "#ff8fb1"; x.fillRect(64, 38, 2, 2); x.fillStyle = "#fff"; x.fillRect(30, 18, 2, 2);
  for (const [a, b] of [[94, 44], [98, 40], [6, 58], [10, 62], [102, 50]]) { x.fillStyle = "#3d7a30"; x.fillRect(a, b, 2, 8); x.fillStyle = "#8a5a2b"; x.fillRect(a, b - 2, 2, 4); }
  const trees = []; for (let k = 0; k < 20; k++) { const tx = Math.floor(r() * cols), ty = Math.floor(r() * rows); if (tx < 4 && ty < 3) continue; trees.push([tx, ty, r() < .3 ? "pine" : "round", r()]); }
  return { c, trees, path };
}
function drawTree(x, tx, ty, kind, v, now) {
  const ox = tx * TS, oy = ty * TS, sw = Math.round(Math.sin(now * 1.1 + tx * 3 + ty) * .7);
  x.fillStyle = "rgba(0,0,0,.22)"; x.beginPath(); x.ellipse(ox + 17, oy + 29, 11, 3.5, 0, 0, 7); x.fill();
  if (kind === "pine") { R(x, ox, oy, 7, 12, 2, 3, "#6b4a2a"); for (let i = 0; i < 5; i++) R(x, ox + (i < 2 ? sw : 0), oy, 6 - i, 2 + i * 2, 4 + 2 * i, 2, i % 2 ? "#2a6e3a" : "#33854a"); R(x, ox + sw, oy, 7, 1, 2, 1, "#4aa860"); R(x, ox, oy, 2, 11, 12, 1, "#24603a"); return; }
  R(x, ox, oy, 7, 10, 2, 5, "#7a5230"); R(x, ox, oy, 8, 10, 1, 5, "#5e3d22");
  const o = ox + sw; R(x, o, oy, 3, 4, 10, 6, "#2f8a3c"); R(x, o, oy, 4, 2, 8, 2, "#3a9a45"); R(x, o, oy, 2, 6, 12, 3, "#2f8a3c"); R(x, o, oy, 4, 9, 9, 1, "#25723a");
  R(x, o, oy, 5, 3, 4, 2, "#5cc062"); R(x, o, oy, 3, 5, 3, 2, "#4cae50"); R(x, o, oy, 10, 7, 3, 2, "#287a34");
  if (v < .35) { R(x, o, oy, 6, 5, 1, 1, "#e63946"); R(x, o, oy, 10, 6, 1, 1, "#e63946"); R(x, o, oy, 8, 3, 1, 1, "#e63946"); }
}

/* ---- who the animals are: stable names and personalities */
const NAMES = ["Mochi", "Pip", "Bean", "Tofu", "Nugget", "Pudding", "Kiwi", "Biscuit", "Maple", "Sunny", "Pickle", "Dumpling", "Coco", "Peanut", "Bubbles", "Waffles", "Momo", "Taco", "Noodle", "Clover", "Ziggy", "Button", "Olive", "Sprout", "Fig", "Pebble", "Hazel", "Juno", "Miso", "Toast", "Sesame", "Boba"];
const TRAITS = [["Playful", "chases butterflies all day"], ["Sleepy", "naps every chance it gets"], ["Brave", "guards the village at night"], ["Shy", "hides behind trees when you look"], ["Foodie", "is always thinking about snacks"], ["Curious", "explores every corner of the map"], ["Cheerful", "hums little songs while it walks"], ["Chill", "likes sitting by the pond"]];
const SNACK = { panda: "bamboo", bear: "honey", rabbit: "carrots", sheep: "clover", fox: "berries", frog: "flies (gross)", owl: "blueberries", monkey: "bananas", croc: "fish", penguin: "fish", giraffe: "acacia leaves", elephant: "peanuts", lion: "steak", chicken: "corn", pig: "apples", duck: "bread crumbs", deer: "acorns", flamingo: "shrimp", tiger: "tuna" };
function hashStr(s) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
function animalInfo(a) {
  if (S.user.pet === a.sp && a.n === 0 && S.user.pet_name) return { name: S.user.pet_name, trait: ["Your buddy", "follows you everywhere"], snack: SNACK[a.sp] || "snacks", buddy: true };
  const h = hashStr(S.user.id + ":" + a.sp + ":" + a.n); return { name: NAMES[h % NAMES.length], trait: TRAITS[(h >>> 8) % TRAITS.length], snack: SNACK[a.sp] || "snacks" };
}
function syncAnimals() {
  if (!S || S.user.simple) return; let want = S.village.animals; const have = {}; animals.forEach(a => have[a.sp] = (have[a.sp] || 0) + 1);
  if (S.user.simple) {
    const RO = { legendary: 0, epic: 1, rare: 2, common: 3 }, sh = S.village.shiny || [], rr = S.rarity || {};
    const order = Object.keys(want).filter(k => want[k] > 0).sort((a, b) => (b === S.user.pet) - (a === S.user.pet) || sh.includes(b) - sh.includes(a) || (RO[rr[a]] ?? 4) - (RO[rr[b]] ?? 4));
    const w2 = {}; let tot = 0; Object.keys(want).forEach(k => w2[k] = 0); for (const k of order) { const n = Math.min(2, want[k], 14 - tot); w2[k] = n; tot += n; } want = w2;
  }
  for (const sp of Object.keys(want)) {
    const home = S.village.buildings.filter(b => (S.kinds[b.kind] || {}).species === sp);
    for (let k = have[sp] || 0; k < Math.min(want[sp], 24); k++) {
      const hb = home.length ? home[k % home.length] : null, p = hb ? [hb.x * TS + TS / 2, hb.y * TS + TS] : landPt();
      animals.push({ sp, n: k, x: p[0], y: p[1], tx: p[0], ty: p[1], wait: Math.random() * 2, id: animals.length + k * 7, face: 1, hop: 0, emote: null, emoteUntil: 0, blinkP: 3 + Math.random() * 3 });
    }
    let extra = (have[sp] || 0) - Math.min(want[sp], 24); for (let i = animals.length - 1; i >= 0 && extra > 0; i--) if (animals[i].sp === sp) { animals.splice(i, 1); extra--; }
  }
}
function pickTarget(a) {
  const q = S.village.queue[0], builder = q && a.id % 2 === 0;
  if (builder) { a.tx = q.x * TS + 8 + Math.random() * 16; a.ty = q.y * TS + TS + 6; a.build = true; } else { [a.tx, a.ty] = landPt(); a.build = false; }
}
const EMO = { heart: { c: "#ff4d6d", p: [".X.X.", "XXXXX", "XXXXX", ".XXX.", "..X.."] }, note: { c: "#3a3550", p: ["..XX.", "..X.X", "..X..", "XXX..", "XX..."] },
  star: { c: "#f5b83d", p: ["..X..", ".XXX.", "XXXXX", ".XXX.", "X...X"] }, wow: { c: "#4d8dff", p: ["..X..", "..X..", "..X..", ".....", "..X.."] }, food: { c: "#e85d3a", p: ["..X..", ".XXX.", "XXXXX", "XXXXX", ".XXX."] } };
function drawEmote(x, y, kind, s = 1) {
  const e = EMO[kind]; if (!e) return; x = Math.round(x); y = Math.round(y);
  cx.fillStyle = "#231a24"; cx.fillRect(x - 6 * s, y - 6 * s, 13 * s, 11 * s); cx.fillRect(x - 1 * s, y + 5 * s, 3 * s, 2 * s);
  cx.fillStyle = "#fff"; cx.fillRect(x - 5 * s, y - 5 * s, 11 * s, 9 * s); cx.fillRect(x, y + 4 * s, 1 * s, 2 * s);
  cx.fillStyle = e.c; e.p.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "X") cx.fillRect(x - 2 * s + i * s, y - 3 * s + j * s, s, s); }));
}
const GAME_DAY_MS = 600000;
function gameClock(ms = Date.now()) { const p = (ms % GAME_DAY_MS) / GAME_DAY_MS, h = (6 + p * 24) % 24, night = p >= .5; return { p, h, night, left: (night ? 1 - p : .5 - p) * GAME_DAY_MS }; }
function farmLight(h) {  // dark = navy night overlay, warm = sunset/dawn glow
  const ramp = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
  let dark = 0, warm = 0, col = "255,140,70";
  if (h >= 16.5 && h < 18) warm = ramp(h, 16.5, 18) * .16;
  else if (h >= 18 && h < 19.5) { warm = (1 - ramp(h, 18, 19.5)) * .16; dark = ramp(h, 18, 19.5) * .68; }
  else if (h >= 19.5 || h < 4.5) dark = .68;
  else if (h < 6) { dark = (1 - ramp(h, 4.5, 6)) * .68; warm = ramp(h, 4.5, 6) * .12; col = "255,170,190"; }
  else if (h < 7) { warm = (1 - ramp(h, 6, 7)) * .12; col = "255,170,190"; }
  return { dark, warm, col };
}
function clockText(gc) { const h = Math.floor(gc.h), m = Math.floor((gc.h - h) * 60 / 10) * 10, s = Math.ceil(gc.left / 1000);
  return { t: `${(h % 12) || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`, n: `${gc.night ? "Sunrise" : "Night"} in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` }; }
let farmLit = null, clockLast = "";
function timeOfDay() { const h = new Date().getHours() + new Date().getMinutes() / 60; return h >= 21 || h < 5.5 ? "night" : h >= 17.5 ? "evening" : h < 7 ? "dawn" : "day"; }
function frame(t) {
  requestAnimationFrame(frame); if (!S || tab !== "village") return;
  if (S.user.simple) return farmFrame(t);
  const dt = Math.min(.05, (t - lastT) / 1000 || 0); lastT = t; const V = S.village, now = t / 1000, tod = timeOfDay();
  const mk = S.user.id + ":" + mapTheme(); if (terrainFor !== mk) { terrain = makeTerrain(S.user.id, V.cols, V.rows, mapTheme()); terrainFor = mk; animals.forEach(a => { if (blockedPt(a.x, a.y)) { [a.x, a.y] = landPt(); a.tx = a.x; a.ty = a.y; } }); }
  cx.drawImage(terrain.c, 0, 0);
  themeWater(cx, terrain.theme, now);
  const occ = new Set([...V.buildings, ...V.queue].map(b => b.x + "," + b.y)), items = [];
  terrain.trees.forEach(([x, y, k, v]) => { if (!occ.has(x + "," + y)) items.push({ y: y * TS + 22, f: () => terrain.theme === "forest" ? drawTree(cx, x, y, k, v, now) : drawTheme(cx, terrain, x, y, k, v, now) }); });
  terrain.props.forEach(p => items.push({ y: p.y, f: () => drawProp(cx, p, now, tod === "night") }));
  const hot = id => flash && flash.id === id && Date.now() < flash.until;
  const mark = (b) => { if (hot(b.id)) { const p = Math.sin(Date.now() / 120) > 0; cx.strokeStyle = p ? "#fff" : "#f5b83d"; cx.lineWidth = 2; cx.strokeRect(b.x * TS + 1, b.y * TS + 1, TS - 2, TS - 2); drawEmote(b.x * TS + 16, b.y * TS - 6 + Math.sin(Date.now() / 150) * 2, "star"); } else if (selected === b.id) { cx.strokeStyle = "#fff"; cx.lineWidth = 1; cx.strokeRect(b.x * TS + .5, b.y * TS + .5, TS - 1, TS - 1); } };
  V.buildings.forEach(b => items.push({ y: b.y * TS + 28, f: () => { cx.fillStyle = "rgba(0,0,0,.18)"; cx.fillRect(b.x * TS + 4, b.y * TS + 28, 26, 3); drawBuilding(cx, b.kind, b.x * TS, b.y * TS); mark(b); } }));
  V.queue.forEach(q => items.push({ y: q.y * TS + 28, f: () => { drawSite(cx, q, q.x * TS, q.y * TS); mark(q); } }));
  V.buildings.filter(b => b.kind === "police").forEach(p => { for (const dx of [6, 26]) items.push({ y: p.y * TS + 36, f: () => sprite(cx, "fox", p.x * TS + dx, p.y * TS + 36, 2) }); });
  const asleep = isSleepy() || tod === "night";
  animals.forEach(a => {
    let moving = false;
    if (!asleep) {
      if (Math.hypot(a.tx - a.x, a.ty - a.y) < 2) { a.wait -= dt; if (a.wait <= 0) { pickTarget(a); a.wait = a.build ? 3 + Math.random() * 3 : 1.5 + Math.random() * 4;
        if (!a.build && Math.random() < .22) { a.emote = ["heart", "note", "star", "food"][Math.floor(Math.random() * 4)]; a.emoteUntil = now + 1.6; } } }
      else { const d = Math.hypot(a.tx - a.x, a.ty - a.y), sp = (a.sp === "croc" || a.sp === "elephant" ? 10 : 17) * dt; a.x += (a.tx - a.x) / d * Math.min(sp, d); a.y += (a.ty - a.y) / d * Math.min(sp, d); moving = true; if (Math.abs(a.tx - a.x) > 1) a.face = a.tx < a.x ? -1 : 1; }
    }
    if (a.hop > 0) a.hop = Math.max(0, a.hop - dt);
    const step = Math.floor(now * 6 + a.id) % 2, building = a.build && !moving && Math.hypot(a.tx - a.x, a.ty - a.y) < 3;
    const pose = asleep ? "sleep" : a.hop > 0 ? "happy" : moving ? (step ? "walk1" : "walk2") : building ? (step ? "happy" : "idle") : ((now + a.id * 1.7) % a.blinkP < .14 ? "blink" : "idle");
    const lift = a.hop > 0 ? Math.sin((.6 - a.hop) / .6 * Math.PI) * 9 : moving ? step : building ? Math.abs(Math.sin(now * 8 + a.id)) * 2 : 0;
    const isBuddy = S.user.pet === a.sp && a.n === 0, outfit = isBuddy ? currentOutfit() : null;
    items.push({ y: a.y, f: () => {
      cx.fillStyle = "rgba(0,0,0,.25)"; cx.beginPath(); cx.ellipse(a.x, a.y, 7 - lift * .3, 2.2, 0, 0, 7); cx.fill();
      sprite(cx, a.sp, a.x, a.y - lift, 2, true, false, { pose, flip: a.face < 0, outfit, shiny: (S.village.shiny || []).includes(a.sp) });
      if (asleep && a.id % 2 === 0) { const k = (now * .8 + a.id) % 3; cx.fillStyle = `rgba(230,232,255,${1 - k / 3})`; cx.font = "bold 9px monospace"; cx.fillText("z", a.x + 8 + k * 2, a.y - 24 - k * 5); }
      else if (a.emote && now < a.emoteUntil) drawEmote(a.x + 2, a.y - 32 - lift, a.emote);
      if (isBuddy && !asleep) { cx.fillStyle = "#ffe066"; cx.fillRect(Math.round(a.x) - 1, Math.round(a.y - 29 - lift + Math.sin(now * 3) * 1.5), 3, 3); }
    } });
  });
  if (S.user.simple) drawVisitors(items, now, dt, asleep);
  items.sort((a, b) => a.y - b.y).forEach(i => i.f());
  if (terrain.theme === "snow") snowfall(cx, now);
  // butterflies (daytime)
  if (tod === "day" || tod === "dawn") for (let k = 0; k < 4; k++) { const bx = 150 + Math.sin(now * .37 + k * 2.1) * 130 + Math.sin(now * 1.3 + k) * 10, by = 140 + k * 55 + Math.sin(now * .53 + k * 3) * 30, w = Math.floor(now * 10 + k) % 2;
    cx.fillStyle = ["#ffe066", "#ff8fb1", "#ffffff", "#9ad1ff"][k]; cx.fillRect(Math.round(bx) - (w ? 3 : 2), Math.round(by), w ? 2 : 1, 3); cx.fillRect(Math.round(bx) + 1, Math.round(by), w ? 2 : 1, 3); cx.fillStyle = "#3a2a2a"; cx.fillRect(Math.round(bx), Math.round(by), 1, 3); }
  // drifting cloud shadows
  if (tod !== "night") { cx.fillStyle = "rgba(10,20,40,.07)"; for (let k = 0; k < 2; k++) { const x = ((now * 5 + k * 230) % (cv.width + 220)) - 110, y = 90 + k * 170; cx.beginPath(); cx.ellipse(x, y, 60, 22, 0, 0, 7); cx.ellipse(x + 40, y + 10, 40, 16, 0, 0, 7); cx.fill(); } }
  // light: warm evening, dark blue night with fireflies and glowing windows
  if (tod === "evening") { cx.fillStyle = "rgba(255,130,60,.13)"; cx.fillRect(0, 0, cv.width, cv.height); }
  if (tod === "dawn") { cx.fillStyle = "rgba(255,190,150,.1)"; cx.fillRect(0, 0, cv.width, cv.height); }
  if (tod === "night") {
    cx.fillStyle = "rgba(14,22,64,.45)"; cx.fillRect(0, 0, cv.width, cv.height);
    terrain.lamps.forEach(([lx, ly]) => { cx.fillStyle = "rgba(255,214,110,.2)"; cx.beginPath(); cx.arc(lx, ly, 15, 0, 7); cx.fill(); cx.fillStyle = "rgba(255,230,150,.35)"; cx.beginPath(); cx.arc(lx, ly, 6, 0, 7); cx.fill(); });
    V.buildings.filter(b => b.kind === "house").forEach(b => { cx.fillStyle = "rgba(255,214,110,.9)"; cx.fillRect(b.x * TS + 8, b.y * TS + 18, 4, 4); cx.fillRect(b.x * TS + 20, b.y * TS + 18, 4, 4); cx.fillStyle = "rgba(255,214,110,.15)"; cx.beginPath(); cx.arc(b.x * TS + 16, b.y * TS + 22, 18, 0, 7); cx.fill(); });
    for (let k = 0; k < 10; k++) { const a = Math.sin(now * 2 + k * 1.3); if (a < 0) continue; const fx = (k * 67 + Math.sin(now * .4 + k) * 30) % cv.width, fy = 100 + (k * 41) % 260 + Math.sin(now * .6 + k * 2) * 12; cx.fillStyle = `rgba(230,255,120,${a})`; cx.fillRect(Math.round(fx), Math.round(fy), 2, 2); cx.fillStyle = `rgba(230,255,120,${a * .25})`; cx.fillRect(Math.round(fx) - 2, Math.round(fy) - 2, 6, 6); }
  }
}
requestAnimationFrame(frame);
function canvasPt(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * cv.width, (e.clientY - r.top) / r.height * cv.height]; }
function tileAt(e) { const [x, y] = canvasPt(e); return [Math.floor(x / TS), Math.floor(y / TS)]; }
cv.addEventListener("click", e => {
  if (!S) return; if (S.user.simple) return farmClick(e); const [mx, my] = canvasPt(e);
  let best = null, bd = 1e9; animals.forEach(a => { const d = Math.hypot(mx - a.x, my - (a.y - 11)); if (d < 15 && d < bd) { bd = d; best = a; } });
  let vb = null, vd = 1e9; visitors.forEach(v => { const d = Math.hypot(mx - v.x, my - (v.y - 11)); if (d < 15 && d < vd) { vd = d; vb = v; } });
  if (vb) { vb.hop = .6; vb.emote = "heart"; vb.emoteUntil = performance.now() / 1000 + 1.6; SFX.tap(); setTimeout(() => visitorCard(vb), 380); return; }
  if (best) { best.hop = .6; best.emote = "heart"; best.emoteUntil = performance.now() / 1000 + 1.6; SFX.tap(); setTimeout(() => animalCard(best), 380); return; }
  const [x, y] = tileAt(e); const b = S.village.buildings.find(b => b.x === x && b.y === y), q = S.village.queue.find(b => b.x === x && b.y === y);
  selected = b ? b.id : null;
  if (b) { const k = S.kinds[b.kind]; $("#info").textContent = k.name + ": " + k.desc + "."; }
  else if (q) $("#info").textContent = S.kinds[q.kind].name + " is " + Math.floor(q.work / q.need * 100) + "% built. Your animals are working on it.";
  else $("#info").textContent = S.user.simple ? "Tap an animal to meet it." : "Empty land. Pick something to build below.";
});

/* ---- a living animal on its own little canvas (your buddy at home, or any animal you tap) */
const HEART = [".X.X.", "XXXXX", ".XXX.", "..X.."];
function liveAnimal(cvs, sp, o = {}) {
  const ctx = cvs.getContext("2d"), W = cvs.width, H = cvs.height;
  const st = { mode: "idle", t0: 0, parts: [], face: 1, sleep: !!o.sleep, outfit: o.outfit || null, now: 0 };
  const go = mode => { st.mode = mode; st.t0 = st.now; };
  const hearts = (n, col = "#ff4d6d") => { for (let i = 0; i < n; i++) st.parts.push({ k: "h", x: W / 2 + (Math.random() - .5) * 18, y: H - 22, vy: -10 - Math.random() * 8, vx: (Math.random() - .5) * 6, life: 1.4, col }); };
  const ctl = { st,
    pet() { if (st.sleep) { st.sleep = false; st.wokeAt = st.now; } go("pet"); hearts(3); },
    feed() { go("eat"); st.food = { y: -6 }; },
    play() { go("play"); },
    set(k, v) { st[k] = v; }
  };
  function px(x, y, col) { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
  function loop(ts) {
    if (!cvs.isConnected && !cvs._keep) return; requestAnimationFrame(loop);
    if (!cvs.isConnected || !cvs.offsetParent) return;
    const now = ts / 1000, dt = Math.min(.05, now - (st.now || now)); st.now = now; const el = now - st.t0;
    ctx.clearRect(0, 0, W, H);
    let pose = "idle", dy = 0, dx = 0;
    if (st.mode === "pet") { pose = "happy"; dy = -Math.round(Math.abs(Math.sin(el * Math.PI * 2.4)) * 3); if (el > 1.1) go("idle"); }
    else if (st.mode === "eat") {
      if (el < .55) { st.food.y = -6 + el / .55 * (H - 14); pose = "idle"; }
      else { st.food = null; pose = Math.floor(el * 7) % 2 ? "eat" : "happy"; if (Math.random() < .3) st.parts.push({ k: "c", x: W / 2 + (Math.random() - .5) * 6, y: H - 12, vy: -6, vx: (Math.random() - .5) * 20, life: .6, col: "#d9a05b" }); if (el > 1.9) { hearts(2); go("pet"); st.t0 = now - .5; } }
    } else if (st.mode === "play") {
      const b = Math.abs(Math.sin(el * 5)); st.ball = { x: W / 2 + Math.sin(el * 2.5) * 15, y: H - 6 - b * 15 };
      st.face = st.ball.x < W / 2 ? -1 : 1; pose = "happy"; dy = -Math.round(b * 4);
      if (el > 2.5) { st.ball = null; st.face = 1; hearts(2, "#f5b83d"); go("pet"); st.t0 = now - .4; }
    } else if (st.sleep) { pose = "sleep"; dy = Math.floor(now * 1.1) % 2; if (Math.random() < dt * .8) st.parts.push({ k: "z", x: W / 2 + 7, y: H - 26, vy: -5, vx: 3, life: 1.8, col: "#e6e8ff" }); }
    else if (st.sad) { pose = moodPose(st.sad, now, 0); dy = 0; }
    else { dy = Math.floor(now * 1.5) % 2; pose = (now % 3.7) < .14 ? "blink" : "idle"; st.face = Math.floor(now / 4.3) % 3 === 2 ? -1 : 1; }
    ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.ellipse(W / 2, H - 3, 9 + dy * .5, 2, 0, 0, 7); ctx.fill();
    sprite(ctx, sp, W / 2 + dx, H - 3 + dy, 2, true, false, { pose, flip: st.face < 0, outfit: st.outfit, scale: 1 });
    if (st.food) { const y = Math.round(st.food.y); px(W / 2, y - 1, "#3a7d2a"); ctx.fillStyle = "#e63946"; ctx.fillRect(W / 2 - 2, y, 4, 3); px(W / 2 - 1, y, "#ff8a8a"); }
    if (st.ball) { ctx.fillStyle = "#231a24"; ctx.fillRect(Math.round(st.ball.x) - 2, Math.round(st.ball.y) - 2, 5, 5); ctx.fillStyle = "#4d8dff"; ctx.fillRect(Math.round(st.ball.x) - 1, Math.round(st.ball.y) - 1, 3, 3); px(st.ball.x - 1, st.ball.y - 1, "#ffffff"); }
    st.parts = st.parts.filter(p => (p.life -= dt) > 0);
    st.parts.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; ctx.globalAlpha = Math.min(1, p.life * 1.5);
      if (p.k === "h") HEART.forEach((r, j) => [...r].forEach((ch, i) => ch === "X" && px(p.x + i - 2, p.y + j, p.col)));
      else if (p.k === "z") { ctx.fillStyle = p.col; ctx.font = "6px monospace"; ctx.fillText("z", p.x, p.y); }
      else px(p.x, p.y, p.col);
      ctx.globalAlpha = 1; });
  }
  requestAnimationFrame(loop); return ctl;
}
function animalCard(a) {
  const info = animalInfo(a), tier = (S.rarity || {})[a.sp] || "common";
  modal(`<div class="acard"><div class="eyebrow">${info.buddy ? "YOUR BUDDY" : "VILLAGER"}</div><div class="acv"></div><h2>${esc(info.name)}</h2>
    <div class="achip"><span style="color:${RCOL[tier]}">${RNAME[tier]}</span> ${esc(SPNAME[a.sp])}</div>
    <p class="sub2"><b>${esc(info.trait[0])}:</b> ${esc(info.name)} ${esc(info.trait[1])}.<br>Favourite snack: ${esc(info.snack)}.</p>
    <button class="btn amber" id="apet">Pet ${esc(info.name)}</button><button class="btn" id="mx">Close</button></div>`);
  const c = document.createElement("canvas"); c.width = 44; c.height = 38; c.className = "livecv"; $(".acv").appendChild(c);
  const ctl = liveAnimal(c, a.sp, { outfit: info.buddy ? currentOutfit() : null }); setTimeout(() => ctl.pet(), 200);
  const lines = ["*happy noises*", "It wiggles with joy!", "It leans into your hand.", "It does a little spin!", "It looks at you with big eyes."];
  $("#apet").onclick = () => { ctl.pet(); SFX.purr(); const p = $(".acard .sub2"); p.innerHTML = `<b>${esc(info.name)}:</b> ${lines[Math.floor(Math.random() * lines.length)]}`; };
  c.onclick = () => $("#apet").click(); $("#mx").onclick = closeModal;
}

/* ------------------------------------------------------------ state + celebrations */
function setState(n) {
  const old = S; S = n; fetchedAt = Date.now();
  if (old && !quietState) {
    const fresh = newUnlocks(old, n);
    if (fresh.length) unlockModal(fresh[0]);
    else if (!n.user.simple && n.user.level > prevLevel && prevLevel) levelUp(n.user.level);
    else if (!n.user.simple && n.journey.index > prevJourney && prevJourney >= 0) questDone(old.journey.steps[prevJourney], n);
  }
  prevLevel = n.user.level; prevJourney = n.journey.index; renderAll();
}
function levelUp(lv) {
  const fresh = Object.values(S.kinds).filter(k => k.lvl === lv).map(k => k.name); confetti();
  modal(`<h2 class="good">Level ${lv}!</h2><p>${fresh.length ? "Unlocked: <b>" + fresh.map(esc).join(", ") + "</b>" : "Keep showing up to unlock more."}</p><button class="btn primary" id="mx">Nice</button>`); $("#mx").onclick = closeModal;
}
function questDone(step, n) {
  if (!step) return; confetti(30); const nx = n.journey.steps[n.journey.index];
  if ($("#modal").hidden) { modal(`<div class="eyebrow">QUEST COMPLETE</div><h2 class="good">${esc(step.title)}</h2><p>+${step.reward} coins${step.chest ? " and a chest" : ""}</p>${nx ? `<p class="muted">Next: ${esc(nx.title)}</p>` : `<p class="muted">You finished every quest. Now chase streaks and territory.</p>`}<button class="btn primary" id="mx">Keep going</button>`); $("#mx").onclick = closeModal; }
  else toast("Quest complete: " + step.title + " (+" + step.reward + ")");
}

/* ------------------------------------------------------------ simple mode: unlocks, onboarding, today */
const UNLOCK_INFO = {
  build: { t: "Building", p: "You can spend coins now. Pick your first building and an animal walks out of it.", go: () => { go("village"); setTimeout(() => $("#buildwrap").scrollIntoView({ behavior: "smooth", block: "start" }), 60); } },
  chest: { t: "Daily chests", p: "Every day you show up, you get a chest. Some have rare surprises inside.", go: () => S.user.chests ? openChest() : closeModal() },
  homes: { t: "All animals and homes", p: "Every animal type is open, plus homes for a bigger village and your animal collection.", go: () => { go("village"); setTimeout(() => $("#buildwrap").scrollIntoView({ behavior: "smooth", block: "start" }), 60); } },
  crew: { t: "Crews", p: "Invite 2 friends. You see each other show up, and you can nudge anyone who hasn't yet.", go: () => go("crew") },
  world: { t: "The World", p: "Battles for land, city buildings like hospitals and palaces, and more ways to grow.", go: () => go("world") } };
function newUnlocks(a, b) { if (!b.user.simple || !a.user.unlocks || b.user.simple) return []; return Object.keys(b.user.unlocks).filter(k => b.user.unlocks[k] && !a.user.unlocks[k]); }
function unlockModal(key, extra = "") {
  const i = UNLOCK_INFO[key]; confetti();
  modal(`<div class="eyebrow">NEW THING UNLOCKED</div><h2 class="good">${esc(i.t)}</h2><p>${esc(i.p)}</p>${extra}<button class="btn primary" id="mx">Show me</button><button class="btn" id="mlater">Later</button>`);
  $("#mx").onclick = () => { closeModal(); i.go(); }; $("#mlater").onclick = closeModal;
}
const TEMPLATES = [
  { n: "Work out", i: "gym", tiny: "Put on your gym clothes and do 5 push-ups", proof: "a photo at the gym or of your workout" },
  { n: "Walk 8k steps", i: "walk", tiny: "Walk for 10 minutes", proof: "a photo of your step count or the view" },
  { n: "Drink 2L of water", i: "water", tiny: "Drink one big glass now", proof: "a photo of your bottle" },
  { n: "Eat veggies", i: "veggies", tiny: "Add one vegetable to a meal", proof: "a photo of your plate" },
  { n: "Sleep by 12", i: "sleep", tiny: "Phone on the charger, away from your bed", proof: "a photo of your phone charging" },
  { n: "Wake up by 7", i: "wake", tiny: "Feet on the floor when the alarm rings", proof: "a photo of the morning" },
  { n: "Study session", i: "book", tiny: "Open your notes for 2 minutes", proof: "a photo of your notes or laptop" },
  { n: "Read 10 pages", i: "read", tiny: "Read 1 page", proof: "a photo of the page you are on" },
  { n: "Learn a language", i: "lang", tiny: "Do 1 short lesson", proof: "a photo of the lesson on screen" },
  { n: "Practise a skill", i: "skill", tiny: "Practise for 5 minutes", proof: "a photo of what you practised" },
  { n: "Meditate", i: "meditate", tiny: "Take 10 slow breaths", proof: "a photo of your calm spot" },
  { n: "Less phone", i: "phone", tiny: "Phone in another room for 30 minutes", proof: "a photo of your phone put away" },
  { n: "Journal", i: "journal", tiny: "Write one sentence", proof: "a photo of your page" },
  { n: "Tidy up", i: "tidy", tiny: "Tidy one surface", proof: "a photo of the tidy spot" },
  { n: "Call family or a friend", i: "call", tiny: "Send a voice message", proof: "a screenshot is fine" }];
const WHENS = ["Morning", "Between classes", "After class or work", "Evening", "Before bed"];
function proofHint(icon) { const t = TEMPLATES.find(t => t.i === icon); return t ? t.proof : "a photo that shows you did it"; }
/* ---- sound + vibration (tiny chiptune blips, made in the browser) */
let AC = null;
function tone(f, d = 0.08, type = "square", vol = 0.05, when = 0) {
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime + when, o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + 0.02); } catch (e) {}
}
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
const SFX = {
  purr: () => { tone(392, .1, "triangle", .05); tone(523, .12, "triangle", .05, .09); buzz(12); },
  munch: () => { [0, .14, .28].forEach(w => tone(170 + Math.random() * 40, .06, "square", .05, .55 + w)); },
  boing: () => { tone(300, .08, "triangle", .06); tone(600, .1, "triangle", .06, .08); },
  nope: () => { tone(220, .1, "square", .04); tone(165, .14, "square", .04, .1); },
  tap: () => { tone(740, .05, "square", .04); buzz(15); },
  crack: n => { tone(200 + n * 110, .1, "square", .07); tone(120, .06, "triangle", .06, .03); buzz(20 + n * 20); },
  reveal: tier => { ({ common: [523, 659, 784], rare: [523, 659, 784, 1047], epic: [523, 659, 784, 1047, 1319], legendary: [392, 523, 659, 784, 1047, 1319, 1568] }[tier] || [523, 784]).forEach((f, i) => tone(f, .16, "triangle", .07, i * .085)); buzz([40, 40, 90]); }
};

/* ---- eggs */
const EGGS = [{ b: "#f6ecd9", s: "#62b8f0", d: "#d6c4a4" }, { b: "#ffe07a", s: "#ff7f50", d: "#ddb64e" }, { b: "#d4f5bd", s: "#9b6bff", d: "#a3cc87" },
  { b: "#ffd24a", s: "#fff6c2", d: "#e09a1a" }, { b: "#c9b6ff", s: "#ff8fb1", d: "#9f86e6" },  // 3 = golden egg, 4 = group egg
  { b: "#f3ead6", s: "#8cc96a", d: "#d6c8a8" }, { b: "#9fd0ff", s: "#3d7fe0", d: "#7ab0e8" }, { b: "#d2b8ff", s: "#8a4fe0", d: "#ab8ae8" }, { b: "#ffd24a", s: "#ff6b3d", d: "#e0a020" }];  // 5-8: common, rare, epic, legendary
const EGG_W = y => { if (y < 1 || y > 20) return 0; const t = (y - 12.5) / (y < 12.5 ? 11.6 : 8.6); return Math.round(Math.sqrt(Math.max(0, 1 - t * t)) * 7.6); };
function drawEgg(x, i, cracks) {
  const E = EGGS[i] || EGGS[0]; x.clearRect(0, 0, 18, 22);
  for (let y = 0; y < 22; y++) { const ow = Math.max(EGG_W(y), EGG_W(y - 1), EGG_W(y + 1)); if (ow) { x.fillStyle = "#15171c"; x.fillRect(9 - ow - 1, y, 2 * ow + 2, 1); } }
  for (let y = 0; y < 22; y++) { const w = EGG_W(y); if (!w) continue; x.fillStyle = E.b; x.fillRect(9 - w, y, 2 * w, 1); if (w > 2) { x.fillStyle = E.d; x.fillRect(9 + w - 2, y, 2, 1); } }
  x.fillStyle = E.s; [[5, 7], [11, 11], [6, 15], [11, 4], [3, 12], [13, 16]].forEach(([a, b]) => { if (Math.abs(a - 9) + 2 <= EGG_W(b) + 1) x.fillRect(a, b, 2, 2); });
  x.fillStyle = "#fff"; x.fillRect(6, 4, 1, 2);
  x.fillStyle = "#15171c";
  const C = [[[3, 10], [4, 9], [5, 10], [6, 9], [7, 10]], [[8, 9], [9, 10], [10, 9], [11, 10]], [[12, 9], [13, 10], [14, 9], [15, 10]]];
  C.slice(0, cracks).flat().forEach(([a, b]) => x.fillRect(a, b, 1, 1));
}
function eggCanvas(i = 0, cracks = 0, size = 96) { const c = document.createElement("canvas"); c.width = 18; c.height = 22; c.style.width = size + "px"; c.style.imageRendering = "pixelated"; drawEgg(c.getContext("2d"), i, cracks); return c; }
const RCOL = { common: "#9da19a", rare: "#8fb8cf", epic: "#b9a3dc", legendary: "#d9b86a" };
const RNAME = { common: "Common", rare: "Rare", epic: "Epic", legendary: "LEGENDARY" };

/* ---- first start: pick an egg, pick a habit, hatch it now */
function onboard(step = 1, ob = {}) {
  const first = !S.habits.length;
  if (step === 1 && !S.user.pet && !ob.egg && ob.egg !== 0) step = "egg";
  if (step === "egg") {
    const pick = ob.pick === undefined ? -1 : ob.pick;
    modal(`<div class="ob" style="text-align:center"><div class="eyebrow">WELCOME TO HABITAT</div><h2>Pick your first egg</h2>
      <p class="sub2">Something cute lives inside, and this one hatches right now. It will be the first pet on your farm.</p>
      <div class="eggs">${EGGS.slice(0, 3).map((_, k) => `<button data-k="${k}" class="${pick === k ? "on" : ""}"></button>`).join("")}</div>
      <button class="btn amber" id="obnext" ${pick < 0 ? "disabled" : ""}>${pick < 0 ? "Tap an egg" : "This one is mine"}</button></div>`);
    $$(".eggs button").forEach(b => { b.appendChild(eggCanvas(+b.dataset.k, 0, 64)); b.onclick = () => { SFX.tap(); onboard("egg", { pick: +b.dataset.k }); }; });
    $("#obnext").onclick = async () => { try { quietState = true; setState(await api("/pet", { egg: pick })); quietState = false; const res = await api("/hatch/first", {}); quietState = true; setState(res.state); quietState = false; hatchFound(res, { first: true, then: () => S.habits.length ? (closeModal(), go("village"), maybeTour("home")) : onboard(2, { egg: pick }) }); } catch (e) { quietState = false; onboard(2, { egg: pick }); } };
    return;
  }
  if (step === 1 || step === 2) {
    modal(`<div class="ob">${first ? `<div class="obegg"></div>` : `<div class="eyebrow" style="text-align:center">NEW HABIT</div>`}<h2>What will you show up for?</h2>
      <div class="tpl big">${TEMPLATES.map((t, k) => `<button data-k="${k}"><span class="hi" data-i="${t.i}"></span>${esc(t.n)}</button>`).join("")}<button data-k="c" class="${ob.custom ? "on" : ""}"><span class="hi" data-i="other"></span>Write your own</button></div>
      <div class="inline" ${ob.custom ? "" : "hidden"}><input id="obn" maxlength="30" placeholder="Name it, e.g. Practice guitar"><button class="btn primary" id="obok">Go</button></div>
      ${first ? "" : `<button class="btn" id="obx">Cancel</button>`}</div>`);
    if (first) $(".obegg").appendChild(eggCanvas(S.user.egg, 0, 56));
    $$(".tpl .hi").forEach(e => e.replaceWith(habitIcon(e.dataset.i)));
    const make = async (name, icon, tiny) => {
      $$(".tpl button").forEach(b => b.disabled = true);
      try { quietState = true; const n = await api("/habit", { name, icon, days_week: 4, tiny }); setState(n); quietState = false;
        if (first) onboardDone(n.habits[n.habits.length - 1]); else { const nid = n.habits[n.habits.length - 1].id; closeModal(); go("habits"); openHabit(nid); editHabit(nid); toast(name + " added. Pick its days and a reminder."); } }
      catch (e) { quietState = false; toast(e.message); $$(".tpl button").forEach(b => b.disabled = false); }
    };
    $$(".tpl button").forEach(b => b.onclick = () => { SFX.tap(); if (b.dataset.k === "c") return onboard(2, { ...ob, custom: true }); const t = TEMPLATES[+b.dataset.k]; make(t.n, t.i, t.tiny); });
    if (ob.custom) { $("#obn").focus(); $("#obok").onclick = () => { const nm = $("#obn").value.trim(); if (!nm) return toast("Give your habit a name."); make(nm, "other", "Do it for just 2 minutes"); }; }
    if ($("#obx")) $("#obx").onclick = closeModal; return;
  }
  // step 3: hatch it right now with the tiny version
  const timerFirst = TIMER_FIRST.includes(ob.icon);
  modal(`<div class="ob" style="text-align:center"><div class="eyebrow">LAST STEP</div><h2>Hatch your egg now</h2><div class="obegg wob"></div>
    <div class="tinybox">Just 2 minutes:<br><b>${esc(ob.tiny)}</b></div>
    <p class="sub2">Done it today? Check in and your egg hatches right away. Short on time? Do the 2-minute version first.</p>
    <button class="btn amber" id="obgo">I did it today: check in</button><button class="tinyl" id="obtimer" style="text-align:center">Or do a 2-minute version now (focus timer)</button>
    <button class="btn" id="oblater">Later today</button></div>`);
  $(".obegg").appendChild(eggCanvas(S.user.egg, 0, 96));
  $("#obtimer").onclick = async () => { try { quietState = true; setState(await api("/timer/start", { habit_id: ob.id, minutes: 2 })); quietState = false; timerView(); } catch (e) { quietState = false; toast(e.message); } };
  $("#obgo").onclick = () => { closeModal(); composeCheckin(S.habits.find(x => x.id === ob.id)); };
  $("#oblater").onclick = () => { closeModal(); toast("Your egg is waiting on the home screen."); };
}

/* ---- home: your buddy and one big button */
function moodOf() {
  const u = S.user; if (!u.pet) return "egg";
  if (u.checked_today) return "happy"; if (isSleepy()) return "sleepy"; return "waiting";
}
function speech() {
  const u = S.user, nm = u.pet_name || SPNAME[u.pet] || "", todo = S.habits.filter(h => h.due_today && !h.done_today);
  const m = moodOf(), pm = S.user.pet_mood;
  if (S.user.simple && pm && pm.level && !(buddySay && Date.now() < buddySay.until)) return ["", "I missed you yesterday...", "*sniff* Our egg lost a stripe...", "*sob* The crops died... please come back.", "It's so lonely here without you.", "......"][Math.min(5, pm.level)];
  if (buddySay && Date.now() < buddySay.until) return buddySay.text;
  if (m !== "egg" && m !== "sleepy" && timeOfDay() === "night") return "Zzz... (pet me to wake me up)";
  if (m === "egg") return S.timer ? "Your timer is running. Keep going!" : "Something is moving inside... Show up to hatch it!";
  if (m === "sleepy") return "Zzz... I missed you. Show up and I'll wake up.";
  if (m === "happy") return u.week_done >= u.week_goal ? "Goal hit this week! You're on fire." : ["We did it today!", "That was great. See you tomorrow!", "I'm so proud of us."][u.show_days % 3];
  if (S.timer) return "Focus mode... I'm cheering for you!";
  return ["Ready when you are!", "Let's do " + (todo[0] ? todo[0].name.toLowerCase() : "it") + " today?", "I'm waiting for you!"][u.show_days % 3];
}
function showUpFor(h) {
  if (S.timer && S.timer.habit_id === h.id) return timerView();
  if (S.user.simple) return composeCheckin(h);
  if (TIMER_FIRST.includes(h.icon)) return pickTimer(h.id);
  startShowUp(h.id, false);
}
function showUpNow() {
  SFX.tap(); const todo = S.habits.filter(h => h.due_today && !h.done_today);
  if (!todo.length) { if (S.habits.some(h => !h.paused && !h.done_today)) { go("habits"); return toast("Nothing due right now. Want an extra session? Pick a habit below."); } return toast("Done for today. Come back tomorrow!"); }
  if (S.timer) { const t = S.habits.find(h => h.id === S.timer.habit_id); if (t && !t.done_today) return timerView(); }
  if (todo.length === 1) return showUpFor(todo[0]);
  modal(`<div class="ob"><div class="eyebrow" style="text-align:center">WHICH ONE?</div><h2>What did you show up for?</h2><div class="pickh">${todo.map(h => `<button data-h="${h.id}"><span class="hi" data-i="${h.icon}"></span>${esc(h.name)}</button>`).join("")}</div><button class="btn" id="mx">Cancel</button></div>`);
  $$(".pickh .hi").forEach(e => e.replaceWith(habitIcon(e.dataset.i))); $$(".pickh button").forEach(b => b.onclick = () => { closeModal(); showUpFor(S.habits.find(h => h.id === +b.dataset.h)); }); $("#mx").onclick = closeModal;
}
function otherWays() {
  let todo = S.habits.filter(h => h.due_today && !h.done_today); if (!todo.length) todo = S.habits.filter(h => !h.paused && !h.done_today); if (!todo.length) return;
  modal(`<div class="ob"><div class="eyebrow" style="text-align:center">OTHER WAYS TO SHOW UP</div>${todo.map(h => `<h3 style="margin-top:6px">${esc(h.name)}</h3>
    <button class="btn" data-p="${h.id}">Take a photo</button><button class="btn" data-t="${h.id}">Use a focus timer</button>${h.tiny ? `<button class="btn" data-y="${h.id}">Bad day: tiny version (${esc(h.tiny)})</button>` : ""}`).join("")}<button class="tinyl" id="mx" style="text-align:center">Close</button></div>`);
  $$("#mcard [data-p]").forEach(b => b.onclick = () => { closeModal(); startShowUp(+b.dataset.p, false); });
  $$("#mcard [data-t]").forEach(b => b.onclick = () => pickTimer(+b.dataset.t));
  $$("#mcard [data-y]").forEach(b => b.onclick = () => { closeModal(); startShowUp(+b.dataset.y, true); });
  $("#mx").onclick = closeModal;
}
function renderToday() {
  const u = S.user, el = $("#mission");
  if (!S.habits.length) { el.className = "stage egg"; el.innerHTML = `<div class="pethold"></div><div class="bubble">I'm waiting for you! Pick a habit to hatch me.</div><button class="bigshow">Let's start</button>`; $(".pethold", el).appendChild(eggCanvas(u.egg, 0, 110)); $(".bigshow", el).onclick = () => onboard(1); return; }
  const m = moodOf(), allDone = S.habits.filter(h => h.due_today).every(h => h.done_today), timing = S.timer && S.habits.some(h => h.id === S.timer.habit_id && !h.done_today);
  el.className = "stage " + m;
  el.innerHTML = `<div class="pethold"><span class="petc"></span></div>
    <div class="bubble">${esc(speech())}</div>
    ${u.pet ? `<button class="petname">${esc(u.pet_name || SPNAME[u.pet])} <small>Bond Lv ${u.bond_level}</small></button>
      <div class="bondbar"><i style="width:${u.bond_need ? Math.round(u.bond_into / u.bond_need * 100) : 100}%"></i></div>
      <div class="care"><button data-a="pet"><b>&#9995;</b>Pet</button><button data-a="feed"><b>&#127822;</b>Feed <small>${u.treats}</small></button><button data-a="play"><b>&#9917;</b>Play</button></div>` : ""}
    ${weekBar(u.week_done, u.week_goal).replace('class="wk"', 'class="wk" style="justify-content:center"')}
    ${allDone ? `<div class="donebig">&#10003; Done for today</div>` : timing ? `<button class="bigshow tim">Timer: <span id="ttoday">${mmss(timerLeft())} left</span></button>` : `<button class="bigshow">SHOW UP</button>`}
    ${allDone || timing ? "" : `<button class="tinyl other">Photo, timer or tiny version</button>`}
    ${u.week_streak ? `<div class="muted">${u.week_streak} week${u.week_streak > 1 ? "s" : ""} in a row</div>` : ""}
    ${u.next_unlock ? `<div class="nextun"><span class="lk2">?</span><div>Show up <b>${u.next_unlock.left} more day${u.next_unlock.left > 1 ? "s" : ""}</b> to unlock: <b>${esc(u.next_unlock.name)}</b></div></div>` : ""}`;
  $(".petc", el).replaceWith(u.pet ? buddyCanvas() : eggCanvas(u.egg, 0, 100));
  $$(".care button", el).forEach(b => b.onclick = () => careAct(b.dataset.a)); const pn = $(".petname", el); if (pn) pn.onclick = buddySheet;
  const b = $(".bigshow", el); if (b) b.onclick = timing ? timerView : showUpNow;
  const o = $(".other", el); if (o) o.onclick = otherWays;
  const ph = $(".pethold", el); if (!u.pet) ph.onclick = () => { SFX.tap(); ph.classList.remove("boing"); void ph.offsetWidth; ph.classList.add("boing"); };
}

/* ---- every show-up: tap the egg to hatch a surprise animal */
/* ---- rewards after a check-in: the egg fills up; golden and group eggs; stars and shinies */
const EGG_KIND = { egg: { eyebrow: "YOU SHOWED UP", title: "Your egg is ready!" }, golden: { eyebrow: "WEEKLY GOAL HIT", title: "Golden egg!" }, group: { eyebrow: "YOUR WHOLE GROUP SHOWED UP", title: "Group egg!" } };
function simpleVerified(r, fresh) {
  const q = [];
  if (r.new_animal) q.push({ sp: r.new_animal, tier: r.rarity || "common", kind: "egg", info: r.hatch || { is_new: r.is_new, stars: 0 } });
  if (r.golden) q.push({ sp: r.golden.sp, tier: r.golden.tier, kind: "golden", info: r.golden });
  if (r.group) q.push({ sp: r.group.sp, tier: r.group.tier, kind: "group", info: r.group });
  if (!q.length) return warmthView(r, fresh);
  const run = i => hatchOne(r, q[i], i === q.length - 1, () => run(i + 1), fresh); run(0);
}
function eggProgressHTML(e, from) {
  const pct = Math.round(e.warmth / e.cost * 100), start = from === undefined ? pct : Math.round(from / e.cost * 100), left = e.cost - e.warmth;
  return `<div class="eggprog"><span class="me" data-egg="1"></span><div class="prog egg"><i style="width:${pct}%" data-from="${start}"></i></div><b>${e.warmth}/${e.cost}</b></div>
    <p class="muted" style="margin:0">${left === 1 ? "1 more check-in" : left + " more check-ins"} until your next egg hatches</p>`;
}
function animateEggBars(root) { $$(".prog.egg i", root).forEach(i => { const to = i.style.width; i.style.transition = "none"; i.style.width = i.dataset.from + "%"; void i.offsetWidth; i.style.transition = ""; setTimeout(() => i.style.width = to, 60); }); $$("[data-egg]", root).forEach(s => s.replaceWith(eggCanvas(S.user.egg, 0, 30))); }
function rewardExtrasHTML(r) {
  const u = r.state.user, c = r.state.crew, gl = r.state.habits.length && !u.golden_this_week;
  return `${r.welcome_back ? `<p class="wb">&#127881; Welcome back! ${esc(u.pet_name || "Your buddy")} missed you. Your egg got extra warmth.</p>` : ""}
    ${r.egg ? eggProgressHTML(r.egg, r.egg.hatched ? 0 : Math.max(0, r.egg.warmth - r.egg.added)) : ""}
    ${gl ? `<p class="muted" style="margin:0">&#11088; Weekly goal: <b>${u.week_done} of ${u.week_goal}</b> days. Hit it for a golden egg.</p>` : ""}

    ${u.pet ? `<p class="muted" style="margin:0"><b>+2 treats</b> for ${esc(u.pet_name || SPNAME[u.pet])}</p>` : ""}
    ${r.audience && r.audience !== "me" ? `<p class="muted" style="margin:0">Posted to ${AUD[r.audience][0]} ${AUD[r.audience][1].toLowerCase()}</p>` : `<p class="muted" style="margin:0">\u{1F512} Saved to your journal</p>`}`;
}
function warmthView(r, fresh) {
  const u = r.state.user;
  modal(`<div class="ob warm" style="text-align:center"><div class="eyebrow">${r.welcome_back ? "WELCOME BACK" : "CHECKED IN"}</div><h2>${r.welcome_back ? "Your egg is warm again" : "Your egg is warming up"}</h2>
    <div class="warmegg"><div class="glow"></div><div id="wegg"></div></div>${rewardExtrasHTML(r)}<button class="btn primary" id="mx">Done</button></div>`);
  $("#wegg").appendChild(eggCanvas(u.egg, 0, 110)); animateEggBars($("#mcard")); SFX.purr(); buzz(30);
  $("#mx").onclick = () => { closeModal(); if (tab !== "habits") go("village"); };
}
function hatchOne(r, item, last, next, fresh) {
  const st = r.state, u = st.user, sp = item.sp, tier = item.tier, info = item.info || {}, K = EGG_KIND[item.kind], eggIdx = item.kind === "golden" ? 3 : item.kind === "group" ? 4 : u.egg;
  const firstPet = item.kind === "egg" && u.pet === sp && !u.pet_name, shiny = info.became_shiny || (st.village.shiny || []).includes(sp);
  let taps = 0;
  modal(`<div class="hatch ${item.kind}" style="text-align:center"><div class="eyebrow">${r.welcome_back && item.kind === "egg" ? "WELCOME BACK" : K.eyebrow}</div><h2 id="hh">${firstPet ? "Your egg is hatching!" : K.title}</h2>
    <div class="hstage"><div class="rays" style="--rc:${RCOL[tier]}55"></div><div id="hegg" class="shake"></div></div><p class="muted" id="hhint">Tap the egg 3 times</p><div id="hout"></div></div>`);
  $("#modal").classList.add("solid");  // hide the home screen so the new animal stays a surprise
  const holder = $("#hegg"); holder.appendChild(eggCanvas(eggIdx, 0, 120));
  holder.onclick = () => {
    if (taps >= 3) return; taps++; SFX.crack(taps); drawEgg(holder.firstChild.getContext("2d"), eggIdx, taps);
    holder.classList.remove("hit"); void holder.offsetWidth; holder.classList.add("hit"); $("#hhint").textContent = taps < 3 ? (3 - taps) + " more!" : "";
    if (taps === 3) setTimeout(reveal, 280);
  };
  function reveal() {
    holder.onclick = null; holder.classList.remove("shake", "hit"); holder.innerHTML = ""; holder.appendChild(spriteCanvas(sp, 150, false, { shiny })); $("#mcard .eyebrow").hidden = true; holder.classList.add("pop");
    $(".hstage").classList.add("on", tier); SFX.reveal(info.became_shiny ? "legendary" : tier); confetti(tier === "common" && !info.became_shiny ? 24 : tier === "rare" ? 40 : 70);
    const badge = info.became_shiny ? ` <span class="newb shinyb">SHINY!</span>` : info.is_new && !firstPet ? ` <span class="newb">NEW</span>` : "";
    $("#hh").innerHTML = `<span class="rar" style="color:${RCOL[tier]}">${RNAME[tier]}</span> ${esc(SPNAME[sp])}!${badge}`;
    const dupe = !info.is_new && !firstPet ? (info.became_shiny ? `<p class="starline">&#10024; Three ${esc(SPNAME[sp])}s! Yours now shine.</p>`
      : `<p class="starline">${"&#9733;".repeat(Math.min(3, info.stars || 0))}${"&#9734;".repeat(Math.max(0, 3 - (info.stars || 0)))} Another ${esc(SPNAME[sp])}: ${Math.max(0, 3 - (info.stars || 0))} more to make it shiny</p>`) : "";
    const go_next = last ? "" : `<button class="btn amber" id="nx">Next egg</button>`;
    if (firstPet) {
      $("#hout").innerHTML = `<p>Meet your buddy! It roams your village, visits your friends on days you check in, and lives on your Me tab where you can pet, feed and dress it up.</p>
        <input id="pn" maxlength="16" placeholder="Give it a name" value=""><button class="btn amber" id="pnok">That's its name</button>`;
      $("#pn").focus(); $("#pnok").onclick = async () => { const nm = $("#pn").value.trim() || SPNAME[sp]; try { quietState = true; setState(await api("/pet", { name: nm })); quietState = false; } catch (e) { quietState = false; } if (last) afterFirstHatch(); else next(); };
      return;
    }
    if (!last) { $("#hout").innerHTML = dupe + go_next; $("#nx").onclick = next; return; }
    $("#hout").innerHTML = `${dupe}<p class="muted" style="margin:0">Collection: <b>${st.village.seen.length} of ${st.species.length}</b> animals found</p>${rewardExtrasHTML(r)}
      ${fresh.length ? `<div class="tinybox" style="text-align:left"><div class="eyebrow">NEW THING UNLOCKED</div><b>${esc(UNLOCK_INFO[fresh[0]].t)}</b><br>${esc(UNLOCK_INFO[fresh[0]].p)}</div>` : ""}
      <button class="btn primary" id="mx">${fresh.length ? "Show me" : "Done"}</button>`;
    animateEggBars($("#hout"));
    $("#mx").onclick = () => { closeModal(); if (fresh.length) UNLOCK_INFO[fresh[0]].go(); else if (tab !== "habits") go("village"); };
  }
}
function afterFirstHatch() { if (S.crew && S.crew.members.length > 1) { closeModal(); go("village"); toast("You and your crew are ready. Show up again tomorrow!"); } else inviteView(true); }

/* ---- bring a friend (crew of 2+) */
function inviteLink(code) { return location.origin + "/?join=" + code; }
async function ensureCrew() {
  if (S.crew) return S.crew;
  const base = (S.user.pet_name || S.user.username) + "'s crew"; const r = await api("/crew/create", { name: base.slice(0, 24) }); setState(await api("/state")); return r.crew;
}
async function shareInvite() {
  try {
    const c = await ensureCrew(), url = inviteLink(c.code), text = `Show up with me on HABITat! Every time we do our habits, we hatch an animal. Join my crew:`;
    if (navigator.share) { try { await navigator.share({ title: "HABITat", text, url }); return true; } catch (e) { if (e.name === "AbortError") return false; } }
    try { await navigator.clipboard.writeText(text + " " + url); toast("Invite link copied. Paste it to a friend."); } catch (e) { toast("Copy the link below and send it to a friend."); }
    return true;
  } catch (e) { toast(e.message); return false; }
}
function inviteView(first = false) {
  const u = S.user;
  modal(`<div class="ob" style="text-align:center"><div class="eyebrow">${first ? "ONE MORE THING" : "INVITE"}</div><h2>Show up with a friend</h2>
    <div class="duo"><span class="a"></span><b>+</b><span class="b"></span></div>
    <p class="sub2">People stick with habits much longer when a friend can see them show up. Invite one friend: you'll see each other's check-ins and can nudge each other.</p>
    <button class="btn amber" id="inv">Invite a friend</button><div id="invl"></div><button class="btn" id="mx">${first ? "Maybe later" : "Close"}</button></div>`);
  $(".duo .a").replaceWith(u.pet ? spriteCanvas(u.pet, 64) : eggCanvas(u.egg, 0, 56)); $(".duo .b").replaceWith(eggCanvas((u.egg + 1) % 3, 0, 56));
  $("#inv").onclick = async () => { $("#inv").disabled = true; const ok = await shareInvite(); $("#inv").disabled = false;
    if (S.crew) { $("#invl").innerHTML = `<div class="linkbox">${esc(inviteLink(S.crew.code))}</div>`; if (ok) { $("#mx").textContent = "Done"; $("#mx").className = "btn primary"; } } };
  $("#mx").onclick = () => { closeModal(); go("village"); };
}

/* ---- your buddy at home: live, pettable, feedable, with a bond level and outfits */
function currentOutfit() {
  if (!S || !S.user.pet) return null; const lv = S.user.bond_level || 1, open = OUTFITS.slice(0, lv + 1).filter(Boolean); let o = S.user.outfit;
  if (!o) { try { o = localStorage.getItem("showup_outfit_" + S.user.id) || ""; } catch (e) {} }
  if (o === "none") return null; return o && open.includes(o) ? o : open[open.length - 1] || null;
}
function setOutfit(o) { S.user.outfit = o || "none"; api("/pet", { outfit: o || "none" }).catch(() => {}); renderAll(); }
let buddyCv = null, buddyCtl = null, buddyKey = "", buddySay = null, lastPetAt = 0;
const PET_LINES = ["Hehe, that tickles!", "More please!", "I love you!", "Purrr...", "You're the best!", "*happy wiggle*"];
const FEED_LINES = ["Yum! Thank you!", "Delicious!", "Nom nom nom...", "My favourite!"];
const PLAY_LINES = ["Wheee!", "Again! Again!", "I got it!", "Catch!"];
const pick = a => a[Math.floor(Math.random() * a.length)];
function say(text, ms = 3500) { buddySay = { text, until: Date.now() + ms }; const b = $(".buddycard .bubble") || $("#mission .bubble"); if (b) b.textContent = text; }
function buddyCanvas() {
  const u = S.user, key = u.pet + "|" + currentOutfit();
  if (!buddyCv || buddyKey !== key) {
    if (buddyCv) buddyCv._keep = false;
    buddyCv = document.createElement("canvas"); buddyCv.width = 44; buddyCv.height = 38; buddyCv.className = "livecv"; buddyCv._keep = true;
    buddyCtl = liveAnimal(buddyCv, u.pet, { outfit: currentOutfit() }); buddyKey = key; wireRub(buddyCv);
  }
  const st = buddyCtl.st, woke = st.wokeAt && st.now - st.wokeAt < 90;
  if (!woke) buddyCtl.set("sleep", timeOfDay() === "night" && !(S.user.pet_mood && S.user.pet_mood.level));
  buddyCtl.set("sad", S.user.pet_mood ? S.user.pet_mood.level : 0);
  return buddyCv;
}
function wireRub(c) {
  let down = false, moved = 0, rub = 0, lx = 0, ly = 0;
  c.onpointerdown = e => { down = true; moved = rub = 0; lx = e.clientX; ly = e.clientY; try { c.setPointerCapture(e.pointerId); } catch (er) {} };
  c.onpointermove = e => { if (!down) return; const d = Math.hypot(e.clientX - lx, e.clientY - ly); moved += d; rub += d; lx = e.clientX; ly = e.clientY; if (rub > 60) { rub = 0; careAct("pet"); } };
  c.onpointerup = () => { if (down && moved < 12) careAct("pet"); down = false; };
  c.onpointercancel = () => { down = false; };
}
function floatGain(text) { const h = $(".buddycard .pethold") || $("#mission .pethold"); if (!h) return; const s = document.createElement("span"); s.className = "gain"; s.textContent = text; h.appendChild(s); setTimeout(() => s.remove(), 1300); }
async function careAct(act) {
  const u = S.user; if (!u.pet || !buddyCtl) return;
  const t = performance.now() / 1000;
  if (act === "pet") { if (t - lastPetAt < .7) return; lastPetAt = t; const was = buddyCtl.st.sleep; buddyCtl.pet(); SFX.purr(); say(was ? "*yawn*... oh, hi! I was napping." : pick(PET_LINES)); }
  if (act === "feed") {
    if (u.care.feed >= u.care_max.feed) { say("I'm stuffed! Maybe tomorrow."); SFX.nope(); return; }
    if (!u.treats) { say("No treats left... Show up to earn more!"); SFX.nope(); return; }
    buddyCtl.feed(); SFX.munch(); say(pick(FEED_LINES));
  }
  if (act === "play") { buddyCtl.play(); SFX.boing(); say(u.care.play >= u.care_max.play ? "One more round!" : pick(PLAY_LINES)); }
  try {
    const before = u.bond_level; quietState = true; const r = await api("/pet/act", { act }); setState(r.state); quietState = false;
    if (r.gain) setTimeout(() => floatGain("+" + r.gain + " bond"), act === "feed" ? 900 : 200);
    if (r.state.user.bond_level > before) setTimeout(() => bondUp(r.state.user.bond_level), act === "pet" ? 1300 : 2700);
  } catch (e) { quietState = false; }
}
function bondUp(lv) {
  const o = OUTFITS[lv], nm = S.user.pet_name || SPNAME[S.user.pet]; SFX.reveal("rare"); confetti(40);
  modal(`<div class="ob" style="text-align:center"><div class="eyebrow">BOND LEVEL ${lv}</div><h2>You and ${esc(nm)} are closer!</h2><div class="acv"></div>
    ${o ? `<p class="sub2">${esc(nm)} unlocked an outfit: <b>${esc(OUTFIT_NAME[o])}</b></p><button class="btn amber" id="wear">Wear it</button>` : ""}<button class="btn" id="mx">${o ? "Later" : "Yay!"}</button></div>`);
  const c = document.createElement("canvas"); c.width = 44; c.height = 38; c.className = "livecv"; $(".acv").appendChild(c); const ctl = liveAnimal(c, S.user.pet, { outfit: o || currentOutfit() }); setTimeout(() => ctl.pet(), 150);
  if ($("#wear")) $("#wear").onclick = () => { setOutfit(o); closeModal(); }; $("#mx").onclick = closeModal;
}
function buddySheet() {
  const u = S.user, nm = u.pet_name || SPNAME[u.pet], lv = u.bond_level, cur = currentOutfit(), c = u.care, mx = u.care_max;
  modal(`<div class="ob" style="text-align:center"><div class="eyebrow">YOUR BUDDY</div><div class="acv"></div><h2>${esc(nm)}</h2>
    <div class="achip">Bond level ${lv}${u.bond_need ? ` &middot; ${u.bond_into} of ${u.bond_need} to level ${lv + 1}` : " &middot; max level!"}</div>
    <div class="bar g"><i style="width:${u.bond_need ? Math.round(u.bond_into / u.bond_need * 100) : 100}%"></i></div>
    <p class="sub2">Today: petted ${Math.min(c.pet, mx.pet)}/${mx.pet}, fed ${c.feed}/${mx.feed}, played ${Math.min(c.play, mx.play)}/${mx.play}<br>Treats: <b>${u.treats}</b>. You get ${2} every time you show up.</p>
    <label>OUTFITS</label><div class="outfits"><button data-o="none" class="${!cur ? "on" : ""}"><span data-k=""></span>None</button>${OUTFITS.map((o, i) => o ? `<button data-o="${o}" class="${cur === o ? "on" : ""}" ${lv < i ? "disabled" : ""}><span data-k="${o}"></span>${lv < i ? "Bond Lv " + i : OUTFIT_NAME[o]}</button>` : "").join("")}</div>
    <button class="btn" id="mx">Close</button></div>`);
  const cv2 = document.createElement("canvas"); cv2.width = 44; cv2.height = 38; cv2.className = "livecv"; $(".acv").appendChild(cv2); const ctl = liveAnimal(cv2, u.pet, { outfit: cur }); cv2.onclick = () => { ctl.pet(); SFX.purr(); };
  $$(".outfits span").forEach(s => s.replaceWith(spriteCanvas(u.pet, 52, false, { outfit: s.dataset.k || null })));
  $$(".outfits button").forEach(b => b.onclick = () => { setOutfit(b.dataset.o); buddySheet(); });
  $("#mx").onclick = closeModal;
}

/* ================================================================ social habit app: check-in sheet, group room, feeds, Me */
const STICKERS = ["\u{1F4AA}", "\u{1F525}", "\u{1F9E0}", "\u{1F4DA}", "\u{1F389}", "\u{1F605}", "\u{1F634}", "\u{1F975}", "\u{1F912}", "\u{1F327}️", "☕", "✨", "\u{1F340}", "\u{1FAE0}", "❤️", "\u{1F64C}"];
const AUD = { me: ["\u{1F512}", "Only me"], friends: ["\u{1F465}", "Friends"], public: ["\u{1F30D}", "Everyone"] };
let compose = null, savedCompose = null;  // the check-in being written
function composeCheckin(h, o = {}) {
  compose = { h, status: o.status || "done", mood: o.mood || 0, sticker: "", note: "", image: null, timer: o.timer || null, audience: o.audience || (S.user.audience || "friends") };
  drawCompose();
}
function drawCompose() {
  const c = compose, h = c.h, skip = c.status === "skip", aud = skip && !c.audTouched ? "me" : c.audience;
  modal(`<div class="ob compose"><div class="ch"><span class="hi" data-i="${h.icon}"></span><div><div class="eyebrow">CHECK IN</div><h2>${esc(h.name)}</h2></div></div>
    <div class="seg two"><button data-s="done" class="${!skip ? "on" : ""}">&#10003; I did it</button><button data-s="skip" class="${skip ? "on" : ""}">Skipped today</button></div>
    <label>HOW WAS IT?</label><div class="moods five">${[1, 2, 3, 4, 5].map(k => `<button data-m="${k}" class="${c.mood === k ? "on" : ""}"><b>${MOODS[k]}</b>${MOOD_NAME[k]}</button>`).join("")}</div>
    <div class="xtra" hidden><label>ADD AN EMOJI</label>
    <div class="stk">${STICKERS.map(e => `<button data-e="${e}" class="${c.sticker === e ? "on" : ""}">${e}</button>`).join("")}<input id="stkin" maxlength="4" placeholder="+" value="${STICKERS.includes(c.sticker) ? "" : esc(c.sticker)}" aria-label="Type any emoji"></div></div>
    <textarea id="cnote" maxlength="280" placeholder="${skip ? "What got in the way? (optional)" : "Write a little about it (optional)"}">${esc(c.note)}</textarea>
    ${skip ? "" : `<div class="xtra" hidden><label>PROOF</label>
      <div class="proof">${c.image ? `<div class="pv"><img src="${c.image}"><button id="pclr">&times;</button></div><span class="vf">&#10003; Verified</span>`
        : c.timer ? `<span class="vf">&#10003; Verified: focused ${c.timer.minutes} min</span>`
        : `<button class="btn" id="pphoto">&#128247; Photo</button><button class="btn" id="ptimer">&#9201; Focus timer</button>`}</div></div>`}
    <label>WHO CAN SEE IT?</label><div class="seg three">${Object.entries(AUD).map(([k, [i, t]]) => `<button data-a="${k}" class="${aud === k ? "on" : ""}">${t}</button>`).join("")}</div>
    <button class="btn amber big" id="cpost" ${c.mood ? "" : "disabled"}>${c.mood ? (skip ? "Log it" : aud === "me" ? "Save" : "Post") : "Pick how it went first"}</button>
    <button class="tinyl" id="cx" style="text-align:center">Cancel</button></div>`);
  $$(".compose .hi").forEach(e => e.replaceWith(habitIcon(e.dataset.i)));
  const keep = () => { c.note = $("#cnote").value; const t = $("#stkin").value.trim(); if (t) c.sticker = t; };
  $$(".compose .seg.two button").forEach(b => b.onclick = () => { keep(); c.status = b.dataset.s; drawCompose(); });
  $$(".compose .moods button").forEach(b => b.onclick = () => { keep(); c.mood = +b.dataset.m; SFX.tap(); drawCompose(); });
  $$(".compose .stk button").forEach(b => b.onclick = () => { keep(); c.sticker = c.sticker === b.dataset.e ? "" : b.dataset.e; $("#stkin").value = ""; drawCompose(); });
  $$(".compose .seg.three button").forEach(b => b.onclick = () => { keep(); c.audience = b.dataset.a; c.audTouched = true; drawCompose(); });
  if ($("#pphoto")) $("#pphoto").onclick = () => { keep(); pendingHabit = h.id; $("#cam").value = ""; $("#cam").click(); };
  if ($("#ptimer")) $("#ptimer").onclick = () => { keep(); savedCompose = compose; compose = null; pickTimer(h.id); };
  if ($("#pclr")) $("#pclr").onclick = () => { keep(); c.image = null; drawCompose(); };
  $("#cx").onclick = () => { compose = null; closeModal(); };
  $("#cpost").onclick = async () => {
    keep(); if (!c.mood) return; $("#cpost").disabled = true; const body = { habit_id: h.id, mood: c.mood, sticker: c.sticker, note: c.note, audience: skip && !c.audTouched ? "me" : c.audience };
    try {
      if (skip) { quietState = true; setState((await api("/skip", body)).state); quietState = false; compose = null; closeModal(); toast("Logged. Tomorrow's a new day \u{1F49B}"); return; }
      if (c.image) { body.image = c.image; modal(`<div class="spin"></div><h2>Checking your photo...</h2>`); } if (c.timer) body.timer = c.timer.id;
      const before = S, r = await api("/checkin", body);
      if (!r.ok) { modal(`<h2 class="bad">Photo not verified</h2><p>${esc(r.reason)}</p><button class="btn primary" id="mx">Back</button>`); $("#mx").onclick = () => { c.image = null; drawCompose(); }; return; }
      pendingHabit = h.id; compose = null; quietState = true; setState(r.state); quietState = false; feedSig = {}; FEED.friends = null; FEED.public = null; if (r.farm) farmReward(r); else simpleVerified(r, newUnlocks(before, r.state));
    } catch (e) { quietState = false; toast(e.message); if (compose) drawCompose(); }
  };
}

/* ---- feeds */
let FEED = { friends: null, public: null }, feedSig = {}, REACTS = ["\u{1F4AA}", "\u{1F525}", "\u{1F44F}", "❤️", "\u{1F602}"], openReply = null;
async function loadFeed(scope) { try { const r = await api("/feed/" + scope); FEED[scope] = r.items; if (r.reacts) REACTS = r.reacts; } catch (e) {} return FEED[scope]; }
function ago(ts) { const s = Date.now() / 1000 - ts; return s < 60 ? "now" : s < 3600 ? Math.floor(s / 60) + "m" : s < 86400 ? Math.floor(s / 3600) + "h" : Math.floor(s / 86400) + "d"; }
function postHTML(it, scope) {
  const rx = REACTS.filter(e => e === "\u2764\uFE0F" || it.reactions[e]).map(e => { const n = it.reactions[e] || 0, on = it.my_reactions.includes(e); return `<button class="rx${on ? " on" : ""}" data-e="${e}">${e}${n ? `<b>${n}</b>` : ""}</button>`; }).join("");
  return `<div class="post${it.mine ? " me" : ""}" data-k="${it.key}"><span class="pav" data-a="${it.user.avatar || "dog1"}"></span>
    <div class="pb"><div class="ph"><b>${esc(it.user.name)}</b><span class="hab"><span class="hi" data-i="${it.habit.icon}"></span>${esc(it.habit.name)}</span>${it.verified ? `<span class="vf" title="Verified with a ${it.minutes ? "focus timer" : "photo"}">&#10003;</span>` : ""}<span class="pt">${ago(it.ts)}${it.audience === "public" && scope === "friends" ? " · \u{1F30D}" : ""}</span><button class="pm" aria-label="More">&middot;&middot;&middot;</button></div>
      <div class="pmood"><span class="mf">${MOODS[it.mood] || ""}</span>${it.sticker ? `<span class="sk">${esc(it.sticker)}</span>` : ""}${it.kind === "skip" ? `<span class="skipb">skipped today</span>` : `<span class="doneb">${it.late ? "logged yesterday" : it.minutes ? "focused " + it.minutes + " min" : MOOD_NAME[it.mood] || "done"}</span>`}</div>
      ${it.note ? `<p class="pn">${esc(it.note)}</p>` : ""}${it.photo ? `<span class="pph" data-r="${it.id}"></span>` : ""}
      <div class="prx">${rx}${scope === "friends" ? `<button class="rbtn">Reply${it.replies.length ? " " + it.replies.length : ""}</button>` : ""}</div>
      ${it.replies.length ? `<div class="reps">${it.replies.map(r => `<div><b>${esc(r.user)}</b> ${esc(r.text)}</div>`).join("")}</div>` : ""}
      ${openReply === it.key ? `<div class="rbox"><input maxlength="140" placeholder="Say something nice..." id="rin"><button class="btn primary" id="rsend">Send</button></div>` : ""}</div></div>`;
}
function renderFeed(el, scope, empty) {
  const items = FEED[scope]; if (!items) { el.innerHTML = `<div class="spin" style="margin:20px auto"></div>`; return; }
  const sig = JSON.stringify(items) + openReply; if (feedSig[scope + el.id] === sig && el.children.length) return; feedSig[scope + el.id] = sig;
  if ($("#rin") && document.activeElement === $("#rin")) return;  // don't wipe a reply someone is typing
  el.innerHTML = items.length ? items.map(i => postHTML(i, scope)).join("") : empty;
  $$(".pav", el).forEach(s => s.replaceWith(faceCanvas2(s.dataset.a, 46)));
  $$(".hi", el).forEach(s => s.replaceWith(habitIcon(s.dataset.i)));
  $$(".pph", el).forEach(async s => { try { const r = await fetch("/api/proof/" + s.dataset.r, { headers: { Authorization: "Bearer " + TOKEN } }); if (r.ok) { const i = new Image(); i.src = URL.createObjectURL(await r.blob()); i.className = "pimg"; s.replaceWith(i); } } catch (e) {} });
  $$(".post", el).forEach(p => {
    const key = p.dataset.k, it = items.find(x => x.key === key);
    const put = item => { const arr = FEED[scope] || []; const i = arr.findIndex(x => x.key === key); if (i >= 0) arr[i] = item; feedSig = {}; renderFeed(el, scope, empty); };
    $$(".rx", p).forEach(b => b.onclick = async () => { SFX.tap(); b.classList.toggle("on"); try { const r = await api("/react", { key, emoji: b.dataset.e }); put(r.item); } catch (e) { toast(e.message); } });
    const rb = $(".rbtn", p); if (rb) rb.onclick = () => { openReply = openReply === key ? null : key; feedSig = {}; renderFeed(el, scope, empty); if ($("#rin")) $("#rin").focus(); };
    if (openReply === key && $("#rsend")) { const send = async () => { const t = $("#rin").value.trim(); if (!t) return; try { const r = await api("/reply", { key, text: t }); openReply = null; put(r.item); } catch (e) { toast(e.message); } };
      $("#rsend").onclick = send; $("#rin").onkeydown = e => { if (e.key === "Enter") send(); }; }
    $(".pm", p).onclick = () => postMenu(it, () => { feedSig = {}; loadFeed(scope).then(() => renderFeed(el, scope, empty)); });
  });
}
function postMenu(it, done) {
  const act = async (path, body, msg) => { try { await api(path, body); closeModal(); toast(msg); done(); } catch (e) { toast(e.message); } };
  if (it.mine) {
    modal(`<div class="ob" style="text-align:center"><h2>Your post</h2><p class="sub2">Remove it from the feed? It stays in your own journal.</p><button class="btn red" id="m1">Remove post</button><button class="btn" id="mx">Cancel</button></div>`);
    $("#m1").onclick = () => act("/post/remove", { key: it.key }, "Removed. It's private now."); $("#mx").onclick = closeModal; return;
  }
  modal(`<div class="ob" style="text-align:center"><h2>${esc(it.user.name)}'s post</h2><button class="btn" id="m1">Hide this post</button><button class="btn" id="m2">Report it</button><button class="btn red" id="m3">Block ${esc(it.user.name)}</button><button class="tinyl" id="mx" style="text-align:center">Cancel</button></div>`);
  $("#m1").onclick = () => act("/post/hide", { key: it.key }, "Hidden.");
  $("#m2").onclick = () => act("/post/report", { key: it.key, reason: "user report" }, "Reported. Thanks for keeping ShowUp friendly.");
  $("#m3").onclick = () => act("/block", { user: it.user.id }, "Blocked. You won't see each other's posts.");
  $("#mx").onclick = closeModal;
}

/* ---- Home: the group room (village with your pets and friends' visiting pets, then the friends feed) */
function todayChips() {
  const act = S.habits.filter(h => !h.paused); if (!act.length) return `<button class="btn amber" id="tfirst">Pick your first habit</button>`;
  return `<div class="tchips">${act.map(h => `<button class="tchip${h.done_today ? " on" : h.skipped_today ? " sk" : ""}" data-h="${h.id}"><span class="hi" data-i="${h.icon}"></span><span>${esc(h.name)}</span><b>${h.done_today ? (MOODS[h.mood_today] || "&#10003;") : h.skipped_today ? "&ndash;" : "+"}</b></button>`).join("")}</div>`;
}
function renderRoom() {
  const u = S.user, c = S.crew, el = $("#mission"); el.className = "room-top";
  ["#stats", "#info", "#queue", "#buildwrap", "#landbox", "#dexwrap", "#devbox", "#alerts"].forEach(s => { const x = $(s); if (x) x.hidden = true; });
  const visitors = c ? c.members.filter(m => m.id !== u.id && m.done_today && m.pet) : [], others = c ? c.members.filter(m => m.id !== u.id) : [];
  const due = S.habits.filter(h => h.due_today && !h.paused), done = due.filter(h => h.done_today).length;
  const shown = c ? c.members.filter(m => m.done_today).length : 0;
  el.innerHTML = `${u.pet_mood && u.pet_mood.level ? `<div class="coldnote sad${u.pet_mood.level}">${moodNote()}</div>` : ""}${farmCardsHTML()}
    <div class="todaybar"><div class="tbh"><b>Today</b><span class="muted">${new Date(S.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</span></div>${todayChips()}${progressHTML()}</div>
    ${others.length ? `<div class="faces rhead"><span class="fl2">Friends</span>${c.members.filter(m => m.id !== u.id).map(m => `<span class="face${m.done_today ? " ok" : ""}" title="${esc(m.username)}"><span class="fa" data-a="${m.avatar || "dog1"}"></span><small>${esc(m.username)}</small>${m.away >= 2 ? `<button class="cheer" data-u="${m.id}">Cheer</button>` : ""}</span>`).join("")}</div>` : `<div class="rhead"></div>`}`;
  const farmTag = `<div class="farmtag"><b>${esc((u.pet_name || u.username) + "'s farm")}</b><small>${c ? `${shown} of ${c.members.length} showed up today` : "Invite friends to visit"}</small></div>`;
  $$(".room-top .hi").forEach(e => e.replaceWith(habitIcon(e.dataset.i)));
  $$(".room-top .ge").forEach(e => e.replaceWith(eggCanvas(4, 0, 22)));
  $$(".room-top .cheer").forEach(b => b.onclick = async () => { try { await api("/crew/nudge", { user: +b.dataset.u }); b.textContent = "Sent!"; b.disabled = true; SFX.tap(); toast("Cheer sent. Their pet will tell them!"); } catch (e) { toast(e.message); } });
  $$(".room-top .fa").forEach(s => s.replaceWith(faceCanvas2(s.dataset.a, 40))); wireFarmCards();
  $$(".tchip").forEach(b => b.onclick = () => { const h = S.habits.find(x => x.id === +b.dataset.h); if (h.done_today) return go("habits"), openHabit(h.id); showUpFor(h); });
  if ($("#tfirst")) $("#tfirst").onclick = () => onboard(1);
  const tv = $("#tab-village"); if ($(".cwrap") && tv && tv.firstElementChild !== $(".cwrap")) tv.insertBefore($(".cwrap"), tv.firstElementChild);
  const cw = $(".cwrap"); if (cv.width !== 320 || cv.height !== 384) { cv.width = 320; cv.height = 384; farmTerFor = ""; }
  $$(".mapbtn, .visitbar, .farmtag, .farmclock", cw).forEach(b => b.remove()); cw.insertAdjacentHTML("beforeend", `<div class="farmclock"></div>`); clockLast = "";
  if (visitFarm) { cw.insertAdjacentHTML("beforeend", `<div class="visitbar"><span class="vf2"></span><div><b>${esc(visitFarm.username)}'s farm</b><small>${esc(visitFarm.pet_name || "Their pet")} is ${esc(visitFarm.mood.label.toLowerCase())} &middot; crops ${esc(visitFarm.farm.crops)}</small></div><button class="btn small" id="vback">Back home</button></div>`);
    $(".visitbar .vf2").replaceWith(faceCanvas2(visitFarm.avatar, 34)); $("#vback").onclick = leaveFarm; }
  else { cw.insertAdjacentHTML("beforeend", farmTag + `<button class="mapbtn shopbtn"><span>+</span> Shop</button><button class="mapbtn invbtn">Invite</button>`); $(".shopbtn").onclick = shopModal; $(".invbtn").onclick = shareInvite; }
  maybeTour("home");
  syncAnimals();
  const fe = $("#roomfeed"); fe.hidden = false;
  const empty = `<div class="card emptyfeed"><b>${c ? "No check-ins yet today" : "It's quiet in here"}</b><p class="muted">${c ? "When someone in your group checks in, it shows up here like a chat. React and cheer each other on." : "Invite a friend or two. You'll see each other's check-ins here, and their pets come to visit your village."}</p></div>`;
  if (!FEED.friends) loadFeed("friends").then(() => tab === "village" && renderFeed(fe, "friends", empty));
  renderFeed(fe, "friends", `<div class="feedh"></div>` + empty);
}
// visiting pets: friends who checked in today walk into your village
let visitors = [];
function syncVisitors() {
  if (!S || !S.user.simple || !S.crew) { visitors = []; return; }
  const want = S.crew.members.filter(m => m.id !== S.user.id && m.done_today && m.pet);
  visitors = visitors.filter(v => want.some(m => m.id === v.id));
  want.forEach(m => { if (!visitors.some(v => v.id === m.id)) visitors.push({ id: m.id, sp: m.pet, owner: m.username, name: m.pet_name || SPNAME[m.pet], outfit: m.outfit && m.outfit !== "none" ? m.outfit : null,
    x: 4 * TS + 16, y: cv.height - 6, tx: 4 * TS + 16, ty: cv.height - 60, wait: 0, face: 1, hop: .6, emote: "heart", emoteUntil: performance.now() / 1000 + 3, n: 0 }); });
}
function drawVisitors(items, now, dt, asleep) {
  syncVisitors();
  visitors.forEach(a => {
    let moving = false;
    if (!asleep) { if (Math.hypot(a.tx - a.x, a.ty - a.y) < 2) { a.wait -= dt; if (a.wait <= 0) { [a.tx, a.ty] = landPt(); a.wait = 2 + Math.random() * 4; if (Math.random() < .3) { a.emote = ["heart", "note", "star"][Math.floor(Math.random() * 3)]; a.emoteUntil = now + 1.6; } } }
      else { const d = Math.hypot(a.tx - a.x, a.ty - a.y), sp = 18 * dt; a.x += (a.tx - a.x) / d * Math.min(sp, d); a.y += (a.ty - a.y) / d * Math.min(sp, d); moving = true; if (Math.abs(a.tx - a.x) > 1) a.face = a.tx < a.x ? -1 : 1; } }
    if (a.hop > 0) a.hop = Math.max(0, a.hop - dt);
    const step = Math.floor(now * 6 + a.id) % 2, pose = asleep ? "sleep" : a.hop > 0 ? "happy" : moving ? (step ? "walk1" : "walk2") : ((now + a.id) % 3.9 < .14 ? "blink" : "idle"), lift = a.hop > 0 ? Math.sin((.6 - a.hop) / .6 * Math.PI) * 9 : moving ? step : 0;
    items.push({ y: a.y, f: () => {
      cx.fillStyle = "rgba(0,0,0,.25)"; cx.beginPath(); cx.ellipse(a.x, a.y, 7, 2.2, 0, 0, 7); cx.fill();
      sprite(cx, a.sp, a.x, a.y - lift, 2, true, false, { pose, flip: a.face < 0, outfit: a.outfit });
      cx.font = '600 8px "Inter", sans-serif'; const w = cx.measureText(a.owner).width + 6; cx.fillStyle = "rgba(60,40,22,.85)"; cx.fillRect(Math.round(a.x - w / 2), Math.round(a.y - 36 - lift), Math.round(w), 10);
      cx.fillStyle = "#ffe066"; cx.textAlign = "center"; cx.fillText(a.owner, a.x, a.y - 28.5 - lift); cx.textAlign = "start";
      if (a.emote && now < a.emoteUntil && !asleep) drawEmote(a.x + 2, a.y - 44 - lift, a.emote);
    } });
  });
}
function visitorCard(v) {
  const post = (FEED.friends || []).find(i => i.user.id === v.id && i.kind === "done");
  modal(`<div class="acard"><div class="eyebrow">VISITING FROM ${esc(v.owner.toUpperCase())}</div><div class="acv"></div><h2>${esc(v.name)}</h2>
    <p class="sub2">${esc(v.owner)} showed up today${post ? `: <b>${esc(post.habit.name)}</b> ${MOODS[post.mood] || ""}${post.sticker ? " " + esc(post.sticker) : ""}${post.note ? `<br>“${esc(post.note)}”` : ""}` : "!"}</p>
    <button class="btn amber" id="apet">Pet ${esc(v.name)}</button><button class="btn" id="mx">Close</button></div>`);
  const c = document.createElement("canvas"); c.width = 44; c.height = 38; c.className = "livecv"; $(".acv").appendChild(c); const ctl = liveAnimal(c, v.sp, { outfit: v.outfit }); setTimeout(() => ctl.pet(), 200);
  $("#apet").onclick = () => { ctl.pet(); SFX.purr(); }; c.onclick = () => $("#apet").click(); $("#mx").onclick = closeModal;
}

/* ---- Explore: what everyone is working on */
function renderExplore() {
  const el = $("#tab-world");
  if (!el.querySelector("#pubfeed")) el.innerHTML = `<div class="xhead"><div class="eyebrow">EXPLORE</div><h2>Everyone on HABITat</h2><p class="muted">Check-ins people chose to share with everyone. Cheer them on!</p></div><div id="pubfeed"></div>`;
  const fe = $("#pubfeed"), empty = `<div class="card emptyfeed"><b>Nothing public yet</b><p class="muted">When you check in, pick \u{1F30D} Everyone to share it here.</p></div>`;
  if (!FEED.public) loadFeed("public").then(() => tab === "world" && renderFeed(fe, "public", empty));
  renderFeed(fe, "public", empty); maybeTour("explore");
}
setInterval(() => { if (!S || !S.user.simple || !$("#modal").hidden) return; if (tab === "village") loadFeed("friends").then(() => renderFeed($("#roomfeed"), "friends", "")); if (tab === "world") loadFeed("public").then(() => renderFeed($("#pubfeed"), "public", "")); }, 20000);

/* ---- Me: buddy, stats, friend group, collection, Pro */
function renderMe() {
  const el = $("#tab-crew"), u = S.user, V = S.village;
  const total = S.habits.reduce((a, h) => a + 0, 0);
  el.innerHTML = `<div class="card mehead"><span class="meav"></span><div><h2>${esc(u.username)}</h2><div class="muted">${u.week_streak} week streak · ${u.show_days} show-up days · ${V.seen.length}/${ALL_ANIMALS} animals</div></div>${u.pro ? `<span class="probadge">PRO</span>` : ""}</div>
    <div class="stage buddycard ${moodOf()}" id="mebuddy"></div>
    <div id="megroup"></div>
    <div id="menotify"></div>
    <button class="rvcard" id="mereview"><span>&#128197;</span><div><b>Weekly review</b><small>How last week went, and one thing to try</small></div><b>&rsaquo;</b></button>
    <div class="card" id="mecollect"><div class="eyebrow">YOUR COLLECTION · ${V.seen.length} OF ${ALL_ANIMALS}</div><div class="prog col"><i style="width:${Math.max(2, Math.round(V.seen.length / ALL_ANIMALS * 100))}%"></i></div><p class="muted" style="margin:0">${S.species.length} animals can hatch today. The rest are on their way.</p><div class="dex" id="medex"></div></div>
    <button class="btn" id="melogout">Log out</button>`;
  const mf = faceCanvas2(u.avatar, 56); mf.title = "Change your face"; mf.style.cursor = "pointer"; mf.onclick = avatarPicker; $(".meav").replaceWith(mf);
  // buddy (same live pet as before, now living on the Me tab)
  const b = $("#mebuddy");
  if (u.pet) {
    b.innerHTML = `<div class="pethold"><span class="petc"></span></div><div class="bubble">${esc(speech())}</div>
      <button class="petname">${esc(u.pet_name || SPNAME[u.pet])} <small>Bond Lv ${u.bond_level}</small></button>
      <div class="bondbar"><i style="width:${u.bond_need ? Math.round(u.bond_into / u.bond_need * 100) : 100}%"></i></div>
      <div class="care"><button data-a="pet"><b>&#9995;</b>Pet</button><button data-a="feed"><b>&#127822;</b>Feed <small>${u.treats}</small></button><button data-a="play"><b>&#9917;</b>Play</button></div>`;
    $(".petc", b).replaceWith(buddyCanvas()); $$(".care button", b).forEach(x => x.onclick = () => careAct(x.dataset.a)); $(".petname", b).onclick = buddySheet;
  } else { b.innerHTML = `<div class="pethold"></div><div class="bubble">Check in on a habit to hatch your buddy!</div>`; $(".pethold", b).appendChild(eggCanvas(u.egg, 0, 90)); }
  renderCrewSimple($("#megroup")); $("#menotify").innerHTML = notifyCardHTML(); wireNotifyCard(); $("#mereview").onclick = () => showReview(); maybeTour("me");
  const dx = $("#medex"); S.species.forEach(sp => { const on = V.seen.includes(sp), d = document.createElement("div"); d.className = "dx" + (on ? " on" : ""); const shy = (V.shiny || []).includes(sp), stn = (V.stars || {})[sp] || 0; d.appendChild(spriteCanvas(sp, 44, !on, { shiny: shy })); d.insertAdjacentHTML("beforeend", on ? `${SPNAME[sp]} x${V.animals[sp] || 0}<span class="dstar">${shy ? "&#10024; shiny" : stn ? "&#9733;".repeat(Math.min(stn, 3)) : ""}</span>` : "???"); if (shy) d.classList.add("shiny"); if (on && S.rarity) d.style.borderColor = RCOL[S.rarity[sp]]; dx.appendChild(d); });
  COMING.slice(0, ALL_ANIMALS - S.species.length).forEach((nm, i) => { const d = document.createElement("div"); d.className = "dx soon"; d.appendChild(spriteCanvas(S.species[i % S.species.length], 44, true)); d.insertAdjacentHTML("beforeend", `???<span class="dstar" style="color:${RCOL[COMING_TIER(i)]}">${RNAME[COMING_TIER(i)].toLowerCase()} &middot; soon</span>`); dx.appendChild(d); });
  if ($("#prow")) $("#prow").onclick = async () => { try { quietState = true; setState(await api("/pro/interest", {})); quietState = false; toast("You're on the Pro waitlist!"); } catch (e) { quietState = false; } };
  if ($("#prot")) $("#prot").onclick = async () => { try { quietState = true; setState(await api("/pro/try", {})); quietState = false; toast(S.user.pro ? "Pro is on (demo)." : "Pro is off."); } catch (e) { quietState = false; toast(e.message); } };
  $("#melogout").onclick = () => { if (confirm("Log out?")) logout(); };
}
function proTease() {
  modal(`<div class="ob" style="text-align:center"><div class="eyebrow">SHOWUP PRO</div><h2>Want more than 3 habits?</h2>
    <p class="sub2">The free plan keeps you focused on 3 habits, which is where most people succeed. Pro unlocks up to 10 habits, every buddy outfit and deeper stats.</p>
    ${S.user.pro_interest ? `<p class="good"><b>You're already on the waitlist.</b></p>` : `<button class="btn amber" id="pw">Join the Pro waitlist</button>`}
    ${S.user.test_mode ? `<button class="btn" id="pt">Try Pro now (demo)</button>` : ""}<button class="tinyl" id="mx" style="text-align:center">Not now</button></div>`);
  if ($("#pw")) $("#pw").onclick = async () => { try { quietState = true; setState(await api("/pro/interest", {})); quietState = false; closeModal(); toast("You're on the Pro waitlist!"); } catch (e) { quietState = false; } };
  if ($("#pt")) $("#pt").onclick = async () => { try { quietState = true; setState(await api("/pro/try", {})); quietState = false; closeModal(); toast("Pro is on (demo). Add more habits!"); } catch (e) { quietState = false; } };
  $("#mx").onclick = closeModal;
}

/* ---- more habit icons for the 15 suggestions (16x16, 2px units) */
const ICON_EXTRA = {
  water(x) { R(x, 0, 0, 5, 3, 6, 11, "#cfe8ff"); R(x, 0, 0, 5, 7, 6, 7, "#4fa3e8"); R(x, 0, 0, 4, 2, 8, 1, "#ffffff"); R(x, 0, 0, 6, 8, 1, 4, "#9fd0ff"); R(x, 0, 0, 5, 14, 6, 1, "#8fb6d9"); },
  veggies(x) { R(x, 0, 0, 7, 5, 3, 8, "#f5862a"); R(x, 0, 0, 8, 13, 1, 1, "#f5862a"); R(x, 0, 0, 7, 7, 1, 1, "#c9641a"); R(x, 0, 0, 9, 10, 1, 1, "#c9641a"); R(x, 0, 0, 6, 2, 2, 3, "#3fae4a"); R(x, 0, 0, 9, 1, 2, 4, "#4cc05a"); R(x, 0, 0, 8, 3, 1, 2, "#2f8a3a"); },
  wake(x) { R(x, 0, 0, 4, 4, 8, 8, "#ffe066"); R(x, 0, 0, 5, 3, 6, 1, "#ffe066"); R(x, 0, 0, 5, 12, 6, 1, "#ffe066"); R(x, 0, 0, 3, 5, 1, 6, "#ffe066"); R(x, 0, 0, 12, 5, 1, 6, "#ffe066"); R(x, 0, 0, 7, 5, 1, 4, "#5a3a16"); R(x, 0, 0, 8, 8, 2, 1, "#5a3a16"); R(x, 0, 0, 2, 2, 2, 2, "#ff8a5b"); R(x, 0, 0, 12, 2, 2, 2, "#ff8a5b"); },
  skill(x) { R(x, 0, 0, 9, 2, 2, 9, "#f5b83d"); R(x, 0, 0, 11, 2, 3, 2, "#f5b83d"); R(x, 0, 0, 5, 10, 5, 4, "#f5b83d"); R(x, 0, 0, 6, 11, 2, 2, "#ffe7a3"); },
  meditate(x) { R(x, 0, 0, 7, 2, 2, 2, "#f2c7a6"); R(x, 0, 0, 6, 5, 4, 5, "#b69cff"); R(x, 0, 0, 3, 10, 10, 2, "#b69cff"); R(x, 0, 0, 4, 7, 2, 1, "#f2c7a6"); R(x, 0, 0, 10, 7, 2, 1, "#f2c7a6"); R(x, 0, 0, 2, 13, 12, 1, "#8f7ad6"); },
  journal(x) { R(x, 0, 0, 3, 2, 9, 12, "#ff8fb1"); R(x, 0, 0, 3, 2, 2, 12, "#e0628a"); R(x, 0, 0, 6, 5, 5, 1, "#ffffff"); R(x, 0, 0, 6, 7, 5, 1, "#ffffff"); R(x, 0, 0, 6, 9, 3, 1, "#ffffff"); R(x, 0, 0, 12, 6, 1, 7, "#ffe066"); R(x, 0, 0, 12, 13, 1, 1, "#5a3a16"); },
  tidy(x) { R(x, 0, 0, 9, 1, 2, 8, "#a0611f"); R(x, 0, 0, 5, 9, 8, 2, "#c9a064"); R(x, 0, 0, 4, 11, 10, 3, "#f5d76e"); R(x, 0, 0, 5, 12, 1, 2, "#c9a064"); R(x, 0, 0, 8, 12, 1, 2, "#c9a064"); R(x, 0, 0, 11, 12, 1, 2, "#c9a064"); R(x, 0, 0, 2, 4, 1, 1, "#ffffff"); R(x, 0, 0, 13, 3, 1, 1, "#ffffff"); },
  call(x) { R(x, 0, 0, 3, 3, 4, 3, "#3ddc84"); R(x, 0, 0, 3, 6, 3, 3, "#3ddc84"); R(x, 0, 0, 5, 9, 3, 3, "#3ddc84"); R(x, 0, 0, 8, 10, 3, 3, "#3ddc84"); R(x, 0, 0, 10, 11, 3, 2, "#3ddc84"); R(x, 0, 0, 10, 3, 1, 1, "#ffffff"); R(x, 0, 0, 11, 2, 2, 1, "#ffffff"); R(x, 0, 0, 12, 4, 1, 2, "#ffffff"); }
};

/* ================================================================ notifications (web push) */
const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
function saveTokenForSW() { try { if (!("caches" in window)) return; caches.open("showup-auth").then(c => TOKEN ? c.put("/__token", new Response(TOKEN)) : c.delete("/__token")); } catch (e) {} }
function b64ToU8(s) { const b = atob((s + "=".repeat((4 - s.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(b, c => c.charCodeAt(0)); }
async function enablePush() {
  if (!pushSupported()) return toast(isIOS() ? "On iPhone, add ShowUp to your Home Screen first, then open it from there." : "This browser can't show notifications.");
  try {
    const perm = await Notification.requestPermission(); if (perm !== "granted") return toast("Notifications are blocked. You can allow them in your browser settings.");
    const reg = await navigator.serviceWorker.ready; saveTokenForSW();
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(S.vapid) });
    quietState = true; setState(await api("/push/subscribe", { sub: sub.toJSON() })); quietState = false; toast("Notifications are on!");
  } catch (e) { quietState = false; toast("Couldn't turn on notifications: " + (e.message || e)); }
}
async function disablePush() {
  try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) { await api("/push/unsubscribe", { endpoint: sub.endpoint }); await sub.unsubscribe(); } else await api("/push/unsubscribe", {}); } catch (e) { try { await api("/push/unsubscribe", {}); } catch (er) {} }
  quietState = true; setState(await api("/state")); quietState = false; toast("Notifications are off.");
}
function notifyCardHTML() {
  const u = S.user, kinds = [["friends", "Friends checking in"], ["replies", "Replies to your posts"], ["reminders", "Habit reminders"], ["review", "Weekly review (Mondays)"]];
  if (!pushSupported()) return `<div class="card"><div class="eyebrow">NOTIFICATIONS</div><p class="muted" style="margin:0">${isIOS() && !standalone() ? "On iPhone, notifications work once ShowUp is on your Home Screen: tap Share, then <b>Add to Home Screen</b>, and open it from there." : "This browser can't show notifications. Try Chrome on Android, or the Home Screen app on iPhone."}</p></div>`;
  if (!u.push_on) return `<div class="card"><div class="eyebrow">NOTIFICATIONS</div><h3>Get a ping when it matters</h3><p class="muted" style="margin:0">When friends check in, when someone replies, at your reminder times, and for your Monday review.</p><button class="btn amber" id="pon">Turn on notifications</button></div>`;
  return `<div class="card"><div class="eyebrow">NOTIFICATIONS: ON</div><div class="nkinds">${kinds.map(([k, t]) => `<label class="nk"><input type="checkbox" data-k="${k}" ${u.notify[k] ? "checked" : ""}><span>${t}</span></label>`).join("")}</div>
    <div class="row"><button class="btn" id="ptest">Send a test</button><button class="btn" id="poff">Turn off</button></div></div>`;
}
function wireNotifyCard() {
  if ($("#pon")) $("#pon").onclick = enablePush; if ($("#poff")) $("#poff").onclick = disablePush;
  if ($("#ptest")) $("#ptest").onclick = async () => { try { await api("/push/test", {}); toast("Sent! It should pop up in a few seconds."); } catch (e) { toast(e.message); } };
  $$(".nk input").forEach(c => c.onchange = async () => { try { quietState = true; setState(await api("/push/prefs", { [c.dataset.k]: c.checked })); quietState = false; } catch (e) { quietState = false; } });
}
function pushNudgeHTML() {
  let dismissed = false; try { dismissed = !!localStorage.getItem("showup_pushnudge_" + S.user.id); } catch (e) {}
  if (S.user.push_on || dismissed || !pushSupported() || !S.crew) return "";
  return `<div class="pnudge"><span>&#128276;</span><div><b>Know when friends check in</b><small>Get a ping when their pet comes to visit.</small></div><button class="btn small amber" id="pnyes">Turn on</button><button class="pnx" id="pnno" aria-label="Not now">&times;</button></div>`;
}
function wirePushNudge() {
  if ($("#pnyes")) $("#pnyes").onclick = enablePush;
  if ($("#pnno")) $("#pnno").onclick = () => { try { localStorage.setItem("showup_pushnudge_" + S.user.id, "1"); } catch (e) {} renderAll(); };
}

/* ================================================================ weekly review */
const DAYS3 = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function rangeText(a, b) { const f = d => new Date(d + "T12:00:00"); const A = f(a), B = f(b), m = x => x.toLocaleDateString("en-US", { month: "short" });
  return m(A) === m(B) ? `${m(A)} ${A.getDate()} to ${B.getDate()}` : `${m(A)} ${A.getDate()} to ${m(B)} ${B.getDate()}`; }
async function showReview(auto = false) {
  let w; try { w = await api("/review"); } catch (e) { return toast(e.message); }
  if (auto && !w.any) return;
  try { localStorage.setItem("showup_review_" + S.user.id, w.week_start); } catch (e) {}
  const pct = w.goal ? Math.round(w.done / w.goal * 100) : 0, act = w.habits.filter(h => !h.paused);
  const head = pct >= 100 ? "You hit every goal!" : pct >= 70 ? "A strong week" : pct >= 40 ? "Some good days" : w.any ? "A tough week, and that's okay" : "A quiet week";
  modal(`<div class="ob review"><div class="eyebrow" style="text-align:center">WEEKLY REVIEW · ${esc(rangeText(w.week_start, w.week_end)).toUpperCase()}</div><h2 style="text-align:center">${head}</h2>
    <div class="rvtop"><div class="ring big" style="--p:${Math.min(100, pct)}"><b>${w.done}<small>/${w.goal}</small></b></div>
      <div class="rvst"><div><small>GOALS MET</small><b>${act.filter(h => h.hit).length} of ${act.length}</b></div><div><small>AVERAGE MOOD</small><b>${w.avg_mood ? MOODS[Math.round(w.avg_mood)] + " " + MOOD_NAME[Math.round(w.avg_mood)] : "–"}</b></div><div><small>BEST DAY</small><b>${w.best_day || "–"}</b></div></div></div>
    <div class="rvh">${act.map(h => `<div class="rvrow${h.hit ? " hit" : ""}"><span class="hi" data-i="${h.icon}"></span><div class="rvm"><b>${esc(h.name)}</b>
      <div class="rvd">${h.days.map((d, i) => `<i class="${d ? "on" : ""}">${DAYS3[i][0]}</i>`).join("")}</div>${h.note ? `<small>“${esc(h.note)}”</small>` : ""}</div>
      <div class="rvn"><b>${h.done}/${h.goal}</b>${h.mood ? `<span>${MOODS[Math.round(h.mood)]}</span>` : ""}${h.hit ? `<em>goal hit</em>` : ""}</div></div>`).join("")}</div>
    ${w.group.length > 1 ? `<div class="rvg"><div class="eyebrow">YOUR GROUP LAST WEEK</div>${w.group.slice(0, 5).map(g => `<div class="rvgr${g.me ? " me" : ""}"><span class="fc" data-p="${g.pet}" data-o="${g.outfit}"></span><b>${esc(g.me ? "You" : g.name)}</b><span>${g.days} day${g.days === 1 ? "" : "s"}</span></div>`).join("")}</div>` : ""}
    <div class="tinybox rvtip"><div class="eyebrow">TRY THIS WEEK</div>${esc(w.tip.text)}${w.tip.action === "remind" ? `<button class="btn amber" id="rvact">Set a reminder</button>` : w.tip.action === "goal" ? `<button class="btn amber" id="rvact">Change to ${w.tip.value} days a week</button>` : ""}</div>
    <button class="btn primary" id="mx">Start this week</button></div>`);
  $$(".review .hi").forEach(e => e.replaceWith(habitIcon(e.dataset.i)));
  $$(".review .fc").forEach(s => s.replaceWith(s.dataset.p ? spriteCanvas(s.dataset.p, 34, false, { outfit: s.dataset.o && s.dataset.o !== "none" ? s.dataset.o : null }) : eggCanvas(0, 0, 26)));
  if ($("#rvact")) $("#rvact").onclick = async () => {
    if (w.tip.action === "remind") { closeModal(); go("habits"); openHabit(w.tip.habit); editHabit(w.tip.habit); return; }
    if (await habitEdit({ id: w.tip.habit, days_mask: 0, days_week: w.tip.value })) { closeModal(); toast("Updated. You've got this!"); }
  };
  $("#mx").onclick = closeModal; if (w.done && pct >= 70) confetti(30);
}
function reviewDue() { if (!S || !S.user.simple || !S.user.pet) return false; const d = new Date(S.day + "T12:00:00"), mon = new Date(d); mon.setDate(d.getDate() - (d.getDay() + 6) % 7 - 7);
  const key = mon.getFullYear() + "-" + String(mon.getMonth() + 1).padStart(2, "0") + "-" + String(mon.getDate()).padStart(2, "0"); let seen = ""; try { seen = localStorage.getItem("showup_review_" + S.user.id) || ""; } catch (e) {} return seen !== key; }

/* ================================================================ map themes: Forest (the original), Town, Paris, Beach, Snow */
const MAPS = {
  forest: { name: "Forest", desc: "Pond, pines and wildflowers" },
  town: { name: "Town", desc: "Plaza fountain, streets and a clock tower" },
  paris: { name: "Paris", desc: "The Seine, gardens and the Eiffel Tower" },
  beach: { name: "Beach", desc: "Waves, palm trees and a lighthouse" },
  snow: { name: "Snow", desc: "Frozen lake, snowmen and a log cabin" }
};
function mapTheme() { return S && S.user && MAPS[S.user.map] ? S.user.map : "forest"; }
function blockedPt(x, y, th = mapTheme()) { return th === "paris" ? y < 74 : th === "beach" ? y < 82 : x < 112 && y < 84; }
function landPt() { if (S && S.user.simple) return farmLandPt(); let x, y, n = 0; do { x = 12 + Math.random() * (cv.width - 24); y = 40 + Math.random() * (cv.height - 50); } while (blockedPt(x, y) && ++n < 200); return [x, y]; }
const F = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
function groundNoise(x, r, W, H, cols, cell = 44) {  // fill with 2px pixels picked by smooth noise
  const n = noise2(r, W, H, cell), n2 = noise2(r, W, H, 14);
  for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) { const v = n(i, j) * .72 + n2(i, j) * .28 + (r() - .5) * .1; x.fillStyle = cols[Math.max(0, Math.min(cols.length - 1, Math.floor(v * cols.length)))]; x.fillRect(i, j, 2, 2); }
}
function makeTerrain(uid, cols, rows, th = "forest") {
  if (th === "forest") { const t = makeForest(uid, cols, rows); t.props = []; t.lamps = []; t.theme = th; return t; }
  const W = cols * TS, H = rows * TS, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), r = rng(uid * 977 + th.length * 31), trees = [], props = [], lamps = [];
  const tileFree = (tx, ty, bad) => !bad.some(([a, b, w, h]) => tx * TS + TS > a && tx * TS < a + w && ty * TS + TS > b && ty * TS < b + h);
  if (th === "town") {
    groundNoise(x, r, W, H, ["#5fae55", "#68b85d", "#71c165", "#7bca6d"]);
    for (let j = 0; j < 88; j += 8) for (let i = 0; i < 116; i += 8) F(x, i, j, 8, 8, (i + j) % 16 ? "#d8d0bd" : "#cbc2ad");                           // plaza
    F(x, 0, 86, 116, 2, "#a99f88"); F(x, 114, 0, 2, 88, "#a99f88");
    x.fillStyle = "#a8a294"; x.beginPath(); x.arc(52, 40, 25, 0, 7); x.fill(); x.fillStyle = "#d9d4c7"; x.beginPath(); x.arc(52, 40, 22, 0, 7); x.fill();      // fountain
    x.fillStyle = "#4fa6e6"; x.beginPath(); x.arc(52, 40, 18, 0, 7); x.fill(); x.fillStyle = "#7cc3f2"; x.beginPath(); x.arc(48, 36, 9, 0, 7); x.fill(); F(x, 50, 30, 4, 12, "#ece8dc"); F(x, 47, 28, 10, 3, "#ece8dc");
    const road = (rx, ry, rw, rh, vert) => { F(x, rx - 4, ry - 4, rw + 8, rh + 8, "#bcc0c8"); F(x, rx, ry, rw, rh, "#5a616c"); for (let k = 4; k < (vert ? rh : rw); k += 18) vert ? F(x, rx + rw / 2 - 1, ry + k, 2, 9, "#f2d35b") : F(x, rx + k, ry + rh / 2 - 1, 9, 2, "#f2d35b"); };
    road(232, 92, 24, 208, true); road(0, 300, W, 24, false);
    for (let k = 0; k < 5; k++) F(x, 232 + k * 5, 302, 3, 20, "#e8ebf0");                                                                               // crosswalk
    F(x, 140, 226, 10, 70, "#cfc8b4"); for (let k = 228; k < 296; k += 6) F(x, 140, k, 10, 1, "#bdb5a0");                                            // walkway from the house
    for (const [a, b] of [[20, 140], [176, 170], [60, 250], [290, 250]]) { F(x, a - 10, b - 6, 22, 12, "#7a5230"); for (let k = 0; k < 8; k++) F(x, a - 8 + (k * 3) % 18, b - 4 + (k * 5) % 8, 2, 2, ["#ff7fa8", "#ffe066", "#ffffff", "#b69cff"][k % 4]); }
    const bad = [[0, 0, 120, 92], [228, 88, 32, 240], [0, 292, W, 40]];
    for (let k = 0; k < 9; k++) { const tx = Math.floor(r() * cols), ty = Math.floor(r() * rows); if (tileFree(tx, ty, bad) && !(tx === 4 && ty === 6)) trees.push([tx, ty, "street", r()]); }
    for (const lx of [16, 80, 144, 208, 288]) { props.push({ k: "lamp", x: lx, y: 296 }); lamps.push([lx, 279]); }
    for (const ly of [130, 200, 270]) { props.push({ k: "lamp", x: 262, y: ly }); lamps.push([262, ly - 17]); }
    props.push({ k: "bench", x: 80, y: 98 }, { k: "bench", x: 30, y: 98 }, { k: "townhouse", x: 36, y: 380, col: "#d9644a" }, { k: "townhouse", x: 196, y: 380, col: "#4a8ad9" }, { k: "clocktower", x: 296, y: 200 });
    lamps.push([296, 140]);
  } else if (th === "paris") {
    groundNoise(x, r, W, H, ["#63b358", "#6bbb5e", "#74c466", "#7dcb6e"]);
    for (let j = 0; j < 60; j += 2) for (let i = 0; i < W; i += 2) { x.fillStyle = j < 20 ? "#3a78bd" : j < 44 ? "#4387cc" : "#4f95d8"; if (r() < .04) x.fillStyle = "#6fb0e6"; x.fillRect(i, j, 2, 2); }   // the Seine
    F(x, 0, 58, W, 10, "#d6c8a6"); F(x, 0, 58, W, 2, "#efe3c4"); F(x, 0, 66, W, 2, "#b3a37e");
    F(x, 66, 0, 34, 60, "#d9cdae"); F(x, 66, 0, 2, 60, "#b3a37e"); F(x, 98, 0, 2, 60, "#b3a37e"); for (let k = 4; k < 58; k += 10) { F(x, 68, k, 30, 1, "#c4b691"); }   // bridge
    for (const k of [10, 34]) { F(x, 62, k, 4, 6, "#8a7a5a"); F(x, 100, k, 4, 6, "#8a7a5a"); }
    const gravel = (a, b, w, h) => { F(x, a - 2, b - 2, w + 4, h + 4, "#4e9a47"); for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) { x.fillStyle = r() < .2 ? "#d4c398" : "#e4d5ae"; x.fillRect(a + i, b + j, 2, 2); } };
    gravel(134, 68, 22, H - 68); gravel(0, 252, W, 18); gravel(40, 130, 54, 54);
    x.fillStyle = "#4fa6e6"; x.beginPath(); x.arc(67, 157, 15, 0, 7); x.fill(); x.fillStyle = "#d9cdae"; x.beginPath(); x.arc(67, 157, 15, 0, 7); x.lineWidth = 3; x.strokeStyle = "#cbbd96"; x.stroke(); F(x, 65, 149, 4, 10, "#f0ead8");
    for (let k = 0; k < 40; k++) { const a = Math.floor(r() * W / 2) * 2, b = 80 + Math.floor(r() * (H - 90) / 2) * 2; F(x, a, b, 2, 2, ["#ff7fa8", "#ffffff", "#ffe066", "#e64a5a"][k % 4]); }
    for (const [tx, ty] of [[1, 3], [3, 3], [1, 5], [3, 7], [1, 9], [5, 3], [5, 5], [6, 9], [3, 10]]) trees.push([tx, ty, "plane", r()]);
    for (const ly of [96, 150, 214, 300, 350]) { props.push({ k: "plamp", x: 128, y: ly }); lamps.push([128, ly - 20]); }
    props.push({ k: "eiffel", x: 266, y: 244 }, { k: "cafe", x: 36, y: 304 }, { k: "cafe", x: 84, y: 330 }, { k: "haussmann", x: 210, y: 384 }, { k: "haussmann", x: 286, y: 384 }, { k: "bench", x: 186, y: 250 });
    lamps.push([266, 120]);
  } else if (th === "beach") {
    groundNoise(x, r, W, H, ["#e9d197", "#efd9a2", "#f3e0ad", "#f6e7bb"]);
    for (let j = 0; j < 70; j += 2) for (let i = 0; i < W; i += 2) { const d = j / 70; x.fillStyle = d < .35 ? "#2a7fcf" : d < .7 ? "#3a98dc" : "#5cc0ec"; if (r() < .03) x.fillStyle = "#8fd6f6"; x.fillRect(i, j, 2, 2); }
    for (let i = 0; i < W; i += 2) { const y = 68 + Math.round(Math.sin(i / 14) * 3); F(x, i, y, 2, 6, "#d6bc83"); }
    for (let j = 226; j < H; j += 6) { F(x, 136, j, 18, 5, "#b98a52"); F(x, 136, j + 5, 18, 1, "#8a6236"); }                                          // boardwalk
    for (let k = 0; k < 30; k++) { const a = Math.floor(r() * W / 2) * 2, b = 90 + Math.floor(r() * (H - 100) / 2) * 2; if (k % 5 === 0) { F(x, a, b, 4, 2, "#ff8a6b"); F(x, a + 1, b - 1, 2, 4, "#ff8a6b"); } else F(x, a, b, 2, 2, ["#fff6e8", "#f2c9b0", "#e8b98a"][k % 3]); }
    for (let k = 0; k < 14; k++) { const a = Math.floor(r() * W), b = H - 40 + Math.floor(r() * 36); F(x, a, b, 2, 6, "#8cb85a"); F(x, a + 2, b + 2, 2, 4, "#6f9e44"); }
    const bad = [[0, 0, W, 96]];
    for (let k = 0; k < 9; k++) { const tx = Math.floor(r() * cols), ty = Math.floor(r() * rows); if (tileFree(tx, ty, bad) && !(tx === 4 && ty === 6)) trees.push([tx, ty, "palm", r()]); }
    props.push({ k: "lighthouse", x: 292, y: 150 }, { k: "umbrella", x: 60, y: 150, col: "#e63946" }, { k: "umbrella", x: 214, y: 200, col: "#4d8dff" }, { k: "umbrella", x: 96, y: 330, col: "#f5a623" }, { k: "castle", x: 250, y: 330 });
    lamps.push([292, 92]);
  } else if (th === "snow") {
    groundNoise(x, r, W, H, ["#dde8f2", "#e6eef6", "#eef4fa", "#f6f9fd"]);
    for (let j = 0; j < 100; j += 2) for (let i = 0; i < 124; i += 2) {
      if (inPond(i + 1, j + 1)) { const d = ((i + 1 - POND.x) / POND.rx) ** 2 + ((j + 1 - POND.y) / POND.ry) ** 2; x.fillStyle = d > .7 ? "#d4ecf8" : d > .3 ? "#c2e2f4" : "#b0d8ef"; x.fillRect(i, j, 2, 2); }
      else if (inPond(i + 1, j + 1, 1.14)) { x.fillStyle = "#c9d7e4"; x.fillRect(i, j, 2, 2); } }
    for (const [a, b, l] of [[30, 20, 14], [56, 36, 18], [70, 18, 10]]) for (let k = 0; k < l; k += 2) F(x, a + k, b + ((k / 2) % 3 === 0 ? 2 : 0), 2, 1, "#8fbedc");
    for (let j = 226; j < H; j += 2) { const px = 140 + Math.round(Math.sin(j / 30) * 6); F(x, px, j, 14, 2, "#d3dde8"); if (j % 12 === 0) F(x, px + 3 + (j % 24 ? 0 : 5), j, 2, 2, "#b8c6d6"); }
    const bad = [[0, 0, 120, 92]];
    for (let k = 0; k < 15; k++) { const tx = Math.floor(r() * cols), ty = Math.floor(r() * rows); if (tileFree(tx, ty, bad) && !(tx === 4 && ty === 6)) trees.push([tx, ty, "snowpine", r()]); }
    props.push({ k: "cabin", x: 280, y: 150 }, { k: "snowman", x: 180, y: 140 }, { k: "snowman", x: 60, y: 300 });
    lamps.push([270, 136], [290, 136]);
  }
  return { c, trees, props, lamps, theme: th };
}
function drawTheme(c, t, tx, ty, kind, v, now) {  // trees for the new themes
  const ox = tx * TS, oy = ty * TS, sw = Math.round(Math.sin(now * 1.1 + tx * 3 + ty) * .7);
  c.fillStyle = "rgba(0,0,0,.2)"; c.beginPath(); c.ellipse(ox + 17, oy + 29, 10, 3.2, 0, 0, 7); c.fill();
  if (kind === "street") { F(c, ox + 10, oy + 26, 14, 4, "#8d939c"); R(c, ox, oy, 7, 9, 2, 5, "#7a5230"); R(c, ox + sw, oy, 4, 3, 8, 7, "#3f9a45"); R(c, ox + sw, oy, 5, 2, 6, 1, "#56b85a"); R(c, ox + sw, oy, 5, 4, 3, 2, "#6fcf6a"); R(c, ox + sw, oy, 4, 9, 8, 1, "#2f7d3a"); return; }
  if (kind === "plane") { R(c, ox, oy, 7, 9, 2, 6, "#8a6a48"); R(c, ox, oy, 8, 9, 1, 6, "#6e5236"); R(c, ox + sw, oy, 3, 2, 10, 8, "#5aa84e"); R(c, ox + sw, oy, 4, 1, 8, 1, "#6fbf5c"); R(c, ox + sw, oy, 4, 3, 4, 2, "#86d16f"); R(c, ox + sw, oy, 3, 9, 10, 1, "#3f8a3c"); return; }
  if (kind === "palm") { for (let k = 0; k < 6; k++) R(c, ox, oy, 7 + Math.round(k / 3) + (k > 3 ? 1 : 0), 14 - k * 2, 2, 2, k % 2 ? "#a0703a" : "#8a5e2e");
    const tx0 = ox + 18 + sw, ty0 = oy + 3; for (const [dx, dy] of [[-10, 3], [-6, -2], [0, -4], [6, -2], [10, 3]]) { c.fillStyle = "#3fae4a"; for (let k = 0; k < 5; k++) c.fillRect(Math.round(tx0 + dx * k / 4), Math.round(ty0 + dy * k / 4 + (k * k) / 3), 3, 2); }
    F(c, tx0 - 2, ty0, 4, 4, "#6b4a2a"); return; }
  if (kind === "snowpine") { R(c, ox, oy, 7, 12, 2, 3, "#6b4a2a"); for (let i = 0; i < 5; i++) { R(c, ox + (i < 2 ? sw : 0), oy, 6 - i, 2 + i * 2, 4 + 2 * i, 2, i % 2 ? "#2a6e4a" : "#33855a"); R(c, ox + (i < 2 ? sw : 0), oy, 6 - i, 2 + i * 2, 4 + 2 * i, 1, "#f4f8fc"); } R(c, ox + sw, oy, 7, 1, 2, 1, "#ffffff"); }
}
function drawProp(c, p, now, night) {
  const x = Math.round(p.x), y = Math.round(p.y);
  switch (p.k) {
    case "lamp": F(c, x - 1, y - 18, 2, 18, "#4a4f5a"); F(c, x - 3, y - 21, 6, 4, night ? "#ffe9a0" : "#d9dde4"); F(c, x - 4, y - 22, 8, 1, "#3a3f48"); F(c, x - 2, y, 4, 1, "#3a3f48"); break;
    case "plamp": F(c, x - 1, y - 20, 2, 20, "#1f2328"); F(c, x - 3, y - 1, 6, 2, "#1f2328"); F(c, x - 3, y - 27, 6, 7, "#1f2328"); F(c, x - 2, y - 26, 4, 5, night ? "#ffe39a" : "#cfd6dc"); F(c, x - 1, y - 29, 2, 2, "#1f2328"); break;
    case "bench": F(c, x - 8, y - 6, 16, 2, "#8a5a2b"); F(c, x - 8, y - 3, 16, 2, "#a8743c"); F(c, x - 7, y - 1, 2, 2, "#3a3f48"); F(c, x + 5, y - 1, 2, 2, "#3a3f48"); break;
    case "cafe": F(c, x - 1, y - 14, 2, 14, "#e8e8e8"); for (let k = 0; k < 7; k++) F(c, x - 9 + k * 2 + (k > 3 ? 0 : 0), y - 18 + Math.abs(3 - k) * 0, 2, 4, k % 2 ? "#ffffff" : "#d8343f"); F(c, x - 10, y - 15, 20, 1, "#a8222c"); F(c, x - 4, y - 6, 8, 2, "#f2f2f2"); F(c, x - 8, y - 4, 2, 4, "#3a3f48"); F(c, x + 6, y - 4, 2, 4, "#3a3f48"); break;
    case "townhouse": { F(c, x - 16, y - 26, 32, 26, "#efe4d0"); for (let i = 0; i < 6; i++) F(c, x - 18 + i * 2, y - 26 - i * 2, 36 - i * 4, 2, p.col); F(c, x - 3, y - 12, 6, 12, "#6b4a2a"); F(c, x - 12, y - 20, 6, 6, night ? "#ffd66e" : "#9fd0ff"); F(c, x + 6, y - 20, 6, 6, night ? "#ffd66e" : "#9fd0ff"); break; }
    case "haussmann": { F(c, x - 36, y - 46, 72, 46, "#eadfc6"); F(c, x - 38, y - 54, 76, 8, "#6d7f94"); F(c, x - 36, y - 56, 72, 2, "#56677a"); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { F(c, x - 32 + i * 14, y - 42 + j * 13, 7, 9, night && (i + j) % 2 ? "#ffd66e" : "#7f9ab3"); F(c, x - 33 + i * 14, y - 33 + j * 13, 9, 1, "#2a2f36"); } F(c, x - 6, y - 12, 12, 12, "#3b4a5c"); break; }
    case "clocktower": { F(c, x - 12, y - 80, 24, 80, "#b5533c"); for (let j = 0; j < 80; j += 8) F(c, x - 12, y - 80 + j, 24, 1, "#9a4430"); for (let i = 0; i < 7; i++) F(c, x - 14 + i * 2, y - 80 - i * 3, 28 - i * 4, 3, "#5a6470"); F(c, x - 1, y - 104, 2, 4, "#5a6470");
      c.fillStyle = "#f4f0e4"; c.beginPath(); c.arc(x, y - 62, 8, 0, 7); c.fill(); c.strokeStyle = "#3a3f48"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y - 62); c.lineTo(x + Math.cos(now / 3) * 6, y - 62 + Math.sin(now / 3) * 6); c.moveTo(x, y - 62); c.lineTo(x, y - 67); c.stroke();
      F(c, x - 4, y - 14, 8, 14, "#5a3a1c"); break; }
    case "eiffel": {
      const H0 = 160, col = "#7a5c3e", dk = "#5a4430", lt = "#a07c56";
      for (let j = 0; j < H0; j += 2) { const t = j / H0, half = Math.round(2 + 30 * Math.pow(1 - t, 2.2) + (t > .82 ? 0 : 0)); const yy = y - j;
        if (t < .25) { const leg = Math.max(4, Math.round(half * .34)); F(c, x - half, yy, leg, 2, col); F(c, x + half - leg, yy, leg, 2, col); const arch = Math.round((half - leg) * Math.sqrt(Math.max(0, 1 - (j / (H0 * .25)) ** 2))); if (half - leg > arch) { F(c, x - half + leg, yy, half - leg - arch, 2, dk); F(c, x + arch, yy, half - leg - arch, 2, dk); } }
        else { F(c, x - half, yy, half * 2, 2, (j / 2) % 3 ? col : dk); if (half > 3) F(c, x - half, yy, 2, 2, lt); } }
      F(c, x - 22, y - 42, 44, 4, dk); F(c, x - 13, y - 86, 26, 3, dk); F(c, x - 5, y - 128, 10, 3, dk); F(c, x - 1, y - H0 - 8, 2, 10, dk);
      if (night) for (let k = 0; k < 14; k++) { if (Math.sin(now * 9 + k * 3.7) > .6) { const t = k / 14, hh = Math.round(2 + 30 * Math.pow(1 - t, 2.2)); F(c, x - hh + ((k * 7) % (hh * 2 || 1)), y - Math.round(t * H0), 2, 2, "#fff6c4"); } }
      break; }
    case "umbrella": { F(c, x - 1, y - 18, 2, 18, "#e8e8e8"); for (let i = 0; i < 4; i++) for (let k = 0; k < 9; k++) F(c, x - 9 + k * 2, y - 22 + i * 2 - (i === 0 && (k < 2 || k > 6) ? -2 : 0), 2, 2, (k % 2) ? "#ffffff" : p.col); F(c, x - 12, y - 2, 14, 6, p.col === "#e63946" ? "#ffd166" : "#ff8fb1"); break; }
    case "castle": { F(c, x - 12, y - 10, 24, 10, "#e0c27e"); F(c, x - 8, y - 18, 16, 8, "#d6b56e"); for (const dx of [-12, -4, 4]) F(c, x + dx, y - 13, 4, 3, "#e0c27e"); F(c, x - 1, y - 24, 2, 6, "#8a6236"); F(c, x + 1, y - 24, 5, 3, "#e63946"); F(c, x - 2, y - 6, 4, 6, "#a8884a"); break; }
    case "lighthouse": { for (let j = 0; j < 56; j += 2) { const w = 8 + Math.round(j / 9); F(c, x - w / 2, y - j - 2, w, 2, Math.floor(j / 8) % 2 ? "#ffffff" : "#e63946"); } F(c, x - 6, y - 66, 12, 8, "#3a3f48"); F(c, x - 4, y - 64, 8, 5, night ? "#fff2a8" : "#bfe7ff"); F(c, x - 7, y - 70, 14, 4, "#e63946"); F(c, x - 1, y - 73, 2, 3, "#3a3f48");
      if (night) { c.fillStyle = "rgba(255,242,168,.22)"; c.beginPath(); const a = now * 1.2; c.moveTo(x, y - 62); c.lineTo(x + Math.cos(a) * 160, y - 62 + Math.sin(a) * 30 - 12); c.lineTo(x + Math.cos(a) * 160, y - 62 + Math.sin(a) * 30 + 12); c.fill(); } break; }
    case "snowman": { c.fillStyle = "#ffffff"; c.beginPath(); c.arc(x, y - 7, 7, 0, 7); c.arc(x, y - 18, 5, 0, 7); c.fill(); c.strokeStyle = "#b8c6d6"; c.lineWidth = 1; c.beginPath(); c.arc(x, y - 7, 7, 0, 7); c.stroke();
      F(c, x - 2, y - 20, 1, 1, "#222"); F(c, x + 1, y - 20, 1, 1, "#222"); F(c, x, y - 18, 3, 1, "#f5862a"); F(c, x - 4, y - 25, 8, 2, "#222"); F(c, x - 3, y - 29, 6, 4, "#222"); F(c, x - 5, y - 14, 10, 2, "#e63946"); F(c, x - 12, y - 12, 6, 1, "#6b4a2a"); F(c, x + 6, y - 12, 6, 1, "#6b4a2a"); break; }
    case "cabin": { F(c, x - 22, y - 26, 44, 26, "#8a5a2b"); for (let j = 0; j < 26; j += 4) F(c, x - 22, y - 26 + j, 44, 1, "#6e4524"); for (let i = 0; i < 8; i++) F(c, x - 26 + i * 3, y - 28 - i * 3, 52 - i * 6, 3, i < 2 ? "#ffffff" : "#e9f1f8");
      F(c, x + 10, y - 46, 6, 12, "#7d848c"); F(c, x - 4, y - 14, 8, 14, "#4a2f17"); F(c, x - 16, y - 20, 7, 7, night ? "#ffd66e" : "#bfe7ff"); F(c, x + 9, y - 20, 7, 7, night ? "#ffd66e" : "#bfe7ff");
      for (let k = 0; k < 4; k++) { const t = (now * .4 + k / 4) % 1; c.fillStyle = `rgba(230,235,245,${.7 * (1 - t)})`; c.beginPath(); c.arc(x + 13 + Math.sin(t * 6 + k) * 3, y - 50 - t * 30, 2 + t * 4, 0, 7); c.fill(); } break; }
  }
}
function themeWater(c, th, now) {
  if (th === "paris") for (let k = 0; k < 9; k++) { const a = Math.sin(now * 1.4 + k * 1.7); if (a < .3) continue; c.fillStyle = `rgba(255,255,255,${(a - .3) * .6})`; c.fillRect(((k * 41 + now * 9) % 340) - 10, 8 + (k * 13) % 44, 8, 2); }
  else if (th === "beach") { for (let i = 0; i < cv.width; i += 2) { const yy = 66 + Math.round(Math.sin(i / 14 + now * 1.3) * 3); c.fillStyle = "rgba(255,255,255,.85)"; c.fillRect(i, yy, 2, 2); c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(i, yy + 2, 2, 2); }
    for (let k = 0; k < 7; k++) { const a = Math.sin(now * 1.6 + k * 2.1); if (a > .4) { c.fillStyle = `rgba(255,255,255,${a - .4})`; c.fillRect((k * 53 + now * 6) % cv.width, 10 + (k * 17) % 46, 6, 2); } } }
  else if (th === "town") for (let k = 0; k < 6; k++) { const t = (now * .9 + k / 6) % 1; c.fillStyle = `rgba(220,240,255,${.9 * (1 - t)})`; c.fillRect(52 + Math.cos(k * 1.05) * t * 14, 28 + t * t * 12 - Math.sin(t * Math.PI) * 6, 2, 2); }
  else if (th === "snow") for (let k = 0; k < 4; k++) { const a = Math.sin(now * 1.2 + k * 2.3); if (a > .5) { c.fillStyle = `rgba(255,255,255,${(a - .5) * 1.6})`; c.fillRect(20 + k * 22, 18 + (k * 11) % 26, 2, 2); c.fillRect(19 + k * 22, 19 + (k * 11) % 26, 4, 0.5); } }
  else for (let k = 0; k < 7; k++) { const a = Math.sin(now * 1.6 + k * 1.9); if (a < .2) continue; c.fillStyle = `rgba(255,255,255,${(a - .2) * .7})`;
    c.fillRect(Math.round((POND.x + Math.cos(k * 2.3 + now * .15) * POND.rx * .62) / 2) * 2, Math.round((POND.y + Math.sin(k * 1.7 + now * .11) * POND.ry * .6) / 2) * 2, 6, 2); }
}
function snowfall(c, now) { for (let k = 0; k < 46; k++) { const sx = (k * 73.3 + Math.sin(now * .7 + k) * 10) % cv.width, sy = (k * 41.7 + now * (14 + k % 5 * 3)) % cv.height; c.fillStyle = "rgba(255,255,255,.9)"; c.fillRect(Math.round(sx), Math.round(sy), k % 3 ? 1 : 2, k % 3 ? 1 : 2); } }

/* ---- map picker */
function mapPreview(th, w = 132) {
  const t = makeTerrain(S.user.id, S.village.cols, S.village.rows, th), c = document.createElement("canvas"); c.width = t.c.width; c.height = t.c.height; const x = c.getContext("2d");
  x.drawImage(t.c, 0, 0); const items = [];
  t.trees.forEach(([tx, ty, k, v]) => items.push({ y: ty * TS + 22, f: () => th === "forest" ? drawTree(x, tx, ty, k, v, 0) : drawTheme(x, t, tx, ty, k, v, 0) }));
  t.props.forEach(p => items.push({ y: p.y, f: () => drawProp(x, p, 0, false) }));
  S.village.buildings.forEach(b => items.push({ y: b.y * TS + 28, f: () => drawBuilding(x, b.kind, b.x * TS, b.y * TS) }));
  items.sort((a, b) => a.y - b.y).forEach(i => i.f());
  c.style.width = w + "px"; c.style.imageRendering = "pixelated"; return c;
}
function mapPicker() {
  const cur = mapTheme();
  modal(`<div class="ob"><div class="eyebrow" style="text-align:center">YOUR VILLAGE</div><h2 style="text-align:center">Pick a map</h2><p class="sub2">Your animals and buildings come with you. Friends' pets visit you here.</p>
    <div class="maps">${Object.entries(MAPS).map(([k, m]) => `<button data-m="${k}" class="${k === cur ? "on" : ""}"><span class="mp" data-m="${k}"></span><b>${m.name}</b><small>${m.desc}</small></button>`).join("")}</div>
    <button class="btn" id="mx">Close</button></div>`);
  $$(".maps .mp").forEach(s => s.replaceWith(mapPreview(s.dataset.m)));
  $$(".maps button").forEach(b => b.onclick = async () => { if (b.dataset.m === cur) return closeModal(); try { quietState = true; setState(await api("/pet", { map: b.dataset.m })); quietState = false; terrainFor = 0; closeModal(); SFX.reveal("rare"); toast("Welcome to your " + MAPS[b.dataset.m].name + " village!"); } catch (e) { quietState = false; toast(e.message); } });
  $("#mx").onclick = closeModal;
}

/* ---- progress bars on the Today card */
function progressHTML() {
  const act = S.habits.filter(h => !h.paused), due = act.filter(h => h.due_today), dd = due.filter(h => h.done_today).length;
  const wg = act.reduce((a, h) => a + h.days_week, 0), wd = act.reduce((a, h) => a + Math.min(h.week_done, h.days_week), 0);
  const tp = due.length ? Math.round(dd / due.length * 100) : 100, wp = wg ? Math.round(wd / wg * 100) : 0;
  return `<div class="pgs"><div class="pg"><span>Today</span><div class="prog${tp >= 100 ? " full" : ""}"><i style="width:${tp}%"></i></div><b>${dd}/${due.length}</b></div>
    ${tab === "village" ? "" : `<div class="pg"><span>This week</span><div class="prog wkb${wp >= 100 ? " full" : ""}"><i style="width:${wp}%"></i></div><b>${wd}/${wg}</b></div>`}
    <div class="pg eggrow"><span>Egg</span><div class="stripes3 mini">${[0, 1, 2].map(i => `<i class="${i < (S.user.eggs_ready ? 3 : S.user.stripes) ? "on" : ""}" style="--c:${STRIPE_COL[i]}"></i>`).join("")}</div><b>${S.user.eggs_ready ? "ready!" : S.user.stripes + "/3"}</b></div></div>
    ${S.user.golden_this_week ? `<p class="gnote">&#11088; Weekly goal hit: +20 tokens earned</p>` : ""}`;
}

/* ================================================================ HABITat: faces, striped egg, bushes, rewards, shop, iso farm, tutorial */
const tint = (h, mode) => { if (!mode || mode === "healthy" || !h || h[0] !== "#") return h; const n = parseInt(h.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255;
  if (mode === "wilted") { r = r * .55 + 140 * .45; g = g * .55 + 110 * .45; b = b * .55 + 50 * .45; } else { const y = (r * .3 + g * .59 + b * .11) * .75; r = y + 18; g = y + 12; b = y + 6; }
  return "#" + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join(""); };

/* ---- profile faces: close-up dogs and cats */
const FACES = { dog1: "Golden pup", dog2: "Spotty", dog3: "Husky", cat1: "Ginger cat", cat2: "Midnight", cat3: "Siamese" };
const FACE_BG = { dog1: "#f6d58a", dog2: "#bfe3f5", dog3: "#c9d7e8", cat1: "#ffd2b3", cat2: "#d9c8ff", cat3: "#f3e6cf" };
const FACE_CACHE = {};
function paintFace(kind) {
  const G = Array.from({ length: 16 }, () => Array(16).fill(null)), put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < 16 && y >= 0 && y < 16 && c) G[y][x] = c; };
  const ell = (cx, cy, rx, ry, c) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1) put(x, y, c); };
  const tri = (a, b, d, c) => { const s = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const p = [x + .5, y + .5], d1 = s(p, a, b), d2 = s(p, b, d), d3 = s(p, d, a); if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) put(x, y, c); } };
  const P = { dog1: { f: "#e2a65a", e: "#b8783a", m: "#f7e3c2" }, dog2: { f: "#f6f4ee", e: "#2a2a30", m: "#ffffff" }, dog3: { f: "#7e8796", e: "#5d6573", m: "#f4f6f8" },
              cat1: { f: "#f0954a", e: "#f0954a", m: "#fff4e4" }, cat2: { f: "#2c2a36", e: "#2c2a36", m: "#3a3846" }, cat3: { f: "#f1e3cb", e: "#5a4030", m: "#5a4030" } }[kind] || { f: "#e2a65a", e: "#b8783a", m: "#f7e3c2" };
  const cat = kind.startsWith("cat"), pointy = cat || kind === "dog3";
  if (pointy) { tri([1.5, 0], [1.5, 7], [7, 4], P.e); tri([14.5, 0], [14.5, 7], [9, 4], P.e); tri([2.5, 2], [2.5, 6], [5.5, 4.5], cat ? "#ff9db6" : "#c4cad6"); tri([13.5, 2], [13.5, 6], [10.5, 4.5], cat ? "#ff9db6" : "#c4cad6"); }
  ell(8, 9, 6.6, 6, P.f);
  if (!pointy) { ell(2.4, 9, 2.2, 4.2, P.e); ell(13.6, 9, 2.2, 4.2, P.e); }
  if (kind === "dog2") for (const [a, b] of [[10, 5], [11, 6], [4, 12], [12, 11]]) put(a, b, "#2a2a30");
  if (kind === "dog3") { ell(8, 11, 4.6, 3.4, P.m); put(5, 6, P.m); put(10, 6, P.m); }
  if (kind === "cat1") for (const a of [6, 8, 10]) { put(a, 4, "#c96a2a"); put(a, 5, "#c96a2a"); }
  ell(8, 11.6, 3.3, 2.4, P.m);
  const eye = kind === "cat1" ? "#5fbf4a" : kind === "cat2" ? "#ffd24a" : kind === "cat3" ? "#4d8dff" : null;
  for (const ex of [5, 10]) { if (eye) { put(ex, 8, eye); put(ex + 1, 8, eye); put(ex, 9, eye); put(ex + 1, 9, "#15121c"); } else { put(ex, 8, "#15121c"); put(ex + 1, 8, "#15121c"); put(ex, 9, "#15121c"); put(ex + 1, 9, "#15121c"); } put(ex, 8, "#ffffff"); }
  put(7, 10, cat ? "#ff8fab" : "#15121c"); put(8, 10, cat ? "#ff8fab" : "#15121c");
  if (!cat) { put(7, 12, "#ff6f8a"); put(8, 12, "#ff6f8a"); put(7, 13, "#ff6f8a"); put(8, 13, "#ff6f8a"); } else { put(6, 12, "#15121c"); put(9, 12, "#15121c"); put(7, 11, "#15121c"); put(8, 11, "#15121c"); }
  put(3, 11, "#ff9db6"); put(12, 11, "#ff9db6");
  const out = G.map(r => r.slice());
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (!G[y][x] && ((G[y - 1] || [])[x] || (G[y + 1] || [])[x] || G[y][x - 1] || G[y][x + 1])) out[y][x] = "#2a1f24";
  return out;
}
function faceCanvas2(kind = "dog1", size = 40, ring = null) {
  const c = document.createElement("canvas"); c.width = c.height = 20; c.className = "face2"; c.style.width = c.style.height = size + "px"; c.style.imageRendering = "pixelated";
  const x = c.getContext("2d"); x.fillStyle = FACE_BG[kind] || "#f6d58a"; x.beginPath(); x.arc(10, 10, 10, 0, 7); x.fill();
  const key = kind; const g = FACE_CACHE[key] || (FACE_CACHE[key] = paintFace(kind));
  for (let y = 0; y < 16; y++) for (let i = 0; i < 16; i++) if (g[y][i]) { x.fillStyle = g[y][i]; x.fillRect(i + 2, y + 3, 1, 1); }
  if (ring) { c.style.boxShadow = `0 0 0 3px ${ring}`; } return c;
}

/* ---- the striped egg: a shadow that gains a colourful stripe for each habit you finish */
const STRIPE_COL = ["#9cbf86", "#d9b86a", "#d79aa6"];
function drawStripeEgg(x, n, total = 3) {
  x.clearRect(0, 0, 18, 22);
  for (let y = 0; y < 22; y++) { const ow = Math.max(EGG_W(y), EGG_W(y - 1), EGG_W(y + 1)); if (ow) { x.fillStyle = "#1c1612"; x.fillRect(9 - ow - 1, y, 2 * ow + 2, 1); } }
  for (let y = 0; y < 22; y++) { const w = EGG_W(y); if (!w) continue; const band = y >= 15 ? 0 : y >= 9 ? 1 : 2, on = band < n;
    x.fillStyle = on ? STRIPE_COL[band] : "#4a4f45"; x.fillRect(9 - w, y, 2 * w, 1);
    if (on && w > 2) { x.fillStyle = "rgba(0,0,0,.14)"; x.fillRect(9 + w - 2, y, 2, 1); } if (!on && w > 2) { x.fillStyle = "#3e433a"; x.fillRect(9 + w - 2, y, 2, 1); } }
  for (const [a, b, band] of [[6, 17, 0], [11, 18, 0], [5, 11, 1], [11, 12, 1], [7, 5, 2], [10, 3, 2]]) if (band < n) { x.fillStyle = "#ffffff"; x.globalAlpha = .55; x.fillRect(a, b, 2, 1); x.globalAlpha = 1; }
  x.fillStyle = "#1c1612"; x.fillRect(9 - EGG_W(15), 15, 2 * EGG_W(15), 1); x.fillRect(9 - EGG_W(9), 9, 2 * EGG_W(9), 1);
  if (n >= total) { x.fillStyle = "#fff6c4"; x.fillRect(2, 2, 1, 1); x.fillRect(15, 6, 1, 1); x.fillRect(16, 14, 1, 1); }
  x.fillStyle = "rgba(255,255,255,.6)"; x.fillRect(6, 4, 1, 2);
}
function stripeEggCanvas(n, size = 60) { const c = document.createElement("canvas"); c.width = 18; c.height = 22; c.style.width = size + "px"; c.style.imageRendering = "pixelated"; drawStripeEgg(c.getContext("2d"), n); return c; }
const TIER_EGG = { common: 5, rare: 6, epic: 7, legendary: 8 };

/* ---- after a habit: tokens (double or nothing), a stripe, maybe an egg in the bushes */
let firstGamble = true; try { firstGamble = !localStorage.getItem("habitat_gambled"); } catch (e) {}
function farmReward(r, opts = {}) {
  const f = r.farm || {}, u = r.state.user;
  if (opts.late || !f.checkin_id) return stripeStep(r, { tokens: f.tokens || 0, label: "Logged for yesterday" });
  claimModal(f.checkin_id, f.reward, res => stripeStep(Object.assign({}, r, { state: res.state }), { claim: res }));
}
function claimModal(cid, reward, done) {
  const scare = S.farm && S.farm.counts && S.farm.counts.scarecrow;
  modal(`<div class="ob claim" style="text-align:center"><div class="eyebrow">HABIT DONE</div><h2>+${reward} tokens</h2><div class="coinbig"><span class="cb"><i>&#9733;</i></span></div>
    <p class="sub2">Keep them, or go <b>double or nothing</b>: a coin flip for <b>${reward * 2}</b> or <b>0</b>.${scare ? " Your scarecrow gives 5 back if you lose (once a day)." : ""}</p>
    ${firstGamble ? `<p class="muted" style="margin:0">Tokens buy plants for your farm. They never affect your eggs: only finishing habits hatches animals.</p>` : ""}
    <div class="row"><button class="btn amber" id="ck">Keep ${reward}</button><button class="btn primary" id="cg">Double or nothing</button></div></div>`);
  const go = async gamble => {
    $("#ck").disabled = $("#cg").disabled = true;
    try { const res = await api("/tokens/claim", { checkin_id: cid, gamble }); quietState = true; setState(res.state); quietState = false; try { localStorage.setItem("habitat_gambled", "1"); } catch (e) {} firstGamble = false;
      if (!gamble) { SFX.purr(); return done(res); }
      $(".coinbig").classList.add("flip"); SFX.tap(); setTimeout(() => { $(".coinbig").classList.remove("flip");
        $(".claim h2").innerHTML = res.won ? `You won ${res.amount}!` : `Oh no, 0 this time`; if (res.won) { confetti(40); SFX.reveal("rare"); } else SFX.nope();
        $(".claim .sub2").innerHTML = res.won ? "Lucky flip! Double tokens are in your pocket." : res.refund ? `Your scarecrow saved you <b>${res.refund}</b> tokens.` : "That's the risk. Your habit still counts and your egg still got its stripe.";
        $(".claim .row").outerHTML = `<button class="btn primary" id="cn">Continue</button>`; $("#cn").onclick = () => done(res); }, 1100);
    } catch (e) { quietState = false; toast(e.message); closeModal(); }
  };
  $("#ck").onclick = () => go(false); $("#cg").onclick = () => go(true);
}
function stripeStep(r, o = {}) {
  const f = r.farm || {}, u = r.state.user, n = f.stripes || 0, ready = f.egg_ready, bonus = f.bonus || [];
  modal(`<div class="ob stripe" style="text-align:center"><div class="eyebrow">${f.welcome_back ? "WELCOME BACK" : o.label ? o.label.toUpperCase() : "YOUR EGG"}</div>
    <h2>${ready ? "Your egg is ready!" : n === 1 ? "First stripe!" : "Stripe " + n + " of 3"}</h2><div class="segg"></div>
    <div class="stripes3">${[0, 1, 2].map(i => `<i class="${i < n ? "on" : ""}" style="--c:${STRIPE_COL[i]}"></i>`).join("")}</div>
    <p class="sub2">${ready ? "Three habits done. An egg is hiding in the bushes: go pick one!" : `${3 - n} more habit${3 - n === 1 ? "" : "s"} and your egg is ready to hatch.`}</p>
    ${f.welcome_back ? `<p class="wb">&#127793; ${esc(u.pet_name || "Your pet")} is so happy you're back, and your crops are alive again.</p>` : ""}
    ${o.tokens ? `<p class="muted" style="margin:0"><b>+${o.tokens} tokens</b></p>` : ""}${bonus.map(b => `<p class="bonusl">+${b.tokens} tokens: ${esc(b.why)}</p>`).join("")}
    <p class="muted" style="margin:0">You have <b>${Math.floor(u.tokens)}</b> tokens</p>
    ${ready ? `<button class="btn amber big" id="sb">Find your egg in the bushes</button>` : `<button class="btn primary" id="sd">Done</button>`}</div>`);
  const holder = $(".segg"), c = stripeEggCanvas(Math.max(0, n - 1), 120); holder.appendChild(c);
  setTimeout(() => { drawStripeEgg(c.getContext("2d"), n); holder.classList.add("pop"); SFX.crack(1); buzz(25); if (ready) confetti(30); }, 450);
  if (bonus.length) setTimeout(() => confetti(24), 700);
  if ($("#sb")) $("#sb").onclick = bushPick; if ($("#sd")) $("#sd").onclick = () => { closeModal(); if (tab !== "habits") go("village"); };
}
function bushCanvas(seed, size = 92) {
  const c = document.createElement("canvas"); c.width = 24; c.height = 20; c.style.width = size + "px"; c.style.imageRendering = "pixelated"; const x = c.getContext("2d"), r = rng(seed * 31 + 7);
  const blobs = [[12, 12, 10, 7.5], [6, 13, 6, 5], [18, 13, 6, 5], [12, 8, 7, 5.5]];
  const inB = (px, py) => blobs.some(([a, b, rx, ry]) => ((px + .5 - a) / rx) ** 2 + ((py + .5 - b) / ry) ** 2 <= 1);
  for (let y = 0; y < 20; y++) for (let i = 0; i < 24; i++) if (inB(i, y)) { x.fillStyle = y > 15 ? "#2f7d3a" : (r() < .18 ? "#56b85a" : y < 8 ? "#4cae50" : "#3f9a45"); x.fillRect(i, y, 1, 1); }
    else if (inB(i, y - 1) || inB(i, y + 1) || inB(i - 1, y) || inB(i + 1, y)) { x.fillStyle = "#1c3a20"; x.fillRect(i, y, 1, 1); }
  for (let k = 0; k < 4; k++) { x.fillStyle = ["#ff6f8a", "#ffe066", "#ffffff", "#b69cff"][k]; x.fillRect(4 + Math.floor(r() * 16), 5 + Math.floor(r() * 9), 1, 1); }
  return c;
}
async function bushPick() {
  let pickedOnce = false; try { pickedOnce = !!localStorage.getItem("habitat_bush"); } catch (e) {}
  modal(`<div class="ob bushes" style="text-align:center"><div class="eyebrow">EGG HUNT</div><h2>Pick a bush</h2>
    <p class="sub2">Each bush hides an egg: Common, Rare, Epic or Legendary. You only get one, so trust your gut!</p>
    <div class="bushrow">${[0, 1, 2, 3, 4].map(i => `<button data-i="${i}" style="--d:${i * .17}s"></button>`).join("")}</div><p class="muted" id="bmsg">${pickedOnce ? "" : "Tip: after you pick, you'll see what the other bushes were hiding."}</p></div>`);
  $$(".bushrow button").forEach(b => { b.appendChild(bushCanvas(+b.dataset.i + Date.now() % 97)); b.onclick = async () => {
    $$(".bushrow button").forEach(x => x.disabled = true); b.classList.add("picked"); SFX.tap(); buzz(30);
    try { const res = await api("/bush/pick", { i: +b.dataset.i }); try { localStorage.setItem("habitat_bush", "1"); } catch (e) {}
      setTimeout(() => {
        $$(".bushrow button").forEach(x => { const i = +x.dataset.i, t = res.bushes[i], eg = eggCanvas(TIER_EGG[t], 0, i === res.picked ? 58 : 34); x.innerHTML = ""; x.appendChild(eg); x.insertAdjacentHTML("beforeend", `<small style="color:${RCOL[t]}">${RNAME[t]}</small>`); if (i !== res.picked) x.classList.add("other"); });
        $(".bushes h2").innerHTML = `You found a <span style="color:${RCOL[res.tier]}">${RNAME[res.tier]}</span> egg!`; $("#bmsg").textContent = "The other bushes were hiding these.";
        $(".bushes").insertAdjacentHTML("beforeend", `<button class="btn amber big" id="bh">Hatch it</button>`); $("#bh").onclick = () => hatchFound(res); SFX.reveal(res.tier);
      }, 600);
    } catch (e) { toast(e.message); closeModal(); }
  }; });
}
function hatchFound(res, opts = {}) {
  const sp = res.sp, tier = res.tier, info = res.hatch || {}, st = res.state; let taps = 0;
  modal(`<div class="hatch" style="text-align:center"><div class="eyebrow">${opts.first ? "YOUR FIRST EGG" : "HATCH TIME"}</div><h2 id="hh">${opts.first ? "Tap to hatch your first egg!" : "Tap the egg 3 times"}</h2>
    <div class="hstage"><div class="rays" style="--rc:${RCOL[tier]}55"></div><div id="hegg" class="shake"></div></div><p class="muted" id="hhint">${opts.first ? "Tap it 3 times" : ""}</p><div id="hout"></div></div>`);
  $("#modal").classList.add("solid"); const holder = $("#hegg"), ei = opts.first ? S.user.egg : TIER_EGG[tier]; holder.appendChild(eggCanvas(ei, 0, 120));
  holder.onclick = () => { if (taps >= 3) return; taps++; SFX.crack(taps); drawEgg(holder.firstChild.getContext("2d"), ei, taps); holder.classList.remove("hit"); void holder.offsetWidth; holder.classList.add("hit"); $("#hhint").textContent = taps < 3 ? (3 - taps) + " more!" : ""; if (taps === 3) setTimeout(reveal, 280); };
  function reveal() {
    const shiny = info.became_shiny || (st.village.shiny || []).includes(sp);
    holder.onclick = null; holder.classList.remove("shake", "hit"); holder.innerHTML = ""; holder.appendChild(spriteCanvas(sp, 150, false, { shiny })); holder.classList.add("pop");
    $(".hstage").classList.add("on", tier); SFX.reveal(info.became_shiny ? "legendary" : tier); confetti(tier === "common" ? 26 : 50); $("#mcard .eyebrow").hidden = true;
    $("#hh").innerHTML = `<span class="rar" style="color:${RCOL[tier]}">${RNAME[tier]}</span> ${esc(SPNAME[sp])}!${info.became_shiny ? ` <span class="newb shinyb">SHINY!</span>` : info.is_new && !opts.first ? ` <span class="newb">NEW</span>` : ""}`;
    if (opts.first) {
      $("#hout").innerHTML = `<p>Meet your pet! It lives on your farm and gets happy when you show up for your habits, and sad when you don't.</p><input id="pn" maxlength="16" placeholder="Give it a name"><button class="btn amber" id="pnok">That's its name</button>`;
      $("#pn").focus(); $("#pnok").onclick = async () => { const nm = $("#pn").value.trim() || SPNAME[sp]; try { quietState = true; setState(await api("/pet", { name: nm })); quietState = false; } catch (e) { quietState = false; } if (opts.then) opts.then(); };
      return;
    }
    const dupe = !info.is_new ? (info.became_shiny ? `<p class="starline">&#10024; Three ${esc(SPNAME[sp])}s! Yours now shine.</p>` : `<p class="starline">${"&#9733;".repeat(Math.min(3, info.stars || 0))}${"&#9734;".repeat(Math.max(0, 3 - (info.stars || 0)))} ${Math.max(0, 3 - (info.stars || 0))} more to make it shiny</p>`) : "";
    $("#hout").innerHTML = `${dupe}<p class="muted" style="margin:0">Collection: <b>${st.village.seen.length} of ${ALL_ANIMALS}</b> found</p>${st.user.eggs_ready ? `<button class="btn amber" id="more">Another egg is waiting!</button>` : ""}<button class="btn primary" id="mx">Done</button>`;
    if ($("#more")) $("#more").onclick = bushPick; $("#mx").onclick = () => { closeModal(); go("village"); };
  }
}

/* ---- shop */
const PLANT_ART_W = 48;
function plantIcon(kind, size = 64) { const c = document.createElement("canvas"); c.width = c.height = PLANT_ART_W; c.style.width = c.style.height = size + "px"; c.style.imageRendering = "pixelated"; const x = c.getContext("2d");
  x.fillStyle = "#6fbf5a"; x.beginPath(); x.moveTo(24, 30); x.lineTo(44, 40); x.lineTo(24, 48); x.lineTo(4, 40); x.closePath(); x.fill(); drawPlant(x, kind, 24, 42, "healthy", performance.now() / 1000); return c; }
function shopModal() {
  const cat = S.plants_catalog || {}, cnt = (S.farm && S.farm.counts) || {}, tok = S.user.tokens;
  let seen = false; try { seen = !!localStorage.getItem("habitat_shop"); localStorage.setItem("habitat_shop", "1"); } catch (e) {}
  modal(`<div class="ob shop"><div class="eyebrow" style="text-align:center">FARM SHOP</div><h2 style="text-align:center"><i class='gc'></i> ${Math.floor(tok)} tokens</h2>
    ${seen ? "" : `<p class="sub2">Plants help your farm in different ways. Keep them alive by showing up: crops wilt after 2 missed days and die after 3 (they come back when you do).</p>`}
    <div class="shoplist">${Object.entries(cat).map(([k, p]) => { const n = cnt[k] || 0, full = n >= p.max, poor = tok < p.price;
      return `<div class="si${full ? " full" : ""}"><span class="pi" data-k="${k}"></span><div class="sim"><b>${esc(p.name)}</b><small>${esc(p.desc)}</small><em>${n} of ${p.max} placed</em></div>
        <button class="btn ${poor || full ? "" : "amber"} small" data-buy="${k}" ${full ? "disabled" : ""}>${full ? "Max" : "<i class='gc'></i> " + p.price}</button></div>`; }).join("")}</div>
    <button class="btn" id="mx">Close</button></div>`);
  $$(".shop .pi").forEach(s => s.replaceWith(plantIcon(s.dataset.k, 56)));
  $$(".shop [data-buy]").forEach(b => b.onclick = async () => { const k = b.dataset.buy, p = cat[k]; if (S.user.tokens < p.price) return toast(`You need ${Math.ceil(p.price - S.user.tokens)} more tokens. Finish a habit to earn more.`);
    try { quietState = true; setState(await api("/plant/buy", { kind: k })); quietState = false; SFX.reveal("common"); confetti(20); toast(p.name + " planted on your farm!"); shopModal(); } catch (e) { quietState = false; toast(e.message); } });
  $("#mx").onclick = closeModal;
}

/* ---- the isometric farm */
const TW = 40, TH = 20, GRID = 8, OX = 176, OY = 62;
const RESERVED_T = new Set(["0,0", "1,0", "0,1", "1,1", "3,0", "4,0", "3,1", "4,1", "4,2", "4,3", "4,4", "4,5", "4,6", "4,7", "7,0", "0,6"]);
const WATER = new Set(["0,0", "1,0", "0,1", "1,1"]), PATH = new Set(["4,2", "4,3", "4,4", "4,5", "4,6", "4,7"]), HOUSE = new Set(["3,0", "4,0", "3,1", "4,1"]);
const iso = (gx, gy) => [OX + (gx - gy) * TW / 2, OY + (gx + gy) * TH / 2];
let isoBg = null, isoBgFor = "", isoAnimals = [], isoVis = [], visitFarm = null, signs = [];
function diamond(x, cx0, cy0, col) { x.fillStyle = col; x.beginPath(); x.moveTo(cx0, cy0); x.lineTo(cx0 + TW / 2, cy0 + TH / 2); x.lineTo(cx0, cy0 + TH); x.lineTo(cx0 - TW / 2, cy0 + TH / 2); x.closePath(); x.fill(); }
function makeIsoBg(seed) {
  const c = document.createElement("canvas"); c.width = cv.width; c.height = cv.height; const x = c.getContext("2d"), r = rng(seed * 131 + 9);
  const g = x.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, "#1f4a2a"); g.addColorStop(1, "#173b22"); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  for (let k = 0; k < 140; k++) { const px = r() * c.width, py = r() * c.height, rr = 9 + r() * 12; x.fillStyle = ["#24562f", "#2a6236", "#1d4727", "#2f6b3a"][k % 4]; x.beginPath(); x.arc(px, py, rr, 0, 7); x.fill(); x.fillStyle = "rgba(255,255,255,.05)"; x.beginPath(); x.arc(px - rr * .3, py - rr * .3, rr * .45, 0, 7); x.fill(); }
  const [lx, ly] = iso(0, GRID), [rx, ry] = iso(GRID, 0), [bx, by] = iso(GRID, GRID);
  x.fillStyle = "#7a5530"; x.beginPath(); x.moveTo(lx, ly); x.lineTo(bx, by); x.lineTo(bx, by + 12); x.lineTo(lx, ly + 12); x.closePath(); x.fill();
  x.fillStyle = "#5e4024"; x.beginPath(); x.moveTo(bx, by); x.lineTo(rx, ry); x.lineTo(rx, ry + 12); x.lineTo(bx, by + 12); x.closePath(); x.fill();
  for (let k = 0; k < 40; k++) { x.fillStyle = "#4b331c"; const t = r(); x.fillRect(Math.round(lx + (bx - lx) * t), Math.round(ly + (by - ly) * t + 3 + r() * 7), 2, 2); x.fillRect(Math.round(bx + (rx - bx) * r()), Math.round(by + (ry - by) * r() + 3 + r() * 7), 2, 2); }
  for (let gy = 0; gy < GRID; gy++) for (let gx = 0; gx < GRID; gx++) { const [tx, ty] = iso(gx, gy), key = gx + "," + gy;
    const col = WATER.has(key) ? ["#3d8fdb", "#4597e0"][(gx + gy) % 2] : PATH.has(key) ? "#cfa874" : ["#6cbb57", "#67b552", "#73c45f", "#6fbe5a"][Math.floor(r() * 4)];
    diamond(x, tx, ty, col); x.strokeStyle = WATER.has(key) ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.08)"; x.lineWidth = 1; x.beginPath(); x.moveTo(tx, ty); x.lineTo(tx + TW / 2, ty + TH / 2); x.stroke();
    if (!WATER.has(key) && !PATH.has(key)) for (let k = 0; k < 3; k++) { x.fillStyle = r() < .5 ? "#5aa64a" : "#86d070"; x.fillRect(Math.round(tx - 8 + r() * 16), Math.round(ty + 5 + r() * 9), 2, 1); }
    if (PATH.has(key)) for (let k = 0; k < 3; k++) { x.fillStyle = "#b88f5a"; x.fillRect(Math.round(tx - 6 + r() * 12), Math.round(ty + 6 + r() * 8), 2, 2); } }
  for (const [a, b] of [[0, 0], [1, 1]]) { const [tx, ty] = iso(a, b); x.fillStyle = "#3fae4a"; x.fillRect(tx - 4, ty + 8, 7, 4); x.fillStyle = "#ff8fb1"; x.fillRect(tx - 1, ty + 8, 2, 2); }
  return c;
}
function drawHouse(c, night) { const [x0, y0] = iso(4, 1); const x = Math.round(x0), y = Math.round(y0 + TH / 2) + 2;
  F(c, x - 26, y - 30, 30, 30, "#c0392b"); F(c, x + 4, y - 30, 20, 30, "#9b2c22"); for (let i = 0; i < 9; i++) F(c, x - 28 + i * 2, y - 30 - i * 2, 34 - i * 4 < 4 ? 4 : 34 - i * 4, 2, "#6b2b23");
  for (let i = 0; i < 7; i++) F(c, x + 4, y - 31 - i * 2, 22 - i * 3, 2, "#55211b");
  F(c, x - 18, y - 16, 14, 16, "#f4ecd8"); F(c, x - 17, y - 15, 12, 15, "#8a3a2a"); c.strokeStyle = "#f4ecd8"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 17, y - 15); c.lineTo(x - 5, y); c.moveTo(x - 5, y - 15); c.lineTo(x - 17, y); c.stroke();
  F(c, x + 9, y - 22, 8, 7, night ? "#ffd66e" : "#bfe7ff"); F(c, x - 14, y - 42, 6, 5, night ? "#ffd66e" : "#bfe7ff"); F(c, x - 26, y, 52, 2, "rgba(0,0,0,.18)"); }
function drawIsoTree(c, gx, gy, now, big) { const [x0, y0] = iso(gx, gy); const x = Math.round(x0), y = Math.round(y0 + TH / 2) + 3, sw = Math.round(Math.sin(now + gx) * .8);
  c.fillStyle = "rgba(0,0,0,.2)"; c.beginPath(); c.ellipse(x, y, 12, 4, 0, 0, 7); c.fill(); F(c, x - 2, y - 16, 4, 16, "#6b4a2a");
  for (const [dx, dy, rr, col] of [[0, -26, 13, "#2f8a3c"], [-7, -20, 9, "#2a7d36"], [7, -20, 9, "#2a7d36"], [-3, -30, 7, "#46a850"]]) { c.fillStyle = col; c.beginPath(); c.arc(x + dx + sw, y + dy, rr, 0, 7); c.fill(); } }
function drawPlant(c, kind, x, y, st = "healthy", now = 0) {
  const T = col => tint(col, st), dead = st === "dead", wil = st === "wilted", P = (a, b, w, h, col) => F(c, x + a, y + b, w, h, T(col));
  c.fillStyle = dead ? "#6b4a2a" : wil ? "rgba(110,80,40,.45)" : "rgba(0,0,0,.18)"; c.beginPath(); c.ellipse(x, y, 14, 5, 0, 0, 7); c.fill();
  if (dead) for (let k = 0; k < 5; k++) F(c, x - 10 + k * 5, y - 2 - (k % 2) * 2, 2, 2, "#4a3218");
  if (kind === "lavender") { for (let i = 0; i < 5; i++) { const ax = -12 + i * 6, h = dead ? 7 : wil ? 8 : 11; P(ax, -h, 2, h, "#5a8f3e"); if (!dead) for (let k = 0; k < (wil ? 2 : 4); k++) P(ax - 1 + (k % 2), -h - 2 - k * 2 + (wil ? 3 : 0), 3, 2, k % 2 ? "#9b6bff" : "#b69cff"); } }
  else if (kind === "apple") { P(-2, -14, 4, 14, "#7a5230"); if (!dead) { for (const [dx, dy, rr] of [[0, -22, 10], [-6, -17, 7], [6, -17, 7]]) { c.fillStyle = T("#3f9a45"); c.beginPath(); c.arc(x + dx, y + dy, wil ? rr - 2 : rr, 0, 7); c.fill(); } if (!wil) for (const [dx, dy] of [[-4, -22], [4, -18], [0, -15], [6, -24]]) P(dx, dy, 3, 3, "#e63946"); } else { P(-8, -18, 16, 2, "#6b5a48"); P(-6, -22, 2, 4, "#6b5a48"); } }
  else if (kind === "sunflower") { for (const [dx, h] of [[-8, 20], [0, 26], [8, 18]]) { const hh = dead ? 8 : wil ? h - 8 : h; P(dx - 1, -hh, 2, hh, "#4a8a3a"); P(dx + 1, -hh / 2, 4, 2, "#5aa64a"); if (!dead) { const hy = -hh - (wil ? -2 : 4); P(dx - 4, hy, 8, 6, "#ffd24a"); P(dx - 2, hy + 1, 4, 4, "#7a4a1a"); } } }
  else if (kind === "scarecrow") { P(-1, -30, 2, 30, "#8a5a2b"); P(-12, -22, 24, 2, "#8a5a2b"); P(-6, -24, 12, 12, wil || dead ? "#8a7a6a" : "#4d8dff"); P(-4, -34, 8, 8, "#f2d49a"); P(-7, -36, 14, 2, "#c9a03a"); P(-4, -40, 8, 4, "#c9a03a"); P(-2, -31, 1, 1, "#222"); P(1, -31, 1, 1, "#222"); P(-12, -22, 3, 3, "#e8c46a"); P(9, -22, 3, 3, "#e8c46a"); }
  else if (kind === "sprinkler") { P(-2, -8, 4, 8, "#7d848c"); P(-4, -10, 8, 3, "#9aa0a8"); if (!dead) for (let k = 0; k < 8; k++) { const a = now * 3 + k * .8, rr = 4 + (now * 20 + k * 5) % 12; c.fillStyle = `rgba(120,190,255,${wil ? .35 : .8})`; c.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y - 10 - Math.abs(Math.sin(a)) * rr * .6), 2, 2); } }
  else if (kind === "beehive") { P(-10, -6, 20, 6, "#8a5a2b"); P(-8, -14, 16, 8, "#e0b13a"); P(-9, -20, 18, 6, "#f5c84a"); P(-7, -24, 14, 4, "#e0b13a"); P(-2, -12, 4, 3, "#3a2a10"); if (!dead && !wil) for (let k = 0; k < 3; k++) { const a = now * 2.5 + k * 2; P(Math.round(Math.cos(a) * 14), Math.round(-20 + Math.sin(a * 1.3) * 6), 2, 2, k % 2 ? "#222" : "#ffd24a"); } }
  else if (kind === "pumpkin") { P(-12, -2, 24, 2, "#3f8a3c"); for (const [dx, sz] of [[-8, 8], [3, 10], [9, 6]]) { const s2 = wil ? sz - 2 : dead ? sz - 4 : sz; P(dx - s2 / 2, -s2, s2, s2, "#f5862a"); P(dx - s2 / 2 + 2, -s2, 1, s2, "#d96a1a"); P(dx - 1, -s2 - 2, 2, 2, "#3f8a3c"); } }
  else if (kind === "greenhouse") { c.fillStyle = T("rgba(200,235,255,.55)"); c.fillRect(x - 16, y - 20, 32, 20); F(c, x - 16, y - 20, 32, 1, T("#e8f4fa")); for (const dx of [-16, -5, 6, 15]) F(c, x + dx, y - 20, 1, 20, T("#e8f4fa")); for (let i = 0; i < 6; i++) F(c, x - 17 + i * 1, y - 21 - i * 2, 34 - i * 2, 2, T("#d4ecf8")); if (!dead) for (const dx of [-11, -2, 8]) { P(dx, -6, 2, 6, "#3f9a45"); P(dx - 1, -8, 4, 3, wil ? "#9a8a4a" : "#ff8fb1"); } }
  else if (kind === "windmill") { P(-7, -46, 14, 46, "#e8dcc4"); P(-7, -46, 3, 46, "#d6c8ac"); P(-9, -50, 18, 6, "#9b2c22"); P(-3, -12, 6, 12, "#7a5230"); const a = dead ? .4 : now * (wil ? .5 : 1.6), hx = x, hy = y - 44;
    for (let k = 0; k < 4; k++) { const an = a + k * Math.PI / 2; c.strokeStyle = T("#f4ecd8"); c.lineWidth = 4; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.cos(an) * 22, hy + Math.sin(an) * 22); c.stroke(); c.strokeStyle = T("#8a5a2b"); c.lineWidth = 1; c.stroke(); } F(c, hx - 2, hy - 2, 4, 4, "#55211b"); }
  if (dead) { c.fillStyle = "rgba(60,50,40,.5)"; c.fillRect(x - 6, y - 2, 12, 2); }
}
function walkable(gx, gy) { const k = Math.floor(gx) + "," + Math.floor(gy); return gx >= 0 && gy >= 0 && gx < GRID && gy < GRID && !WATER.has(k) && !HOUSE.has(k); }
function isoTarget() { for (let n = 0; n < 40; n++) { const gx = .3 + Math.random() * (GRID - .6), gy = .3 + Math.random() * (GRID - .6); if (walkable(gx, gy)) return [gx, gy]; } return [5.5, 5.5]; }
function syncIso(src) {
  const want = src.animals || {}, sh = src.shiny || [], pet = src.pet, RO = { legendary: 0, epic: 1, rare: 2, common: 3 }, rr = S.rarity || {};
  const order = Object.keys(want).filter(k => want[k] > 0).sort((a, b) => (b === pet) - (a === pet) || sh.includes(b) - sh.includes(a) || (RO[rr[a]] ?? 4) - (RO[rr[b]] ?? 4));
  const list = []; for (const k of order) for (let i = 0; i < Math.min(2, want[k]) && list.length < 12; i++) list.push(k);
  const key = list.join(","); if (src._isoKey === key && isoAnimals.length === list.length) return; src._isoKey = key;
  isoAnimals = list.map((sp, i) => { const [gx, gy] = isoTarget(); return { sp, n: list.slice(0, i).filter(x => x === sp).length, gx, gy, tx: gx, ty: gy, wait: Math.random() * 2, face: 1, hop: 0, id: i * 7 + 1, emote: null, emoteUntil: 0 }; });
}
function moodPose(level, now, id) { return level >= 5 ? "sleep" : level >= 3 ? "cry" : level >= 1 ? "sad" : ((now + id) % 3.7 < .14 ? "blink" : "idle"); }
function drawCloud(c, x, y, dark, now) { c.fillStyle = dark ? "#4a4e5a" : "#9aa3b5"; for (const [dx, dy, r] of [[-6, 0, 5], [0, -3, 6], [6, 0, 5]]) { c.beginPath(); c.arc(x + dx, y + dy, r, 0, 7); c.fill(); }
  c.fillStyle = "#7fb6ff"; for (let k = 0; k < 4; k++) { const t = (now * 1.6 + k / 4) % 1; c.fillRect(Math.round(x - 6 + k * 4), Math.round(y + 4 + t * 14), 1, 3); } }
function isoFrame(t) {
  const now = t / 1000, dt = Math.min(.05, (t - lastT) / 1000 || 0); lastT = t; const tod = timeOfDay(), night = tod === "night";
  const view = visitFarm, src = view ? { animals: view.animals, shiny: view.shiny, pet: view.pet, pet_name: view.pet_name, outfit: view.outfit } : { animals: S.village.animals, shiny: S.village.shiny, pet: S.user.pet, pet_name: S.user.pet_name, outfit: currentOutfit() };
  const farm = view ? view.farm : S.farm, mood = view ? view.mood.level : (S.user.pet_mood ? S.user.pet_mood.level : 0), crops = farm ? farm.crops : "healthy";
  const bgKey = (view ? "v" + view.id : "m" + S.user.id) + ":" + cv.width; if (isoBgFor !== bgKey) { isoBg = makeIsoBg(view ? view.id : S.user.id); isoBgFor = bgKey; isoAnimals = []; src._isoKey = ""; }
  syncIso(view ? view : Object.assign(S.village, { pet: S.user.pet }));
  cx.drawImage(isoBg, 0, 0);
  for (let k = 0; k < 5; k++) { const a = Math.sin(now * 1.5 + k * 1.9); if (a > .3) { const [wx, wy] = iso(.4 + (k % 2) * 1.1, .5 + (k * .37) % 1.2); cx.fillStyle = `rgba(255,255,255,${a - .3})`; cx.fillRect(Math.round(wx + Math.cos(now + k) * 6), Math.round(wy + 10), 4, 1); } }
  const items = [];
  items.push({ d: 4 + 1 + .9, f: () => drawHouse(cx, night) });
  for (const [a, b] of [[7, 0], [0, 6]]) items.push({ d: a + b + .5, f: () => drawIsoTree(cx, a, b, now) });
  (farm ? farm.plants : []).forEach(p => { const [x0, y0] = iso(p.x, p.y); items.push({ d: p.x + p.y + .5, f: () => drawPlant(cx, p.kind, Math.round(x0), Math.round(y0 + TH / 2 + 4), crops, now) }); });
  const asleep = night;
  isoAnimals.forEach(a => {
    const isPet = a.sp === src.pet && a.n === 0, sad = isPet ? mood : Math.min(mood, 2), slow = sad >= 3 || asleep;
    let moving = false;
    if (!slow) { if (Math.hypot(a.tx - a.gx, a.ty - a.gy) < .05) { a.wait -= dt; if (a.wait <= 0) { [a.tx, a.ty] = isoTarget(); a.wait = 1.5 + Math.random() * 3.5; if (Math.random() < .2 && !sad) { a.emote = ["heart", "note", "star"][Math.floor(Math.random() * 3)]; a.emoteUntil = now + 1.5; } } }
      else { const d = Math.hypot(a.tx - a.gx, a.ty - a.gy), spd = (sad ? .35 : .7) * dt; a.gx += (a.tx - a.gx) / d * Math.min(spd, d); a.gy += (a.ty - a.gy) / d * Math.min(spd, d); moving = true; const [sx1] = iso(a.gx, a.gy), [sx2] = iso(a.tx, a.ty); a.face = sx2 < sx1 ? -1 : 1; } }
    if (a.hop > 0) a.hop = Math.max(0, a.hop - dt);
    const step = Math.floor(now * 6 + a.id) % 2, pose = asleep ? "sleep" : a.hop > 0 ? "happy" : moving ? (step ? "walk1" : "walk2") : moodPose(sad, now, a.id), lift = a.hop > 0 ? Math.sin((.6 - a.hop) / .6 * Math.PI) * 8 : moving ? step : 0;
    const [x0, y0] = iso(a.gx, a.gy); a.sx = x0; a.sy = y0 + TH / 2;
    items.push({ d: a.gx + a.gy, f: () => {
      cx.fillStyle = "rgba(0,0,0,.25)"; cx.beginPath(); cx.ellipse(a.sx, a.sy, 7, 2.2, 0, 0, 7); cx.fill();
      if (isPet && sad >= 5) cx.filter = "grayscale(.7) brightness(.8)";
      sprite(cx, a.sp, a.sx, a.sy - lift, 2, true, false, { pose, flip: a.face < 0, outfit: isPet ? src.outfit : null, shiny: (src.shiny || []).includes(a.sp) }); cx.filter = "none";
      if (isPet && sad >= 4 && !asleep) drawCloud(cx, a.sx, a.sy - 36, sad >= 5, now);
      else if (asleep && a.id % 2) { const k = (now * .8 + a.id) % 3; cx.fillStyle = `rgba(230,232,255,${1 - k / 3})`; cx.font = "bold 9px monospace"; cx.fillText("z", a.sx + 8 + k * 2, a.sy - 24 - k * 5); }
      else if (a.emote && now < a.emoteUntil) drawEmote(a.sx + 2, a.sy - 32 - lift, a.emote);
      if (isPet && !asleep && !sad) { cx.fillStyle = "#ffe066"; cx.fillRect(Math.round(a.sx) - 1, Math.round(a.sy - 29 - lift + Math.sin(now * 3) * 1.5), 3, 3); }
    } });
  });
  if (!view && S.crew) {  // friends who showed up today send their pet over
    const want = S.crew.members.filter(m => m.id !== S.user.id && m.done_today && m.pet); isoVis = isoVis.filter(v => want.some(m => m.id === v.id));
    want.forEach(m => { if (!isoVis.some(v => v.id === m.id)) isoVis.push({ id: m.id, sp: m.pet, owner: m.username, outfit: m.outfit && m.outfit !== "none" ? m.outfit : null, gx: 4.5, gy: 7.9, tx: 4.5, ty: 5.5, wait: 0, face: 1 }); });
    isoVis.forEach(a => { if (Math.hypot(a.tx - a.gx, a.ty - a.gy) < .05) { a.wait -= dt; if (a.wait <= 0) { [a.tx, a.ty] = isoTarget(); a.wait = 2 + Math.random() * 3; } } else if (!asleep) { const d = Math.hypot(a.tx - a.gx, a.ty - a.gy), spd = .75 * dt; a.gx += (a.tx - a.gx) / d * Math.min(spd, d); a.gy += (a.ty - a.gy) / d * Math.min(spd, d); }
      const [x0, y0] = iso(a.gx, a.gy); a.sx = x0; a.sy = y0 + TH / 2; const step = Math.floor(now * 6 + a.id) % 2;
      items.push({ d: a.gx + a.gy, f: () => { cx.fillStyle = "rgba(0,0,0,.25)"; cx.beginPath(); cx.ellipse(a.sx, a.sy, 7, 2.2, 0, 0, 7); cx.fill(); sprite(cx, a.sp, a.sx, a.sy, 2, true, false, { pose: asleep ? "sleep" : step ? "walk1" : "walk2", outfit: a.outfit });
        cx.font = '600 8px "Inter", sans-serif'; const w = cx.measureText(a.owner).width + 6; cx.fillStyle = "rgba(40,28,16,.85)"; cx.fillRect(Math.round(a.sx - w / 2), Math.round(a.sy - 36), Math.round(w), 10); cx.fillStyle = "#ffe066"; cx.textAlign = "center"; cx.fillText(a.owner, a.sx, a.sy - 28.5); cx.textAlign = "start"; } }); });
  }
  items.sort((a, b) => a.d - b.d).forEach(i => i.f());
  // signposts at the edge: visit friends' farms
  signs = [];
  if (!view && S.crew) { const fr = S.crew.members.filter(m => m.id !== S.user.id).slice(0, 4), spots = [[16, 150], [336, 150], [34, 186], [318, 186]];
    fr.forEach((m, i) => { const [sx, sy] = spots[i]; signs.push({ id: m.id, name: m.username, x: sx, y: sy }); F(cx, sx - 1, sy - 4, 2, 14, "#5a3a1c"); F(cx, sx - 15, sy - 20, 30, 16, "#a8743c"); F(cx, sx - 15, sy - 20, 30, 2, "#c99357"); F(cx, sx - 15, sy - 6, 30, 2, "#7a5230");
      cx.font = '700 7px "Inter", sans-serif'; cx.fillStyle = "#fff6e0"; cx.textAlign = "center"; cx.fillText(m.username.slice(0, 7), sx, sy - 9.5); cx.fillText(i % 2 ? "→" : "←", sx, sy - 13 - 3); cx.textAlign = "start"; }); }
  if (tod === "evening") { cx.fillStyle = "rgba(255,130,60,.13)"; cx.fillRect(0, 0, cv.width, cv.height); }
  if (night) { cx.fillStyle = "rgba(14,22,48,.45)"; cx.fillRect(0, 0, cv.width, cv.height); 
    for (let k = 0; k < 8; k++) { const a = Math.sin(now * 2 + k * 1.3); if (a < 0) continue; const [fx, fy] = iso(1 + (k * 1.7) % 6, 2 + (k * 2.3) % 5); cx.fillStyle = `rgba(230,255,120,${a})`; cx.fillRect(Math.round(fx + Math.sin(now + k) * 8), Math.round(fy), 2, 2); } }
}
function isoClick(e) {
  const r = cv.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * cv.width, my = (e.clientY - r.top) / r.height * cv.height;
  const sg = signs.find(s => Math.abs(mx - s.x) < 17 && my > s.y - 22 && my < s.y + 10); if (sg) return visitFriend(sg.id);
  const all = [...isoAnimals, ...isoVis]; let best = null, bd = 1e9; all.forEach(a => { const d = Math.hypot(mx - a.sx, my - (a.sy - 11)); if (d < 15 && d < bd) { bd = d; best = a; } });
  if (best) { best.hop = .6; best.emote = "heart"; best.emoteUntil = performance.now() / 1000 + 1.6; SFX.tap(); if (best.owner) return setTimeout(() => visitorCard({ id: best.id, sp: best.sp, owner: best.owner, name: best.owner + "'s pet", outfit: best.outfit }), 350);
    if (!visitFarm) setTimeout(() => animalCard({ sp: best.sp, n: best.n }), 350); return; }
  const gx = Math.floor(((mx - OX) / (TW / 2) + (my - OY) / (TH / 2)) / 2), gy = Math.floor(((my - OY) / (TH / 2) - (mx - OX) / (TW / 2)) / 2);
  const farm = visitFarm ? visitFarm.farm : S.farm, p = farm && farm.plants.find(q => q.x === gx && q.y === gy);
  if (p) { const pc = (S.plants_catalog || {})[p.kind] || {}; toast(`${pc.name}: ${pc.desc}. ${farm.crops === "healthy" ? "Looking great!" : farm.crops === "wilted" ? "It's wilting. Show up to perk it up." : "It died while you were away. It comes back when you check in."}`, 4500); }
}
async function visitFriend(id) {
  try { visitFarm = await api("/farm/" + id); visAnimalsKey = ""; window.scrollTo({ top: Math.max(0, $(".cwrap").getBoundingClientRect().top + scrollY - 70), behavior: "smooth" }); SFX.tap(); renderRoom(); toast(`Welcome to ${visitFarm.username}'s farm!`); } catch (e) { toast(e.message); }
}
function leaveFarm() { visitFarm = null; renderRoom(); }


/* ---- the farm, top-down (classic forest map): barn, plants, pets, friends' signposts */
const BARN = { x: 4 * TS + 16, y: 6 * TS + 28 };
const FARM_BLOCK = new Set(["3,5", "4,5", "5,5", "3,6", "4,6", "5,6"]);
let farmPlotList = null, farmTer = null, farmTerFor = "", visAnimals = [], visAnimalsKey = "";
function farmPlots() {
  if (farmPlotList) return farmPlotList; const L = [];
  for (let ty = 1; ty < 11; ty++) for (let tx = 0; tx < 10; tx++) { const k = tx + "," + ty; if (FARM_BLOCK.has(k) || (tx < 4 && ty < 3) || (tx === 4 && ty >= 7)) continue; L.push([tx, ty]); }
  L.sort((a, b) => Math.hypot(a[0] - 4, (a[1] - 6.5) * 1.2) - Math.hypot(b[0] - 4, (b[1] - 6.5) * 1.2) || a[1] - b[1] || a[0] - b[0]);
  return farmPlotList = L;
}
function farmBlocked(x, y) { return (x < 112 && y < 84) || (x > BARN.x - 34 && x < BARN.x + 34 && y > BARN.y - 30 && y < BARN.y + 6); }
function farmLandPt() { let x, y, n = 0; do { x = 14 + Math.random() * (cv.width - 28); y = 44 + Math.random() * (cv.height - 56); } while (farmBlocked(x, y) && ++n < 200); return [x, y]; }
function drawBarnAt(c, x, y, night) {
  F(c, x - 26, y - 30, 30, 30, "#c0392b"); F(c, x + 4, y - 30, 20, 30, "#9b2c22"); for (let i = 0; i < 9; i++) F(c, x - 28 + i * 2, y - 30 - i * 2, 34 - i * 4 < 4 ? 4 : 34 - i * 4, 2, "#6b2b23");
  for (let i = 0; i < 7; i++) F(c, x + 4, y - 31 - i * 2, 22 - i * 3, 2, "#55211b");
  F(c, x - 18, y - 16, 14, 16, "#f4ecd8"); F(c, x - 17, y - 15, 12, 15, "#8a3a2a"); c.strokeStyle = "#f4ecd8"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 17, y - 15); c.lineTo(x - 5, y); c.moveTo(x - 5, y - 15); c.lineTo(x - 17, y); c.stroke();
  F(c, x + 9, y - 22, 8, 7, night ? "#ffd66e" : "#bfe7ff"); F(c, x - 14, y - 42, 6, 5, night ? "#ffd66e" : "#bfe7ff"); F(c, x - 26, y, 52, 2, "rgba(0,0,0,.18)");
}
function drawLamp(c, x, y, lit) { F(c, x - 3, y, 7, 2, "rgba(0,0,0,.2)"); F(c, x - 1, y - 16, 2, 16, "#3b3a44"); F(c, x - 3, y - 21, 6, 6, "#3b3a44"); F(c, x - 2, y - 20, 4, 4, lit ? "#ffe39a" : "#9aa3b5"); F(c, x - 3, y - 22, 6, 1, "#2a2a33"); }
function pondLife(c, now, gc, L) {
  for (let k = 0; k < 2; k++) { const a = now * (.09 + k * .03) + k * 3, dx = POND.x + Math.cos(a) * POND.rx * (.42 + k * .12), dy = POND.y + Math.sin(a) * POND.ry * (.38 + k * .1), f = Math.sin(a) > 0 ? -1 : 1;  // ducks
    c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(Math.round(dx - f * 7), Math.round(dy + 2), 3, 1); c.fillRect(Math.round(dx - f * 10), Math.round(dy + 3), 2, 1);
    F(c, Math.round(dx) - 3, Math.round(dy) - 1, 6, 3, "#f4f1e8"); F(c, Math.round(dx) + (f > 0 ? 1 : -3), Math.round(dy) - 4, 3, 3, k ? "#f4f1e8" : "#2f7a4a"); F(c, Math.round(dx) + (f > 0 ? 4 : -4), Math.round(dy) - 3, 1, 1, "#f0a030"); }
  if (L.dark < .3) { const cyc = Math.floor(now / 6), ph = now % 6, r = Math.abs(Math.sin(cyc * 12.9898) * 43758.5) % 1, r2 = Math.abs(Math.sin(cyc * 78.233) * 1234.5) % 1;  // a fish jumps now and then
    const fx = POND.x + (r - .5) * POND.rx * 1.1, fy = POND.y + (r2 - .5) * POND.ry * .9;
    if (ph < .7) { const t = ph / .7; F(c, Math.round(fx - 6 + t * 12), Math.round(fy - Math.sin(t * Math.PI) * 9), 3, 2, "#f2a14a"); }
    else if (ph < 2.4) { const t = (ph - .7) / 1.7; c.strokeStyle = `rgba(255,255,255,${.6 * (1 - t)})`; c.lineWidth = 1; c.beginPath(); c.ellipse(fx + 6, fy, 2 + t * 9, 1 + t * 3.5, 0, 0, 7); c.stroke(); } }
  if (L.dark > .2) { const a = L.dark / .68; c.fillStyle = `rgba(230,236,255,${.22 * a})`; c.beginPath(); c.ellipse(POND.x + 14, POND.y - 4 + Math.sin(now * 1.5), 6, 2.5, 0, 0, 7); c.fill(); c.fillRect(POND.x + 9, POND.y + 1, 10, 1); }
}
function farmAnimalList(src) {  // favourites first, up to 12 on the map
  const want = src.animals || {}, sh = src.shiny || [], RO = { legendary: 0, epic: 1, rare: 2, common: 3 }, rr = S.rarity || {};
  const order = Object.keys(want).filter(k => want[k] > 0).sort((a, b) => (b === src.pet) - (a === src.pet) || sh.includes(b) - sh.includes(a) || (RO[rr[a]] ?? 4) - (RO[rr[b]] ?? 4));
  const list = []; for (const k of order) for (let i = 0; i < Math.min(2, want[k]) && list.length < 12; i++) list.push(k); return list;
}
function makeFarmAnimals(list) { return list.map((sp, i) => { const [x, y] = farmLandPt(); return { sp, n: list.slice(0, i).filter(s => s === sp).length, x, y, tx: x, ty: y, wait: Math.random() * 2, id: i * 7 + 1, face: 1, hop: 0, emote: null, emoteUntil: 0, blinkP: 3 + Math.random() * 3 }; }); }
function farmFrame(t) {
  const dt = Math.min(.05, (t - lastT) / 1000 || 0); lastT = t; const now = t / 1000, gc = gameClock(), L = farmLight(gc.h), night = L.dark > .15;
  const ct = clockText(gc), ck = ct.t + ct.n + gc.night; if (ck !== clockLast) { const el = $(".farmclock"); if (el) { clockLast = ck; el.className = "farmclock" + (gc.night ? " nt" : ""); el.innerHTML = `<i></i><b>${ct.t}</b><small>${ct.n}</small>`; } }
  const view = visitFarm, src = view ? view : { animals: S.village.animals, shiny: S.village.shiny, pet: S.user.pet, outfit: currentOutfit() };
  const farm = view ? view.farm : S.farm, mood = view ? view.mood.level : (S.user.pet_mood ? S.user.pet_mood.level : 0), crops = farm ? farm.crops : "healthy";
  const seed = view ? view.id : S.user.id; if (farmTerFor !== seed + ":" + cv.width) { farmTer = makeForest(seed, 10, 12); farmTerFor = seed + ":" + cv.width; }
  let list; if (view) { const key = view.id + ":" + farmAnimalList(view).join(","); if (key !== visAnimalsKey) { visAnimals = makeFarmAnimals(farmAnimalList(view)); visAnimalsKey = key; } list = visAnimals; }
  else { const want = farmAnimalList(src), key = want.join(","); if (animals._key !== key) { animals = makeFarmAnimals(want); animals._key = key; } list = animals; }
  cx.drawImage(farmTer.c, 0, 0); themeWater(cx, "forest", now); pondLife(cx, now, gc, L);
  const lamps = [[7 * TS + 20, -13], [9 * TS + 22, 13], [11 * TS + 14, -13]].map(([y, o]) => [Math.round((farmTer.path[y] || BARN.x) + o), y]);
    const plots = farmPlots(), plants = farm ? farm.plants : [], used = new Set(FARM_BLOCK), items = [];
  plants.forEach((p, i) => { const pl = plots[i]; if (!pl) return; used.add(pl[0] + "," + pl[1]); p._t = pl; items.push({ y: pl[1] * TS + 26, f: () => drawPlant(cx, p.kind, pl[0] * TS + 16, pl[1] * TS + 26, crops, now) }); });
  farmTer.trees.forEach(([x, y, k, v]) => { if (!used.has(x + "," + y) && !(x === 4 && y >= 6)) items.push({ y: y * TS + 22, f: () => drawTree(cx, x, y, k, v, now) }); });
  items.push({ y: BARN.y, f: () => drawBarnAt(cx, BARN.x, BARN.y, night) });
  lamps.forEach(([x, y]) => items.push({ y, f: () => drawLamp(cx, x, y, night) }));
  const asleep = gc.h >= 21 || gc.h < 5;
  list.forEach(a => {
    const isPet = a.sp === src.pet && a.n === 0, sad = isPet ? mood : Math.min(mood, 2), slow = sad >= 3 || asleep; let moving = false;
    if (!slow) { if (Math.hypot(a.tx - a.x, a.ty - a.y) < 2) { a.wait -= dt; if (a.wait <= 0) { [a.tx, a.ty] = farmLandPt(); a.wait = 1.5 + Math.random() * 4; if (!sad && Math.random() < .22) { a.emote = ["heart", "note", "star", "food"][Math.floor(Math.random() * 4)]; a.emoteUntil = now + 1.6; } } }
      else { const d = Math.hypot(a.tx - a.x, a.ty - a.y), sp = (sad ? 8 : 17) * dt; a.x += (a.tx - a.x) / d * Math.min(sp, d); a.y += (a.ty - a.y) / d * Math.min(sp, d); moving = true; if (Math.abs(a.tx - a.x) > 1) a.face = a.tx < a.x ? -1 : 1; } }
    if (a.hop > 0) a.hop = Math.max(0, a.hop - dt);
    const step = Math.floor(now * 6 + a.id) % 2, pose = asleep ? "sleep" : a.hop > 0 ? "happy" : moving ? (step ? "walk1" : "walk2") : moodPose(sad, now, a.id), lift = a.hop > 0 ? Math.sin((.6 - a.hop) / .6 * Math.PI) * 9 : moving ? step : 0;
    items.push({ y: a.y, f: () => {
      cx.fillStyle = "rgba(0,0,0,.25)"; cx.beginPath(); cx.ellipse(a.x, a.y, 7 - lift * .3, 2.2, 0, 0, 7); cx.fill();
      if (isPet && sad >= 5) cx.filter = "grayscale(.7) brightness(.85)";
      sprite(cx, a.sp, a.x, a.y - lift, 2, true, false, { pose, flip: a.face < 0, outfit: isPet ? src.outfit : null, shiny: (src.shiny || []).includes(a.sp) }); cx.filter = "none";
      if (isPet && sad >= 4 && !asleep) drawCloud(cx, a.x, a.y - 38, sad >= 5, now);
      else if (asleep && a.id % 2) { const k = (now * .8 + a.id) % 3; cx.fillStyle = `rgba(230,232,255,${1 - k / 3})`; cx.font = "bold 9px monospace"; cx.fillText("z", a.x + 8 + k * 2, a.y - 24 - k * 5); }
      else if (a.emote && now < a.emoteUntil) drawEmote(a.x + 2, a.y - 32 - lift, a.emote);
      if (isPet && !asleep && !sad) { cx.fillStyle = "#ffe066"; cx.fillRect(Math.round(a.x) - 1, Math.round(a.y - 29 - lift + Math.sin(now * 3) * 1.5), 3, 3); }
    } });
  });
  if (!view) drawVisitors(items, now, dt, asleep);
  items.sort((a, b) => a.y - b.y).forEach(i => i.f());
  // signposts on the edges: visit friends' farms
  signs = [];
  if (!view && S.crew) { const fr = S.crew.members.filter(m => m.id !== S.user.id).slice(0, 4), spots = [[18, 214], [302, 214], [18, 290], [302, 290]];
    fr.forEach((m, i) => { const [sx, sy] = spots[i]; signs.push({ id: m.id, x: sx, y: sy }); F(cx, sx - 1, sy - 4, 2, 14, "#5a3a1c"); F(cx, sx - 16, sy - 22, 32, 18, "#a8743c"); F(cx, sx - 16, sy - 22, 32, 2, "#c99357"); F(cx, sx - 16, sy - 6, 32, 2, "#7a5230");
      cx.font = '700 7px "Inter", sans-serif'; cx.fillStyle = "#fff6e0"; cx.textAlign = "center"; cx.fillText(m.username.slice(0, 8), sx, sy - 9); cx.fillText(i % 2 ? "→" : "←", sx, sy - 15); cx.textAlign = "start"; }); }
  const day = gc.h >= 6.5 && gc.h < 18;
  if (day) for (let k = 0; k < 5; k++) { const bx = 150 + Math.sin(now * .37 + k * 2.1) * 130 + Math.sin(now * 1.3 + k) * 10, by = 120 + k * 50 + Math.sin(now * .53 + k * 3) * 30, w = Math.floor(now * 10 + k) % 2;  // butterflies
    cx.fillStyle = ["#ffe066", "#ff8fb1", "#ffffff", "#9ad1ff", "#ffb36b"][k]; cx.fillRect(Math.round(bx) - (w ? 3 : 2), Math.round(by), w ? 2 : 1, 3); cx.fillRect(Math.round(bx) + 1, Math.round(by), w ? 2 : 1, 3); cx.fillStyle = "#3a2a2a"; cx.fillRect(Math.round(bx), Math.round(by), 1, 3); }
  if (day) for (let k = 0; k < 4; k++) { const lt = (now * .07 + k * .25) % 1, lx = (k * 97 + lt * 140 + Math.sin(now * 1.7 + k) * 8) % cv.width, ly = lt * cv.height;  // drifting leaves
    F(cx, Math.round(lx), Math.round(ly), 2, 1, k % 2 ? "#8fbf5a" : "#c99a4a"); F(cx, Math.round(lx) + (Math.sin(now * 3 + k) > 0 ? 1 : 0), Math.round(ly) + 1, 1, 1, k % 2 ? "#6f9e44" : "#a8743c"); }
  if (day) { const bt = (now % 38) / 38, bx0 = -40 + bt * (cv.width + 120), by0 = 70 + Math.sin(Math.floor(now / 38)) * 40;  // a little flock of birds
    for (let k = 0; k < 3; k++) { const bx = Math.round(bx0 - k * 13), by = Math.round(by0 + (k % 2 ? 7 : -7) * (k ? 1 : 0)), fl = Math.floor(now * 6 + k) % 2;
      F(cx, bx + 10, by + 34, 5, 2, "rgba(0,0,0,.12)"); F(cx, bx - 2, by - (fl ? 1 : 0), 2, 1, "#2a2f3a"); F(cx, bx, by, 1, 1, "#2a2f3a"); F(cx, bx + 1, by - (fl ? 1 : 0), 2, 1, "#2a2f3a"); } }
  if (L.dark < .3) { cx.fillStyle = "rgba(10,20,40,.06)"; for (let k = 0; k < 2; k++) { const x = ((now * 5 + k * 230) % (cv.width + 220)) - 110, y = 90 + k * 170; cx.beginPath(); cx.ellipse(x, y, 60, 22, 0, 0, 7); cx.ellipse(x + 40, y + 10, 40, 16, 0, 0, 7); cx.fill(); } }
  if (L.warm > 0) { cx.fillStyle = `rgba(${L.col},${L.warm})`; cx.fillRect(0, 0, cv.width, cv.height); }
  if (L.dark > 0) {  // night: navy overlay with warm pools of light around the barn windows and lamps
    if (!farmLit || farmLit.width !== cv.width || farmLit.height !== cv.height) { farmLit = document.createElement("canvas"); farmLit.width = cv.width; farmLit.height = cv.height; }
    const lx = farmLit.getContext("2d"), k = L.dark / .68, srcs = [[BARN.x + 13, BARN.y - 18, 34], [BARN.x - 11, BARN.y - 40, 26], ...lamps.map(([x, y]) => [x, y - 14, 40])];
    lx.globalCompositeOperation = "source-over"; lx.clearRect(0, 0, cv.width, cv.height); lx.fillStyle = `rgba(10,18,56,${L.dark})`; lx.fillRect(0, 0, cv.width, cv.height);
    lx.globalCompositeOperation = "destination-out"; srcs.forEach(([x, y, r]) => { const g = lx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${.85 * k})`); g.addColorStop(1, "rgba(0,0,0,0)"); lx.fillStyle = g; lx.fillRect(x - r, y - r, r * 2, r * 2); });
    cx.drawImage(farmLit, 0, 0); cx.globalCompositeOperation = "lighter";
    srcs.forEach(([x, y, r]) => { const g = cx.createRadialGradient(x, y, 0, x, y, r * .7); g.addColorStop(0, `rgba(255,190,90,${.22 * k})`); g.addColorStop(1, "rgba(255,190,90,0)"); cx.fillStyle = g; cx.fillRect(x - r, y - r, r * 2, r * 2); });
    cx.globalCompositeOperation = "source-over";
    if (k > .5) for (let q = 0; q < 14; q++) { const a = Math.sin(now * 2 + q * 1.3); if (a < 0) continue; const fx = (q * 67 + Math.sin(now * .4 + q) * 30) % cv.width, fy = 90 + (q * 41) % 280 + Math.sin(now * .6 + q * 2) * 12; cx.fillStyle = `rgba(230,255,120,${a * k})`; cx.fillRect(Math.round(fx), Math.round(fy), 2, 2); } }
}
function farmClick(e) {
  const [mx, my] = canvasPt(e);
  const sg = signs.find(s => Math.abs(mx - s.x) < 18 && my > s.y - 24 && my < s.y + 10); if (sg) return visitFriend(sg.id);
  const pool = visitFarm ? visAnimals : animals; let best = null, bd = 1e9; pool.forEach(a => { const d = Math.hypot(mx - a.x, my - (a.y - 11)); if (d < 15 && d < bd) { bd = d; best = a; } });
  if (!visitFarm) { let vb = null, vd = 1e9; visitors.forEach(v => { const d = Math.hypot(mx - v.x, my - (v.y - 11)); if (d < 15 && d < vd) { vd = d; vb = v; } });
    if (vb && vd <= bd) { vb.hop = .6; vb.emote = "heart"; vb.emoteUntil = performance.now() / 1000 + 1.6; SFX.tap(); return setTimeout(() => visitorCard(vb), 380); } }
  if (best) { best.hop = .6; best.emote = "heart"; best.emoteUntil = performance.now() / 1000 + 1.6; SFX.tap(); if (!visitFarm) setTimeout(() => animalCard(best), 380); return; }
  const tx = Math.floor(mx / TS), ty = Math.floor(my / TS), farm = visitFarm ? visitFarm.farm : S.farm, p = farm && farm.plants.find(q => q._t && q._t[0] === tx && q._t[1] === ty);
  if (p) { const pc = (S.plants_catalog || {})[p.kind] || {}; toast(`${pc.name}: ${pc.desc}. ${farm.crops === "healthy" ? "Looking great!" : farm.crops === "wilted" ? "It's wilting. Show up to perk it up." : "It died while you were away. It comes back when you check in."}`, 4500); }
  else if (Math.abs(mx - BARN.x) < 28 && my > BARN.y - 50 && my < BARN.y + 4) toast(visitFarm ? `${visitFarm.username}'s barn.` : "Your barn. Spend tokens in the Shop to grow the farm around it.");
}

/* ---- collection: 108 animals, most still to come */
const ALL_ANIMALS = 108;
const COMING = ["Alpaca", "Hedgehog", "Koala", "Otter", "Red panda", "Capybara", "Sloth", "Raccoon", "Hamster", "Goat", "Cow", "Horse", "Donkey", "Turkey", "Goose", "Peacock", "Parrot", "Toucan", "Swan", "Seal",
  "Walrus", "Polar bear", "Arctic fox", "Snow owl", "Reindeer", "Moose", "Beaver", "Squirrel", "Chipmunk", "Badger", "Skunk", "Mole", "Bat", "Lemur", "Gorilla", "Orangutan", "Zebra", "Rhino", "Hippo", "Camel",
  "Kangaroo", "Wombat", "Platypus", "Meerkat", "Hyena", "Cheetah", "Leopard", "Jaguar", "Panther", "Lynx", "Wolf", "Coyote", "Fennec", "Tortoise", "Iguana", "Chameleon", "Gecko", "Axolotl", "Newt", "Snail",
  "Ladybug", "Bee", "Butterfly", "Dragonfly", "Crab", "Lobster", "Octopus", "Jellyfish", "Dolphin", "Whale", "Shark", "Puffer", "Clownfish", "Seahorse", "Starfish", "Pelican", "Stork", "Crane", "Kiwi", "Ostrich",
  "Emu", "Yak", "Bison", "Ram", "Ferret", "Mouse", "Phoenix", "Unicorn", "Dragon"];
const COMING_TIER = i => i >= 86 ? "legendary" : i % 9 === 0 ? "epic" : i % 3 === 0 ? "rare" : "common";

/* ---- tutorial: short tips that point at things, once per screen */
const TOURS = {
  home: [[".cwrap", "This is your farm in the forest. Your pet and animals live here, and the plants you buy grow here."],
         [".tchips", "These are your habits (two at most). Tap one when you've done it today."],
         [".eggrow", "Every habit you finish adds a colourful stripe to your egg. Three stripes and you pick an egg from the bushes!"],
         ["#tokpill", "Each habit also earns 10 tokens. Feeling lucky? You can go double or nothing."],
         [".shopbtn", "Spend tokens in the shop on plants. Each one helps your farm in its own way."],
         [".cwrap", "Signposts at the edge of your farm lead to your friends' farms. On days they show up, their pet comes to visit you."],
         [".todaybar", "Miss days and your pet gets sad, your egg can lose a stripe and crops wilt. Come back and everything bounces back."]],
  today: [[".hrow", "Tap a habit to see its calendar, stats and journal."], [".hcheck", "Tap the circle when you've done the habit."]],
  explore: [["#pubfeed", "Check-ins people shared with everyone. Cheer them on with a reaction."]],
  me: [["#mebuddy", "Your pet. Pet it, feed it treats and play together. It gets sad when you stay away."], ["#mecollect", "Your collection: over 100 animals to discover. Silhouettes are animals still to find."]]
};
let tourOn = false;
function tourDone(id) { try { return !!localStorage.getItem("habitat_tour_" + id + "_" + S.user.id); } catch (e) { return true; } }
function maybeTour(id) { if (!S || !S.user.simple || tourOn || tourDone(id) || !S.user.pet) return; setTimeout(() => { if ($("#modal").hidden && !tourOn) runTour(id); }, 700); }
function runTour(id, i = 0) {
  const steps = (TOURS[id] || []).filter(s => $(s[0])); if (!steps.length) return; tourOn = true;
  const end = () => { tourOn = false; $$(".tour").forEach(x => x.remove()); try { localStorage.setItem("habitat_tour_" + id + "_" + S.user.id, "1"); } catch (e) {} };
  const show = k => {
    $$(".tour").forEach(x => x.remove()); if (k >= steps.length) return end();
    const el = $(steps[k][0]); el.scrollIntoView({ block: "center", behavior: "instant" }); const r = el.getBoundingClientRect();
    const box = document.createElement("div"); box.className = "tour tourhole"; Object.assign(box.style, { left: r.left - 6 + "px", top: r.top - 6 + "px", width: r.width + 12 + "px", height: r.height + 12 + "px" });
    const tip = document.createElement("div"); tip.className = "tour tourtip"; const below = r.top < innerHeight * .55;
    tip.innerHTML = `<p>${esc(steps[k][1])}</p><div><small>${k + 1} of ${steps.length}</small><button class="tsk">Skip</button><button class="btn amber small tnx">${k === steps.length - 1 ? "Got it" : "Next"}</button></div>`;
    tip.style.top = (below ? Math.min(innerHeight - 170, r.bottom + 14) : Math.max(12, r.top - 150)) + "px";
    document.body.append(box, tip); $(".tnx", tip).onclick = () => show(k + 1); $(".tsk", tip).onclick = end; box.onclick = () => show(k + 1);
  };
  show(i);
}
function replayTours() { try { Object.keys(TOURS).forEach(k => localStorage.removeItem("habitat_tour_" + k + "_" + S.user.id)); } catch (e) {} closeModal(); go("village"); setTimeout(() => runTour("home"), 400); }

/* ---- HABITat glue: home cards, mood notes, avatar picker, onboarding end */
function farmCardsHTML() {
  const u = S.user; let h = "";
  if (u.eggs_ready) h += `<button class="fcard egg" id="fceg"><span class="se"></span><div><b>An egg is waiting in the bushes!</b><small>You finished 3 habits. Go pick one.</small></div><b>&rsaquo;</b></button>`;
  if (u.unclaimed && u.unclaimed.length) h += `<button class="fcard tok" id="fctok"><span><i class='gc'></i></span><div><b>${u.unclaimed[0].reward} tokens to collect</b><small>Keep them or go double or nothing</small></div><b>&rsaquo;</b></button>`;
  return h;
}
function wireFarmCards() {
  const se = $(".fcard.egg .se"); if (se) se.replaceWith(stripeEggCanvas(3, 34));
  if ($("#fceg")) $("#fceg").onclick = bushPick;
  if ($("#fctok")) $("#fctok").onclick = () => { const c = S.user.unclaimed[0]; claimModal(c.checkin_id, c.reward, res => { closeModal(); toast(res.amount || res.refund ? `+${res.amount + (res.refund || 0)} tokens` : "No tokens this time. Better luck next flip!"); }); };
}
function moodNote() {
  const u = S.user, m = u.pet_mood || { level: 0 }, nm = esc(u.pet_name || "Your pet"), crops = S.farm ? S.farm.crops : "healthy";
  return ["", `You missed yesterday, so ${nm} is a little sad. Check in today to cheer them up.`,
    `${nm} is sad${u.stripe_lost ? ", your egg lost a stripe" : ""}${crops !== "healthy" ? (u.stripe_lost ? " and" : ", and") + " your crops are wilting" : ""}. One check-in fixes everything.`,
    `${nm} is crying${crops === "dead" ? " and your crops died" : ""}. Come back and they spring back to life right away.`,
    `${nm} feels lonely without you. The farm is quiet. One check-in and everyone's happy again.`,
    `${nm} is deeply sad. Your farm really misses you. Do one habit today and everything comes back to life.`][Math.min(5, m.level)];
}
function avatarPicker() {
  modal(`<div class="ob" style="text-align:center"><div class="eyebrow">PROFILE FACE</div><h2>Pick your face</h2><div class="faces6 big">${Object.keys(FACES).map(k => `<button data-a="${k}" class="${k === S.user.avatar ? "on" : ""}"><span data-a="${k}"></span><small>${FACES[k]}</small></button>`).join("")}</div><button class="btn" id="mx">Close</button></div>`);
  $$(".faces6 span").forEach(sp => sp.replaceWith(faceCanvas2(sp.dataset.a, 56)));
  $$(".faces6 button").forEach(b => b.onclick = async () => { try { quietState = true; setState(await api("/profile", { avatar: b.dataset.a })); quietState = false; avatarFor = null; renderHud(); closeModal(); toast("Looking good!"); } catch (e) { quietState = false; toast(e.message); } });
  $("#mx").onclick = closeModal;
}
function onboardDone(h) {
  modal(`<div class="ob" style="text-align:center"><div class="eyebrow">YOUR FARM IS READY</div><h2>Here's how it works</h2><div class="obegg"></div>
    <p class="sub2">Every time you finish a habit, you earn <b>10 tokens</b> and a <b>stripe</b> on your egg. Three stripes and you pick a new egg from the bushes.</p>
    <p class="muted" style="margin:0">Spend tokens on plants. Skip days and your pet gets sad and crops wilt, but they all bounce back when you return.</p>
    <button class="btn amber big" id="od1">I did it today: check in</button><button class="btn" id="od2">Add a second habit</button><button class="tinyl" id="od3" style="text-align:center">Explore my farm first</button></div>`);
  $(".obegg").appendChild(stripeEggCanvas(0, 90));
  $("#od1").onclick = () => { closeModal(); composeCheckin(h); }; $("#od2").onclick = () => onboard(2, {}); $("#od3").onclick = () => { closeModal(); go("village"); maybeTour("home"); };
}

/* ---- focus timer: proof for habits a photo can't show well (study, reading, language, less phone) */
const TIMER_FIRST = ["book", "read", "lang", "phone"];
function timerLeft() { const t = S.timer; return t ? Math.max(0, t.left - Math.floor((Date.now() - fetchedAt) / 1000)) : 0; }
const mmss = sec => Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
function pickTimer(hid) {
  const h = S.habits.find(x => x.id === hid);
  modal(`<div class="ob"><div class="eyebrow" style="text-align:center">FOCUS TIMER</div><h2>${esc(h.name)}</h2><p class="sub2">Start the timer and get to work. When it ends, your animal joins the village. You can lock your phone: the timer keeps running.</p>
    <div class="tmr">${[10, 25, 50].map(m => `<button data-m="${m}"><b>${m}</b>min</button>`).join("")}</div>
    <button class="tinyl" data-m="2" style="text-align:center">Bad day? 2-minute tiny version (half coins)</button><button class="btn" id="mx">Cancel</button></div>`);
  $$(".mcard [data-m]").forEach(b => b.onclick = async () => { try { quietState = true; setState(await api("/timer/start", { habit_id: hid, minutes: +b.dataset.m })); quietState = false; timerView(); } catch (e) { quietState = false; toast(e.message); } });
  $("#mx").onclick = closeModal;
}
function timerView() {
  const t = S.timer; if (!t) return; const h = S.habits.find(x => x.id === t.habit_id) || { name: "Focus" };
  modal(`<div class="ob" style="text-align:center"><div class="eyebrow">FOCUSING ON</div><h2>${esc(h.name)}</h2><div id="tpanda"></div>
    <div class="tbig" id="tleft">${mmss(timerLeft())}</div><div class="bar"><i id="tbar" style="width:0%"></i></div>
    <p class="sub2" id="tmsg">Stay with it. You can lock your phone. The timer keeps running.</p>
    <button class="btn amber" id="tclaim" hidden>Hatch my egg</button><button class="btn" id="tclose">Hide timer</button><button class="tinyl" id="tgive" style="text-align:center">Give up this timer</button></div>`);
  $("#tpanda").appendChild(S.user.simple ? (S.user.pet ? spriteCanvas(S.user.pet, 96) : eggCanvas(S.user.egg, 0, 80)) : spriteCanvas(h.icon === "lang" ? "owl" : "panda", 80)); if (S.user.simple && !S.user.pet) $("#tpanda").className = "obegg wob";
  $("#tclose").onclick = closeModal;
  $("#tgive").onclick = async () => { if (!confirm("Stop this timer? It won't count.")) return; try { quietState = true; setState(await api("/timer/cancel", {})); quietState = false; closeModal(); } catch (e) { quietState = false; toast(e.message); } };
  $("#tclaim").onclick = async () => {
    $("#tclaim").disabled = true; const before = S;
    if (S.user.simple) { const h2 = S.habits.find(x => x.id === t.habit_id); closeModal(); if (savedCompose && savedCompose.h.id === t.habit_id) { compose = savedCompose; compose.timer = t; drawCompose(); } else composeCheckin(h2, { timer: t }); savedCompose = null; return; }
    try { const r = await api("/checkin", { habit_id: t.habit_id, timer: t.id }); pendingHabit = t.habit_id; quietState = true; setState(r.state); quietState = false; simpleVerified(r, newUnlocks(before, r.state)); }
    catch (e) { toast(e.message); $("#tclaim").disabled = false; }
  };
  tickTimer();
}
function tickTimer() {
  if (!S || !S.timer) return; const left = timerLeft(), el = $("#tleft");
  if (el) { el.textContent = mmss(left); $("#tbar").style.width = (100 - left / S.timer.total * 100) + "%"; if (left <= 0 && $("#tclaim").hidden) { $("#tclaim").hidden = false; $("#tgive").hidden = true; $("#tclose").hidden = true; $("#tmsg").textContent = "Time! You did it."; confetti(30); } }
  const tl = $("#ttoday"); if (tl) tl.textContent = left > 0 ? mmss(left) + " left" : "done! Hatch your egg";
}
setInterval(tickTimer, 1000);
function weekBar(done, goal) { return `<div class="wk">${Array.from({ length: goal }, (_, i) => `<i class="${i < done ? "on" : ""}"></i>`).join("")}<span>${Math.min(done, 99)} of ${goal} this week${done >= goal ? ": goal hit!" : ""}</span></div>`; }
function isSleepy() { const u = S.user; return !u.checked_today && u.days_since !== null && u.days_since >= 2; }
function allowedKind(id) { const un = S.user.unlocks, k = S.kinds[id]; if (!un.build) return false; if (k.cat === "civic") return un.world; if (!un.homes) return S.starter_kinds.includes(id); return true; }

/* ------------------------------------------------------------ mission (what to do next) */
function pickBuild(kind) { go("village"); sel = kind; cat = S.kinds[kind].cat; renderVillage(); setTimeout(() => (($("#bdetail").firstChild || $("#cats")).scrollIntoView({ behavior: "smooth", block: "center" })), 50); }
function needShowUps(k) { return Math.max(0, (k.lvl - 1) * 5 - S.user.total_checkins); }
function nextAction() {
  const u = S.user, J = S.journey, undone = S.habits.find(h => !h.done_today);
  const show = () => undone ? { label: "Show up: " + undone.name, fn: () => startShowUp(undone.id) } : S.habits.length ? { label: "Done for today", off: true, note: "Come back tomorrow to keep the streak alive." } : { label: "Add a habit", fn: () => go("habits") };
  const build = kind => { const k = S.kinds[kind]; return u.level < k.lvl ? { label: "Locked", off: true, note: `${needShowUps(k)} more show-ups to unlock the ${k.name}.` } : { label: "Choose " + k.name, fn: () => pickBuild(kind) }; };
  if (!J.done) {
    const st = J.steps[J.index], map = {
      habit: { label: "Add a habit", fn: () => go("habits") }, showup: show(), grove: build("grove"), civic: build("hospital"), crew: { label: "Open Crew", fn: () => go("crew") },
      streak3: show(), streak7: show(), attack: { label: "Go to the World", fn: () => go("world") }, pop10: build("house"), market: build("market"), species: build("meadow"), palace: build("palace") };
    return { kind: "quest", step: st, act: map[st.id] || { label: "Go", fn: () => go(st.tab) } };
  }
  if (undone) return { kind: "daily", title: "Show up today", desc: "Keep your " + u.streak + "-day streak alive.", act: show() };
  if (u.chests > 0) return { kind: "daily", title: "A chest is waiting", desc: "Open it for coins, maybe a Streak Shield.", act: { label: "Open chest", fn: openChest } };
  if (u.bank >= 1) return { kind: "daily", title: "Coins are ready", desc: "Your market earned " + u.bank + " coins.", act: { label: "Collect " + u.bank, fn: collect } };
  if (!u.attacked_today) return { kind: "daily", title: "Attack a rival", desc: "Your army is ready. Take some land.", act: { label: "Go to the World", fn: () => go("world") } };
  return { kind: "done", title: "All done for today", desc: u.next_milestone ? `${u.next_milestone - u.streak} more days to your ${u.next_milestone}-day streak bonus.` : "You are a legend.", act: { label: "Build something", fn: () => pickBuild("grove") } };
}
function renderMission() {
  const J = S.journey, n = nextAction(), el = $("#mission"); el.className = "mission" + (n.kind === "done" ? " done" : "");
  const bar = J.done ? "" : `<div class="pbar">${J.steps.map((s, i) => `<i class="${s.done ? "on" : i === J.index ? "cur" : ""}"></i>`).join("")}</div>`;
  if (n.kind === "quest") {
    const st = n.step; el.innerHTML = `<div class="top"><span class="eb">QUEST ${J.index + 1} OF ${J.total}</span><span class="rw"><span class="coin">B</span>+${st.reward}${st.chest ? " + chest" : ""}</span></div>${bar}<h3>${esc(st.title)}</h3><p>${esc(st.desc)}${st.prog ? " <b>(" + esc(st.prog) + ")</b>" : ""}</p>${n.act.note ? `<p><b>${esc(n.act.note)}</b></p>` : ""}<button class="btn white go" ${n.act.off ? "disabled" : ""}>${esc(n.act.label)}</button><button class="lk" id="allq">See all quests</button>`;
    $("#allq").onclick = questList;
  } else { el.innerHTML = `<div class="top"><span class="eb">TODAY</span></div><h3>${esc(n.title)}</h3><p>${esc(n.desc)}</p><button class="btn white go" ${n.act.off ? "disabled" : ""}>${esc(n.act.label)}</button>`; }
  const g = $(".go", el); if (g && n.act.fn) g.onclick = n.act.fn;
}
function questList() {
  const J = S.journey; modal(`<h2>Quest path</h2><p class="muted">Finish quests for coins and chests. They teach you the whole game.</p><div class="steps">${J.steps.map((s, i) => `<div class="st ${s.done ? "done" : i === J.index ? "cur" : ""}"><i>${s.done ? "&#10003;" : i + 1}</i><div><b>${esc(s.title)}</b><small>${esc(s.desc)}</small></div><span class="r">+${s.reward}${s.chest ? " +chest" : ""}</span></div>`).join("")}</div><button class="btn primary" id="mx">Close</button>`); $("#mx").onclick = closeModal;
}
function renderAlerts() {
  const u = S.user, el = $("#alerts"), left = u.ends_in - (Date.now() - fetchedAt) / 1000, out = [];
  if (!u.simple && !u.checked_today && S.habits.length && u.streak > 0) out.push(`<button class="al red" data-a="show">Your ${u.streak}-day streak ends in ${fmtTime(left)}</button>`);
  if (u.chests > 0) out.push(`<button class="al gold" data-a="chest">${u.chests} chest${u.chests > 1 ? "s" : ""} to open</button>`);
  if (u.bank >= 1) out.push(`<button class="al green" data-a="collect">Collect ${u.bank} coins</button>`);
  el.innerHTML = out.join(""); $$("#alerts .al").forEach(b => b.onclick = () => ({ show: () => { const h = S.habits.find(h => !h.done_today); h && startShowUp(h.id); }, chest: openChest, collect: collect }[b.dataset.a])());
}
async function collect() { try { const r = await api("/collect", {}); setState(r.state); toast("Collected " + r.collected + " coins."); } catch (e) { toast(e.message); } }
function openChest() {
  if (!S.user.chests) return toast("No chest yet. Show up to earn one.");
  modal(`<div class="eyebrow">YOU EARNED A CHEST</div><div id="cc" class="shake"></div><button class="btn amber" id="co">Tap to open</button>`); $("#cc").appendChild(chestCanvas(false));
  $("#co").onclick = async () => {
    $("#co").disabled = true;
    try {
      const r = await api("/chest/open", {}); $("#cc").classList.remove("shake"); $("#cc").innerHTML = ""; $("#cc").appendChild(chestCanvas(true)); const col = { common: "#cfd3da", rare: "#4d8dff", epic: "#c08bff", legendary: "#f5b83d" }[r.tier];
      $("#mcard").querySelector(".eyebrow").innerHTML = `<span class="tier" style="color:${col}">${r.tier.toUpperCase()}</span>`; $("#co").outerHTML = `<div class="big" id="cn" style="color:${col}">+0</div><p class="muted">${r.shield ? "And a Streak Shield!" : "coins"}</p><button class="btn primary" id="mx">${S.user.chests > 1 ? "Open next" : "Nice"}</button>`;
      let k = 0; const iv = setInterval(() => { k += Math.max(1, Math.ceil(r.coins / 18)); if (k >= r.coins) { k = r.coins; clearInterval(iv); } $("#cn") && ($("#cn").textContent = "+" + k); }, 40);
      if (r.tier === "epic" || r.tier === "legendary") confetti(); setState(r.state); $("#mx").onclick = () => { closeModal(); if (S.user.chests > 0) openChest(); };
    } catch (e) { toast(e.message); closeModal(); }
  };
}

/* ------------------------------------------------------------ village UI */
function renderVillage() { if ($(".mapbtn")) $(".mapbtn").hidden = true; if (cv.width !== 320) { cv.width = 320; cv.height = 384; terrainFor = 0; }
  const u = S.user, V = S.village, un = u.unlocks;
  $("#stats").innerHTML = un.world ? `<div><small>ANIMALS</small><b>${V.pop}/${V.cap}</b></div><div><small>ARMY</small><b>${u.power}</b></div><div><small>LAND</small><b>${V.slots_used}/${V.slots_max}</b></div>`
    : `<div><small>ANIMALS</small><b>${V.pop}</b></div><div><small>THIS WEEK</small><b>${u.week_done}/${u.week_goal}</b></div><div><small>SHOW-UP DAYS</small><b>${u.show_days}</b></div>`;
  if (u.simple) renderToday(); else renderMission();
  renderAlerts();
  $("#buildwrap").hidden = !un.build; $("#dexwrap").hidden = !un.homes && !(u.simple && u.pet);
  $("#stats").hidden = u.simple && !un.build; $("#info").hidden = u.simple && !un.build;
  $("#dexttl").textContent = u.simple ? `Your collection: ${V.seen.length} of ${S.species.length}` : "Your animals";
  const cats = un.homes ? ["nature", "homes", ...(un.world ? ["civic"] : [])] : []; if (cats.length && !cats.includes(cat)) cat = "nature";
  $("#queue").innerHTML = V.queue.map((q, i) => { const cost = u.free_rush ? 0 : Math.ceil((q.need - q.work) / 2); return `<div class="q"><b>${esc(S.kinds[q.kind].name)}</b> <span class="muted">your animals are building it: ${Math.floor(q.work / q.need * 100)}%</span><div class="bar"><i style="width:${q.work / q.need * 100}%"></i></div>${i === 0 ? `<button class="btn amber rush">${cost === 0 ? "Finish now (free this time)" : "Finish now for " + cost + " coins"}</button>` : ""}</div>`; }).join("");
  const rb = $(".rush"); if (rb) rb.onclick = async () => { try { setState(await api("/rush", {})); toast("Done!"); } catch (e) { toast(e.message); } };
  $("#cats").hidden = !cats.length; $("#cats").style.gridTemplateColumns = `repeat(${Math.max(1, cats.length)},1fr)`;
  $("#cats").innerHTML = cats.map(c => `<button data-c="${c}" class="${cat === c ? "on" : ""}">${{ nature: "Animals", homes: "Homes", civic: "City" }[c]}</button>`).join("");
  $$("#cats button").forEach(b => b.onclick = () => { cat = b.dataset.c; sel = null; renderVillage(); });
  $("#cards").innerHTML = ""; Object.entries(S.kinds).filter(([id, k]) => cats.length ? k.cat === cat && allowedKind(id) : allowedKind(id)).forEach(([id, k]) => {
    const locked = u.level < k.lvl, d = document.createElement("div"); d.className = "bc" + (sel === id ? " sel" : "") + (locked ? " lock" : "");
    d.appendChild(iconCanvas(id)); d.insertAdjacentHTML("beforeend", `<b>${k.name}</b><small class="d">${k.desc}</small>` + (locked ? `<small>Level ${k.lvl}</small>` : `<span class="price ${u.coins < k.cost ? "no" : ""}">${k.cost}</span>`));
    d.onclick = () => { sel = sel === id ? null : id; renderVillage(); }; $("#cards").appendChild(d);
  });
  const bd = $("#bdetail"); bd.innerHTML = "";
  if (sel) {
    const k = S.kinds[sel], locked = u.level < k.lvl, full = V.slots_used >= V.slots_max, poor = u.coins < k.cost;
    const why = locked ? `Locked: ${needShowUps(k)} more show-ups to reach level ${k.lvl}.` : full ? "No land left. Buy land below." : poor ? `You need ${k.cost - u.coins} more coins. Coins come from showing up.` : "";
    bd.innerHTML = `<div class="bd"><h3>${esc(k.name)}</h3><p>${esc(k.desc)}.${k.cat === "civic" ? " Your animals build it by themselves." : ""}</p>${why ? `<p><b>${esc(why)}</b></p>` : ""}<button class="btn primary" id="bgo" ${why ? "disabled" : ""}>Build for ${k.cost} coins</button></div>`;
    $("#bgo").onclick = async () => { const kind = sel; try { const n = await api("/build", { kind }); const all = [...n.village.buildings, ...n.village.queue]; const nw = all.reduce((a, b) => b.id > a.id ? b : a); flash = { id: nw.id, until: Date.now() + 4000 }; selected = null; sel = null; setState(n); $("#village").scrollIntoView({ behavior: "smooth", block: "center" }); const spn = S.kinds[kind].species; toast(spn ? `${S.kinds[kind].name} built. A ${SPNAME[spn] || spn} came out!` + (n.village.pop >= n.village.cap ? " (Homes full: build a House for more.)" : "") : "Placed " + S.kinds[kind].name + "."); } catch (e) { toast(e.message); } };
  }
  const lb = $("#landbox"); if (!un.world) lb.innerHTML = ""; else lb.innerHTML = `<div class="card"><div class="h"><div style="flex:1"><b>Land: ${V.slots_used} of ${V.slots_max} spots used</b><div class="muted">More land means more buildings and more army power. You can also win land in the World.</div></div><button class="btn amber" id="bl">${u.land_cost} coins</button></div></div>`;
  if ($("#bl")) $("#bl").onclick = async () => { try { setState(await api("/land", {})); toast("+1 land."); } catch (e) { toast(e.message); } };
  $("#dex").innerHTML = ""; S.species.forEach(sp => { const on = V.seen.includes(sp), d = document.createElement("div"); d.className = "dx" + (on ? " on" : ""); d.appendChild(spriteCanvas(sp, 48, !on)); d.insertAdjacentHTML("beforeend", on ? `${SPNAME[sp]} x${V.animals[sp] || 0}` : "???"); if (u.simple && S.rarity) d.style.borderColor = on ? RCOL[S.rarity[sp]] : ""; $("#dex").appendChild(d); });
  const dv = $("#devbox");
  dv.innerHTML = u.test_mode && u.simple ? `<div class="devbox"><b>Test mode</b>Pretend you showed up one more day, to see what unlocks next.<button class="btn" id="devday">+1 show-up day</button></div>` : "";
  if ($("#devday")) $("#devday").onclick = async () => { try { setState(await api("/dev/day", {})); toast("Added a show-up day. You now have " + S.user.show_days + "."); } catch (e) { toast(e.message); } };
  syncAnimals();
}

/* ------------------------------------------------------------ habits */
function habitIcon(kind) { const c = document.createElement("canvas"); c.width = c.height = 32; c.className = "ico"; const x = c.getContext("2d"); x.fillStyle = "#122a55"; x.fillRect(0, 0, 32, 32);
  if (kind === "gym") { R(x, 0, 0, 3, 7, 10, 2, "#cfd3da"); R(x, 0, 0, 2, 4, 2, 8, "#fff"); R(x, 0, 0, 12, 4, 2, 8, "#fff"); R(x, 0, 0, 4, 5, 1, 6, "#9aa0a8"); R(x, 0, 0, 11, 5, 1, 6, "#9aa0a8"); }
  else if (kind === "book") { R(x, 0, 0, 3, 3, 5, 10, "#f5b83d"); R(x, 0, 0, 8, 3, 5, 10, "#e0a12a"); R(x, 0, 0, 4, 5, 3, 1, "#fff2c4"); R(x, 0, 0, 9, 5, 3, 1, "#fff2c4"); R(x, 0, 0, 4, 8, 3, 1, "#fff2c4"); R(x, 0, 0, 9, 8, 3, 1, "#fff2c4"); }
  else if (kind === "walk") { R(x, 0, 0, 3, 3, 3, 7, "#3ddc84"); R(x, 0, 0, 2, 10, 5, 2, "#3ddc84"); R(x, 0, 0, 9, 5, 3, 7, "#3ddc84"); R(x, 0, 0, 8, 12, 5, 2, "#2aa862"); }
  else if (kind === "read") { R(x, 0, 0, 2, 4, 6, 9, "#3d7be0"); R(x, 0, 0, 8, 4, 6, 9, "#4d8dff"); R(x, 0, 0, 3, 5, 4, 7, "#fff"); R(x, 0, 0, 9, 5, 4, 7, "#fff"); R(x, 0, 0, 4, 7, 2, 1, "#9aa0a8"); R(x, 0, 0, 10, 7, 2, 1, "#9aa0a8"); R(x, 0, 0, 4, 9, 2, 1, "#9aa0a8"); R(x, 0, 0, 10, 9, 2, 1, "#9aa0a8"); }
  else if (kind === "sleep") { R(x, 0, 0, 5, 3, 6, 10, "#f5d76e"); R(x, 0, 0, 8, 3, 4, 8, "#122a55"); R(x, 0, 0, 11, 2, 3, 1, "#fff"); R(x, 0, 0, 12, 3, 1, 1, "#fff"); R(x, 0, 0, 11, 4, 3, 1, "#fff"); }
  else if (kind === "lang") { R(x, 0, 0, 2, 3, 9, 6, "#3ddc84"); R(x, 0, 0, 3, 9, 2, 2, "#3ddc84"); R(x, 0, 0, 7, 7, 7, 5, "#f5b83d"); R(x, 0, 0, 11, 12, 2, 2, "#f5b83d"); R(x, 0, 0, 4, 5, 5, 1, "#06220f"); R(x, 0, 0, 9, 9, 3, 1, "#3a2a05"); }
  else if (kind === "phone") { R(x, 0, 0, 5, 2, 6, 12, "#cfd3da"); R(x, 0, 0, 6, 3, 4, 9, "#1d1f24"); R(x, 0, 0, 7, 13, 2, 1, "#1d1f24"); R(x, 0, 0, 2, 7, 12, 2, "#ff5b5b"); }
  else if (ICON_EXTRA[kind]) ICON_EXTRA[kind](x);
  else { R(x, 0, 0, 7, 3, 2, 7, "#fff"); R(x, 0, 0, 7, 12, 2, 2, "#fff"); }
  c.style.imageRendering = "pixelated"; return c; }
const DAYS = "MTWTFSS";
/* ------------------------------------------------------------ core habit tracking: Today list, habit page, edit, mood, log yesterday */
const MOODS = ["", "\u{1F62B}", "\u{1F615}", "\u{1F610}", "\u{1F642}", "\u{1F929}"], MOOD_NAME = ["", "Awful", "Meh", "Okay", "Good", "Great"];
const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], ICON_LIST = ["gym", "walk", "water", "veggies", "sleep", "wake", "book", "read", "lang", "skill", "meditate", "phone", "journal", "tidy", "call", "other"];
let habitView = null, hpData = null, hpSig = "", calMonth = null;
function schedText(h) { if (h.days_mask) { const d = WD.filter((_, i) => h.days_mask >> i & 1); return d.length === 7 ? "Every day" : d.join(", "); } return h.days_week === 7 ? "Every day" : h.days_week + " days a week"; }
function habitSub(h) {
  if (h.paused) return "Paused";
  const a = h.done_today ? "Done today" : h.skipped_today ? "Skipped today" : h.due_today ? (h.remind ? "Due today, " + h.remind : "Due today") : h.days_mask ? "Not scheduled today" : "Weekly goal reached";
  return a + " · " + Math.min(h.week_done, 99) + "/" + h.days_week + " this week";
}
function weekPips(h) { return `<div class="pips">${h.week.map((v, i) => `<i class="${v === 1 ? "on" : v === -1 ? "fut" : ""}${h.days_mask && !(h.days_mask >> i & 1) ? " off" : ""}">${"MTWTFSS"[i]}</i>`).join("")}</div>`; }
function habitRow(h) {
  return `<div class="hrow${h.done_today ? " done" : ""}${h.paused ? " paused" : ""}" data-h="${h.id}"><span class="hi" data-i="${h.icon}"></span>
    <div class="hm"><b>${esc(h.name)}</b><small>${esc(habitSub(h))}</small>${weekPips(h)}</div>
    ${h.paused ? `<span class="chev">&rsaquo;</span>` : `<button class="hcheck${h.done_today ? " on" : ""}" data-c="${h.id}" aria-label="${h.done_today ? "Done. How did it go?" : "Check in"}">${h.done_today ? (h.mood_today ? MOODS[h.mood_today] : "&#10003;") : h.skipped_today ? "&ndash;" : ""}</button>`}</div>`;
}
function openHabit(id) { habitView = id; hpSig = ""; calMonth = null; renderHabits(); window.scrollTo(0, 0); }
function renderHabitsSimple() {
  if (habitView && S.habits.some(h => h.id === habitView)) return renderHabitPage(habitView);
  habitView = null;
  const el = $("#tab-habits"), u = S.user, act = S.habits.filter(h => !h.paused), due = act.filter(h => h.due_today), done = due.filter(h => h.done_today).length;
  const dateStr = new Date(S.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }), pct = due.length ? Math.round(done / due.length * 100) : 100;
  el.innerHTML = `<div class="today-head"><div><div class="eyebrow">TODAY</div><h2 class="th">${esc(dateStr)}</h2>
      <div class="muted">${due.length ? (done === due.length ? "All done. Nice work!" : `${done} of ${due.length} done`) : "Nothing due today"}${u.week_streak ? ` · ${u.week_streak} week${u.week_streak > 1 ? "s" : ""} in a row` : ""}</div></div>
      <div class="ring" style="--p:${pct}"><b>${done}<small>/${due.length}</small></b></div></div>`;
  const group = (t, l) => l.length ? `<div class="hgroup"><div class="hgt">${t}</div>${l.map(habitRow).join("")}</div>` : "";
  if (reviewDue()) el.insertAdjacentHTML("beforeend", `<button class="rvcard" id="rvopen"><span>&#128197;</span><div><b>Your weekly review is ready</b><small>See how last week went</small></div><b>&rsaquo;</b></button>`);
  el.insertAdjacentHTML("beforeend", group("TO DO", due.filter(h => !h.done_today && !h.skipped_today)) + group("DONE TODAY", due.filter(h => h.done_today || h.skipped_today)) + group("NOT DUE TODAY", act.filter(h => !h.due_today)) + group("PAUSED", S.habits.filter(h => h.paused)));
  el.insertAdjacentHTML("beforeend", S.habits.length < S.max_habits ? `<button class="btn" id="addh">+ New habit <small class="muted">(${S.habits.length} of ${S.max_habits})</small></button>` : ``);
  $$("#tab-habits .hi").forEach(e => e.replaceWith(habitIcon(e.dataset.i))); maybeTour("today");
  $$("#tab-habits .hrow").forEach(r => r.onclick = () => openHabit(+r.dataset.h));
  $$("#tab-habits .hcheck").forEach(b => b.onclick = e => { e.stopPropagation(); const h = S.habits.find(x => x.id === +b.dataset.c); SFX.tap(); if (h.done_today) moodSheet(h.checkin_today, { mood: h.mood_today }); else showUpFor(h); });
  if ($("#rvopen")) $("#rvopen").onclick = () => showReview();
  if ($("#addh")) $("#addh").onclick = () => S.habits.length < S.max_habits ? onboard(1) : proTease();
}
function fmtMin(m) { return !m ? "0m" : m < 60 ? m + "m" : Math.floor(m / 60) + "h" + (m % 60 ? " " + m % 60 + "m" : ""); }
function niceDay(d) { return new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); }
async function renderHabitPage(hid) {
  const el = $("#tab-habits"), h = S.habits.find(x => x.id === hid), sig = JSON.stringify(h) + S.day;
  if (sig === hpSig && hpData && hpData.habit.id === hid) return;  // nothing changed: keep scroll position and calendar month
  if (!hpData || hpData.habit.id !== hid) el.innerHTML = `<div class="spin" style="margin:40px auto"></div>`;
  let d; try { d = await api("/habit/" + hid); } catch (e) { habitView = null; return renderHabitsSimple(); }
  if (habitView !== hid || tab !== "habits") return;
  hpData = d; hpSig = sig; const st = d.stats;
  if (!calMonth) { const t = new Date(d.today + "T12:00:00"); calMonth = new Date(t.getFullYear(), t.getMonth(), 1); }
  const action = h.paused ? `<button class="btn amber" id="hres">Resume this habit</button>`
    : h.skipped_today ? `<div class="donebox sk"><b>Skipped today</b><button class="tinyl" id="hgo">Did it after all? Check in</button></div>`
    : h.done_today ? `<div class="donebox"><b>&#10003; Done today</b>${h.mood_today ? `<span>${MOODS[h.mood_today]} ${MOOD_NAME[h.mood_today]}</span>` : `<button class="tinyl" id="hmood">How did it go?</button>`}</div>`
    : `<button class="btn amber big" id="hgo">Check in</button>`;
  el.innerHTML = `<div class="hp-top"><button class="back">&lsaquo; Today</button><button class="editb">Edit</button></div>
    <div class="hp-head"><span class="hi" data-i="${h.icon}"></span><div><h2>${esc(h.name)}</h2><div class="muted">${esc(schedText(h))}${h.remind ? " · reminder " + h.remind : ""}${h.paused ? " · paused" : ""}</div></div></div>
    ${action}${d.late_ok && !h.paused ? `<button class="latebtn" id="hlate">Forgot to log yesterday? <b>Log it</b></button>` : ""}
    <div class="tiles">
      <div><small>WEEK STREAK</small><b>${st.week_streak}</b><span>best ${st.best_week_streak}</span></div>
      <div><small>THIS MONTH</small><b>${st.month_rate}%</b><span>${st.month_done} of ${st.month_due} days</span></div>
      <div><small>THIS WEEK</small><b>${Math.min(h.week_done, 99)}/${h.days_week}</b><span>${h.week_done >= h.days_week ? "goal hit!" : (h.days_week - h.week_done) + " to go"}</span></div>
      <div><small>MOOD</small><b>${st.avg_mood ? MOODS[Math.round(st.avg_mood)] : "–"}</b><span>${st.avg_mood ? "average " + st.avg_mood : "not rated yet"}</span></div>
    </div>
    <div class="card calcard" id="cal"></div>
    <div class="card"><div class="eyebrow">JOURNAL</div><div class="journal">${d.entries.length ? d.entries.slice(0, 40).map((e, ix) => `<button class="jent${e.skip ? " skip" : ""}" data-e="${ix}">
      <div class="jd"><b>${esc(niceDay(e.day))}</b><span>${e.skip ? "Skipped" : e.late ? "Logged the next day" : e.mode === "check" ? "Checked in" + (e.audience === "public" ? " \u00b7 \u{1F30D}" : e.audience === "friends" ? " \u00b7 \u{1F465}" : "") : e.mode === "timer" ? "Focus timer, " + e.minutes + " min" : e.tiny ? "Tiny version" : "Photo"}</span></div>
      <div class="jm">${e.mood ? MOODS[e.mood] + (e.sticker ? esc(e.sticker) : "") : `<span class="jadd">+</span>`}</div>${e.note ? `<p>${esc(e.note)}</p>` : ""}${e.photo ? `<span class="jp" data-r="${e.id}"></span>` : ""}</button>`).join("") : `<p class="muted">Nothing yet. Your check-ins, moods and notes will show up here.</p>`}</div></div>`;
  $$("#tab-habits .hi").forEach(e => e.replaceWith(habitIcon(e.dataset.i)));
  drawCal();
  $(".back", el).onclick = () => { habitView = null; hpData = null; renderHabits(); window.scrollTo(0, 0); };
  $(".editb", el).onclick = () => editHabit(hid);
  if ($("#hgo")) $("#hgo").onclick = () => showUpFor(h);
  if ($("#hother")) $("#hother").onclick = otherWays;
  if ($("#hres")) $("#hres").onclick = () => habitEdit({ id: hid, paused: false }, "Welcome back! The habit is active again.");
  if ($("#hmood")) $("#hmood").onclick = () => moodSheet(h.checkin_today, {});
  if ($("#hlate")) $("#hlate").onclick = () => lateLog(h);
  $$("#tab-habits .jent").forEach(b => b.onclick = () => { const e = d.entries[+b.dataset.e]; if (!e.skip) moodSheet(e.id, e); });
  $$("#tab-habits .jp").forEach(async s => { try { const r = await fetch("/api/proof/" + s.dataset.r, { headers: { Authorization: "Bearer " + TOKEN } }); if (r.ok) { const i = new Image(); i.src = URL.createObjectURL(await r.blob()); i.className = "jimg"; s.replaceWith(i); } } catch (e) {} });
}
function drawCal() {
  const d = hpData, h = d.habit, box = $("#cal"); if (!box) return;
  const by = {}; d.entries.forEach(e => by[e.day] = e);
  const y = calMonth.getFullYear(), m = calMonth.getMonth(), first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate(), lead = (first.getDay() + 6) % 7;
  const iso = dd => `${y}-${String(m + 1).padStart(2, "0")}-${String(dd).padStart(2, "0")}`, created = new Date((h.created || 0) * 1000).toISOString().slice(0, 10);
  let cells = Array.from({ length: lead }, () => `<i class="pad"></i>`).join("");
  for (let k = 1; k <= days; k++) {
    const day = iso(k), e = by[day], wd = (lead + k - 1) % 7, sched = !h.days_mask || (h.days_mask >> wd & 1), fut = day > d.today, missed = !e && !fut && sched && h.days_mask && day >= created && day < d.today;
    cells += `<i class="${e ? (e.skip ? "skipd" : e.late ? "late" : "done") : ""}${fut ? " fut" : ""}${day === d.today ? " today" : ""}${missed ? " miss" : ""}${!sched ? " off" : ""}"><span>${k}</span>${e && e.mood ? `<em>${MOODS[e.mood]}</em>` : ""}</i>`;
  }
  const done = Object.keys(by).filter(k => k.startsWith(iso(1).slice(0, 7)) && !by[k].skip).length;
  box.innerHTML = `<div class="calh"><button id="cprev">&lsaquo;</button><b>${first.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</b><button id="cnext">&rsaquo;</button></div>
    <div class="calg">${"MTWTFSS".split("").map(c => `<i class="hd">${c}</i>`).join("")}${cells}</div>
    <div class="calf"><span><i class="done"></i>Done</span><span><i class="late"></i>Logged late</span>${h.days_mask ? `<span><i class="miss"></i>Missed</span>` : ""}<b>${done} day${done === 1 ? "" : "s"} this month</b></div>`;
  $("#cprev").onclick = () => { calMonth = new Date(y, m - 1, 1); drawCal(); };
  $("#cnext").onclick = () => { calMonth = new Date(y, m + 1, 1); drawCal(); };
}
async function habitEdit(body, msg) { try { quietState = true; setState(await api("/habit/edit", body)); quietState = false; hpSig = ""; renderHabits(); if (msg) toast(msg); return true; } catch (e) { quietState = false; toast(e.message); return false; } }
function editHabit(hid) {
  const h = S.habits.find(x => x.id === hid); const dr = { name: h.name, icon: h.icon, tiny: h.tiny, remind: h.remind, mode: h.days_mask ? "days" : "week", mask: h.days_mask || 0, dw: h.days_week };
  const draw = () => {
    modal(`<div class="ob edit"><div class="eyebrow" style="text-align:center">EDIT HABIT</div>
      <label>NAME</label><input id="en" maxlength="30" value="${esc(dr.name)}">
      <label>ICON</label><div class="iconpick">${ICON_LIST.map(i => `<button data-i="${i}" class="${i === dr.icon ? "on" : ""}"><span class="hi" data-i="${i}"></span></button>`).join("")}</div>
      <label>SCHEDULE</label><div class="seg"><button data-m="week" class="${dr.mode === "week" ? "on" : ""}">Days per week</button><button data-m="days" class="${dr.mode === "days" ? "on" : ""}">Specific days</button></div>
      ${dr.mode === "week" ? `<div class="chips" id="edw">${[1, 2, 3, 4, 5, 6, 7].map(n => `<button data-n="${n}" class="${dr.dw === n ? "on" : ""}">${n}</button>`).join("")}</div><p class="sub2">Any ${dr.dw} day${dr.dw > 1 ? "s" : ""} a week. It stops showing as due once you hit the goal.</p>`
        : `<div class="chips" id="edd">${WD.map((w, i) => `<button data-b="${i}" class="${dr.mask >> i & 1 ? "on" : ""}">${w.slice(0, 2)}</button>`).join("")}</div><p class="sub2">It's due only on these days.</p>`}
      <label>REMINDER</label><div class="inline"><input id="er" type="time" value="${esc(dr.remind)}"><button class="btn" id="erx">None</button></div>
      <label>TINY VERSION (FOR BAD DAYS)</label><input id="et" maxlength="60" value="${esc(dr.tiny)}" placeholder="e.g. Read 1 page">
      <button class="btn amber" id="esave">Save changes</button>
      <div class="row"><button class="btn" id="epause">${h.paused ? "Resume" : "Pause"}</button><button class="btn red" id="edel">Delete</button></div>
      <button class="tinyl" id="ex" style="text-align:center">Cancel</button></div>`);
    $$(".iconpick .hi").forEach(e => e.replaceWith(habitIcon(e.dataset.i)));
    const keep = () => { dr.name = $("#en").value; dr.tiny = $("#et").value; dr.remind = $("#er").value; };
    $$(".iconpick button").forEach(b => b.onclick = () => { keep(); dr.icon = b.dataset.i; draw(); });
    $$(".edit .seg button").forEach(b => b.onclick = () => { keep(); dr.mode = b.dataset.m; if (dr.mode === "days" && !dr.mask) dr.mask = 1 | 4 | 16; draw(); });
    $$("#edw button").forEach(b => b.onclick = () => { keep(); dr.dw = +b.dataset.n; draw(); });
    $$("#edd button").forEach(b => b.onclick = () => { keep(); dr.mask ^= 1 << +b.dataset.b; draw(); });
    $("#erx").onclick = () => { $("#er").value = ""; };
    $("#esave").onclick = async () => {
      keep(); if (dr.mode === "days" && !dr.mask) return toast("Pick at least one day.");
      const body = { id: hid, name: dr.name, icon: dr.icon, tiny: dr.tiny, remind: dr.remind, days_mask: dr.mode === "days" ? dr.mask : 0 }; if (dr.mode === "week") body.days_week = dr.dw;
      if (await habitEdit(body)) { closeModal(); toast("Saved."); if (dr.remind) askNotify(); }
    };
    $("#epause").onclick = async () => { if (await habitEdit({ id: hid, paused: !h.paused }, h.paused ? "Resumed." : "Paused. It won't count against your week.")) closeModal(); };
    $("#edel").onclick = () => {
      modal(`<div class="ob" style="text-align:center"><h2>Delete ${esc(h.name)}?</h2><p class="sub2">Its page, calendar and journal go away. Your animals, coins and show-up days stay. If you just need a break, pause it instead.</p>
        <button class="btn red" id="dyes">Delete it</button><button class="btn" id="dno">Keep it</button></div>`);
      $("#dno").onclick = draw;
      $("#dyes").onclick = async () => { try { quietState = true; setState(await api("/habit/delete", { id: hid })); quietState = false; habitView = null; hpData = null; closeModal(); renderHabits(); toast("Deleted."); } catch (e) { quietState = false; toast(e.message); } };
    };
    $("#ex").onclick = closeModal;
  };
  draw();
}
function moodSheet(cid, cur = {}, done) {
  if (!cid) return; let mood = cur.mood || 0;
  const draw = () => {
    modal(`<div class="ob" style="text-align:center"><div class="eyebrow">CHECK-IN</div><h2>How did it go?</h2>
      <div class="moods">${[1, 2, 3, 4, 5].map(k => `<button data-m="${k}" class="${mood === k ? "on" : ""}"><b>${MOODS[k]}</b>${MOOD_NAME[k]}</button>`).join("")}</div>
      <textarea id="mnote" maxlength="280" placeholder="Add a note (optional): what went well, what was hard...">${esc(cur.note || "")}</textarea>
      <button class="btn amber" id="msave">Save</button><button class="btn" id="mx">Skip</button></div>`);
    $$(".moods button").forEach(b => b.onclick = () => { cur.note = $("#mnote").value; mood = +b.dataset.m; SFX.tap(); draw(); });
    $("#msave").onclick = async () => { try { quietState = true; const r = await api("/checkin/mood", { id: cid, mood, note: $("#mnote").value }); setState(r.state); quietState = false; hpSig = ""; closeModal(); renderHabits(); toast("Saved to your journal."); if (done) done(); } catch (e) { quietState = false; toast(e.message); } };
    $("#mx").onclick = () => { closeModal(); if (done) done(); };
  };
  draw();
}
function moodRowHTML() { return `<div class="moodq"><div class="muted">How did it go?</div><div class="moods sm">${[1, 2, 3, 4, 5].map(k => `<button data-m="${k}"><b>${MOODS[k]}</b>${MOOD_NAME[k]}</button>`).join("")}</div></div>`; }
function wireMoodRow(cid) {
  $$(".moodq .moods button").forEach(b => b.onclick = async () => {
    $$(".moodq .moods button").forEach(x => x.classList.toggle("on", x === b)); SFX.tap();
    try { quietState = true; const r = await api("/checkin/mood", { id: cid, mood: +b.dataset.m }); setState(r.state); quietState = false; hpSig = "";
      $(".moodq .muted").innerHTML = `Saved: ${MOOD_NAME[+b.dataset.m]}. <button class="tinyl" id="mnoteadd">Add a note</button>`; $("#mnoteadd").onclick = () => moodSheet(cid, { mood: +b.dataset.m }); } catch (e) { quietState = false; }
  });
}
function lateLog(h) {
  let mood = 0;
  const draw = () => { modal(`<div class="ob" style="text-align:center"><div class="eyebrow">LOG YESTERDAY</div><h2>Did you do it yesterday?</h2>
    <p class="sub2">If you did <b>${esc(h.name)}</b> yesterday but forgot to log it, add it now. It counts for your streak and week. With no proof it gives fewer coins and no egg, and you can do this once a week.</p>
    <div class="moods sm">${[1, 2, 3, 4, 5].map(k => `<button data-m="${k}" class="${mood === k ? "on" : ""}"><b>${MOODS[k]}</b>${MOOD_NAME[k]}</button>`).join("")}</div>
    <button class="btn amber" id="lyes">Yes, I did it</button><button class="btn" id="lno">Cancel</button></div>`);
    $$(".moods button").forEach(b => b.onclick = () => { mood = +b.dataset.m; draw(); });
    $("#lno").onclick = closeModal;
    $("#lyes").onclick = async () => { try { quietState = true; const r = await api("/checkin/late", { habit_id: h.id, mood }); setState(r.state); quietState = false; hpSig = ""; closeModal(); renderHabits(); if (r.farm) farmReward(r, { late: true }); else toast("Logged for yesterday. +" + r.coins + " coins"); } catch (e) { quietState = false; toast(e.message); } };
  };
  draw();
}
/* reminders: a notification at the habit's time while the app is open or installed (push to a closed app needs server push, not set up) */
function askNotify() { try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch (e) {} }
function checkReminders() {
  if (!S || !S.user.simple) return; const t = new Date(), hm = String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0");
  S.habits.filter(h => h.remind === hm && h.due_today && !h.done_today && !h.paused).forEach(h => {
    const key = "showup_rem_" + h.id + "_" + S.day; try { if (localStorage.getItem(key)) return; localStorage.setItem(key, "1"); } catch (e) {}
    const body = `Time for ${h.name}. ${S.user.pet_name || "Your buddy"} is waiting!`;
    toast("⏰ " + body, 6000);
    try { if ("Notification" in window && Notification.permission === "granted") { if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification("HABITat", { body, icon: "icon-192.png" })); else new Notification("HABITat", { body, icon: "icon-192.png" }); } } catch (e) {}
  });
}
setInterval(checkReminders, 20000);

function renderHabits() {
  if (S.user.simple) return renderHabitsSimple();
  const el = $("#tab-habits"), u = S.user; el.innerHTML = "";
  el.insertAdjacentHTML("beforeend", `<div class="stats"><div><small>STREAK</small><b>${u.streak} ${u.streak === 1 ? 'day' : 'days'}</b></div><div><small>ARMY</small><b>${u.power}</b></div><div><small>LEVEL</small><b>${u.level}</b></div></div>`);
  if (S.mode === "demo") el.insertAdjacentHTML("beforeend", `<p class="note"><b>Demo verification:</b> the server has no AI key, so any new photo is accepted.</p>`);
  S.habits.forEach(h => {
    const c = document.createElement("div"); c.className = "card" + (h.done_today ? "" : " hot");
    c.innerHTML = `<div class="h"><span class="hi"></span><div style="flex:1"><h3>${esc(h.name)}</h3><div class="muted">Worth ${u.reward_base} coins, +2% per streak day</div></div><div><span class="fl" style="display:inline-block;vertical-align:middle"></span> <b style="font-family:var(--fp);font-size:17px">${h.streak}</b></div></div>
      <div class="dots">${h.week.map((v, i) => `<span class="dot ${v === 1 ? "on" : v === -1 ? "f" : ""}">${v === 1 ? "&#10003;" : DAYS[i]}</span>`).join("")}</div>
      ${h.done_today ? `<span class="verified">Done today</span>` : `<button class="btn white show" data-h="${h.id}">SHOW UP (take a photo)</button><div class="muted">A fresh photo as proof. The same photo can't be reused.</div>`}`;
    c.querySelector(".hi").replaceWith(habitIcon(h.icon)); el.appendChild(c);
  });
  $$("#tab-habits .show").forEach(b => b.onclick = () => startShowUp(+b.dataset.h));
  if (S.habits.length < S.max_habits) el.insertAdjacentHTML("beforeend", `<div class="card"><h3>Add a habit</h3><div class="row2">${[["Gym visit", "gym"], ["Study sprint (20 min)", "book"], ["15-min walk", "walk"]].map(([n, i]) => `<button class="chip preset" data-n="${n}" data-i="${i}">${n}</button>`).join("")}</div><div class="inline"><input id="hn" maxlength="30" placeholder="Or type your own"><button class="btn primary" id="hadd">Add</button></div><div class="muted">Pick something a photo can prove. You can have ${S.max_habits} habits.</div></div>`);
  $$("#tab-habits .preset").forEach(b => b.onclick = () => addHabit(b.dataset.n, b.dataset.i)); const add = $("#hadd"); if (add) add.onclick = () => addHabit($("#hn").value, "other");
  const nm = u.next_milestone; el.insertAdjacentHTML("beforeend", `<div class="card"><div class="eyebrow">STREAK SHIELD</div><h3>${u.shields} of 2 shields</h3><div class="muted">Miss one day and a shield saves your streak automatically (if your streak was at least 2). You can also find them in chests.</div><button class="btn amber" id="bs" ${u.shields >= 2 ? "disabled" : ""}>Buy a shield for ${u.shield_cost} coins</button>${nm ? `<div class="muted">Next streak bonus: day ${nm}, with a free chest and ${nm * 5} coins.</div>` : ""}</div>`);
  $("#bs").onclick = async () => { try { setState(await api("/shield", {})); toast("Shield added."); } catch (e) { toast(e.message); } };
  el.insertAdjacentHTML("beforeend", `<div class="card"><div class="eyebrow">LAST 5 WEEKS</div><div class="heat">${S.heatmap.map(n => `<i class="${n === 0 ? "" : n >= 2 ? "b" : "a"}"></i>`).join("")}</div></div>`);
}
async function addHabit(name, icon) { try { setState(await api("/habit", { name, icon })); } catch (e) { toast(e.message); } }
function startShowUp(id, tiny = false) { pendingHabit = id; pendingTiny = !!tiny; $("#cam").value = ""; $("#cam").click(); }
function shrink(file, max = 720) {
  return new Promise((res, rej) => { const img = new Image(), url = URL.createObjectURL(file); img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", .82)); }; img.onerror = () => rej(new Error("Could not read that photo.")); img.src = url; });
}
$("#cam").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f || !pendingHabit) return;
  if (compose) { try { compose.image = await shrink(f); } catch (er) { toast(er.message); } drawCompose(); return; }
  modal(`<div class="spin"></div><h2>Checking...</h2><p class="muted">${S.mode === "ai" ? "AI is looking at your photo." : "Demo check."}</p>`);
  try {
    const before = S; const r = await api("/checkin", { habit_id: pendingHabit, image: await shrink(f), tiny: pendingTiny });
    if (!r.ok) { modal(`<h2 class="bad">Not verified</h2><p>${esc(r.reason)}</p><button class="btn primary" id="mx">Try again</button>`); $("#mx").onclick = closeModal; return; }
    const oldJ = prevJourney, oldLv = prevLevel; prevJourney = -1; prevLevel = 0; quietState = true; setState(r.state); quietState = false; prevJourney = r.state.journey.index; prevLevel = r.state.user.level;
    if (r.state.user.simple) { simpleVerified(r, newUnlocks(before, r.state)); return; }
    confetti(28);
    modal(`<h2 class="good">Verified</h2><div id="na"></div><p><b>+${r.coins} coins</b> and a new ${SPNAME[r.new_animal]} joined your village.</p>${r.milestone ? `<p class="good"><b>${r.milestone.days}-day streak bonus: +${r.milestone.coins} coins and a chest!</b></p>` : ""}<p class="muted">${r.state.user.streak}-day streak. ${r.chest ? "You earned a chest." : ""}</p>${r.state.journey.index > oldJ && oldJ >= 0 ? `<p class="good">Quest done: ${esc(r.state.journey.steps[oldJ].title)}</p>` : ""}${r.state.user.level > oldLv && oldLv ? `<p class="good"><b>Level ${r.state.user.level}!</b></p>` : ""}<button class="btn amber" id="mc" ${r.state.user.chests ? "" : "hidden"}>Open chest</button><button class="btn primary" id="mx">Back to the village</button>`);
    $("#na").appendChild(spriteCanvas(r.new_animal, 96)); $("#mx").onclick = () => { closeModal(); go("village"); }; $("#mc").onclick = openChest;
  } catch (er) { modal(`<h2 class="bad">Couldn't check</h2><p>${esc(er.message)}</p><button class="btn" id="mx">Close</button>`); $("#mx").onclick = closeModal; }
});

/* ------------------------------------------------------------ world */
const BOTCOL = { "Red Fox Clan": "#b84040", "Tiger Tribe": "#c98a2e", "Owl Order": "#7d5fb5", "Sleepy Sloths": "#6f8f5a" };
function hashSeed(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function drawWorldMap(players) {
  const W = 120, H = 80, off = document.createElement("canvas"); off.width = W; off.height = H; const x = off.getContext("2d"), img = x.createImageData(W, H);
  const cells = players.map(p => { const r = rng(hashSeed(p.username)); return { p, x: 12 + r() * (W - 24), y: 10 + r() * (H - 20), col: p.me ? "#3f6fc4" : BOTCOL[p.username] || "#2f9d9d" }; });
  const own = new Int16Array(W * H); const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let best = 0, bd = 1e9; cells.forEach((c, k) => { const d = (i - c.x) ** 2 + (j - c.y) ** 2 - c.p.land * 22; if (d < bd) { bd = d; best = k; } }); own[j * W + i] = best; }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = own[j * W + i], edge = (i + 1 < W && own[j * W + i + 1] !== k) || (j + 1 < H && own[(j + 1) * W + i] !== k); const [r, g, b] = hex(cells[k].col), m = edge ? 1.5 : 1, o = (j * W + i) * 4; img.data[o] = Math.min(255, r * m); img.data[o + 1] = Math.min(255, g * m); img.data[o + 2] = Math.min(255, b * m); img.data[o + 3] = 255; }
  x.putImageData(img, 0, 0); const c = $("#wmap"); c.width = 480; c.height = 320; const cc = c.getContext("2d"); cc.imageSmoothingEnabled = false; cc.drawImage(off, 0, 0, 480, 320);
  cc.font = "bold 15px Prompt, sans-serif"; cc.textAlign = "center"; const placed = [];
  cells.forEach(cl => { const X = cl.x * 4; let Y = cl.y * 4; const w = cc.measureText(cl.p.username).width + 14; while (placed.some(p => Math.abs(p.X - X) < (p.w + w) / 2 && Math.abs(p.Y - Y) < 24)) Y += 24; placed.push({ X, Y, w }); cc.fillStyle = "rgba(8,10,16,.8)"; cc.fillRect(X - w / 2, Y - 11, w, 22); cc.fillStyle = cl.p.me ? "#9cc2ff" : "#fff"; cc.fillText((cl.p.me ? "YOU " : "") + cl.p.username, X, Y + 5); });
}
async function renderWorld() {
  const el = $("#tab-world"); try { WORLD = await api("/world"); } catch (e) { return toast(e.message); }
  const best = WORLD.players.filter(p => !p.me).sort((a, b) => b.win_chance - a.win_chance)[0];
  el.innerHTML = `<div class="card"><div class="eyebrow">TERRITORY</div><canvas id="wmap" width="480" height="320"></canvas><div class="muted">Bigger land means a bigger region. Win an attack to take a tile.</div></div>
    <div class="card ${WORLD.can_attack ? "gold" : ""}"><div class="eyebrow">${WORLD.can_attack ? "READY TO ATTACK" : "ATTACKS LOCKED"}</div><div class="muted">${WORLD.can_attack ? `Your streak is your army. Easiest target right now: <b>${esc(best.username)}</b> (~${Math.round(best.win_chance * 100)}% to win). One attack a day.` : esc(WORLD.reason)}</div></div>
    <div class="list">${WORLD.players.map((p, i) => `<div class="p ${p.me ? "me" : ""}"><span class="rk"></span><div><b>${i + 1}. ${esc(p.username)}</b>${p.bot ? `<span class="tag">BOT</span>` : ""}${p.crew ? `<span class="tag">${esc(p.crew)}</span>` : ""}<div class="m">Army ${p.power} | Defense ${p.defense} | Land ${p.land} | ${p.streak}-day streak${p.done_today ? "" : " (hasn't shown up: weaker)"}</div>${p.me ? "" : `<div class="m">Win chance ~${Math.round(p.win_chance * 100)}%</div>`}</div>${p.me ? "<span></span>" : `<button class="btn red atk" data-t="${p.id}" ${WORLD.can_attack ? "" : "disabled"}>Attack</button>`}</div>`).join("")}</div>
    <p class="note">Bots are computer-controlled rivals so the world isn't empty. Real players appear here when they sign up on the same server. Defenders who showed up today get +15% defense; those who didn't get -20%.</p>`;
  $$("#tab-world .p").forEach((row, i) => row.querySelector(".rk").replaceWith(faceCanvas(WORLD.players[i].username)));
  drawWorldMap(WORLD.players); $$("#tab-world .atk").forEach(b => b.onclick = async () => {
    b.disabled = true; try { const r = await api("/attack", { target: +b.dataset.t }); setState(r.state);
      if (r.won) confetti(); modal(`<h2 class="${r.won ? "good" : "bad"}">${r.won ? "Victory!" : "Repelled"}</h2><p>Your army ${r.attack} vs ${esc(r.target)}'s defense ${r.defense}.</p><p>${r.won ? `You took a tile of land and ${r.loot} coins.` : "Show up every day to grow your army, build more power buildings, then try again tomorrow."}</p><button class="btn primary" id="mx">OK</button>`); $("#mx").onclick = () => { closeModal(); renderWorld(); }; } catch (e) { toast(e.message); renderWorld(); } });
}

/* ------------------------------------------------------------ crew */
function renderCrewSimple(el = $("#tab-crew")) {
  const c = S.crew;
  if (!c) { el.innerHTML = `<div class="card hot" style="text-align:center"><div class="eyebrow">FRIEND GROUP</div><h3>Show up with friends</h3><p class="muted">Invite up to 4 friends. You'll see each other show up and can nudge anyone who hasn't yet.</p><button class="btn amber" id="ci">Invite a friend</button></div>
    <div class="card"><h3>Got an invite code?</h3><div class="inline"><input id="cj" maxlength="8" placeholder="Invite code"><button class="btn" id="cjb">Join</button></div></div>`;
    $("#ci").onclick = shareInvite; $("#cjb").onclick = () => crewCall("/crew/join", { code: $("#cj").value }); return; }
  const done = c.members.filter(m => m.done_today).length;
  el.innerHTML = `<div class="card"><div class="eyebrow">YOUR FRIEND GROUP</div><h3>${esc(c.name)}</h3><div class="muted">${done} of ${c.members.length} showed up today</div>${c.members.length < 5 ? `<button class="btn amber" id="ci">Invite a friend</button><div class="linkbox">${esc(inviteLink(c.code))}</div>` : ""}</div>
    <div class="members">${c.members.map(m => `<div class="mem ${m.done_today ? "ok" : ""}"><span class="fc" data-n="${esc(m.username)}" data-a="${m.avatar || "dog1"}"></span><b>${esc(m.username)}${m.id === S.user.id ? " (you)" : ""}</b>${m.pet_name ? `<span class="muted">with ${esc(m.pet_name)}</span>` : ""}<span class="muted">${m.done_today ? "showed up today" : "not yet today"}</span>${!m.done_today && m.id !== S.user.id ? `<button class="chip nudge" data-u="${m.id}">Nudge</button>` : ""}</div>`).join("")}</div>
    ${c.members.length < 2 ? `<p class="note" style="text-align:center">Nobody here yet. Send your invite link to a friend.</p>` : ""}
    <button class="btn" id="cl">Leave group</button>`;
  $$(".fc", el).forEach(s => s.replaceWith(faceCanvas2(s.dataset.a || "dog1", 48)));
  if ($("#ci")) $("#ci").onclick = shareInvite;
  $$(".nudge", el).forEach(b => b.onclick = async () => { try { await api("/crew/nudge", { user: +b.dataset.u }); toast("Nudge sent."); b.disabled = true; } catch (e) { toast(e.message); } });
  $("#cl").onclick = () => { if (confirm("Leave this group?")) crewCall("/crew/leave", {}); };
  $$(".pf", el).forEach(async s => { if (!s.dataset.r) return; try { const r = await fetch("/api/proof/" + s.dataset.r, { headers: { Authorization: "Bearer " + TOKEN } }); if (r.ok) { const i = new Image(); i.src = URL.createObjectURL(await r.blob()); i.style.cssText = "width:56px;height:56px;border-radius:10px;object-fit:cover"; s.replaceWith(i); } } catch (e) {} });
}
async function renderCrew() {
  if (S.user.simple && !S.user.unlocks.world) return renderCrewSimple();
  const el = $("#tab-crew"), c = S.crew;
  if (!c) { el.innerHTML = `<div class="card"><h3>Start a crew</h3><p class="muted">Crews are 2 to 5 friends. You vote on what showing up is worth, see each other's proof, and build the Great Wall together.</p><div class="inline"><input id="cn" maxlength="24" placeholder="Crew name"><button class="btn primary" id="cc">Create</button></div></div>
    <div class="card"><h3>Join a crew</h3><div class="inline"><input id="cj" maxlength="8" placeholder="Invite code"><button class="btn" id="cjb">Join</button></div></div>`;
    $("#cc").onclick = () => crewCall("/crew/create", { name: $("#cn").value }); $("#cjb").onclick = () => crewCall("/crew/join", { code: $("#cj").value }); return; }
  const me = c.members.find(m => m.id === S.user.id), myVote = me && me.vote || c.value, done = c.members.filter(m => m.done_today).length;
  el.innerHTML = `<div class="card"><div class="eyebrow">CREW</div><h3>${esc(c.name)}</h3><div class="muted">Invite code: <b style="font-family:var(--fp);font-size:15px">${c.code}</b> | ${done} of ${c.members.length} showed up today</div></div>
    <div class="members">${c.members.map(m => `<div class="mem ${m.done_today ? "ok" : ""}"><span class="fc" data-n="${esc(m.username)}"></span><b>${esc(m.username)}</b><span class="muted">${m.done_today ? "showed up" : "not yet"} | ${m.streak}d</span>${!m.done_today && m.id !== S.user.id ? `<button class="chip nudge" data-u="${m.id}">Nudge</button>` : ""}</div>`).join("")}</div>
    <div class="card"><div class="eyebrow">CREW VAULT</div><h3>Great Wall: ${c.vault} / ${c.goal}</h3><div class="bar g"><i style="width:${Math.min(100, c.vault / c.goal * 100)}%"></i></div><div class="muted">When the wall stage completes, every member gains +1 land.</div><div class="inline"><input id="ca" type="number" min="1" placeholder="Coins to add"><button class="btn amber" id="cab">Add</button></div></div>
    <div class="card"><div class="eyebrow">CREW-SET VALUE</div><h3>A show-up is worth ${c.value} coins</h3><div class="muted">The median of everyone's vote (${c.votes} voted). Your vote: <b id="vv">${myVote}</b></div><input type="range" id="vr" min="10" max="100" step="5" value="${myVote}"><button class="btn primary" id="vb">Vote</button></div>
    <div class="card"><div class="eyebrow">ACTIVITY</div><div class="feed">${c.feed.length ? c.feed.map(f => `<div class="f"><span>${f.kind === "checkin" ? "" : "&#9733;"}</span><div class="t">${esc(f.text)}</div><span class="pf" data-r="${f.ref || ""}"></span></div>`).join("") : '<div class="muted">Nothing yet.</div>'}</div></div>
    <button class="btn" id="cl">Leave group</button>`;
  $$("#tab-crew .fc").forEach(s => s.replaceWith(faceCanvas(s.dataset.n, 56)));
  $$("#tab-crew .nudge").forEach(b => b.onclick = async () => { try { await api("/crew/nudge", { user: +b.dataset.u }); toast("Nudge sent."); b.disabled = true; } catch (e) { toast(e.message); } });
  $("#cab").onclick = async () => { try { const r = await api("/crew/contribute", { amount: +$("#ca").value }); setState(r.state); } catch (e) { toast(e.message); } };
  $("#vr").oninput = () => $("#vv").textContent = $("#vr").value; $("#vb").onclick = () => crewCall("/crew/vote", { value: +$("#vr").value });
  $("#cl").onclick = () => crewCall("/crew/leave", {});
  $$("#tab-crew .pf").forEach(async s => { if (!s.dataset.r) return; try { const r = await fetch("/api/proof/" + s.dataset.r, { headers: { Authorization: "Bearer " + TOKEN } }); if (r.ok) { const i = new Image(); i.src = URL.createObjectURL(await r.blob()); i.style.cssText = "width:56px;height:56px;border-radius:10px;object-fit:cover"; s.replaceWith(i); } } catch (e) {} });
}
async function crewCall(path, body) { try { await api(path, body); setState(await api("/state")); } catch (e) { toast(e.message); } }

/* ------------------------------------------------------------ shell, intro, boot */
function intro(page = 0) {
  const pages = [
    { t: "1. Show up", s: "panda", p: "Do your habit and take a photo as proof. You earn coins, a chest with a surprise inside, and a new animal. Your streak grows every day." },
    { t: "2. Build", s: "elephant", p: "Spend coins on buildings. Animal spots spawn animals. Homes make room. Hospitals, police stations and palaces are built by your animals themselves." },
    { t: "3. Defend", s: "fox", p: "Your streak is your army. Attack rivals for land, join a crew to build the Great Wall together. Miss a day and your defense drops 20%." }];
  const pg = pages[page]; modal(`<div class="slides"><div id="ic"></div><h2>${pg.t}</h2><p>${pg.p}</p><div class="dotsr">${pages.map((_, i) => `<i class="${i === page ? "on" : ""}"></i>`).join("")}</div></div><button class="btn primary" id="mx">${page < 2 ? "Next" : "Let's go"}</button>`);
  $("#ic").appendChild(spriteCanvas(pg.s, 110)); $("#mx").onclick = () => page < 2 ? intro(page + 1) : closeModal();
}
function go(t) { if (t === "habits") { habitView = null; hpData = null; } tab = t; $$(".tab").forEach(x => x.hidden = x.id !== "tab-" + t); $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.tab === t)); sel = null; renderAll(); window.scrollTo(0, 0); }
const TAB_LOCK = { world: "world", crew: "crew" };
$$("#nav button").forEach(b => b.onclick = () => { const k = TAB_LOCK[b.dataset.tab]; if (S && k && !S.user.unlocks[k] && !S.user.simple) { const at = { crew: 7, world: 14 }[k]; return toast(`${UNLOCK_INFO[k].t} unlock after ${at} show-up days. You have ${S.user.show_days}.`); } go(b.dataset.tab); });
$("#refreshbtn").onclick = () => { $("#refreshbtn").classList.add("spin"); setTimeout(() => location.reload(), 350); };  // demo helper, test mode only
$("#h-help").onclick = () => S && S.user.simple ? simpleHelp() : intro(0);
function simpleHelp() {
  modal(`<div class="slides"><div id="ic"></div><h2>How HABITat works</h2><p><b>1. Do your habits</b> (up to two). Each one earns <b>10 tokens</b> (or try double or nothing) and a <b>stripe</b> on your egg.<br><b>2. Three stripes</b> = pick a bush and hatch the egg inside. Over ${ALL_ANIMALS} animals to collect.<br><b>3. Spend tokens</b> on plants in the shop. Each plant has its own power.<br><b>4. Miss days</b> and your pet gets sad, your egg loses a stripe on day 2, and crops wilt (2 days) or die (3 days). Come back and it all bounces back.<br><b>5. Friends:</b> visit their farms from the signposts. Their pets visit you on days they show up.</p></div><button class="btn amber" id="tour">Replay the tour</button><button class="btn primary" id="mx">Got it</button>`);
  $("#ic").appendChild(stripeEggCanvas(2, 90)); $("#mx").onclick = closeModal; $("#tour").onclick = replayTours;
}
let avatarFor = null;
function renderHud() { const u = S.user; $("#refreshbtn").hidden = !u.test_mode; $("#h-name").textContent = u.username;
  $("#h-coins").closest(".pill").hidden = false; $("#h-lv").hidden = u.simple;
  if (u.simple) { const L = { village: ["home", "Home"], habits: ["check", "Today"], world: ["globe", "Explore"], crew: ["crew", "Me"] }; $$("#nav button").forEach(b => { const [i, t] = L[b.dataset.tab]; if (b.textContent !== t) b.innerHTML = `<i class="ic ic-${i}"></i>${t}`; }); }
  const av = u.simple ? "face:" + u.avatar : u.pet || "panda"; if (avatarFor !== av) { avatarFor = av; const a = $("#avatar").getContext("2d"); a.clearRect(0, 0, 40, 44); if (u.simple) { a.imageSmoothingEnabled = false; a.drawImage(faceCanvas2(u.avatar, 40), 0, 2, 40, 40); } else sprite(a, av, 20, 40, 3, false); } $("#h-lv").textContent = "Lv " + u.level; $("#h-coins").textContent = u.simple ? Math.floor(u.tokens || 0).toLocaleString() : u.coins.toLocaleString(); $("#h-streak").textContent = u.simple ? u.week_done + "/" + u.week_goal : u.streak;
  $$("#nav button").forEach(b => { const k = TAB_LOCK[b.dataset.tab]; b.classList.toggle("lock", !!(k && !u.unlocks[k]) && !u.simple); }); }
function renderAll() { if (!S) return; renderHud();
  if (S.user.simple) { if (tab === "village") renderRoom(); if (tab === "habits") renderHabits(); if (tab === "world") renderExplore(); if (tab === "crew") renderMe(); return; } if (tab === "village") renderVillage(); if (tab === "habits") renderHabits(); if (tab === "world") renderWorld(); if (tab === "crew") renderCrew(); }
function notify() {
  const last = +localStorage.getItem("showup_ev_" + S.user.id) || 0, fresh = S.events.filter(e => e.id > last && ["defense", "nudge", "built", "shield", "species"].includes(e.kind));
  if (fresh.length && last) toast(fresh[0].text, 5000); if (S.events.length) localStorage.setItem("showup_ev_" + S.user.id, Math.max(...S.events.map(e => e.id)));
}
async function refresh() { if (!TOKEN || !$("#modal").hidden) return; try { const n = await api("/state"); setState(n); notify(); } catch (e) {} }
function logout() { $("#refreshbtn").hidden = true; TOKEN = ""; saveTokenForSW(); localStorage.removeItem("showup_token"); S = null; animals = []; $("#app").hidden = true; $("#auth").hidden = false; try { setAuthMode(authMode); } catch (e) {} }
const JOIN_Q = new URLSearchParams(location.search).get("join");
if (JOIN_Q) { try { localStorage.setItem("showup_join", JOIN_Q.toUpperCase().slice(0, 12)); } catch (e) {} history.replaceState({}, "", "/"); }
const joinCode = () => { try { return localStorage.getItem("showup_join") || ""; } catch (e) { return ""; } };
async function showInvite() {
  const code = joinCode(); if (!code) return;
  try { const r = await fetch("/api/invite/" + encodeURIComponent(code)).then(x => x.ok ? x.json() : null); if (!r) return;
    const el = $("#au-inv"); el.innerHTML = `<b>${esc(r.by)}</b> invited you to show up together in <b>${esc(r.crew)}</b>. Make an account to join.`; el.hidden = false;
    setAuthMode("new"); } catch (e) {}
}
/* ------------------------------------------------------------ login screen: a little living world */
let authMode = "new";
function setAuthMode(m) {
  authMode = m; $("#au-new").classList.toggle("on", m === "new"); $("#au-old").classList.toggle("on", m === "old");
  $("#au-go").textContent = m === "new" ? "Start playing!" : "Log in";
  $("#au-name").placeholder = m === "new" ? "Pick a player name" : "Your player name";
  $("#au-pass").placeholder = m === "new" ? "Make a password (6+ letters)" : "Your password";
  $("#au-pass").autocomplete = m === "new" ? "new-password" : "current-password"; $("#au-err").textContent = "";
  $("#au-extra").hidden = m !== "new";
  if (!$("#au-faces").children.length) { Object.keys(FACES).forEach(k => { const b = document.createElement("button"); b.type = "button"; b.dataset.a = k; if (k === "dog1") b.className = "on"; b.appendChild(faceCanvas2(k, 40)); b.onclick = () => { $$("#au-faces button").forEach(x => x.classList.toggle("on", x === b)); SFX.tap(); }; $("#au-faces").appendChild(b); }); }
}
function authScene() {
  const c = $("#authbg"), x = c.getContext("2d"); let W = 0, H = 0, last = 0;
  const fit = () => { W = c.width = Math.ceil(innerWidth / 3); H = c.height = Math.ceil(innerHeight / 3); }; fit(); addEventListener("resize", fit);
  const crew = ["panda", "fox", "rabbit", "penguin", "frog", "tiger", "chicken", "owl", "pig"].map((sp, i) => ({ sp, x: 10 + Math.random() * (W - 20), dir: i % 2 ? 1 : -1, v: 9 + Math.random() * 9, hop: 0, heart: 0, rest: 0, id: i }));
  const clouds = [0, 1, 2, 3].map(i => ({ x: Math.random() * W, y: 8 + i * 13 + Math.random() * 8, v: 2 + Math.random() * 3, s: .7 + Math.random() * .6 }));
  const stars = Array.from({ length: 40 }, () => [Math.random(), Math.random() * .6]);
  function cloud(cx0, cy, s) { x.fillStyle = "rgba(255,255,255,.06)"; for (const [a, b, w, h] of [[0, 4, 26, 6], [4, 0, 10, 6], [12, -3, 10, 8], [20, 1, 8, 5]]) x.fillRect(Math.round(cx0 + a * s), Math.round(cy + b * s), Math.round(w * s), Math.round(h * s)); x.fillStyle = "rgba(255,255,255,.03)"; x.fillRect(Math.round(cx0), Math.round(cy + 8 * s), Math.round(26 * s), Math.round(2 * s)); }
  function hill(base, amp, freq, ph, col) { x.fillStyle = col; for (let i = 0; i < W; i++) { const h = base + Math.sin(i * freq + ph) * amp + Math.sin(i * freq * 2.7 + ph) * amp * .35; x.fillRect(i, Math.round(H - h), 1, Math.ceil(h)); } }
  function loop(ts) {
    requestAnimationFrame(loop); if ($("#auth").hidden) return;
    const now = ts / 1000, dt = Math.min(.05, now - last || 0); last = now; const tod = "night", night = true;  // calm dusk: dark, muted, a few stars
    const g = x.createLinearGradient(0, 0, 0, H);
    if (night) { g.addColorStop(0, "#070b18"); g.addColorStop(1, "#18254a"); } else if (tod === "evening") { g.addColorStop(0, "#5a4fcf"); g.addColorStop(.6, "#ff8fa3"); g.addColorStop(1, "#ffc58a"); } else { g.addColorStop(0, "#8fcdf5"); g.addColorStop(.75, "#dff1fc"); g.addColorStop(1, "#fbf3e2"); }
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    if (night) stars.forEach(([a, b], i) => { x.fillStyle = `rgba(255,255,255,${.4 + .6 * Math.abs(Math.sin(now + i))})`; x.fillRect(Math.round(a * W), Math.round(b * H), 1, 1); });
    // sun or moon
    const sx = Math.round(W * .82), sy = 26; x.fillStyle = night ? "#d9d6c4" : "#ffe066"; x.beginPath(); x.arc(sx, sy, 9, 0, 7); x.fill();
    if (!night) { x.fillStyle = "rgba(255,224,102,.25)"; x.beginPath(); x.arc(sx, sy, 13 + Math.sin(now * 2) * 1.5, 0, 7); x.fill(); } else { x.fillStyle = "#e0dcb4"; x.fillRect(sx - 3, sy - 2, 3, 3); x.fillRect(sx + 2, sy + 3, 2, 2); }
    clouds.forEach(k => { k.x += k.v * dt; if (k.x > W + 10) k.x = -40; cloud(k.x, k.y, k.s); });
    hill(H * .42, 5, .035, 1, night ? "#141e38" : "#bfe6a8"); hill(H * .32, 4, .05, 3, night ? "#18243f" : "#9ad68a");
    const gy = H - 16; x.fillStyle = night ? "#1b2a3c" : "#86c972"; x.fillRect(0, gy, W, 16); x.fillStyle = night ? "#162232" : "#74b862"; for (let i = 0; i < W; i += 7) x.fillRect(i, gy + 5 + (i * 13) % 7, 2, 1);
    x.fillStyle = night ? "#2a3d52" : "#a6dc8e"; x.fillRect(0, gy, W, 2);
    for (let i = 3; i < W; i += 23) { x.fillStyle = ["#ffe066", "#ff8fb1", "#ffffff"][i % 3]; x.fillRect(i, gy - 1, 2, 2); x.fillStyle = "#2f7d3a"; x.fillRect(i, gy + 1, 1, 2); }
    crew.forEach(a => {
      if (a.rest > 0) a.rest -= dt; else { a.x += a.dir * a.v * dt; if (Math.random() < dt * .15) a.rest = 1 + Math.random() * 2; }
      if (a.x > W + 14) { a.x = W + 14; a.dir = -1; } if (a.x < -14) { a.x = -14; a.dir = 1; }
      if (a.hop > 0) a.hop -= dt; if (a.heart > 0) a.heart -= dt;
      if (!a.hop && Math.random() < dt * .08) a.hop = .5;
      const walking = a.rest <= 0, step = Math.floor(now * 6 + a.id) % 2, lift = a.hop > 0 ? Math.sin((.5 - a.hop) / .5 * Math.PI) * 7 : walking ? step : 0;
      x.fillStyle = "rgba(0,0,0,.2)"; x.fillRect(Math.round(a.x - 6), gy + 9, 12, 2);
      sprite(x, a.sp, a.x, gy + 10 - lift, 2, true, false, { pose: night && !walking ? "sleep" : a.hop > 0 || a.heart > 0 ? "happy" : walking ? (step ? "walk1" : "walk2") : ((now + a.id) % 3.3 < .15 ? "blink" : "idle"), flip: a.dir < 0 });
      if (a.heart > 0) HEART.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === "X") { x.fillStyle = "#ff4d6d"; x.fillRect(Math.round(a.x - 2 + i), Math.round(gy - 22 - lift - (1.2 - a.heart) * 6 + j), 1, 1); } }));
    });
  }
  requestAnimationFrame(loop);
  c.onclick = e => { const r = c.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * W, my = (e.clientY - r.top) / r.height * H;
    const a = crew.find(a => Math.abs(a.x - mx) < 10 && my > H - 40); if (a) { a.hop = .5; a.heart = 1.2; a.rest = 1; SFX.tap(); } };
  // the egg above the title: tap it 3 times and it hatches something
  let eggI = Math.floor(Math.random() * 3), taps = 0; const box = $("#au-egg");
  const showEgg = () => { taps = 0; box.innerHTML = ""; box.appendChild(eggCanvas(eggI, 0, 70)); box.className = "au-egg wob"; };
  box.onclick = () => {
    if (taps >= 3) return; taps++; SFX.crack(taps); drawEgg(box.firstChild.getContext("2d"), eggI, taps); box.className = "au-egg"; void box.offsetWidth; box.className = "au-egg hit";
    if (taps === 3) setTimeout(() => { const sp = pick(Object.keys(SPNAME)); box.innerHTML = ""; box.appendChild(spriteCanvas(sp, 100, false, { pose: "happy" })); box.className = "au-egg pop"; SFX.reveal("rare"); confetti(30);
      $("#au-sub").textContent = `You found a ${SPNAME[sp]}! Make an account to start your own farm.`; setTimeout(() => { eggI = (eggI + 1) % 3; showEgg(); }, 2600); }, 250);
  };
  showEgg();
}

async function boot() {
  authScene();
  if (!TOKEN) { $("#auth").hidden = false; setAuthMode(authMode); showInvite(); return; }
  try {
    let n = await api("/state");
    if (joinCode() && !n.crew) { try { const j = await api("/crew/join", { code: joinCode() }); toast("You joined " + j.crew.name + "!", 4500); n = await api("/state"); } catch (e) { toast(e.message); } }
    try { localStorage.removeItem("showup_join"); } catch (e) {}
    $("#auth").hidden = true; $("#app").hidden = false; 
    prevLevel = n.user.level; prevJourney = n.journey.index; S = n; fetchedAt = Date.now(); renderAll(); notify();
    if (n.user.simple) { if (!n.user.pet || !n.habits.length) onboard(1); else if (n.timer) timerView();
      saveTokenForSW(); const wantReview = new URLSearchParams(location.search).get("review"); if (wantReview) history.replaceState({}, "", "/");
      if (n.habits.length && (wantReview || reviewDue())) setTimeout(() => { if ($("#modal").hidden) showReview(!wantReview); }, 900); }
    else if (!localStorage.getItem("showup_intro_" + n.user.id)) { localStorage.setItem("showup_intro_" + n.user.id, "1"); intro(0); }
    setInterval(refresh, 15000); setInterval(() => { if (S && tab === "village") renderAlerts(); }, 30000);
  } catch (e) { $("#auth").hidden = false; }
}
async function authGo(path) { $("#au-err").textContent = ""; if (!$("#au-name").value.trim()) return $("#au-err").textContent = "Pick a player name first."; const reg = path === "/register", em = ($("#au-email").value || "").trim(), age = $("#au-age").value, gen = $("#au-gender").value, avb = $("#au-faces .on");
  if (reg && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return $("#au-err").textContent = "Add an email we can reach you at.";
  if (reg && !age) return $("#au-err").textContent = "Pick your age range."; if (reg && !gen) return $("#au-err").textContent = "Pick an option for gender (you can choose 'Prefer not to say').";
  try { const r = await api(path, Object.assign({ username: $("#au-name").value, password: $("#au-pass").value, simple: true }, reg ? { email: em, age_range: age, gender: gen, avatar: avb ? avb.dataset.a : "dog1" } : {})); TOKEN = r.token; localStorage.setItem("showup_token", TOKEN); location.reload(); } catch (e) { $("#au-err").textContent = e.message; } }
$("#au-new").onclick = () => setAuthMode("new"); $("#au-old").onclick = () => setAuthMode("old");
$("#au-go").onclick = () => authGo(authMode === "new" ? "/register" : "/login");
$("#au-pass").addEventListener("keydown", e => { if (e.key === "Enter") $("#au-go").click(); });
$("#h-name").addEventListener("dblclick", () => { if (confirm("Log out?")) logout(); });
boot();
