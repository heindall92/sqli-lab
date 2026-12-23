/* SQLi Lab · núcleo de la interfaz (ajustes, movimiento, avisos, modales, Theme Switch, Liquid Tabs, Calendar Card,
   Dynamic Drop Zone, copia de seguridad y Search Card). Es la misma base que XSS Lab, Megalodon y WSTG Auditor.
   Un único ámbito compartido (sin módulos): los datos, los iconos y el motor van antes en el HTML compilado.
   La CSP solo admite el script y el estilo incrustados por su hash: aquí no hay atributos style ni manejadores en línea.
   Los estilos dinámicos viajan en data-sty y se aplican con CSSOM (el.style.cssText), que la CSP no bloquea. */
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ic = (n, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;
const fold = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const pad2 = n => String(n).padStart(2, "0");

/* ---------- ajustes e idioma ---------- */
const SKEY = "sqlilab:settings", DKEY = "sqlilab:v1";
const ACCENTS = [["azul", "Azul eléctrico", "Electric blue"], ["rosa", "Rosa", "Pink"], ["naranja", "Naranja eléctrico", "Electric orange"], ["glaciar", "Glaciar", "Glacier"], ["orquidea", "Orquídea", "Orchid"], ["verde", "Verde", "Green"], ["rojo", "Rojo", "Red"]];
const store = {
  ok: (() => { try { localStorage.setItem("sqlilab:t", "1"); localStorage.removeItem("sqlilab:t"); return true; } catch { return false; } })(),
  get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
const settings = Object.assign({ theme: matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark", accent: "verde", lang: (navigator.language || "es").toLowerCase().startsWith("es") ? "es" : "en", themeFx: "drop", recent: [] }, store.get(SKEY) || {});
if (settings.accent === "solar") settings.accent = "naranja";   // v1.3: el acento «solar» ya no existe: pasa al naranja eléctrico
if (!ACCENTS.some(a => a[0] === settings.accent)) settings.accent = "verde";
if (!["es", "en"].includes(settings.lang)) settings.lang = "es";
let LANG = settings.lang;
const saveSettings = () => store.set(SKEY, settings);
const tx = (es, en) => (LANG === "es" ? es : en);
const T = o => (o && typeof o === "object" ? o[LANG] ?? o.es : o ?? "");


/* ---------- utilidades de movimiento (como WSTG Auditor) ---------- */
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)");
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)", EASE_DRAWER = "cubic-bezier(0.32, 0.72, 0, 1)";
function springLinear(dur, bounce) {                       // oscilador amortiguado muestreado en una curva linear()
  const zeta = 1 - bounce, w = 2 * Math.PI / dur, wd = w * Math.sqrt(1 - zeta * zeta), pts = [];
  for (let i = 0, n = 40; i <= n; i++) { const t = dur * i / n; pts.push(i === n ? "1" : (1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + (zeta * w / wd) * Math.sin(wd * t))).toFixed(4)); }
  return `linear(${pts.join(", ")})`;
}
const HAS_LINEAR = !!(window.CSS && CSS.supports("transition-timing-function", "linear(0, 1)"));
const SPRING = HAS_LINEAR ? springLinear(0.5, 0.18) : EASE_OUT;
const SPRING_SOFT = HAS_LINEAR ? springLinear(0.55, 0.08) : EASE_OUT;
const animDone = an => an.finished.then(() => {}, () => {});
function applySty(root) {
  if (!root || root.nodeType !== 1) return;
  if (root.hasAttribute("data-sty")) root.style.cssText = root.getAttribute("data-sty");
  root.querySelectorAll("[data-sty]").forEach(el => { el.style.cssText = el.getAttribute("data-sty"); });
}
new MutationObserver(ms => { for (const m of ms) { if (m.type === "attributes") applySty(m.target); else m.addedNodes.forEach(applySty); } })
  .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-sty"] });
function rollNum(el, v, dir = 1) {
  el.textContent = v;
  if (!REDUCED.matches) el.animate([{ transform: `translateY(${dir * 60}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 220, easing: EASE_OUT });
}

/* ---------- avisos, modales e indicador de guardado ---------- */
/* ---------- Toasts apilados (patrón Sonner, sin dependencias) ----------
   · Pila de 3 visibles: la más nueva delante; las anteriores asoman detrás, más pequeñas (escala −5 % por nivel).
   · Al pasar el ratón por la pila se despliega y los temporizadores se pausan: no se pierde un aviso mientras se lee.
   · Entra y sale por el mismo borde (consistencia espacial) con transiciones, no keyframes: se pueden interrumpir.
   · Deslizar a la derecha la descarta (umbral de distancia o de velocidad). Con «reducir movimiento», solo opacidad. */
const TOAST = { max: 3, life: 4000, gap: 8, peek: 10 };
let toastHover = false;
function toastLayout() {
  const box = $("#toasts"); if (!box) return;
  const list = [...box.querySelectorAll(".toast:not(.out)")].reverse();   // 0 = la más nueva
  let y = 0;
  list.forEach((el, i) => {
    const h = el.offsetHeight || 48;
    el.style.setProperty("--ty", (toastHover ? -y : -i * TOAST.peek) + "px");
    el.style.setProperty("--sc", String(toastHover ? 1 : Math.max(0.85, 1 - i * 0.05)));
    el.style.zIndex = String(100 - i);
    const hide = i >= TOAST.max;
    el.classList.toggle("hidden", hide);
    if (hide) el.setAttribute("aria-hidden", "true"); else el.removeAttribute("aria-hidden");
    y += h + TOAST.gap;
  });
  const front = list[0] ? list[0].offsetHeight : 0;
  box.style.setProperty("--stack-h", (toastHover ? Math.max(0, y - TOAST.gap) : front + Math.max(0, Math.min(list.length, TOAST.max) - 1) * TOAST.peek) + "px");
}
function toastClose(el) {
  if (!el || el.classList.contains("out")) return;
  clearTimeout(el._t); el.classList.add("out");
  toastLayout();
  setTimeout(() => { el.remove(); toastLayout(); }, REDUCED.matches ? 10 : 260);
}
function toastArm(el, ms) { clearTimeout(el._t); el._left = ms; el._at = Date.now(); el._t = setTimeout(() => toastClose(el), ms); }
function toast(msg, icon = "check") {
  const box = $("#toasts"); if (!box) return;
  const el = document.createElement("div");
  el.className = "toast enter"; el.setAttribute("role", "status");
  el.innerHTML = `${ic(icon)}<span>${esc(msg)}</span>`;
  box.append(el);
  [...box.querySelectorAll(".toast:not(.out)")].slice(0, -6).forEach(toastClose);   // sin acumular nodos
  toastLayout();
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("enter")));
  if (toastHover) { el._left = TOAST.life; el._at = Date.now(); } else toastArm(el, TOAST.life);
  /* deslizar para descartar */
  let x0 = null, t0 = 0;
  el.addEventListener("pointerdown", e => { x0 = e.clientX; t0 = Date.now(); try { el.setPointerCapture(e.pointerId); } catch {} el.classList.add("drag"); });
  el.addEventListener("pointermove", e => { if (x0 === null) return; const dx = Math.max(0, e.clientX - x0); el.style.setProperty("--dx", dx + "px"); el.style.opacity = String(Math.max(0.2, 1 - dx / 220)); });
  const up = e => {
    if (x0 === null) return;
    const dx = Math.max(0, e.clientX - x0), v = dx / Math.max(1, Date.now() - t0);
    x0 = null; el.classList.remove("drag");
    if (dx > 90 || (dx > 12 && v > 0.45)) { el.style.setProperty("--dx", "120%"); toastClose(el); }
    else { el.style.setProperty("--dx", "0px"); el.style.opacity = ""; }
  };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
}
function toastPause(on) {
  if (toastHover === on) return; toastHover = on;
  $$("#toasts .toast:not(.out)").forEach(el => {
    if (on) { clearTimeout(el._t); el._left = Math.max(800, (el._left || TOAST.life) - (Date.now() - (el._at || Date.now()))); }
    else toastArm(el, el._left || TOAST.life);
  });
  toastLayout();
}
document.addEventListener("pointerover", e => { if (e.target.closest?.("#toasts")) toastPause(true); });
document.addEventListener("pointerout", e => { if (e.target.closest?.("#toasts") && !e.relatedTarget?.closest?.("#toasts")) toastPause(false); });

let modalStack = [];
function openModal(html, { label = "", onClose, raw = false, focusFirst = true } = {}) {
  const prev = document.activeElement, sc = document.createElement("div"); sc.className = "scrim";
  sc.innerHTML = raw ? html : `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(label)}">${html}</div>`;
  document.body.appendChild(sc); $("#app").inert = true;
  const m = { sc, close() { if (sc.classList.contains("closing")) return; sc.classList.add("closing"); modalStack = modalStack.filter(x => x !== m); if (!modalStack.length) $("#app").inert = false; setTimeout(() => sc.remove(), 160); onClose && onClose(); prev && prev.focus && prev.focus(); } };
  sc.addEventListener("mousedown", e => { if (e.target === sc) m.close(); });
  sc.addEventListener("click", e => { if (e.target.closest("[data-close]")) m.close(); });
  modalStack.push(m);
  requestAnimationFrame(() => { if (sc.contains(document.activeElement)) return; if (!focusFirst) { const d = sc.firstElementChild; d.tabIndex = -1; d.focus(); return; } const f = sc.querySelector("[autofocus]") || sc.querySelector("input,select,textarea,button:not([data-close])"); f && f.focus(); });
  return m;
}
const mhead = (title, icon) => `<div class="mhead">${icon ? `<span class="logo">${ic(icon)}</span>` : ""}<h2>${esc(title)}</h2><button class="iconbtn" data-close aria-label="${tx("Cerrar", "Close")}">${ic("x")}</button></div>`;
function confirmBox(msg, { okLabel, typed } = {}) {
  return new Promise(res => {
    let done = false;
    const m = openModal(`${mhead(tx("Confirmar", "Confirm"), "triangle-alert")}<p class="muted">${esc(msg)}</p>
      ${typed ? `<div class="field" data-sty="margin-top:14px"><label for="cTyped">${tx(`Escribe ${typed} para confirmar`, `Type ${typed} to confirm`)}</label><input class="input" id="cTyped" autocomplete="off" spellcheck="false" autofocus></div>` : ""}
      <div class="mfoot"><button class="btn btn-ghost" data-close>${tx("Cancelar", "Cancel")}</button><button class="btn danger" id="cOk" ${typed ? "disabled" : "autofocus"}>${esc(okLabel)}</button></div>`, { label: tx("Confirmar", "Confirm"), onClose: () => { if (!done) res(false); } });
    const ok = $("#cOk", m.sc), inp = $("#cTyped", m.sc);
    inp && inp.addEventListener("input", () => { ok.disabled = inp.value.trim().toUpperCase() !== typed; });
    inp && inp.addEventListener("keydown", e => { if (e.key === "Enter" && !ok.disabled) ok.click(); });
    ok.addEventListener("click", () => { done = true; m.close(); res(true); });
  });
}
let saveTimer;
function setSave() {
  const el = $("#saved"); if (!el) return;
  el.className = "saved" + (saveOk ? "" : " bad");
  el.innerHTML = saveOk ? `${ic("check", "sm")}<span class="t">${tx("Guardado en este navegador", "Saved in this browser")}</span>` : `${ic("triangle-alert", "sm")}<span class="t">${tx("No se pudo guardar", "Could not save")}</span>`;
  if (saveOk && !REDUCED.matches) { el.classList.add("pulse"); clearTimeout(saveTimer); saveTimer = setTimeout(() => el.classList.remove("pulse"), 600); }
}

/* ---------- Theme Switch (Pin UI): gota, lluvia o fundido. Igual que en Megalodon y WSTG Auditor ---------- */
const FX_KINDS = ["drop", "rain", "fade"];
const FX_THEME = { light: { drop: "#ffffff", ink: "rgba(20,63,148,0.55)", ring: "rgba(15,23,42,0.22)" }, dark: { drop: "#151a21", ink: "rgba(12,16,24,0.85)", ring: "rgba(255,255,255,0.28)" } };
const FX_DROP = { g: 2400, v0: 160, lead: 90, maxStretch: 0.2, perV: 1 / 10000, w: 22, h: 30, squash: 220, floodDelay: 40, flood: 900, ripple: 800, stagger: 110 };
const FX_RAIN = { cell: 210, window: 560, grow: 660, total: 1300, keys: 32 };
let FX_RUN = null;
const fxKind = () => (FX_KINDS.includes(settings.themeFx) ? settings.themeFx : "drop");
const themeLabel = () => (settings.theme === "dark" ? tx("Cambiar a tema claro", "Switch to light theme") : tx("Cambiar a tema oscuro", "Switch to dark theme"));
const themeBtnHtml = () => `<button class="iconbtn themesw" data-act="theme" data-theme-btn role="switch" aria-checked="${settings.theme === "dark"}" aria-label="${themeLabel()}" title="${themeLabel()} (Shift+T)"><span class="tsw" aria-hidden="true"><svg class="ic tsw-moon" viewBox="0 0 24 24">${ICONS.moon}</svg><svg class="ic tsw-sun" viewBox="0 0 24 24">${ICONS.sun}</svg></span></button>`;
function applyTheme(th) {
  settings.theme = th; document.documentElement.dataset.theme = th; saveSettings();
  $$("[data-theme-btn]").forEach(b => { b.setAttribute("aria-checked", String(th === "dark")); b.setAttribute("aria-label", themeLabel()); b.title = themeLabel() + " (Shift+T)"; });
  $$("[data-set-theme]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.setTheme === th)));
  const mc = $('meta[name="theme-color"]'); mc && mc.setAttribute("content", th === "dark" ? "#08090b" : "#f2f4f7");
}
const toggleTheme = () => switchTheme(settings.theme === "dark" ? "light" : "dark");
function fxOrigin() { const b = $$("[data-theme-btn]").find(x => x.getBoundingClientRect().width), r = b && b.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, btn: b } : { x: innerWidth - 48, y: 30, btn: null }; }
function switchTheme(next, { instant = false } = {}) {
  const busy = !!FX_RUN;
  if (busy) { const r = FX_RUN; FX_RUN = null; r.vt.skipTransition(); r.layer.remove(); document.documentElement.classList.remove("fx-vt"); }
  const kind = fxKind();
  if (instant || busy || kind === "fade" || REDUCED.matches || !document.startViewTransition || document.visibilityState !== "visible") {
    const root = document.documentElement;
    if (kind === "fade" && !instant && !REDUCED.matches) { root.classList.add("theming"); setTimeout(() => root.classList.remove("theming"), 320); }
    applyTheme(next); return;
  }
  const o = fxOrigin(), root = document.documentElement, layer = document.createElement("div");
  layer.className = "fx-layer"; layer.setAttribute("aria-hidden", "true"); document.body.append(layer);
  let drop = null, k = null;
  if (kind === "drop") { drop = fxMakeDrop(FX_THEME[next].drop); drop.style.left = `${o.x - FX_DROP.w / 2}px`; drop.style.top = `${o.y - FX_DROP.h}px`; k = fxFall(o.y); drop.style.transform = k.frames[0].transform; layer.append(drop); }
  root.classList.add("fx-vt");
  const vt = document.startViewTransition(() => applyTheme(next));
  const run = FX_RUN = { vt, layer };
  const watchdog = setTimeout(() => vt.skipTransition(), 4000);
  const effect = vt.ready.then(() => (kind === "drop" ? fxDropRun(next, o, drop, k, layer) : fxRainRun(next, o, layer)), () => {});
  Promise.allSettled([vt.finished, effect]).then(() => { clearTimeout(watchdog); layer.remove(); if (!FX_RUN || FX_RUN === run) root.classList.remove("fx-vt"); if (o.btn) o.btn.getAnimations().forEach(a => a.cancel()); if (FX_RUN === run) FX_RUN = null; });
}
let fxId = 0;
function fxMakeDrop(color) {
  const el = document.createElement("div"), id = `fx-shade-${++fxId}`, body = "M12 0.5C12 0.5 2 12.6 2 21a10 10 0 0 0 20 0C22 12.6 12 0.5 12 0.5Z";
  el.className = "fx-drop";
  el.innerHTML = `<svg viewBox="0 0 24 32" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0.45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.3"/></linearGradient></defs><path d="${body}" fill="${color}" stroke="rgba(127,127,127,0.35)" stroke-width="0.6"/><path d="${body}" fill="url(#${id})" opacity="0.5"/><ellipse cx="8.2" cy="20" rx="2" ry="3.6" transform="rotate(18 8.2 20)" fill="#fff" opacity="0.4"/></svg>`;
  return el;
}
function fxFall(cy) {
  const dist = cy + FX_DROP.lead, { g, v0 } = FX_DROP, T = (-v0 + Math.sqrt(v0 * v0 + 2 * g * dist)) / g, frames = []; let sy = 1;
  for (let i = 0, n = 30; i <= n; i++) { const t = T * i / n, s = v0 * t + 0.5 * g * t * t; sy = 1 + Math.min(FX_DROP.maxStretch, (v0 + g * t) * FX_DROP.perV); frames.push({ offset: i / n, transform: `translateY(${(s - dist).toFixed(2)}px) scale(${(1 / Math.sqrt(sy)).toFixed(4)}, ${sy.toFixed(4)})` }); }
  return { frames, ms: T * 1000, sy };
}
function fxPress(btn) {
  if (!btn) return Promise.resolve();
  const down = btn.animate([{ transform: "scale(1)" }, { transform: "scale(0.92)" }], { duration: 90, easing: EASE_OUT, fill: "forwards" });
  return animDone(down).then(() => { const up = btn.animate([{ transform: "scale(0.92)" }, { transform: "scale(1)" }], { duration: 500, easing: SPRING, fill: "forwards" }); down.cancel(); return animDone(up).then(() => up.cancel()); });
}
function fxRipples(layer, x, y, color) {
  return Promise.all([0, 1].map(i => { const r = document.createElement("div"); r.className = "fx-ripple"; r.style.left = `${x}px`; r.style.top = `${y}px`; r.style.color = color; layer.append(r); return animDone(r.animate([{ transform: "scale(1.1)", opacity: 1 }, { transform: `scale(${5 + i * 2.5})`, opacity: 0 }], { duration: FX_DROP.ripple, delay: i * FX_DROP.stagger, easing: EASE_OUT, fill: "both" })); }));
}
async function fxDropRun(next, o, drop, k, layer) {
  const R = Math.ceil(Math.hypot(Math.max(o.x, innerWidth - o.x), Math.max(o.y, innerHeight - o.y))) + 2, at = `at ${o.x.toFixed(1)}px ${o.y.toFixed(1)}px`;
  const flood = document.documentElement.animate({ clipPath: [`circle(0px ${at})`, `circle(${R}px ${at})`] }, { duration: FX_DROP.flood, delay: k.ms + FX_DROP.floodDelay, easing: EASE_DRAWER, fill: "both", pseudoElement: "::view-transition-new(root)" });
  await animDone(drop.animate(k.frames, { duration: k.ms, easing: "linear", fill: "forwards" }));
  const squash = drop.animate([{ transform: `translateY(0) scale(${(1 / Math.sqrt(k.sy)).toFixed(4)}, ${k.sy.toFixed(4)})`, opacity: 1 }, { transform: "translateY(0) scale(1.55, 0.5)", opacity: 1, offset: 0.3 }, { transform: "translateY(0) scale(2.4, 0.12)", opacity: 0 }], { duration: FX_DROP.squash, easing: EASE_OUT, fill: "forwards" });
  await Promise.all([animDone(squash), fxPress(o.btn), fxRipples(layer, o.x, o.y, FX_THEME[next].ring), animDone(flood)]);
}
const easeOut3 = p => 1 - Math.pow(1 - p, 3);
const fxCircle = (x, y, r) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(2 * r).toFixed(1)} 0a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(-2 * r).toFixed(1)} 0Z`;
async function fxRainRun(next, o, layer) {
  const W = innerWidth, H = innerHeight, cols = Math.max(2, Math.ceil(W / FX_RAIN.cell)), rows = Math.max(2, Math.ceil(H / FX_RAIN.cell)), cw = W / cols, ch = H / rows, reach = Math.hypot(cw, ch) * 1.03, spots = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) spots.push({ x: (c + 0.12 + Math.random() * 0.76) * cw, y: (r + 0.12 + Math.random() * 0.76) * ch, rmax: reach * (1 + Math.random() * 0.15) });
  const near = spots.reduce((b, s) => (Math.hypot(s.x - o.x, s.y - o.y) < Math.hypot(b.x - o.x, b.y - o.y) ? s : b)); near.x = o.x; near.y = o.y; near.land = 120; near.rmax = Math.max(near.rmax, Math.hypot(cw, ch) * 1.6);
  spots.filter(s => s !== near).sort(() => Math.random() - 0.5).forEach((s, i, a) => { s.land = 160 + FX_RAIN.window * Math.pow((i + 1) / a.length, 0.85) * (0.85 + Math.random() * 0.15); });
  const radius = (s, t) => s.rmax * easeOut3(Math.min(1, Math.max(0, (t - s.land) / FX_RAIN.grow))), frames = [];
  for (let i = 0; i <= FX_RAIN.keys; i++) { const t = FX_RAIN.total * i / FX_RAIN.keys; frames.push({ clipPath: `path('${spots.map(s => fxCircle(s.x, s.y, radius(s, t))).join("")}')` }); }
  const flood = document.documentElement.animate(frames, { duration: FX_RAIN.total, easing: "linear", fill: "both", pseudoElement: "::view-transition-new(root)" });
  const dpr = Math.min(devicePixelRatio || 1, 2), cv = document.createElement("canvas"); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.className = "fx-canvas"; layer.append(cv);
  const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const wind = 0.22, col = FX_THEME[next].ink, ring = FX_THEME[next].ring;
  const streaks = [...spots.map(s => ({ x: s.x, y: s.y, land: s.land, z: 1, hit: true })), ...Array.from({ length: Math.round(W * H / 9000) }, () => ({ x: Math.random() * W * 1.1, y: Math.random() * H, land: 60 + Math.random() * (FX_RAIN.window + 380), z: 0.35 + Math.random() * 0.5, hit: false }))];
  streaks.forEach(d => { d.v = 1.6 + d.z * 1.6; d.len = 10 + d.z * 22; d.w = 0.8 + d.z * 1.1; d.a = 0.25 + d.z * 0.6; d.fall = d.y + 40; });
  if (o.btn) setTimeout(() => fxPress(o.btn), 120);
  const t0 = performance.now();
  await new Promise(res => {
    const frame = now => {
      const t = now - t0; ctx.clearRect(0, 0, W, H); ctx.lineCap = "round";
      for (const d of streaks) {
        const dt = d.land - t;
        if (dt > 0) { const dy = dt * d.v; if (dy > d.fall) continue; const y = d.y - dy, x = d.x - dy * wind; ctx.strokeStyle = col; ctx.globalAlpha = d.a; ctx.lineWidth = d.w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - d.len * wind, y - d.len); ctx.stroke(); }
        else if (d.hit && -dt < 520) { const p = -dt / 520; ctx.strokeStyle = ring; ctx.globalAlpha = 1 - p; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(d.x, d.y, 4 + p * 46, (4 + p * 46) * 0.55, 0, 0, Math.PI * 2); ctx.stroke(); }
      }
      ctx.globalAlpha = 1; if (t < FX_RAIN.total) requestAnimationFrame(frame); else res();
    };
    requestAnimationFrame(frame);
  });
  await animDone(flood);
}

/* ---------- Liquid Tabs (Pin UI): la pestaña activa y la tarjeta son una sola forma líquida (filtro goo) ---------- */
/* items: objetos { v, label, icon, count } o tuplas [v, label, count?, icon?]. Antes solo aceptaba objetos y las
   vistas le pasaban tuplas: las pestañas de Sesiones y Recursos salían vacías y sin valor (data-v="undefined"). */
const ltItem = it => (Array.isArray(it) ? { v: it[0], label: it[1], count: it[2], icon: it[3] } : it);
function ltabsHtml({ id, label, items, cur, act, attr = "v" }) {
  items = items.map(ltItem);
  return `<div class="ltabs" data-lt="${id}"><div class="lt-goo" aria-hidden="true"><i class="lt-blob"></i><i class="lt-panel"></i></div>
    <div class="lt-bar" role="group" aria-label="${esc(label)}">${items.map(it => `<button type="button" class="lt-tab" aria-pressed="${it.v === cur}" data-act="${act}" data-${attr}="${it.v}">${it.icon ? ic(it.icon, "sm") : ""}<span class="lt-l">${esc(it.label)}</span>${it.count != null ? `<span class="lt-c num">${it.count}</span>` : ""}</button>`).join("")}</div></div>`;
}
/* Lo que se hace con el teclado no se anima: se repite decenas de veces al día y la animación solo lo frena
   (skill emil-design-eng). La modalidad la marca el último evento: tecla o puntero. */
let viaKeys = false;
addEventListener("keydown", () => { viaKeys = true; }, true);
for (const t of ["pointerdown", "pointermove"]) addEventListener(t, () => { viaKeys = false; }, { capture: true, passive: true });
function ltMove(root, animate = true) {
  if (!root) return;
  const act = root.querySelector('.lt-tab[aria-pressed="true"]'), blob = root.querySelector(".lt-blob"); if (!act || !blob) return;
  const bar = act.closest(".lt-bar");
  if (bar && bar.scrollWidth > bar.clientWidth) {
    if (act.offsetLeft < bar.scrollLeft) bar.scrollLeft = act.offsetLeft;
    else if (act.offsetLeft + act.offsetWidth > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = act.offsetLeft + act.offsetWidth - bar.clientWidth;
  }
  const W = root.clientWidth, x = act.offsetLeft - (bar ? bar.scrollLeft : 0), Lx = Math.max(0, x), R = Math.max(0, W - (x + act.offsetWidth));
  const prev = parseFloat(blob.style.left || "NaN");
  if (!animate || viaKeys || REDUCED.matches || isNaN(prev)) { blob.style.transition = "none"; blob.style.left = Lx + "px"; blob.style.right = R + "px"; void blob.offsetWidth; blob.style.transition = ""; return; }
  blob.style.transitionDelay = Lx > prev ? "70ms, 0ms" : "0ms, 70ms";   // el borde que va delante sale primero
  blob.style.left = Lx + "px"; blob.style.right = R + "px";
}
function ltMount(scope = document) {
  scope.querySelectorAll(".ltabs").forEach(r => {
    ltMove(r, false);
    const bar = r.querySelector(".lt-bar");
    if (bar && !bar.dataset.ltScroll) { bar.dataset.ltScroll = "1"; bar.addEventListener("scroll", () => ltMove(r, false), { passive: true }); }
  });
}
function ltSelect(btn) { const root = btn.closest(".ltabs"); if (!root) return; root.querySelectorAll(".lt-tab").forEach(b => b.setAttribute("aria-pressed", String(b === btn))); ltMove(root); }
document.addEventListener("keydown", e => {
  const b = e.target.closest?.(".lt-tab"); if (!b || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
  const all = [...b.closest(".lt-bar").querySelectorAll(".lt-tab")]; let i = all.indexOf(b);
  i = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + all.length) % all.length;
  e.preventDefault(); all[i].focus(); all[i].click();
});
let ltResize; addEventListener("resize", () => { clearTimeout(ltResize); ltResize = setTimeout(() => { ltMount(); calMount(); }, 120); });

const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseYmd = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const locale = () => (LANG === "es" ? "es-ES" : "en-GB");
const cal = (() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth(), sel: ymd(d) }; })();
const planItem = id => SESSIONS.find(s => s.id === id) || AUDITS.find(a => a.id === id) || null;
const planHref = x => (x._audit ? "#/a/" : "#/s/") + x.id;
const calEvents = day => (S.plan[day] || []).map(id => ({ id, x: planItem(id) })).filter(e => e.x).map(e => ({ ...e, tone: sStat(e.x).st === "done" ? "ok" : e.x._audit ? "warn" : "acc" }));
const planOf = id => Object.keys(S.plan).filter(d => S.plan[d].includes(id)).sort();
function calStatus() {
  const today = ymd(new Date()), up = Object.keys(S.plan).filter(d => d >= today).sort().flatMap(d => S.plan[d].map(id => [d, planItem(id)])).filter(([, x]) => x && sStat(x).st !== "done");
  if (!up.length) return tx("Nada planificado: elige un día y añade una sesión o una auditoría.", "Nothing planned: pick a day and add a session or an audit.");
  const [d, x] = up[0], when = d === today ? tx("hoy", "today") : parseYmd(d).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
  return tx(`Siguiente: ${sNum(x)} · ${T(x.title)}, ${when}.`, `Next: ${sNum(x)} · ${T(x.title)}, ${when}.`);
}
function calendarHtml() {
  const c = cal, first = new Date(c.y, c.m, 1), lead = (first.getDay() + 6) % 7, days = new Date(c.y, c.m + 1, 0).getDate(), today = ymd(new Date());
  const wd = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: "narrow" }));
  const wdl = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: "long" }));
  const cells = []; for (let i = 0; i < lead; i++) cells.push(null); for (let d = 1; d <= days; d++) cells.push(ymd(new Date(c.y, c.m, d))); while (cells.length % 7) cells.push(null);
  const rows = []; for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  const inSel = cells.includes(c.sel), focusDay = inSel ? c.sel : cells.find(Boolean), sd = parseYmd(c.sel) || new Date(), evs = calEvents(c.sel);
  const mname = (m => m.charAt(0).toUpperCase() + m.slice(1))(first.toLocaleDateString(locale(), { month: "long", year: "numeric" }));
  const free = SESSIONS.filter(x => !evs.some(e => e.id === x.id)), freeA = AUDITS.filter(x => !evs.some(e => e.id === x.id)), nx = nextSession();
  const cell = d => {
    if (!d) return `<td></td>`;
    const ev = calEvents(d), cls = ["cal-d", d === today ? "today" : "", d === c.sel ? "is-sel" : ""].filter(Boolean).join(" ");
    const lab = `${parseYmd(d).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" })}${ev.length ? " · " + ev.map(e => sNum(e.x)).join(", ") : ""}${d === today ? " · " + tx("hoy", "today") : ""}`;
    return `<td><button type="button" class="${cls}" data-act="cal-day" data-d="${d}" tabindex="${d === focusDay ? 0 : -1}" aria-pressed="${d === c.sel}" aria-label="${esc(lab)}"><span class="num">${+d.slice(8)}</span>${ev.length ? `<i class="cal-dot tone-${ev.every(e => e.tone === "ok") ? "ok" : ev.some(e => e.tone === "acc") ? "acc" : "warn"}" aria-hidden="true"></i>` : ""}</button></td>`;
  };
  return `<section class="card calcard" aria-labelledby="cal-h">
    <div class="cal-headrow"><div><h2 id="cal-h">${ic("calendar-days", "sm")} ${tx("Plan de estudio", "Study plan")}</h2><p class="small muted" data-cal-status>${esc(calStatus())}</p></div></div>
    <div class="cal-inner">
      <div class="cal-top"><div class="cal-big num" aria-hidden="true">${String(sd.getDate()).split("").map(x => `<span class="cal-dg">${x}</span>`).join("")}</div>
        <div class="cal-mon"><b class="cal-mname" id="cal-m">${esc(mname)}</b><span class="small faint">${esc(wdl[(sd.getDay() + 6) % 7])}</span></div>
        <div class="cal-nav"><button type="button" class="iconbtn sm" data-act="cal-nav" data-dir="-1" aria-label="${tx("Mes anterior", "Previous month")}">${ic("chevron-left", "sm")}</button><button type="button" class="btn btn-ghost btn-sm" data-act="cal-today">${tx("Hoy", "Today")}</button><button type="button" class="iconbtn sm" data-act="cal-nav" data-dir="1" aria-label="${tx("Mes siguiente", "Next month")}">${ic("chevron-right", "sm")}</button></div></div>
      <div class="cal-gridwrap"><span class="cal-sel ${inSel ? "" : "off"}" aria-hidden="true"></span>
        <table class="cal-grid" aria-labelledby="cal-m"><thead><tr>${wd.map((x, i) => `<th scope="col" abbr="${esc(wdl[i])}">${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(cell).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="cal-legend small faint"><span><i class="cal-dot tone-acc"></i>${tx("Sesión", "Session")}</span><span><i class="cal-dot tone-warn"></i>${tx("Auditoría", "Audit")}</span><span><i class="cal-dot tone-ok"></i>${tx("Hecha", "Done")}</span></div>
    </div>
    <div class="cal-agenda"><h3 class="lbl">${esc(sd.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</h3>
      ${evs.length ? `<ul class="cal-ev">${evs.map(e => `<li><i class="cal-dot tone-${e.tone}" aria-hidden="true"></i><a href="${planHref(e.x)}" class="${e.tone === "ok" ? "faint strike" : ""}">${sNum(e.x)} · ${esc(T(e.x.title))}</a><span class="grow"></span><button type="button" class="iconbtn sm" data-act="plan-del" data-id="${e.id}" aria-label="${tx("Quitar del plan", "Remove from plan")} ${sNum(e.x)}">${ic("x", "sm")}</button></li>`).join("")}</ul>` : `<p class="small faint">${tx("Nada planificado este día.", "Nothing planned on this day.")}</p>`}
      ${free.length || freeA.length ? `<form class="cal-add" data-cal-add><label class="sr" for="plan-in">${tx("Sesión o auditoría para este día", "Session or audit for this day")}</label><select id="plan-in" class="input">${free.length ? `<optgroup label="${tx("Sesiones", "Sessions")}">${free.map(x => `<option value="${x.id}" ${x === nx ? "selected" : ""}>${sNum(x)} · ${esc(T(x.title))}</option>`).join("")}</optgroup>` : ""}${freeA.length ? `<optgroup label="${tx("Auditorías", "Audits")}">${freeA.map(x => `<option value="${x.id}">${sNum(x)} · ${esc(T(x.title))}</option>`).join("")}</optgroup>` : ""}</select><button class="btn btn-secondary btn-sm" type="submit">${ic("calendar-plus", "sm")}${tx("Planificar", "Plan")}</button></form>` : ""}
    </div>
  </section>`;
}
function calPlace(card, from) {
  const sel = card.querySelector(".cal-sel"), btn = card.querySelector(".cal-d.is-sel"), wrap = card.querySelector(".cal-gridwrap");
  if (!sel || !btn) { sel && sel.classList.add("off"); return; }
  const w = wrap.getBoundingClientRect(), b = btn.getBoundingClientRect(), x = b.left - w.left, y = b.top - w.top;
  sel.style.width = b.width + "px"; sel.style.height = b.height + "px";
  const to = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  sel.style.transform = to;
  if (from && !REDUCED.matches && from !== to) sel.animate([{ transform: from }, { transform: to }], { duration: 380, easing: SPRING_SOFT });
}
function calRefresh({ focus = false, dir = 0 } = {}) {
  const old = $(".calcard"); if (!old) return;
  const oldSel = old.querySelector(".cal-sel"), from = oldSel && !oldSel.classList.contains("off") ? oldSel.style.transform : null;
  const oldDigits = [...old.querySelectorAll(".cal-dg")].map(x => x.textContent).join(""), oldMonth = old.querySelector(".cal-mname").textContent;
  const tmp = document.createElement("div"); tmp.innerHTML = calendarHtml(); const card = tmp.firstElementChild; applySty(card);
  old.replaceWith(card);
  calPlace(card, dir ? null : from);
  if (!REDUCED.matches) {
    const nd = [...card.querySelectorAll(".cal-dg")];
    if (nd.map(x => x.textContent).join("") !== oldDigits) nd.forEach((el, i) => { if (el.textContent !== oldDigits[i]) el.animate([{ transform: "translateY(-55%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, delay: i * 40, easing: EASE_OUT }); });
    const mn = card.querySelector(".cal-mname");
    if (mn.textContent !== oldMonth) mn.animate([{ filter: "blur(4px)", opacity: 0, transform: `translateX(${dir * 10}px)` }, { filter: "blur(0)", opacity: 1, transform: "none" }], { duration: 260, easing: EASE_OUT });
  }
  if (focus) { const b = card.querySelector(".cal-d[tabindex='0']"); b && b.focus(); }
}
function calSelect(day, opts) { const d = parseYmd(day); const dir = d.getMonth() !== cal.m || d.getFullYear() !== cal.y ? (d > new Date(cal.y, cal.m, 1) ? 1 : -1) : 0; cal.sel = day; cal.y = d.getFullYear(); cal.m = d.getMonth(); calRefresh({ ...opts, dir }); }
function calMount(scope = document) { scope.querySelectorAll(".calcard").forEach(card => calPlace(card, null)); }
document.addEventListener("keydown", e => {
  const b = e.target.closest?.(".cal-d"); if (!b) return;
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!step) return;
  e.preventDefault(); const d = parseYmd(b.dataset.d); d.setDate(d.getDate() + step); calSelect(ymd(d), { focus: true });
});
document.addEventListener("submit", e => {
  const f = e.target.closest?.("[data-cal-add]"); if (!f) return; e.preventDefault();
  const id = f.querySelector("select").value, x = planItem(id); if (!x) return;
  (S.plan[cal.sel] = S.plan[cal.sel] || []).push(id); save(); calRefresh();
  toast(tx(`${sNum(x)} planificada`, `${sNum(x)} planned`), "calendar-plus"); refreshShell();
  const ni = $("#plan-in"); ni && ni.focus();
});

/* ---------- Dynamic Drop Zone (Pin UI): importar la copia JSON ---------- */
function dzHtml({ title, hint, kind = "data" }) {
  return `<div class="dzwrap"><div class="dz" data-dz="data" data-dz-kind="${kind}" data-act="pick-data" role="button" tabindex="0" aria-describedby="dzh">
    <span class="dz-hole" aria-hidden="true"><span class="dz-rings">${Array.from({ length: 8 }, (_, i) => `<i class="r${i}"></i>`).join("")}</span><span class="dz-debris">${Array.from({ length: 10 }, (_, i) => `<b class="d${i}"></b>`).join("")}</span><span class="dz-core"></span></span>
    <span class="dz-copy"><b>${title}</b><span class="small" id="dzh">${hint}</span></span></div><p class="dz-msg small" role="status" aria-live="polite"></p></div>`;
}
const hasFiles = e => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files"));
function dzMsg(z, msg, bad) { const p = z.closest(".dzwrap")?.querySelector(".dz-msg"); if (p) { p.textContent = msg; p.classList.toggle("bad", !!bad); } }
function dzInk(z, on) { if (z.classList.contains("ink") === on) return; z.classList.toggle("ink", on); if (!on) z.querySelectorAll(".dz-rings i").forEach(r => { r.style.transform = ""; }); }
let dzRaf = 0;
function dzPull(z, x, y) {
  if (REDUCED.matches || dzRaf) return;
  dzRaf = requestAnimationFrame(() => {
    dzRaf = 0; const r = z.querySelector(".dz-hole").getBoundingClientRect(); if (!r.width) return;
    const dx = Math.max(-1, Math.min(1, (x - (r.left + r.width / 2)) / (r.width / 2))), dy = Math.max(-1, Math.min(1, (y - (r.top + r.height / 2)) / (r.height / 2)));
    z.querySelectorAll(".dz-rings i").forEach((ring, i) => { const k = Math.pow(i / 7, 1.4); ring.style.transform = `translate(${(dx * 22 * k).toFixed(1)}px, ${(dy * 14 * k).toFixed(1)}px)`; });
  });
}
function dzSwallow(z) {
  if (REDUCED.matches) { z.classList.add("flash"); setTimeout(() => z.classList.remove("flash"), 300); return; }
  z.classList.add("swallow");
  setTimeout(() => { z.classList.remove("swallow"); z.classList.add("flash", "stack"); }, 380);
  setTimeout(() => z.classList.remove("flash"), 700);
  setTimeout(() => z.classList.remove("stack"), 1200);
}
function dzReject(z, msg) {
  dzMsg(z, msg, true);
  if (!REDUCED.matches) z.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(5px)" }, { transform: "translateX(-3px)" }, { transform: "translateX(0)" }], { duration: 320, easing: EASE_OUT });
}
const MAX_IMPORT = 2 * 1024 * 1024;
async function dzAccept(z, files) {
  dzMsg(z, "");
  if (z.dataset.dzKind === "req") return reqFileDrop(z, files);
  const f = files[0]; if (!f) return;
  if (files.length > 1) return dzReject(z, tx("Suelta un solo archivo.", "Drop a single file."));
  if (!(/\.json$/i.test(f.name) || f.type === "application/json")) return dzReject(z, tx("Eso no es un .json de SQLi Lab.", "That is not a SQLi Lab .json file."));
  if (f.size > MAX_IMPORT) return dzReject(z, tx("El archivo pasa de 2 MB: no parece una copia de SQLi Lab.", "The file is over 2 MB: it does not look like a SQLi Lab backup."));
  let data; try { data = JSON.parse(await f.text()); } catch { return dzReject(z, tx("El JSON no se puede leer.", "The JSON cannot be parsed.")); }
  if (!data || data.app !== "sqli-lab" || !data.state) return dzReject(z, tx("Ese JSON no es una copia de SQLi Lab.", "That JSON is not a SQLi Lab backup."));
  const next = cleanState(data.state), n = Object.values(next.flags).reduce((a, f) => a + (f.u ? 1 : 0) + (f.r ? 1 : 0), 0), nn = Object.keys(next.notes).length;
  if (!(await confirmBox(tx(`La copia trae ${n} flags, ${xpOf(next)} XP y ${nn} notas. Sustituirá tu progreso actual.`, `The backup has ${n} flags, ${xpOf(next)} XP and ${nn} notes. It will replace your current progress.`), { okLabel: tx("Importar", "Import") }))) return dzMsg(z, tx("Importación cancelada.", "Import cancelled."));
  dzSwallow(z); S = next; save();
  setTimeout(() => { render({ keepScroll: true }); toast(tx("Progreso importado", "Progress imported"), "upload"); }, REDUCED.matches ? 0 : 700);
}
function pickData(z) {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = z.dataset.dzKind === "req" ? ".txt,.http,.req,text/plain" : ".json,application/json";
  inp.addEventListener("change", () => dzAccept(z, [...inp.files])); inp.click();
}
document.addEventListener("dragenter", e => { if (hasFiles(e)) document.body.classList.add("dragging-files"); });
document.addEventListener("dragover", e => {
  if (!hasFiles(e)) return; e.preventDefault();
  const z = e.target.closest?.(".dz"); $$(".dz.ink").forEach(o => o !== z && dzInk(o, false));
  if (z) { dzInk(z, true); dzPull(z, e.clientX, e.clientY); e.dataTransfer.dropEffect = "copy"; } else e.dataTransfer.dropEffect = "none";
});
document.addEventListener("dragleave", e => { if (!e.relatedTarget) { document.body.classList.remove("dragging-files"); $$(".dz.ink").forEach(z => dzInk(z, false)); } });
document.addEventListener("drop", e => {
  if (!hasFiles(e)) return; e.preventDefault(); document.body.classList.remove("dragging-files");
  const z = e.target.closest?.(".dz"); $$(".dz.ink").forEach(o => dzInk(o, false));
  if (z) dzAccept(z, [...e.dataTransfer.files]);
});
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.(".dz")) { e.preventDefault(); e.target.click(); } });

/* ---------- exportar / borrar ---------- */
function exportJson() {
  const blob = new Blob([JSON.stringify({ app: "sqli-lab", version: APP_VERSION, exported: new Date().toISOString(), state: S }, null, 2)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `sqli-lab-progreso-${ymd(new Date())}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(tx("Copia descargada", "Backup downloaded"), "download");
}
async function resetAll() {
  const word = tx("BORRAR", "RESET");
  if (!(await confirmBox(tx("Se borrarán todas las flags, la XP, las pistas usadas, los ejercicios, las notas y el plan de este navegador. Tu perfil se mantiene. Exporta antes una copia si la quieres conservar.", "All flags, XP, hints used, exercises, notes and plan in this browser will be deleted. Your profile stays. Export a backup first if you want to keep them."), { okLabel: tx("Borrar progreso", "Delete progress"), typed: word }))) return;
  const me = S.profile; S = emptyState(); S.profile = me; S.asked = true; save(); render({ keepScroll: true }); toast(tx("Progreso borrado", "Progress deleted"), "trash-2");
}

/* ---------- Search Card (Pin UI, Ctrl K): la píldora crece hasta ser la tarjeta ---------- */
const scRecent = () => (Array.isArray(settings.recent) ? settings.recent : []);
function scSetRecent(list) { settings.recent = list.slice(0, 8); saveSettings(); }
function openPalette(ev) {
  if ($(".scard")) return;
  const items = scItems(), byKey = new Map(items.map(x => [x.key, x]));
  const pill = $("[data-search-pill]"), fromPointer = !!(ev && ev.detail > 0 && pill && pill.getBoundingClientRect().width);
  const m = openModal(`<div class="scard" role="dialog" aria-modal="true" aria-label="${tx("Buscar", "Search")}">
    <div class="sc-bar">${ic("search")}<input id="pq" role="combobox" aria-expanded="true" aria-controls="plist" aria-autocomplete="list" aria-describedby="sc-help" autocomplete="off" spellcheck="false" placeholder="${tx("Busca sesiones, pasos, recursos o pruebas WSTG…", "Search sessions, steps, resources or WSTG tests…")}" aria-label="${tx("Buscar", "Search")}"><kbd>Esc</kbd></div>
    <div class="sc-body">
      <div class="sc-head"><span class="sc-label" id="sc-lab"></span><span class="sc-acts"></span></div>
      <div class="sc-listwrap" tabindex="0" aria-label="${tx("Resultados", "Results")}"><span class="sc-sheet" aria-hidden="true"></span><div id="plist" class="sc-list" role="listbox" aria-labelledby="sc-lab"></div></div>
      <div class="sc-chips" role="group" aria-label="${tx("Categorías de la búsqueda", "Search categories")}"></div>
      <p class="sc-foot small faint" id="sc-help"><kbd>↑</kbd><kbd>↓</kbd> ${tx("moverte", "move")} · <kbd>Enter</kbd> ${tx("abrir", "open")} · <kbd>${tx("Supr", "Del")}</kbd> ${tx("quitar reciente", "remove recent")} · <kbd>Esc</kbd> ${tx("borrar / cerrar", "clear / close")}</p>
    </div></div>`, { raw: true });
  m.sc.classList.add("sc-scrim");
  const card = $(".scard", m.sc), inp = $("#pq", m.sc), list = $("#plist", m.sc), wrap = $(".sc-listwrap", m.sc), sheet = $(".sc-sheet", m.sc);
  let shown = [], sel = 0, mode = "";
  const counts = () => { const q = fold(inp.value.trim()), w = q.split(/\s+/).filter(Boolean), c = {}; SC_CATS.forEach(([k]) => (c[k] = 0)); if (w.length) items.forEach(x => { if (w.every(y => x.hay.includes(y))) c[x.cat]++; }); else items.forEach(x => c[x.cat]++); return c; };
  const chips = () => { const c = counts(); $(".sc-chips", m.sc).innerHTML = SC_CATS.map(([k, l, i]) => `<button type="button" class="sc-chip" data-cat="${k}" aria-pressed="${scOn.has(k)}">${ic(i, "sm")}<span>${l()}</span><span class="sc-count num">${c[k]}</span></button>`).join(""); };
  const updCounts = () => { const c = counts(); $$(".sc-chip", m.sc).forEach(b => { const el = b.querySelector(".sc-count"), v = c[b.dataset.cat]; if (+el.textContent !== v) rollNum(el, v, v > +el.textContent ? 1 : -1); }); };
  const place = (anim = true) => {
    const row = list.querySelector(`[data-i="${sel}"]`); if (!row) { sheet.classList.add("off"); return; }
    sheet.classList.remove("off"); sheet.style.height = row.offsetHeight + "px";
    if (!anim || viaKeys || REDUCED.matches) sheet.style.transition = "none";
    sheet.style.transform = `translateY(${row.offsetTop}px)`; void sheet.offsetWidth; sheet.style.transition = "";
    const top = row.offsetTop, bot = top + row.offsetHeight; if (top < wrap.scrollTop) wrap.scrollTop = top - 4; else if (bot > wrap.scrollTop + wrap.clientHeight) wrap.scrollTop = bot - wrap.clientHeight + 4;
    inp.setAttribute("aria-activedescendant", "po-" + sel);
  };
  const draw = () => {
    const q = fold(inp.value.trim()), w = q.split(/\s+/).filter(Boolean);
    if (!w.length) {
      const rec = scRecent().map(k => byKey.get(k)).filter(Boolean).filter(x => scOn.has(x.cat));
      mode = rec.length ? "recent" : "suggest";
      shown = rec.length ? rec : items.filter(x => (x.cat === "page" || x.cat === "action") && scOn.has(x.cat)).slice(0, 9);
    } else { mode = "results"; shown = items.filter(x => scOn.has(x.cat) && w.every(y => x.hay.includes(y))).slice(0, 60); }
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    $("#sc-lab", m.sc).textContent = mode === "recent" ? tx("Recientes", "Recent") : mode === "suggest" ? tx("Ir a…", "Go to…") : (shown.length === 1 ? tx("1 resultado", "1 result") : tx(`${shown.length} resultados`, `${shown.length} results`));
    $(".sc-acts", m.sc).innerHTML = mode === "recent" ? `<button type="button" class="btn btn-ghost btn-sm" data-sc="clear">${ic("trash-2", "sm")}${tx("Borrar todo", "Clear all")}</button>` : scCleared && mode === "suggest" ? `<button type="button" class="btn btn-ghost btn-sm" data-sc="restore">${ic("undo-2", "sm")}${tx("Restaurar recientes", "Restore recent")}</button>` : "";
    list.innerHTML = shown.map((x, i) => `<div class="sc-row" role="option" id="po-${i}" data-i="${i}" aria-selected="${i === sel}"><span class="sc-tile cat-${x.cat} ${x.tone ? "tone-" + x.tone : ""}" aria-hidden="true">${ic(x.icon, "sm")}</span><span class="sc-t"><span class="sc-l">${esc(x.label)}</span>${x.sub ? `<span class="sc-s">${esc(x.sub)}</span>` : ""}</span>${mode === "recent" ? `<span class="sc-rm" data-rm="${esc(x.key)}" aria-hidden="true" title="${tx("Quitar de recientes", "Remove from recent")}">${ic("x", "sm")}</span>` : ""}</div>`).join("") || `<p class="sc-empty small faint">${ic("search-x", "sm")} ${tx("Sin resultados. Prueba con otra palabra o activa más categorías.", "No results. Try another word or turn on more categories.")}</p>`;
    place(false);
  };
  const run = i => { const x = shown[i]; if (!x) return; scSetRecent([x.key, ...scRecent().filter(k => k !== x.key)]); m.close(); setTimeout(x.run, 10); };
  inp.addEventListener("input", () => { sel = 0; draw(); updCounts(); });
  inp.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(sel + 1, shown.length - 1); $$(".sc-row", m.sc).forEach((r, i) => r.setAttribute("aria-selected", String(i === sel))); place(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(sel - 1, 0); $$(".sc-row", m.sc).forEach((r, i) => r.setAttribute("aria-selected", String(i === sel))); place(); }
    else if (e.key === "Enter") { e.preventDefault(); run(sel); }
    else if (e.key === "Delete" && mode === "recent" && shown[sel]) { e.preventDefault(); scSetRecent(scRecent().filter(k => k !== shown[sel].key)); draw(); }
    else if (e.key === "Escape" && inp.value) { e.preventDefault(); e.stopPropagation(); inp.value = ""; sel = 0; draw(); updCounts(); }
  });
  list.addEventListener("pointermove", e => { const r = e.target.closest(".sc-row"); if (r && +r.dataset.i !== sel) { sel = +r.dataset.i; $$(".sc-row", m.sc).forEach(x => x.setAttribute("aria-selected", String(x === r))); place(); } });
  list.addEventListener("click", e => { const rm = e.target.closest("[data-rm]"); if (rm) { scSetRecent(scRecent().filter(k => k !== rm.dataset.rm)); draw(); inp.focus(); return; } const r = e.target.closest(".sc-row"); if (r) run(+r.dataset.i); });
  m.sc.addEventListener("click", e => {
    const c = e.target.closest(".sc-chip"); if (c) { const k = c.dataset.cat; if (scOn.has(k) && scOn.size > 1) scOn.delete(k); else scOn.add(k); c.setAttribute("aria-pressed", String(scOn.has(k))); sel = 0; draw(); inp.focus(); return; }
    const b = e.target.closest("[data-sc]"); if (!b) return;
    if (b.dataset.sc === "clear") { scCleared = scRecent(); scSetRecent([]); } else { scSetRecent(scCleared || []); scCleared = null; }
    draw(); inp.focus();
  });
  chips(); draw(); inp.focus();
  /* Abrir con el ratón: la píldora crece hasta la tarjeta (misma superficie). Con el teclado no se anima: Ctrl K se usa cien veces al día. */
  if (fromPointer && !REDUCED.matches) {
    const p = pill.getBoundingClientRect(), r = card.getBoundingClientRect();
    const ins = `inset(${(p.top - r.top).toFixed(1)}px ${(r.right - p.right).toFixed(1)}px ${(r.bottom - p.bottom).toFixed(1)}px ${(p.left - r.left).toFixed(1)}px round 12px)`;
    card.animate([{ clipPath: ins }, { clipPath: "inset(0px 0px 0px 0px round 20px)" }], { duration: 300, easing: EASE_OUT });
    $(".sc-body", m.sc).animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 220, delay: 90, easing: EASE_OUT, fill: "backwards" });
  }
}
