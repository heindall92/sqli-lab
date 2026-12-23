/* SQLi Lab · espacio de trabajo del reto: Navegador, Proxy (Intercept + Historial), Repeater, Terminal, Escáner y Checklist,
   más los informes del reto (vectors, rows, code). Habla con el motor SOLO por su API pública (SQLI.Site, serve, parseRequest,
   buildRaw, fixLength, flagOf). Todas las herramientas son simulaciones propias: sin marcas, logos ni código de herramientas reales. */
"use strict";
const flagOf = SQLI.flagOf, FLAG_RE = SQLI.FLAG_RE;
let SQLMOD = null;   // módulo SQLite WASM; lo inicializa app.js antes del primer render

/* ---------- nombres ---------- */
const KIND_N = { recon: L("Reconocimiento", "Reconnaissance"), detect: L("Detección", "Detection"), review: L("Revisión de código", "Code review"), logic: L("Salto de acceso", "Login bypass"), union: "UNION", error: L("Basada en errores", "Error-based"), blind: L("Ciega", "Blind"), oob: L("Fuera de banda", "Out of band"), tool: L("Herramienta", "Tool"), evasion: L("Evasión", "Evasion"), dml: L("Modificación de datos", "Data modification"), defense: L("Defensa", "Defence") };
const CTX_N = { html: "HTML", mysql: "MySQL", postgres: "PostgreSQL", mssql: "SQL Server", oracle: "Oracle", sqlite: "SQLite", code: L("Código", "Code"), audit: L("Caja negra", "Black box") };
const VIC = { u: "user-round", r: "crown" };
const kindName = k => T(KIND_N[k]) || k, ctxName = c => T(CTX_N[c]) || c;
const LOGO_IMG = `<img class="logo-img" src="__LOGO__" alt="" width="28" height="28">`;
const variantOf = cid => UI.variant[cid] || (hasFlag(cid, "u") && !hasFlag(cid, "r") ? "r" : "u");
const TOOL_TABS = [["browser", L("Navegador", "Browser"), "globe"], ["proxy", "Proxy", "waypoints"], ["repeater", "Repeater", "rotate-ccw"], ["intruder", "Intruder", "target"], ["collab", "Collaborator", "satellite-dish"], ["decoder", "Decoder", "binary"], ["terminal", "Terminal", "terminal"], ["scanner", L("Escáner", "Scanner"), "radar"], ["checklist", "Checklist", "list-checks"]];
const DEF_TOOL = { browser: "browser", burp: "repeater", curl: "terminal", scanner: "scanner", intruder: "intruder" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dec = (n, d) => (LANG === "es" ? n.toFixed(d).replace(".", ",") : n.toFixed(d));
const fmtB = n => n < 1024 ? `${n} B` : `${dec(n / 1024, 1)} KB`;
const fmtMs = n => n >= 1000 ? `${dec(n / 1000, 2)} s` : `${n} ms`;
const MAX_HIST = 6000;   // peticiones que se conservan por reto: un Intruder o un sqlmap pueden lanzar miles
function labStatus(w) { const st = $("#lab-st"), e = w.hist[w.hist.length - 1]; if (st && e) st.textContent = tx(`${w.seq} peticiones · última: ${e.res.status} en ${fmtMs(e.res.ms)}`, `${w.seq} requests · last: ${e.res.status} in ${fmtMs(e.res.ms)}`); }
const statusTone = s => (s >= 500 ? "bad" : s >= 400 ? "warn" : s >= 300 ? "info" : "ok");

/* ---------- espacio de trabajo en memoria (uno por reto y variante) ---------- */
const WS = new Map();
function wsKey(cid, k) { return cid + ":" + k; }
function wsOf(c, k) {
  const key = wsKey(c.id, k); let w = WS.get(key); if (w) return w;
  w = { key, cid: c.id, k, c, site: null, hist: [], seq: 0, sel: 0, tool: DEF_TOOL[c.tool] || "browser", proxyTab: "intercept", intercept: false, queue: [], busy: false,
    jar: {}, url: "/", page: null, showHidden: false, status: null, rep: [], repCur: 0, repView: "pretty", repQ: "", term: [], termHist: [], termPos: 0, scanned: new Set(), histQ: "" };
  if (c.site) {
    w.site = new SQLI.Site(SQLMOD, c.site, { level: k, id: c.id });
    const m = /^([A-Za-z]+)\s+(\S+)/.exec((c.start && c.start[k]) || "GET /"); w.url = m ? m[2] : "/";
    w.startRaw = SQLI.buildRaw({ method: m ? m[1].toUpperCase() : "GET", url: w.url, host: w.site.host });
    newRepTab(w, w.startRaw);
    if (c.startBody) { newRepTab(w, intrOf(w).tpl.replace(/§/g, "")); w.startRaw = w.rep[1].req; }
    termSay(w, "dim", tx(`SQLi Lab · terminal simulada. Objetivo: ${w.site.host}. Escribe «ayuda» para ver las órdenes.`, `SQLi Lab · simulated terminal. Target: ${w.site.host}. Type “help” to see the commands.`));
  }
  WS.set(key, w); return w;
}
function newRepTab(w, raw) { w.rep.push({ id: w.rep.length + 1, req: raw, res: null, prev: null }); w.repCur = w.rep.length - 1; }
function resetSite(w) { w.site.reset(); w.hist = []; w.seq = 0; w.sel = 0; w.jar = {}; w.queue = []; w.page = null; w.status = null; w.scanned = new Set(); if (w.intr) { w.intr.res = []; w.intr.msg = ""; } w.rep.forEach(r => { r.res = null; r.prev = null; }); }

/* ---------- envío de peticiones ---------- */
function withCookies(w, raw) {
  const jar = Object.entries(w.jar).map(([k, v]) => `${k}=${v}`).join("; ");
  if (!jar || /^cookie:/im.test(raw)) return raw;
  const i = raw.search(/\r?\n\r?\n/); return i < 0 ? raw + "\nCookie: " + jar : raw.slice(0, i) + "\nCookie: " + jar + raw.slice(i);
}
function sendRaw(w, raw, source) {
  raw = SQLI.fixLength(raw);
  const r = SQLI.serve(w.site, raw);
  const e = { n: ++w.seq, source, raw, res: r, t: Date.now(), method: r.req.method || "?", path: r.req.error ? tx("(petición no válida)", "(invalid request)") : r.req.path + (r.req.qs ? "?" + r.req.qs : ""), host: w.site.host };
  w.hist.push(e); if (w.hist.length > MAX_HIST) w.hist.splice(0, w.hist.length - MAX_HIST); w.sel = e.n;
  for (const [k, v] of r.headers || []) if (/^set-cookie$/i.test(k)) { const m = /^([^=;\s]+)=([^;]*)/.exec(v); if (m) w.jar[m[1]] = m[2]; }
  if (r.req && r.req.error) return e;
  if ((r.flags || []).length) premia(w, r.flags.join(" "));
  return e;
}
const tFlag = k => (k === "u" ? tx("Flag de usuario capturada", "User flag captured") : tx("Flag de root capturada", "Root flag captured"));
/* Concede la flag si aparece en un texto obtenido por el alumno (una respuesta, la salida de sqlmap o el Decoder). */
function premia(w, texto) {
  if (hasFlag(w.cid, w.k) || !String(texto).toLowerCase().includes(flagOf(w.cid, w.k).toLowerCase())) return;
  awardFlag(w.cid, w.k); toast(tFlag(w.k), "flag"); refreshAfterAward(w);
}
async function sendUi(w, raw, source) {
  if (w.busy) return null; w.busy = true; setBusy(true);
  const e = sendRaw(w, raw, source);
  const wait = REDUCED.matches ? 0 : Math.min(Math.round((e.res.ms || 0) / 8), 450);
  if (wait > 30) await sleep(wait);
  w.busy = false; setBusy(false); return e;
}
function setBusy(on) { $$("[data-busy-btn]").forEach(b => { b.disabled = on; b.setAttribute("aria-busy", String(on)); }); const st = $("#lab-st"); if (st && on) st.textContent = tx("Enviando…", "Sending…"); }
function refreshAfterAward(w) {
  const wrap = $("#flags-box"); if (wrap && wrap.dataset.cid === w.cid) wrap.innerHTML = flagsHtml(w.c);
  const why = $("#why-box"); if (why) why.hidden = false;
  refreshShell();
}

/* ---------- saneado del HTML del sitio simulado (lista blanca, sin atributos peligrosos) ---------- */
const OK_TAGS = new Set("html body header main footer nav section article h1 h2 h3 h4 h5 h6 p ul ol li a b i u em strong small code pre br hr div span table thead tbody tr th td form input textarea button select option label img blockquote dl dt dd".split(" "));
const OK_ATTR = { a: ["href"], form: ["method", "action"], input: ["type", "name", "value", "placeholder", "checked"], textarea: ["name", "placeholder", "rows"], button: ["type", "name", "value"], select: ["name"], option: ["value", "selected"], label: ["for"], th: ["colspan"], td: ["colspan"] };
const OK_INPUT = new Set(["text", "hidden", "password", "search", "email", "number", "submit", "checkbox", "radio", "tel", "url"]);
function sanitizeInto(root, html, showHidden) {
  root.textContent = "";
  const doc = new DOMParser().parseFromString(String(html), "text/html");
  const walk = (src, dst) => {
    for (const n of src.childNodes) {
      if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName.toLowerCase();
      if (!OK_TAGS.has(tag)) { if (!/^(script|style|iframe|object|embed|svg|math|link|meta|base|title|head|noscript|template)$/.test(tag)) walk(n, dst); continue; }
      if (tag === "html" || tag === "body") { walk(n, dst); continue; }
      const el = document.createElement(tag === "img" ? "span" : tag);
      if (tag === "img") el.className = "img-ph";
      for (const a of OK_ATTR[tag] || []) {
        if (!n.hasAttribute(a)) continue; let v = n.getAttribute(a);
        if (tag === "input" && a === "type" && !OK_INPUT.has(v.toLowerCase())) v = "text";
        if ((a === "href" || a === "action") && /^\s*(javascript|data|vbscript|blob|file):/i.test(v)) continue;
        el.setAttribute(a, v);
      }
      if (n.className && /^[\w\- ]{1,60}$/.test(n.className)) el.className = (el.className ? el.className + " " : "") + n.className;
      if (tag === "a") { el.setAttribute("rel", "noopener noreferrer"); }
      if (tag === "input" && (el.getAttribute("type") || "").toLowerCase() === "hidden" && showHidden) { el.setAttribute("type", "text"); el.classList.add("was-hidden"); el.title = tx("Campo oculto (hidden)", "Hidden field"); }
      walk(n, el); dst.appendChild(el);
    }
  };
  walk(doc.body || doc, root);
  if (showHidden) root.querySelectorAll("input.was-hidden").forEach(i => { const l = document.createElement("small"); l.className = "hid-tag"; l.textContent = tx("oculto · ", "hidden · ") + (i.name || tx("(sin nombre)", "(untitled)")); i.before(l); });
}

/* ---------- vistas: lista de retos y cabecera ---------- */
function flagBadge(id, k) {
  const on = hasFlag(id, k), label = k === "u" ? tx("Usuario", "User") : "Root";
  return `<div class="flagbox ${on ? "solved" : ""} ${k === "r" ? "root" : ""}"><span class="tag">${ic(VIC[k], "sm")}${label}</span>${on ? `<span class="ok">${ic("circle-check", "sm")}${tx("Capturada", "Captured")}</span><code class="mono flag-code">${esc(flagOf(id, k))}</code>` : `<span class="muted small">${tx("Pendiente", "Pending")}</span>`}</div>`;
}
const flagsHtml = c => `<div class="h2row">${ic("flag")}<h2 id="h-fl">Flags</h2><span class="grow"></span><span class="num faint small">+${chPts(c).u} / +${chPts(c).r} XP</span></div>${flagBadge(c.id, "u")}${flagBadge(c.id, "r")}`;

function viewChallenge(sid, cid) {
  const audit = AUDITS.some(a => a.id === sid);
  const x = audit ? AUDITS.find(a => a.id === sid) : SESSIONS.find(s => s.id === sid);
  const c = chById(cid); if (!x || !c) return audit ? viewAudits() : viewSessions();
  if (audit) x._audit = true;
  const back = audit ? `#/a/${sid}` : `#/s/${sid}`, list = x.ch, i = list.indexOf(c), nextC = list[i + 1];
  const hs = hintsSeen(c.id), hints = c.hints || [], k = UI.variant[c.id] = variantOf(c.id), done = hasFlag(c.id, "u") || hasFlag(c.id, "r");
  const w = wsOf(c, k), codeTxt = T(c.code && c.code[k]) || "";
  const tabs = c.site ? TOOL_TABS.filter(t => (t[0] !== "checklist" || (x.steps || []).length) && (t[0] !== "collab" || c.kind === "oob")).map(([v, l, icn]) => ({ v, label: T(l), icon: icn, count: v === "proxy" && w.queue.length ? String(w.queue.length) : undefined })) : [];
  return `${head("flag", `${sNum(x)} · ${kindName(c.kind)} · ${ctxName(c.ctx)}`, esc(T(c.t)), esc(T(c.brief)), `<div class="ph-a"><a class="btn btn-ghost btn-sm" href="${back}">${ic("chevron-left", "sm")}${tx("Volver", "Back")}</a>${wstgLink(c.wstg)}</div>`)}
  <div class="lab-grid">
    <div class="stack lab-col">
    <section class="card lab-main" aria-labelledby="h-lab">
      <div class="h2row">${ic("app-window")}<h2 id="h-lab">${tx("Laboratorio", "Lab")}</h2><span class="grow"></span>
        <div class="seg" role="group" aria-label="${tx("Variante", "Variant")}">${["u", "r"].map(v => `<button type="button" data-act="variant" data-cid="${c.id}" data-v="${v}" aria-pressed="${k === v}">${ic(VIC[v], "sm")}${v === "u" ? tx("Usuario", "User") : "Root"}${hasFlag(c.id, v) ? ic("check", "xs") : ""}</button>`).join("")}</div></div>
      <p class="goal">${esc(T((c.goal && c.goal[k]) || GOAL[k]))}</p>
      ${c.site ? `<div class="target-bar"><span class="target"><span class="dot" aria-hidden="true"></span>${tx("Objetivo", "Target")} <b class="mono">${esc(w.site.host)}</b></span><span class="grow"></span><span class="faint small" id="lab-st" role="status" aria-live="polite">${w.hist.length ? tx(`${w.seq} peticiones`, `${w.seq} requests`) : tx("Sin tráfico todavía", "No traffic yet")}</span><button type="button" class="btn btn-ghost btn-sm" data-act="site-reset" data-cid="${c.id}" title="${tx("Vuelve el sitio a su estado inicial y vacía el historial", "Returns the site to its initial state and clears the history")}">${ic("eraser", "sm")}${tx("Reiniciar sitio", "Reset site")}</button></div>
      ${ltabsHtml({ id: "tool", label: tx("Herramientas del laboratorio", "Lab tools"), items: tabs, cur: w.tool, act: "lab-tool" })}
      <div class="lt-card tool-card" id="tool-panel" data-cid="${c.id}"></div>` : `${c.evidence ? `<pre class="code mono raw evid" tabindex="0" aria-label="${tx("Registro de acceso", "Access log")}">${esc(T(c.evidence[k]))}</pre>` : ""}<p class="muted note-nosite">${ic("code", "sm")} ${c.evidence ? tx("Lee el registro y responde en el informe.", "Read the log and answer in the report.") : tx("Este reto no usa un sitio: trabajas directamente en el informe de abajo.", "This challenge has no site: you work directly in the report below.")}</p>`}
    </section>
    ${reportHtml(c, k)}
    </div>
    <aside class="stack lab-side">
      <section class="card" id="flags-box" data-cid="${c.id}" aria-labelledby="h-fl">${flagsHtml(c)}
        ${nextC && isSolved(c.id) ? `<a class="btn btn-sm" data-sty="margin-top:10px" href="${audit ? "#/a/" : "#/s/"}${x.id}/c/${nextC.id}">${tx("Siguiente reto", "Next challenge")}${ic("arrow-right", "sm")}</a>` : ""}</section>
      ${codeTxt ? `<section class="card" aria-labelledby="h-code"><div class="h2row">${ic("code")}<h2 id="h-code">${c.kind === "review" ? tx("Contexto", "Context") : tx("Código y apuntes del encargo", "Code and job notes")}</h2><span class="grow"></span><span class="pill ${k === "r" ? "warn" : ""}">${k === "u" ? tx("usuario", "user") : "root"}</span></div><pre class="code mono">${esc(codeTxt)}</pre></section>` : ""}
      <section class="card" id="hints-box" aria-labelledby="h-hi"><div class="h2row">${ic("lightbulb")}<h2 id="h-hi">${tx("Pistas", "Hints")}</h2><span class="grow"></span><button type="button" class="btn btn-ghost btn-sm" data-act="hint" data-cid="${c.id}" ${hs >= hints.length ? "disabled" : ""}>${ic("lightbulb", "sm")}${tx("Pedir pista", "Get a hint")} <span class="num">${hs}/${hints.length}</span></button></div>
        ${hs ? `<ol class="hints">${hints.slice(0, hs).map(h => `<li>${esc(T(h))}</li>`).join("")}</ol>` : `<p class="muted small">${tx("Tres niveles: la idea, la técnica de usuario y la de root. Cada pista te deja más cerca; úsalas solo cuando lo necesites.", "Three levels: the idea, the user technique and the root technique. Each hint takes you closer; use them only when you need them.")}</p>`}
      </section>
      <section class="card" id="why-box" aria-labelledby="h-why" ${done ? "" : "hidden"}><div class="h2row">${ic("shield-check")}<h2 id="h-why">${tx("Por qué ocurre y cómo se corrige", "Why it happens and how to fix it")}</h2></div>
        <p>${esc(T(c.why))}</p>
        <h3 class="small">${ic("wrench", "sm")}${tx("Defensa", "Defence")}</h3><p>${esc(T(c.fix))}</p>
        <p class="small">${tx("Prueba WSTG:", "WSTG test:")} ${wstgLink(c.wstg)} <span class="muted">${esc(T(WSTG_T[c.wstg].n))}</span></p>
        <div class="row-actions"><button type="button" class="btn btn-ghost btn-sm" data-act="show-ref" data-cid="${c.id}">${ic("eye", "sm")}${tx("Ver solución de referencia", "Show the reference solution")}</button></div>
        <div id="ref-box" hidden><p class="small faint">${tx("Usuario", "User")}</p><pre class="code mono">${esc(T(c.ref.u))}</pre><p class="small faint">Root</p><pre class="code mono">${esc(T(c.ref.r))}</pre></div>
      </section>
      <section class="card" aria-labelledby="h-nt"><div class="h2row">${ic("notebook-pen")}<h2 id="h-nt">${tx("Notas del reto", "Challenge notes")}</h2><span class="grow"></span><span class="small faint" data-note-st></span></div>
        <div class="notes"><textarea data-note="${c.id}" rows="4" aria-label="${tx("Notas del reto", "Challenge notes")}" placeholder="${tx("Qué probaste, qué observaste, la petición final…", "What you tried, what you saw, the final request…")}">${esc(S.notes[c.id] || "")}</textarea></div>
      </section>
    </aside>
  </div>`;
}
/* Tras pintar la página: monta el panel de la herramienta activa. */
function mountLab() {
  const host = $("#tool-panel"); if (!host) return;
  const w = WS.get(wsKey(host.dataset.cid, variantOf(host.dataset.cid))); if (!w) return;
  paintTool(w);
}

/* ---------- panel activo ---------- */
function paintTool(w) {
  const host = $("#tool-panel"); if (!host || host.dataset.cid !== w.cid) return;
  const fn = { browser: panelBrowser, proxy: panelProxy, repeater: panelRepeater, terminal: panelTerminal, scanner: panelScanner, checklist: panelChecklist, intruder: panelIntruder, collab: panelCollab, decoder: panelDecoder }[w.tool] || panelBrowser;
  host.innerHTML = `<div class="tool-in" data-tool="${w.tool}">${fn(w)}</div>`; applySty(host);
  if (w.tool === "browser") paintSite(w);
  if (w.tool === "terminal") { const o = $("#term-out"); if (o) o.scrollTop = o.scrollHeight; }
  syncProxyBadge(w);
}
function syncProxyBadge(w) {
  const tab = $('.ltabs [data-v="proxy"]');
  if (!tab) return; let c = tab.querySelector(".lt-c");
  if (w.queue.length) { if (!c) { c = document.createElement("span"); c.className = "lt-c"; tab.appendChild(c); } c.textContent = String(w.queue.length); } else if (c) c.remove();
}
const helpLine = t => `<p class="tool-help small faint">${ic("circle-help", "xs")} ${t}</p>`;

/* ---------- Navegador ---------- */
function panelBrowser(w) {
  return `<form class="addr" data-lab="b-go" autocomplete="off"><span class="meth mono" aria-hidden="true">GET</span><label class="sr" for="b-url">${tx("Dirección (ruta del sitio)", "Address (site path)")}</label><span class="host mono faint" aria-hidden="true">${esc(w.site.host)}</span><input class="input mono" id="b-url" value="${esc(w.url)}" spellcheck="false" autocapitalize="off"><button class="btn primary" type="submit" data-busy-btn>${ic("arrow-right", "sm")}${tx("Ir", "Go")}</button></form>
  <div class="b-opts"><label class="check-s"><input type="checkbox" data-lab="show-hidden" ${w.showHidden ? "checked" : ""}> ${tx("Mostrar campos ocultos", "Show hidden fields")}</label>${w.intercept ? `<span class="pill warn">${ic("waypoints", "xs")}${tx("Intercepción activa: el Proxy retendrá lo que envíes", "Interception on: the Proxy will hold what you send")}</span>` : ""}</div>
  <div class="site-frame"><div class="site-view" id="site-view" tabindex="0" aria-label="${tx("Página del sitio simulado", "Simulated site page")}"></div></div>
  <p class="small faint" id="b-status" role="status">${w.status ? w.status : tx("Escribe una ruta o usa los enlaces del sitio.", "Type a path or use the site's links.")}</p>
  ${helpLine(tx("Los enlaces y formularios del sitio funcionan de verdad contra el motor simulado. Todo lo que envías queda en el Historial del Proxy.", "The site's links and forms really work against the simulated engine. Everything you send is kept in the Proxy history."))}`;
}
function paintSite(w) {
  const v = $("#site-view"); if (!v) return;
  if (!w.page) { v.innerHTML = `<div class="site-empty">${ic("globe")}<p>${tx("Aún no has cargado ninguna página.", "You have not loaded any page yet.")}</p><button type="button" class="btn primary" data-lab="b-load">${ic("play", "sm")}${tx("Cargar", "Load")} ${esc(w.url)}</button></div>`; return; }
  sanitizeInto(v, w.page, w.showHidden);
}
async function browserNav(w, method, url, body) {
  w.url = url; const raw0 = SQLI.buildRaw({ method, url, host: w.site.host, headers: body != null ? [["Content-Type", "application/x-www-form-urlencoded"]] : [], body: body || "" });
  const raw = withCookies(w, raw0);
  if (w.intercept) { w.queue.push({ raw, source: tx("navegador", "browser"), from: "browser" }); w.status = tx("Petición retenida por el Proxy. Reenvíala o descártala en la pestaña Proxy.", "Request held by the Proxy. Forward or drop it in the Proxy tab."); syncProxyBadge(w); toast(tx("Petición interceptada: abre la pestaña Proxy", "Request intercepted: open the Proxy tab"), "waypoints"); if (w.tool === "browser") paintTool(w); return; }
  const e = await sendUi(w, raw, tx("navegador", "browser")); if (e) showInBrowser(w, e);
}
function showInBrowser(w, e) {
  const r = e.res; w.url = r.req && !r.req.error ? r.req.target : w.url;
  w.page = /^\s*</.test(r.body) || /html/i.test((r.headers.find(h => /content-type/i.test(h[0])) || [])[1] || "") ? r.body : `<pre>${esc(r.body)}</pre>`;
  w.status = `${r.status} ${r.statusText} · ${fmtB(r.len)} · ${fmtMs(r.ms)}`;
  labStatus(w);
  if (r.status >= 300 && r.status < 400) { const loc = (r.headers.find(h => /^location$/i.test(h[0])) || [])[1]; if (loc) { browserNav(w, "GET", loc.replace(/^https?:\/\/[^/]+/, "")); return; } }
  if (w.tool === "browser") { const u = $("#b-url"); if (u) u.value = w.url; paintSite(w); const s = $("#b-status"); if (s) s.textContent = w.status; }
  else if (w.tool === "proxy") paintTool(w);
}

/* ---------- Proxy ---------- */
function panelProxy(w) {
  const seg = `<div class="seg" role="group" aria-label="${tx("Vista del proxy", "Proxy view")}">${[["intercept", "Intercept"], ["history", tx("Historial HTTP", "HTTP history")]].map(([v, l]) => `<button type="button" data-lab="proxy-tab" data-v="${v}" aria-pressed="${w.proxyTab === v}">${l}${v === "intercept" && w.queue.length ? ` <span class="pill warn num">${w.queue.length}</span>` : ""}${v === "history" ? ` <span class="faint num">${w.hist.length}</span>` : ""}</button>`).join("")}</div>`;
  const sw = `<button type="button" class="swtch" role="switch" aria-checked="${w.intercept}" data-lab="icpt-toggle"><span class="swtch-k" aria-hidden="true"></span><span>${tx("Intercepción", "Interception")} ${w.intercept ? tx("activada", "on") : tx("desactivada", "off")}</span></button>`;
  return `<div class="tool-bar">${seg}<span class="grow"></span>${sw}</div>${w.proxyTab === "intercept" ? proxyIntercept(w) : proxyHistory(w)}`;
}
function proxyIntercept(w) {
  const q = w.queue[0];
  if (!q) return `<div class="empty-st">${ic("waypoints")}<p><b>${w.intercept ? tx("Esperando tráfico…", "Waiting for traffic…") : tx("La intercepción está desactivada.", "Interception is off.")}</b></p><p class="muted small">${w.intercept ? tx("Navega o envía un formulario desde la pestaña Navegador y la petición aparecerá aquí para que la edites.", "Browse or submit a form from the Browser tab and the request will show up here for you to edit.") : tx("Actívala con el interruptor de arriba: las peticiones del navegador se retendrán antes de salir.", "Turn it on with the switch above: browser requests will be held before they leave.")}</p></div>${helpLine(tx("Intercept retiene solo el tráfico del Navegador. El Repeater y la Terminal envían directamente.", "Intercept holds only Browser traffic. The Repeater, Intruder and Terminal send directly."))}`;
  return `<div class="req-head small"><span class="pill warn">${ic("clock", "xs")}${tx("Retenida", "Held")}</span><span class="faint">${w.queue.length > 1 ? `${w.queue.length} ${tx("en cola ·", "queued ·")} ` : ""}${tx("origen:", "source:")} ${esc(q.source)}</span></div>
  <label class="sr" for="icpt-req">${tx("Petición interceptada (editable)", "Intercepted request (editable)")}</label>
  <textarea class="input mono req-ed" id="icpt-req" rows="12" spellcheck="false">${esc(q.raw)}</textarea>
  <div class="row-actions"><button type="button" class="btn primary" data-lab="icpt-fwd" data-busy-btn>${ic("arrow-right", "sm")}${tx("Reenviar", "Forward")}</button><button type="button" class="btn btn-ghost" data-lab="icpt-drop">${ic("x", "sm")}${tx("Descartar", "Drop")}</button><button type="button" class="btn btn-ghost" data-lab="icpt-rep">${ic("rotate-ccw", "sm")}${tx("Al Repeater", "To Repeater")}</button></div>
  ${helpLine(tx("Edita cualquier parte de la petición. Content-Length se recalcula solo al reenviar.", "Edit any part of the request. Content-Length is recalculated when you forward it."))}`;
}
function histRows(w) {
  const q = fold(w.histQ || "");
  return w.hist.filter(e => !q || fold(`${e.method} ${e.path} ${e.res.status} ${e.source}`).includes(q)).slice(-300).map(e => `<tr data-lab="h-sel" data-n="${e.n}" tabindex="0" aria-selected="${w.sel === e.n}" class="${w.sel === e.n ? "sel" : ""}"><td class="num">${e.n}</td><td class="mono">${esc(e.method)}</td><td class="mono"><span class="cut">${esc(e.path)}</span></td><td><span class="st st-${statusTone(e.res.status)} num">${e.res.status}</span></td><td class="num">${fmtB(e.res.len)}</td><td class="num">${fmtMs(e.res.ms)}</td><td class="faint">${esc(e.source)}</td></tr>`).join("");
}
function proxyHistory(w) {
  const e = w.hist.find(x => x.n === w.sel);
  if (!w.hist.length) return `<div class="empty-st">${ic("history")}<p><b>${tx("El historial está vacío.", "The history is empty.")}</b></p><p class="muted small">${tx("Cada petición que hagas (desde el Navegador, el Repeater o la Terminal) aparecerá aquí.", "Every request you make (from the Browser, the Repeater, the Intruder or the Terminal) will show up here.")}</p></div>`;
  return `<div class="tool-bar"><label class="sr" for="h-q">${tx("Filtrar historial", "Filter history")}</label><input class="input sm" id="h-q" type="search" placeholder="${tx("Filtrar por ruta, método o estado…", "Filter by path, method or status…")}" value="${esc(w.histQ)}"></div>
  <div class="tbl-wrap"><table class="hist"><thead><tr><th>#</th><th>${tx("Método", "Method")}</th><th>${tx("Ruta", "Path")}</th><th>${tx("Estado", "Status")}</th><th>${tx("Longitud", "Length")}</th><th>${tx("Tiempo", "Time")}</th><th>${tx("Origen", "Source")}</th></tr></thead><tbody id="h-rows">${histRows(w)}</tbody></table></div>
  <div id="h-detail">${histDetail(e)}</div>`;
}
function histDetail(e) {
  if (!e) return "";
  return `<div class="two"><div><div class="h2row"><h3 class="small">${tx("Petición #", "Request #")}${e.n}</h3><span class="grow"></span><button type="button" class="btn btn-ghost btn-sm" data-lab="h-rep" data-n="${e.n}">${ic("rotate-ccw", "sm")}${tx("Al Repeater", "To Repeater")}</button><button type="button" class="btn btn-ghost btn-sm" data-lab="h-intr" data-n="${e.n}">${ic("target", "sm")}Intruder</button></div><pre class="code mono raw">${esc(e.raw)}</pre></div>
  <div><h3 class="small">${tx("Respuesta", "Response")}</h3><pre class="code mono raw">${esc(clip(e.res.raw))}</pre></div></div>`;
}
const clip = (t, n = 6000) => (t.length > n ? t.slice(0, n) + `\n… (${t.length - n} ${tx("caracteres más)", "more characters)")}` : t);

/* ---------- Repeater ---------- */
function panelRepeater(w) {
  const t = w.rep[w.repCur];
  const tabs = `<div class="rep-tabs"><div class="rep-tl" role="tablist" aria-label="${tx("Pestañas del Repeater", "Repeater tabs")}">${w.rep.map((r, i) => `<button type="button" role="tab" class="rtab" data-lab="rep-tab" data-i="${i}" aria-selected="${i === w.repCur}">${r.id}</button>`).join("")}</div><button type="button" class="rtab add" data-lab="rep-new" aria-label="${tx("Nueva pestaña del Repeater", "New Repeater tab")}" title="${tx("Nueva pestaña", "New tab")}">${ic("plus", "xs")}</button></div>`;
  return `${tabs}<div class="rep-grid">
    <div class="rep-col"><div class="h2row"><h3 class="small">${tx("Petición", "Request")}</h3><span class="grow"></span><button type="button" class="btn btn-ghost btn-sm" data-lab="rep-restore" title="${tx("Vuelve a la petición inicial del reto", "Back to the challenge's initial request")}">${ic("undo-2", "sm")}${tx("Restaurar", "Restore")}</button></div>
      <label class="sr" for="rep-req">${tx("Petición en bruto (editable)", "Raw request (editable)")}</label>
      <textarea class="input mono req-ed" id="rep-req" rows="13" spellcheck="false" autocapitalize="off">${esc(t.req)}</textarea>
      <div class="row-actions"><button type="button" class="btn primary" data-lab="rep-send" data-busy-btn>${ic("play", "sm")}${tx("Enviar", "Send")} <kbd>${isMac ? "⌘" : "Ctrl"}</kbd><kbd>↵</kbd></button><button type="button" class="btn btn-ghost" data-lab="rep-intr">${ic("target", "sm")}Intruder</button></div>${repCoachPanel(t.req)}</div>
    <div class="rep-col" id="rep-resp">${repResp(w)}</div></div>
  ${dzHtml({ title: tx("Cargar una petición", "Load a request"), hint: tx("Suelta un .txt con una petición HTTP en bruto o elige un archivo.", "Drop a .txt with a raw HTTP request or choose a file."), kind: "req" })}
  ${helpLine(tx("Edita la petición y pulsa Enviar tantas veces como quieras. Compara longitud y tiempo con la respuesta anterior: ahí está la señal.", "Edit the request and press Send as many times as you like. Compare length and time with the previous response: that is where the signal is."))}`;
}
function prettyBody(b) {
  let t = String(b).replace(/></g, ">\n<"), d = 0;
  return t.split("\n").map(l => { l = l.trim(); if (/^<\//.test(l)) d = Math.max(0, d - 1); const o = "  ".repeat(d) + l; if (/^<[a-z][^>]*[^/]>$/i.test(l) && !/^<(br|hr|input|img|meta|link)\b/i.test(l) && !/<\/[a-z0-9]+>$/i.test(l)) d++; return o; }).join("\n");
}
function hl(text, q) {
  const e = esc(text); if (!q) return e;
  const re = new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"); return e.replace(re, m => `<mark>${m}</mark>`);
}
function repResp(w) {
  const t = w.rep[w.repCur], r = t.res; if (!r) return `<div class="h2row"><h3 class="small">${tx("Respuesta", "Response")}</h3></div><div class="empty-st sm">${ic("play")}<p class="muted">${tx("Pulsa Enviar para ver la respuesta.", "Press Send to see the response.")}</p></div>`;
  const body = w.repView === "raw" ? r.raw : w.repView === "pretty" ? `${r.head}\n\n${prettyBody(r.body)}` : "";
  const d = t.prev ? r.len - t.prev.len : null, dt = t.prev ? r.ms - t.prev.ms : null;
  const cnt = w.repQ && body ? (body.toLowerCase().split(w.repQ.toLowerCase()).length - 1) : 0;
  return `<div class="h2row"><h3 class="small">${tx("Respuesta", "Response")}</h3><span class="grow"></span><div class="seg sm" role="group" aria-label="${tx("Vista de la respuesta", "Response view")}">${[["pretty", "Pretty"], ["raw", "Raw"], ["render", "Render"]].map(([v, l]) => `<button type="button" data-lab="rep-view" data-v="${v}" aria-pressed="${w.repView === v}">${l}</button>`).join("")}</div></div>
  <div class="meta-line"><span class="st st-${statusTone(r.status)} num">${r.status} ${esc(r.statusText)}</span><span class="num">${fmtB(r.len)}</span><span class="num ${r.ms >= 2000 ? "slow" : ""}">${fmtMs(r.ms)}</span>${d != null ? `<span class="num faint" title="${tx("Diferencia con la respuesta anterior de esta pestaña", "Difference from this tab's previous response")}">Δ ${d >= 0 ? "+" : "−"}${Math.abs(d)} B · ${dt >= 0 ? "+" : "−"}${fmtMs(Math.abs(dt))}</span>` : ""}</div>
  ${w.repView === "render" ? `<div class="site-frame"><div class="site-view" id="rep-render"></div></div>` : `<label class="sr" for="rep-q">${tx("Buscar en la respuesta", "Search the response")}</label><input class="input sm" id="rep-q" type="search" placeholder="${tx("Buscar en la respuesta…", "Search the response…")}" value="${esc(w.repQ)}">${w.repQ ? `<p class="small faint" role="status">${tx(`${cnt} coincidencia${cnt === 1 ? "" : "s"}`, `${cnt} match${cnt === 1 ? "" : "es"}`)}</p>` : ""}<pre class="code mono raw resp" tabindex="0" aria-label="${tx("Respuesta", "Response")}">${hl(clip(body, 20000), w.repQ)}</pre>`}`;
}
function paintRepResp(w) { const el = $("#rep-resp"); if (!el) return; el.innerHTML = repResp(w); applySty(el); const r = $("#rep-render"); if (r) sanitizeInto(r, w.rep[w.repCur].res.body, false); }
async function repSend(w) {
  const ta = $("#rep-req"); if (!ta) return; const t = w.rep[w.repCur]; t.req = ta.value;
  const e = await sendUi(w, withCookies(w, t.req), "repeater"); if (!e) return;
  t.prev = t.res; t.res = e.res; if (w.tool === "repeater") paintRepResp(w);
  labStatus(w);
}
function loadIntoRepeater(w, raw) { newRepTab(w, raw); w.tool = "repeater"; ltSelectTo("tool", "repeater"); paintTool(w); toast(tx("Petición enviada al Repeater", "Request sent to Repeater"), "rotate-ccw"); }
function ltSelectTo(id, v) { const b = $(`.ltabs[data-lt="${id}"] [data-v="${v}"]`) || $(`.ltabs [data-v="${v}"]`); if (b) ltSelect(b); }

/* ---------- Terminal ---------- */
function termSay(w, k, t) { w.term.push({ k, t }); if (w.term.length > 400) w.term.shift(); }
function panelTerminal(w) {
  return `<div class="term" data-lab="term-focus"><pre class="term-out mono" id="term-out" tabindex="0" aria-label="${tx("Salida de la terminal", "Terminal output")}" aria-live="polite">${termHtml(w)}</pre>
  <form class="term-in" data-lab="term-run" autocomplete="off"><label for="term-in" class="mono prompt">$</label><input id="term-in" class="mono" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="${tx("Orden de la terminal", "Terminal command")}" placeholder="curl -i http://${esc(w.site.host)}/"></form></div>
  ${helpLine(tx("Órdenes: ayuda, curl, historial, limpiar, objetivo. Flecha arriba repite órdenes anteriores.", "Commands: help, curl, sqlmap, dictionary, history, clear, target. The up arrow repeats earlier commands."))}`;
}
const termHtml = w => w.term.map(l => `<span class="tl tl-${l.k}">${l.k === "in" ? '<b class="faint">$ </b>' : ""}${esc(l.t)}</span>`).join("\n");
async function termRun(w, line) {
  line = line.trim(); if (!line) return;
  termSay(w, "in", line); w.termHist.push(line); w.termPos = w.termHist.length;
  const tk = SQLI.shellSplit(line); if (tk.error) { termSay(w, "err", `sh: ${tk.error}`); return; }
  const [cmd, ...args] = tk.args;
  if (cmd === "ayuda" || cmd === "help") {
    termSay(w, "out", tx(["Órdenes disponibles:", "  curl [-i] [-X MÉTODO] [-H 'Cabecera: valor'] [-d 'datos'] [-b 'c=1'] URL", "      -i incluye las cabeceras de la respuesta · -d envía un cuerpo (POST si no indicas -X)", "  sqlmap -u URL [opciones]   simulación del lab: «sqlmap -h» muestra las opciones", "  diccionario HASH   compara un MD5 con una lista de palabras", "  md5 TEXTO · hex TEXTO", "  historial    lista las órdenes anteriores", "  objetivo     muestra el host del sitio simulado", "  limpiar      vacía la pantalla", "La URL puede ser http://host/ruta?x=1 o solo /ruta?x=1."],
      ["Available commands:", "  curl [-i] [-X METHOD] [-H 'Header: value'] [-d 'data'] [-b 'c=1'] URL", "      -i includes the response headers · -d sends a body (POST unless you give -X)", "  sqlmap -u URL [options]    lab simulation: “sqlmap -h” shows the options", "  dictionary HASH    compares an MD5 with a word list", "  md5 TEXT · hex TEXT", "  history      lists previous commands", "  target       shows the simulated site's host", "  clear        empties the screen", "The URL can be http://host/path?x=1 or just /path?x=1."]).join("\n"));
  } else if (cmd === "limpiar" || cmd === "clear") { w.term = []; }
  else if (cmd === "historial" || cmd === "history") termSay(w, "out", w.termHist.map((l, i) => `${String(i + 1).padStart(3)}  ${l}`).join("\n"));
  else if (cmd === "objetivo" || cmd === "target") termSay(w, "out", tx(`Host: ${w.site.host}\nVariante: ${w.k === "u" ? "usuario" : "root"}\nPeticiones enviadas: ${w.seq}`, `Host: ${w.site.host}\nVariant: ${w.k === "u" ? "user" : "root"}\nRequests sent: ${w.seq}`));
  else if (cmd === "curl") await termCurl(w, args);
  else if (cmd === "sqlmap") termSqlmap(w, tk.args);
  else if (["md5", "hex", "diccionario", "dictionary"].includes(cmd)) termExtra(w, cmd, args);
  else termSay(w, "err", `sh: ${cmd}${tx(": orden no encontrada. Escribe «ayuda».", ": command not found. Type “help”.")}`);
  if (w.tool === "terminal") { const o = $("#term-out"); if (o) { o.innerHTML = termHtml(w); o.scrollTop = o.scrollHeight; } }
}
async function termCurl(w, args) {
  let method = null, inc = false, data = null; const headers = []; let url = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "-i" || a === "--include") inc = true;
    else if (a === "-s" || a === "--silent" || a === "-v" || a === "-k" || a === "-L") { }
    else if (a === "-X" || a === "--request") method = (args[++i] || "").toUpperCase();
    else if (a === "-H" || a === "--header") { const h = args[++i] || ""; const m = /^([^:\s]+):\s*(.*)$/.exec(h); if (m) headers.push([m[1], m[2]]); else return termSay(w, "err", `${tx("curl: cabecera no válida:", "curl: invalid header:")} ${h}`); }
    else if (a === "-b" || a === "--cookie") headers.push(["Cookie", args[++i] || ""]);
    else if (a === "-d" || a === "--data" || a === "--data-raw") data = args[++i] ?? "";
    else if (a.startsWith("-")) return termSay(w, "err", `${tx("curl: opción no admitida en esta terminal:", "curl: option not supported in this terminal:")} ${a}`);
    else url = a;
  }
  if (!url) return termSay(w, "err", tx("curl: falta la URL. Ejemplo: curl -i http://", "curl: URL missing. Example: curl -i http://") + w.site.host + "/");
  let host = w.site.host, path = url;
  const m = /^(?:https?:\/\/)([^/?#]+)(.*)$/i.exec(url);
  if (m) { host = m[1]; path = m[2] || "/"; } else if (!url.startsWith("/")) { const m2 = /^([^/?#]+)(.*)$/.exec(url); host = m2[1]; path = m2[2] || "/"; }
  if (host.split(":")[0] !== w.site.host) return termSay(w, "err", `curl: (6) Could not resolve host: ${host}`);
  if (!path.startsWith("/")) path = "/" + path;
  method = method || (data != null ? "POST" : "GET");
  const hs = headers.slice(); if (data != null && !hs.some(h => /^content-type$/i.test(h[0]))) hs.push(["Content-Type", "application/x-www-form-urlencoded"]);
  hs.push(["User-Agent", "curl/8.5.0"], ["Accept", "*/*"]);
  const raw = withCookies(w, SQLI.buildRaw({ method, url: path, host: w.site.host, headers: hs, body: data ?? "" }).replace(/\nUser-Agent: Mozilla[^\n]*/g, ""));
  const e = await sendUi(w, raw, "terminal"); if (!e) return;
  const r = e.res;
  if (r.req && r.req.error) return termSay(w, "err", "curl: (52) " + r.req.error);
  termSay(w, "out", (inc ? r.head + "\n\n" : "") + clip(r.body, 4000));
  termSay(w, "dim", `← ${r.status} ${r.statusText} · ${fmtB(r.len)} · ${dec(r.ms / 1000, 3)} s`);
  labStatus(w);
}

/* ---------- Escáner (pasivo: solo calcula con lo que has visitado) ---------- */
const SQL_ERR = /mysqli_sql_exception|You have an error in your SQL syntax|pg_query\(\)|PG::|SqlException|ORA-\d{5}|oci_execute|SQLite3::|SQLITE_ERROR|syntax error at or near|Unclosed quotation mark/i;
function scanAlerts(w) {
  const al = []; const seen = new Set();
  const add = (id, sev, name, url, ev, wstg, n) => { const key = id + (/^(sqlerr|slow)$/.test(id) ? "|" + url : ""); if (seen.has(key)) return; seen.add(key); al.push({ id, sev, name, url, ev, wstg, n }); };
  const hosts = new Set();
  for (const e of w.hist) {
    const r = e.res, url = e.method + " " + e.path;
    const m = SQL_ERR.exec(r.body); if (m) { const i = Math.max(0, m.index - 40); add("sqlerr", "Media", tx("Mensaje de error de base de datos visible", "Visible database error message"), url, "…" + r.body.slice(i, i + 160).replace(/\s+/g, " ") + "…", "INPV-05", e.n); }
    const srv = (r.headers.find(h => /^server$/i.test(h[0])) || [])[1]; if (srv && /\d/.test(srv)) add("server", "Baja", tx("La cabecera Server revela la versión", "The Server header reveals the version"), url, "Server: " + srv, "", e.n);
    for (const [k, v] of r.headers) if (/^set-cookie$/i.test(k)) { if (!/;\s*secure/i.test(v)) add("cookie-secure", "Baja", tx("Cookie sin atributo Secure", "Cookie without the Secure attribute"), url, v, "", e.n); if (!/;\s*httponly/i.test(v)) add("cookie-http", "Media", tx("Cookie sin atributo HttpOnly", "Cookie without the HttpOnly attribute"), url, v, "", e.n); }
    if (r.ms >= 2000) add("slow", "Info", tx("Respuesta lenta", "Slow response"), url, `${tx("Tardó", "It took")} ${fmtMs(r.ms)}${tx(". Compara con tu línea base: puede ser carga o un retardo provocado por una consulta.", ". Compare it with your baseline: it may be load or a delay caused by a query.")}`, "INPV-05", e.n);
    if (!hosts.has(e.host)) { hosts.add(e.host); const has = n => r.headers.some(h => h[0].toLowerCase() === n); const miss = ["x-frame-options", "content-security-policy", "x-content-type-options"].filter(n => !has(n)); if (miss.length) add("hdrs", "Info", tx("Faltan cabeceras de seguridad", "Security headers missing"), url, tx("Sin: ", "Missing: ") + miss.join(", "), "", e.n); }
  }
  const ord = { Alta: 0, Media: 1, Baja: 2, Info: 3 }; return al.sort((a, b) => ord[a.sev] - ord[b.sev] || a.n - b.n);
}
const SEV_N = { Alta: L("Alta", "High"), Media: L("Media", "Medium"), Baja: L("Baja", "Low"), Info: "Info" };
function scanTree(w) {
  const t = new Map();
  for (const e of w.hist) {
    const req = e.res.req; if (!req || req.error) continue;
    const n = t.get(req.path) || { path: req.path, count: 0, params: new Set(), status: e.res.status };
    n.count++; n.status = e.res.status;
    Object.keys(req.get || {}).forEach(k => n.params.add("GET " + k)); Object.keys(req.post || {}).forEach(k => n.params.add("POST " + k));
    Object.keys(req.cookies || {}).forEach(k => n.params.add("COOKIE " + k));
    t.set(req.path, n);
  }
  return [...t.values()].sort((a, b) => a.path.localeCompare(b.path));
}
function panelScanner(w) {
  const tree = scanTree(w), al = scanAlerts(w);
  const tone = { Alta: "bad", Media: "warn", Baja: "info", Info: "gray" };
  return `<div class="tool-bar"><button type="button" class="btn primary" data-lab="scan-crawl" data-busy-btn>${ic("radar", "sm")}${tx("Rastrear enlaces", "Crawl links")}</button><span class="faint small">${tx("Sigue solo los enlaces de las páginas que ya cargaste, sin modificar nada.", "Follows only the links on pages you already loaded, without changing anything.")}</span></div>
  <div class="two scan">
    <section aria-labelledby="sc-tree"><h3 class="small" id="sc-tree">${ic("network", "sm")}${tx("Mapa del sitio", "Site map")} <span class="num faint">${tree.length}</span></h3>
      ${tree.length ? `<ul class="tree"><li class="host mono"><b>${esc(w.site.host)}</b><ul>${tree.map(n => `<li><span class="mono cut">${esc(n.path)}</span><span class="st st-${statusTone(n.status)} num">${n.status}</span><span class="faint small num">×${n.count}</span>${n.params.size ? `<span class="params small mono">${[...n.params].map(p => `<span class="chip">${esc(p)}</span>`).join("")}</span>` : ""}</li>`).join("")}</ul></li></ul>` : `<div class="empty-st sm">${ic("network")}<p class="muted">${tx("Aún no hay nada. Navega o pulsa Rastrear enlaces.", "Nothing yet. Browse or press Crawl links.")}</p></div>`}</section>
    <section aria-labelledby="sc-al"><h3 class="small" id="sc-al">${ic("triangle-alert", "sm")}${tx("Alertas pasivas", "Passive alerts")} <span class="num faint">${al.length}</span></h3>
      ${al.length ? `<ul class="alerts">${al.map(a => `<li><details><summary><span class="sev sev-${tone[a.sev]}">${T(SEV_N[a.sev])}</span><span class="grow">${esc(a.name)}</span><span class="faint small mono cut">${esc(a.url)}</span></summary><div class="a-body"><pre class="code mono">${esc(a.ev)}</pre>${a.wstg ? `<p class="small">${tx("Prueba WSTG:", "WSTG test:")} ${wstgLink(a.wstg)}</p>` : ""}<button type="button" class="btn btn-ghost btn-sm" data-lab="h-rep" data-n="${a.n}">${ic("rotate-ccw", "sm")}${tx("Abrir en el Repeater", "Open in Repeater")}</button></div></details></li>`).join("")}</ul>` : `<div class="empty-st sm">${ic("shield-check")}<p class="muted">${tx("Sin alertas con lo que has visitado.", "No alerts for what you have visited.")}</p></div>`}</section>
  </div>
  ${helpLine(tx("El escáner es pasivo: solo interpreta respuestas que ya has obtenido. Que no haya alertas no prueba que el sitio sea seguro; confirma siempre con tus propias pruebas.", "The passive scan only interprets responses you already have. No alerts does not prove the site is safe: always confirm with your own tests."))}`;
}
async function scanCrawl(w) {
  if (w.busy) return;
  if (!w.hist.length) { await sendUi(w, withCookies(w, SQLI.buildRaw({ method: "GET", url: "/", host: w.site.host })), tx("escáner", "scanner")); }
  let guard = 0;
  while (guard++ < 40) {
    const links = new Set();
    for (const e of w.hist) { const doc = new DOMParser().parseFromString(e.res.body, "text/html"); doc.querySelectorAll("a[href]").forEach(a => { let h = a.getAttribute("href"); if (/^https?:\/\//i.test(h)) { try { const u = new URL(h); if (u.host !== w.site.host) return; h = u.pathname + u.search; } catch { return; } } if (h.startsWith("/")) links.add(h); }); }
    const next = [...links].filter(h => !w.scanned.has(h) && !w.hist.some(e => e.res.req && (e.res.req.target === h) && e.method === "GET"));
    if (!next.length) break;
    const h = next[0]; w.scanned.add(h);
    await sendUi(w, withCookies(w, SQLI.buildRaw({ method: "GET", url: h, host: w.site.host })), tx("escáner", "scanner"));
    const st = $("#lab-st"); if (st) st.textContent = `${tx("Rastreando…", "Crawling…")} ${w.seq}`;
  }
  if (w.tool === "scanner") paintTool(w); toast(tx(`Rastreo completado: ${scanTree(w).length} rutas`, `Crawl finished: ${scanTree(w).length} paths`), "radar");
}

/* ---------- Checklist ---------- */
function panelChecklist(w) {
  const x = SESSIONS.find(s => s.ch.includes(w.c)) || AUDITS.find(a => a.ch.includes(w.c));
  if (!x || !(x.steps || []).length) return `<div class="empty-st sm">${ic("list-checks")}<p class="muted">${tx("Este reto no tiene checklist.", "This challenge has no checklist.")}</p></div>`;
  if (!x._audit && AUDITS.includes(x)) x._audit = true;
  return `<div class="task-card">${auditTaskHtml(x)}</div>`;
}

/* ---------- informes ---------- */
const repKey = (c, k) => c.id + ":" + k;
function reportHtml(c, k) {
  const rp = c.report; if (!rp) return "";
  const key = repKey(c, k), saved = UI.reports[key], res = UI.repRes[key];
  let body = "";
  if (rp.type === "vectors") body = `<label for="rp-vec" class="lbl">${esc(T(rp.label))}</label><textarea id="rp-vec" class="input mono" rows="7" spellcheck="false" placeholder="${esc(rp.ph || "")}" data-rp="vectors">${esc(saved || "")}</textarea>`;
  else if (rp.type === "flag") body = `<label for="rp-flag" class="lbl">${esc(T(rp.label))}</label><input id="rp-flag" class="input mono" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="${esc(rp.ph)}" value="${esc(saved || "")}" data-rp="flag">`;
  else if (rp.type === "patch") {
    const a = saved || rp.init[k], ls = Object.keys(rp.init[k].listas || {});
    body = `<p class="lbl">${esc(T(rp.label))}</p><label class="small" for="rp-sql">${tx("Consulta", "Query")}</label><textarea id="rp-sql" class="input mono" rows="4" spellcheck="false" data-rp="patch" data-f="sql">${esc(a.sql)}</textarea>
      <label class="small" for="rp-par">${tx("Parámetros enlazados, en orden y separados por comas", "Bound parameters, in order and separated by commas")}</label><input id="rp-par" class="input mono" spellcheck="false" autocomplete="off" data-rp="patch" data-f="params" value="${esc(a.params || "")}">
      ${ls.map(n => `<label class="small" for="rp-l-${n}">${tx("Lista blanca de", "Allowlist for")} <code>{${n}}</code></label><input id="rp-l-${n}" class="input mono" spellcheck="false" autocomplete="off" data-rp="patch" data-f="listas" data-n="${n}" value="${esc((a.listas || {})[n] || "")}">`).join("")}
      ${res && res.det ? `<ul class="rp-det">${res.det.map(d => `<li class="${d.ok ? "ok" : "bad"}">${ic(d.ok ? "circle-check" : "triangle-alert", "sm")}<span class="pill ${d.mal ? "warn" : ""}">${d.mal ? tx("ataque", "attack") : tx("legítima", "legitimate")}</span><code class="mono wrap-any">${esc(d.txt)}</code>${d.por ? `<span class="small">${esc(T(d.por))}</span>` : ""}</li>`).join("")}</ul>` : ""}`;
  } else if (rp.type === "rows") {
    const rows = rp.rows[k] || rp.rows.u, ans = saved || [];
    body = `<p class="lbl">${esc(T(rp.label))}</p><div class="rp-rows">${rows.map(([id, lab, own], i) => `<div class="rp-row"><div class="grow"><b class="${typeof id === "string" ? "mono " : ""}small">${esc(T(id))}</b><span class="muted small"> ${esc(T(lab))}</span></div><label class="sr" for="rp-s${i}">${tx("Respuesta para", "Answer for")} ${esc(T(id))} ${esc(T(lab))}</label><select class="input sm" id="rp-s${i}" data-rp="row" data-i="${i}"><option value="">${tx("Sin evaluar", "Not assessed")}</option>${(own || rp.options).map(([v, l]) => `<option value="${esc(v)}" ${ans[i] === v ? "selected" : ""}>${esc(T(l))}</option>`).join("")}</select></div>`).join("")}</div>`;
  } else if (rp.type === "code") {
    const sn = rp.snippets[k] || rp.snippets.u, ans = saved || [];
    body = `<p class="lbl">${esc(T(rp.label))}</p><div class="rp-snips">${sn.map((s, i) => { const a = ans[i] || {}, lines = T(s.code).split("\n"); return `<fieldset class="snip"><legend class="small"><b>${i + 1}.</b> ${esc(T(s.lang))}</legend><pre class="code mono">${lines.map((l, j) => `<span class="ln"><i class="num">${j + 1}</i>${esc(l) || " "}</span>`).join("\n")}</pre>${hasFlag(c.id, k) && s.why ? `<p class="small muted">${esc(T(s.why))}</p>` : ""}
      <div class="snip-ctl"><div class="seg sm" role="group" aria-label="${tx("Veredicto del fragmento ", "Verdict for snippet ")}${i + 1}">${[["vuln", "Vulnerable", true], ["safe", tx("Segura", "Safe"), false]].map(([v, l, b]) => `<button type="button" data-rp="snip" data-i="${i}" data-v="${v}" aria-pressed="${a.vuln === b && a.vuln !== undefined}">${l}</button>`).join("")}</div>
      ${a.vuln ? `<label class="small" for="rp-l${i}">${tx("Línea culpable", "Faulty line")}</label><select class="input sm" id="rp-l${i}" data-rp="line" data-i="${i}"><option value="">—</option>${lines.map((_, j) => `<option value="${j + 1}" ${a.line === j + 1 ? "selected" : ""}>${j + 1}</option>`).join("")}</select>` : ""}</div></fieldset>`; }).join("")}</div>`;
  }
  return `<section class="card report" aria-labelledby="h-rp"><div class="h2row">${ic("file-text")}<h2 id="h-rp">${tx("Informe del reto", "Challenge report")}</h2><span class="grow"></span><span class="pill ${k === "r" ? "warn" : ""}">${k === "u" ? tx("usuario", "user") : "root"}</span></div>
    ${body}
    <div class="row-actions"><button type="button" class="btn primary" data-act="rp-submit" data-cid="${c.id}">${ic("flag", "sm")}${tx("Entregar informe", "Submit report")}</button></div>
    <p class="rp-res ${res ? (res.ok ? "ok" : "bad") : ""}" id="rp-res" role="status" aria-live="polite">${res ? `${ic(res.ok ? "circle-check" : "triangle-alert", "sm")}${esc(T(res.msg))}` : ""}</p></section>`;
}
function reportSubmit(cid) {
  const c = chById(cid), k = variantOf(cid), rp = c.report, key = repKey(c, k);
  let ans = UI.reports[key];
  if (rp.type === "rows") { const n = (rp.rows[k] || rp.rows.u).length; ans = Array.from({ length: n }, (_, i) => (ans || [])[i] || ""); }
  if (rp.type === "flag") ans = $("#rp-flag") ? $("#rp-flag").value : ans || "";
  if (rp.type === "patch") ans = ans || rp.init[k];
  if (rp.type === "vectors") ans = $("#rp-vec") ? $("#rp-vec").value : ans || "";
  if (rp.type === "code") { const n = (rp.snippets[k] || rp.snippets.u).length; ans = Array.from({ length: n }, (_, i) => (ans || [])[i] || {}); }
  const res = rp.check(ans, k, { SQL: SQLMOD }); UI.repRes[key] = res;
  if (res.ok && !hasFlag(cid, k)) { awardFlag(cid, k); toast(tFlag(k), "flag"); render({ keepScroll: true }); return; }
  render({ keepScroll: true });
  
}

/* ---------- Herramientas (página de catálogo) ---------- */
function viewTools() {
  const first = SESSIONS[0] && SESSIONS[0].ch.find(c => c.site);
  return `${head("wrench", tx("Laboratorio", "Lab"), tx("Las herramientas", "The tools"), tx("Nueve paneles y un sqlmap simulado que comparten el mismo sitio y el mismo historial dentro de cada reto. Son simulaciones propias: no incluyen código ni logos de herramientas reales y no pueden salir a la red.", "Nine panels and a simulated sqlmap that share the same site and the same history inside each challenge. They are original simulations: they contain no code or logos from real tools and cannot reach the network."))}
  <h2 class="sr">${tx("Lista de herramientas", "Tool list")}</h2><div class="tools-grid">${TOOLS.map(t => `<article class="card tool-c"><span class="si">${ic(t.icon)}</span><h3>${esc(T(t.name))}</h3><p class="muted">${esc(T(t.desc))}</p></article>`).join("")}</div>
  <section class="card" data-sty="margin-top:16px" aria-labelledby="h-nl"><div class="h2row">${ic("lightbulb")}<h2 id="h-nl">${tx("Cómo se usan juntas", "How they work together")}</h2></div>
    <ol class="steps"><li>${tx("Recorre el sitio con el <b>Navegador</b> y fíjate en los formularios (activa «Mostrar campos ocultos»).", "Walk the site with the <b>Browser</b> and look at the forms (turn on “Show hidden fields”).")}</li><li>${tx("Activa la intercepción del <b>Proxy</b> y envía un formulario: edita la petición antes de reenviarla o mándala al <b>Repeater</b>.", "Turn on interception in the <b>Proxy</b> and submit a form: edit the request before forwarding it or send it to the <b>Repeater</b>.")}</li><li>${tx("En el <b>Repeater</b> repite y compara respuestas: estado, longitud, tiempo y contenido.", "In the <b>Repeater</b>, repeat and compare responses: status, length, time and content.")}</li><li>${tx("Cuando tengas que probar muchas cargas o extraer un dato carácter a carácter, marca las posiciones en el <b>Intruder</b>.", "When you need to try many payloads or extract data character by character, mark the positions in the <b>Intruder</b>.")}</li><li>${tx("Si la respuesta no dice nada, busca la llamada de la base de datos en el <b>Collaborator</b> y convierte lo que llegue con el <b>Decoder</b>.", "If the response says nothing, look for the database's call in the <b>Collaborator</b> and convert what arrives with the <b>Decoder</b>.")}</li><li>${tx("Usa la <b>Terminal</b> para reproducir la prueba con curl o automatizarla con sqlmap, y el <b>Escáner</b> para ver el mapa y las alertas pasivas.", "Use the <b>Terminal</b> to reproduce the test with curl or automate it with sqlmap, and the <b>Scanner</b> to see the map and passive alerts.")}</li><li>${tx("Marca los pasos del <b>Checklist WSTG</b> y entrega el informe.", "Tick the steps in the <b>WSTG checklist</b> and submit the report.")}</li></ol>
    ${first ? `<a class="btn primary" href="#/s/${SESSIONS[0].id}/c/${first.id}">${ic("play", "sm")}${tx("Probarlas en el primer reto con sitio", "Try them on the first challenge with a site")}</a>` : ""}</section>`;
}

/* ---------- eventos ---------- */
function curW() { const h = $("#tool-panel"); if (!h) return null; return WS.get(wsKey(h.dataset.cid, variantOf(h.dataset.cid))) || null; }
document.addEventListener("click", async e => {
  const a = e.target.closest?.("[data-act]"), l = e.target.closest?.("[data-lab]"), rp = e.target.closest?.("[data-rp]");
  if (a) {
    const act = a.dataset.act, cid = a.dataset.cid;
    if (act === "lab-tool") { const w = curW(); if (!w) return; w.tool = a.dataset.v; ltSelect(a); paintTool(w); return; }
    if (act === "variant") { UI.variant[cid] = a.dataset.v; render({ keepScroll: true }); return; }
    if (act === "hint") { const n = revealHint(cid); toast(`${tx("Pista", "Hint")} ${n}`, "lightbulb"); render({ keepScroll: true }); return; }
    if (act === "show-ref") { const rb = $("#ref-box"); if (rb) { rb.hidden = !rb.hidden; } return; }
    if (act === "rp-submit") { reportSubmit(cid); return; }
    if (act === "site-reset") { const w = WS.get(wsKey(cid, variantOf(cid))); if (!w) return; if (w.hist.length && !(await confirmBox(tx("Se vaciarán el historial, la cola del Proxy y las respuestas del Repeater, y el sitio volverá a su estado inicial. Tu progreso y tus flags no cambian.", "The history, the Proxy queue and the Repeater responses will be cleared, and the site will return to its initial state. Your progress and flags do not change."), { okLabel: tx("Reiniciar sitio", "Reset site") }))) return; resetSite(w); const st = $("#lab-st"); if (st) st.textContent = tx("Sin tráfico todavía", "No traffic yet"); paintTool(w); toast(tx("Sitio reiniciado", "Site reset"), "eraser"); return; }
  }
  if (rp) {
    const c = chById($("#tool-panel")?.dataset.cid || $("#flags-box")?.dataset.cid); if (!c) return;
    const k = variantOf(c.id), key = repKey(c, k);
    if (rp.dataset.rp === "snip") { const arr = UI.reports[key] = UI.reports[key] || []; const i = +rp.dataset.i; arr[i] = { ...(arr[i] || {}), vuln: rp.dataset.v === "vuln" }; if (!arr[i].vuln) delete arr[i].line; const y = scrollY; const box = rp.closest("fieldset"); render({ keepScroll: true }); void box; scrollTo(0, y); }
    return;
  }
  if (!l) return;
  const w = curW(); if (!w) return; const d = l.dataset.lab;
  if (d === "b-load") browserNav(w, "GET", w.url);
  else if (d === "proxy-tab") { w.proxyTab = l.dataset.v; paintTool(w); }
  else if (d === "icpt-toggle") { w.intercept = !w.intercept; paintTool(w); toast(w.intercept ? tx("Intercepción activada", "Interception on") : tx("Intercepción desactivada", "Interception off"), "waypoints"); }
  else if (d === "icpt-fwd") { const ta = $("#icpt-req"); const q = w.queue.shift(); if (!q) return; const e2 = await sendUi(w, ta ? ta.value : q.raw, q.source); if (e2 && q.from === "browser") showInBrowser(w, e2); syncProxyBadge(w); if (w.tool === "proxy") paintTool(w); }
  else if (d === "icpt-drop") { w.queue.shift(); w.status = tx("Petición descartada en el Proxy.", "Request dropped in the Proxy."); syncProxyBadge(w); paintTool(w); toast(tx("Petición descartada", "Request dropped"), "x"); }
  else if (d === "icpt-rep") { const ta = $("#icpt-req"); const q = w.queue.shift(); if (q) loadIntoRepeater(w, ta ? ta.value : q.raw); }
  else if (d === "h-sel") { w.sel = +l.dataset.n; paintTool(w); }
  else if (d === "h-rep") { const h = w.hist.find(x => x.n === +l.dataset.n); if (h) loadIntoRepeater(w, h.raw); }
  else if (d === "rep-tab") { const t = w.rep[w.repCur], ta = $("#rep-req"); if (ta) t.req = ta.value; w.repCur = +l.dataset.i; paintTool(w); }
  else if (d === "rep-new") { const ta = $("#rep-req"); if (ta) w.rep[w.repCur].req = ta.value; newRepTab(w, w.rep[w.repCur].req); paintTool(w); }
  else if (d === "rep-restore") { const ta = $("#rep-req"); if (ta) { ta.value = w.startRaw; w.rep[w.repCur].req = w.startRaw; coachPaint(); } }
  else if (d === "rep-send") repSend(w);
  else if (d === "rep-view") { w.repView = l.dataset.v; paintRepResp(w); const t = $$("[data-lab=rep-view]"); t.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === w.repView))); }
  else if (d === "scan-crawl") scanCrawl(w);
  else if (d === "term-focus") { if (!getSelection().toString()) $("#term-in")?.focus(); }
});
document.addEventListener("submit", e => {
  const f = e.target; const w = curW();
  if (f.matches?.("[data-lab='b-go']")) { e.preventDefault(); if (!w) return; let u = $("#b-url").value.trim() || "/"; if (!u.startsWith("/")) u = "/" + u; browserNav(w, "GET", u); return; }
  if (f.matches?.("[data-lab='term-run']")) { e.preventDefault(); if (!w) return; const i = $("#term-in"); const v = i.value; i.value = ""; termRun(w, v); return; }
  if (f.closest?.("#site-view, #rep-render")) {
    e.preventDefault(); if (!w || f.closest("#rep-render")) return;
    const method = (f.getAttribute("method") || "GET").toUpperCase(); let action = f.getAttribute("action") || w.url.split("?")[0]; if (/^https?:\/\//i.test(action)) { try { const u = new URL(action); if (u.host !== w.site.host) return toast(tx("Destino externo bloqueado en el laboratorio", "External destination blocked in the lab"), "shield"); action = u.pathname; } catch { return; } }
    const data = new FormData(f), pairs = []; for (const [k, v] of data.entries()) pairs.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)));
    const qs = pairs.join("&");
    if (method === "POST") browserNav(w, "POST", action, qs); else browserNav(w, "GET", action.split("?")[0] + (qs ? "?" + qs : ""));
  }
});
document.addEventListener("click", e => {
  const a = e.target.closest?.("#site-view a[href], #rep-render a[href]"); if (!a) return;
  e.preventDefault(); const w = curW(); if (!w || a.closest("#rep-render")) return;
  let h = a.getAttribute("href") || ""; if (/^https?:\/\//i.test(h)) { try { const u = new URL(h); if (u.host !== w.site.host) return toast(tx("Enlace externo bloqueado en el laboratorio", "External link blocked in the lab"), "shield"); h = u.pathname + u.search; } catch { return; } }
  if (!h.startsWith("/")) h = "/" + h.replace(/^\.?\//, "");
  browserNav(w, "GET", h);
});
document.addEventListener("input", e => {
  const t = e.target, w = curW();
  if (t.id === "h-q" && w) { w.histQ = t.value; const b = $("#h-rows"); if (b) b.innerHTML = histRows(w); }
  else if (t.id === "rep-q" && w) { w.repQ = t.value; const pos = t.selectionStart; paintRepResp(w); const q = $("#rep-q"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }
  else if (t.id === "rep-req" && w) w.rep[w.repCur].req = t.value;
  else if (t.dataset?.rp === "flag" || t.dataset?.rp === "patch") {
    const c = chById($("#flags-box")?.dataset.cid); if (!c) return; const k = variantOf(c.id), key = repKey(c, k);
    if (t.dataset.rp === "flag") UI.reports[key] = t.value;
    else { const a = UI.reports[key] = UI.reports[key] || structuredClone(c.report.init[k]); if (t.dataset.f === "listas") (a.listas = a.listas || {})[t.dataset.n] = t.value; else a[t.dataset.f] = t.value; }
  }
  else if (t.dataset?.rp === "vectors") { const c = chById($("#flags-box")?.dataset.cid); if (c) UI.reports[repKey(c, variantOf(c.id))] = t.value; }
});
document.addEventListener("change", e => {
  const t = e.target, w = curW();
  if (t.matches?.("[data-lab='show-hidden']") && w) { w.showHidden = t.checked; paintSite(w); }
  const rp = t.dataset?.rp; if (!rp) return;
  const c = chById($("#flags-box")?.dataset.cid); if (!c) return; const key = repKey(c, variantOf(c.id));
  if (rp === "row") { const a = UI.reports[key] = UI.reports[key] || []; a[+t.dataset.i] = t.value; }
  else if (rp === "line") { const a = UI.reports[key] = UI.reports[key] || []; const i = +t.dataset.i; a[i] = { ...(a[i] || {}), line: t.value ? +t.value : undefined }; }
});
document.addEventListener("keydown", e => {
  const t = e.target, w = curW(); if (!w) return;
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    if (t.id === "rep-req") { e.preventDefault(); repSend(w); }
    else if (t.id === "icpt-req") { e.preventDefault(); $("[data-lab='icpt-fwd']")?.click(); }
  }
  if (t.id === "term-in") {
    if (e.key === "ArrowUp") { e.preventDefault(); if (w.termPos > 0) { w.termPos--; t.value = w.termHist[w.termPos] || ""; } }
    else if (e.key === "ArrowDown") { e.preventDefault(); if (w.termPos < w.termHist.length) { w.termPos++; t.value = w.termHist[w.termPos] || ""; } }
    else if (e.key.toLowerCase() === "l" && e.ctrlKey) { e.preventDefault(); w.term = []; paintTool(w); $("#term-in")?.focus(); }
  }
  if ((e.key === "Enter" || e.key === " ") && t.matches?.("tr[data-lab='h-sel']")) { e.preventDefault(); w.sel = +t.dataset.n; paintTool(w); }
});

/* Carga de una petición desde un archivo (Dynamic Drop Zone, tipo «req») */
async function reqFileDrop(z, files) {
  const f = files[0]; if (!f) return; const w = curW();
  if (files.length > 1) return dzReject(z, tx("Suelta un solo archivo.", "Drop a single file."));
  if (!/\.(txt|http|req)$/i.test(f.name) && !/^text\//.test(f.type)) return dzReject(z, tx("Eso no es un archivo de texto (.txt).", "That is not a text file (.txt)."));
  if (f.size > 64 * 1024) return dzReject(z, tx("El archivo pasa de 64 KB: no parece una petición HTTP.", "The file is over 64 KB: it does not look like an HTTP request."));
  const raw = (await f.text()).replace(/\r\n/g, "\n"); const p = SQLI.parseRequest(raw);
  if (p.error) return dzReject(z, p.error);
  if (!w) return;
  dzSwallow(z); setTimeout(() => loadIntoRepeater(w, raw), REDUCED.matches ? 0 : 700); dzMsg(z, `${tx("Petición cargada:", "Request loaded:")} ${p.method} ${p.path}`);
}
