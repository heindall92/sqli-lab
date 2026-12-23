/* SQLi Lab · vistas y eventos. Depende de data.js, state.js, core.js, lab.js, tools.js y about.js. */
"use strict";

indexChallenges();
S = cleanState(store.get(DKEY));

const SC_CATS = [
  ["session", () => tx("Sesiones", "Sessions"), "layers"],
  ["challenge", () => tx("Retos", "Challenges"), "flag"],
  ["drill", () => tx("Entreno", "Training"), "dumbbell"],
  ["audit", () => tx("Auditoría", "Audit"), "crosshair"],
  ["tool", () => tx("Herramientas", "Tools"), "wrench"],
  ["term", () => tx("Glosario", "Glossary"), "book-a"],
  ["res", () => tx("Recursos", "Resources"), "library"],
  ["wstg", () => "WSTG", "shield-check"],
  ["page", () => tx("Páginas", "Pages"), "layout-dashboard"],
  ["action", () => tx("Acciones", "Actions"), "sliders-horizontal"],
];
let scOn = new Set(SC_CATS.map(c => c[0])), scCleared = null;
const KIND_ICON = { doc: "book-open", video: "circle-play", lab: "flask-conical", wstg: "shield-check", tool: "wrench", course: "graduation-cap", src: "code" };

function scItems() {
  const it = [], add = (key, cat, icon, label, sub, run) => it.push({ key, cat, icon, label, sub, run, hay: fold(label + " " + (sub || "")) });
  PAGES.forEach(p => add("p:" + p.id, "page", p.icon, p.label(), "", () => go(p.hash)));
  SESSIONS.forEach(x => add("s:" + x.id, "session", x.icon, `${sNum(x)} · ${T(x.title)}`, T(x.goal), () => go("#/s/" + x.id)));
  SESSIONS.forEach(x => (x.ch || []).forEach(c => add("c:" + c.id, "challenge", "flag", T(c.t), `${sNum(x)} · ${kindName(c.kind)} · ${ctxName(c.ctx)} · WSTG-${c.wstg}`, () => go("#/s/" + x.id + "/c/" + c.id))));
  AUDITS.forEach(x => { x._audit = true; add("au:" + x.id, "audit", x.icon, `${sNum(x)} · ${T(x.title)}`, T(x.goal), () => go("#/a/" + x.id));
    (x.ch || []).forEach(c => add("c:" + c.id, "audit", "flag", T(c.t), `${sNum(x)} · ${kindName(c.kind)} · WSTG-${c.wstg}`, () => go("#/a/" + x.id + "/c/" + c.id))); });
  DRILLS.forEach((n, i) => n.ex.forEach(x => add("d:" + x.id, "drill", n.icon, T(x.t), `N${i + 1} · ${T(n.t)} · ${SQLI.dialectName(x.m)}`, () => go(drillHash(x)))));
  glSorted().forEach(g => add("g:" + g.id, "term", "book-a", g.n, g.d, () => { GL.q = ""; go("#/glosario", { hl: "g-" + g.id }); }));
  TOOLS.forEach(t => add("t:" + t.id, "tool", t.icon, T(t.name), T(t.desc), () => go("#/herramientas")));
  Object.entries(RES).forEach(([k, r]) => add("r:" + k, "res", KIND_ICON[r.k] || "link", T(r.t), r.s, () => window.open(r.u, "_blank", "noopener")));
  Object.entries(WSTG_T).forEach(([k, w]) => add("w:" + k, "wstg", "shield-check", `WSTG-${k} · ${T(w.n)}`, "", () => go("#/wstg", { hl: k })));
  add("act:theme", "action", settings.theme === "dark" ? "sun" : "moon", themeLabel(), "Shift+T", toggleTheme);
  add("act:lang", "action", "languages", LANG === "es" ? "Switch to English" : "Cambiar a español", "ES / EN", () => setLang(LANG === "es" ? "en" : "es"));
  add("act:export", "action", "download", tx("Exportar progreso (.json)", "Export progress (.json)"), "", exportJson);
  add("act:import", "action", "upload", tx("Importar progreso", "Import progress"), "", () => go("#/ajustes", { focusDz: true }));
  add("act:help", "action", "circle-help", tx("Ayuda y atajos de teclado", "Help and keyboard shortcuts"), "?", openHelp);
  return it;
}

const PAGES = [
  { id: "home", hash: "#/", icon: "layout-dashboard", label: () => tx("Resumen", "Overview") },
  { id: "sessions", hash: "#/sesiones", icon: "layers", label: () => tx("Sesiones", "Sessions") },
  { id: "train", hash: "#/entreno", icon: "dumbbell", label: () => tx("Entreno", "Training") },
  { id: "audits", hash: "#/auditoria", icon: "crosshair", label: () => tx("Auditoría", "Audit") },
  { id: "tools", hash: "#/herramientas", icon: "wrench", label: () => tx("Herramientas", "Tools") },
  { id: "cheat", hash: "#/chuleta", icon: "book-open", label: () => tx("Chuleta", "Cheat sheet") },
  { id: "gloss", hash: "#/glosario", icon: "book-a", label: () => tx("Glosario", "Glossary") },
  { id: "res", hash: "#/recursos", icon: "library", label: () => tx("Recursos", "Resources") },
  { id: "wstg", hash: "#/wstg", icon: "shield-check", label: () => tx("Mapa WSTG", "WSTG map") },
  { id: "settings", hash: "#/ajustes", icon: "settings", label: () => tx("Ajustes", "Settings") },
  { id: "about", hash: "#/acerca", icon: "info", label: () => tx("Acerca de", "About"), tab: false },
  { id: "profile", hash: "#/perfil", icon: "user-round", label: () => tx("Perfil", "Profile"), tab: false },
];

function route() {
  const h = location.hash.replace(/^#\/?/, ""), [a, b, c, d] = h.split("/");
  if (a === "s" && SESSIONS.some(x => x.id === b)) {
    if (c === "c" && d && chById(d)) return { name: "challenge", sid: b, cid: d };
    return { name: "session", id: b };
  }
  if (a === "a" && AUDITS.some(x => x.id === b)) {
    if (c === "c" && d && chById(d)) return { name: "challenge", sid: b, cid: d, audit: true };
    return { name: "audit", id: b };
  }
  if (a === "entreno" && DRILL_BY.has(b)) return { name: "drill", id: b };
  return { name: { entreno: "train", glosario: "gloss", sesiones: "sessions", auditoria: "audits", herramientas: "tools", chuleta: "cheat", recursos: "res", wstg: "wstg", ajustes: "settings", acerca: "about", perfil: "profile" }[a] || "home" };
}
let NAV_OPTS = {}, firstRender = true;
function go(hash, opts = {}) { NAV_OPTS = opts; const cur = location.hash || "#/"; if (cur === hash) render(); else location.hash = hash; }
addEventListener("hashchange", () => render());
const UI = { sessFilter: "all", auditFilter: "all", resKind: "all", resQ: "", variant: {}, drafts: {}, outTab: "page", last: {}, reports: {}, repRes: {} };

const meter = (p, label) => `<div class="meter ${p >= 1 ? "full" : ""}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p * 100)}" aria-label="${esc(label)}"><i data-sty="--p:${p.toFixed(3)}"></i></div>`;
const shortDate = d => parseYmd(d).toLocaleDateString(locale(), { day: "numeric", month: "short" });
const NEWTAB = () => `<span class="sr">${tx(" (se abre en otra pestaña)", " (opens in a new tab)")}</span>`;
const KIND_NAME = { doc: () => tx("Documentación", "Docs"), video: () => tx("Vídeos", "Videos"), lab: () => tx("Laboratorios", "Labs"), wstg: () => "WSTG", tool: () => tx("Herramientas", "Tools"), course: () => tx("Cursos", "Courses"), src: () => tx("Código", "Source") };
const resRow = (r, extra = "") => `<a class="lk" href="${esc(r.u)}" target="_blank" rel="noopener noreferrer"><span class="ico">${ic(KIND_ICON[r.k] || "link", "sm")}</span><span class="tx"><b>${esc(T(r.t))}</b><span>${extra}${esc(r.s)}</span></span><span class="ext">${ic("external-link", "sm")}</span>${NEWTAB()}</a>`;
const wstgLink = k => `<a class="pill mono" href="${esc(WSTG_T[k].u)}" target="_blank" rel="noopener noreferrer" title="${esc(T(WSTG_T[k].n))}">WSTG-${k}<span class="sr"> · ${esc(T(WSTG_T[k].n))}</span>${NEWTAB()}</a>`;
function wstgCov() {
  return WSTG_CATS.map(([c, name]) => {
    const ids = Object.keys(WSTG_T).filter(k => k.startsWith(c + "-"));
    const done = ids.filter(k => [...SESSIONS, ...AUDITS].some(x => (x.wstg || []).includes(k) && sStat(x).st === "done"));
    return { c, name, ids, done };
  }).filter(r => r.ids.length);
}
const head = (eyebrowIcon, eyebrow, title, lead, extra = "") => `<header class="ph"><div class="grow"><span class="eyebrow">${ic(eyebrowIcon, "sm")} ${eyebrow}</span><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}${extra}</div></header>`;

function sessCard(x) {
  const s = sStat(x), pl = planOf(x.id).filter(d => d >= ymd(new Date()))[0];
  return `<a class="sesc ${s.st}" href="#/s/${x.id}">
    <span class="top-r"><span class="n">${sNum(x)}</span>${s.st === "done" ? `<span class="pill ok">${ic("circle-check", "sm")}${tx("Hecha", "Done")}</span>` : s.st === "doing" ? `<span class="pill warn">${tx("En curso", "In progress")}</span>` : ""}<span class="si">${ic(x.icon)}</span></span>
    <h3>${esc(T(x.title))}</h3>
    ${meter(s.pct, `${sNum(x)}: ${s.d} ${tx("de", "of")} ${s.n} ${tx("flags", "flags")}`)}
    <span class="meta"><span class="num">${s.solved}/${s.total} ${tx("retos", "challenges")}</span><span class="num">${pl ? `${ic("calendar-days", "xs")} ${esc(shortDate(pl))} · ` : ""}${x.mins} min</span></span>
  </a>`;
}
function auditCard(x) {
  x._audit = true;
  const s = sStat(x);
  return `<a class="sesc ${s.st}" href="#/a/${x.id}">
    <span class="top-r"><span class="n">${sNum(x)}</span>${s.st === "done" ? `<span class="pill ok">${ic("circle-check", "sm")}${tx("Hecha", "Done")}</span>` : s.st === "doing" ? `<span class="pill warn">${tx("En curso", "In progress")}</span>` : ""}<span class="si">${ic(x.icon)}</span></span>
    <h3>${esc(T(x.title))}</h3>
    ${meter(s.pct, `${sNum(x)}`)}
    <span class="meta"><span class="num">${s.solved}/${s.total}</span><span class="num">${x.mins} min</span></span>
  </a>`;
}

function viewHome() {
  const t = totals(), nx = nextSession(), C = 2 * Math.PI * 62, cov = wstgCov(), pct = Math.round(t.pct * 100);
  const hola = S.profile.name ? `${tx("Hola", "Hi")}, ${S.profile.name}. ` : "", hello = hola + (t.d === 0 ? tx("Empieza por la sesión 1: aprende a detectar una inyección SQL con las herramientas del lab.", "Start with session 1: learn to detect a SQL injection with the lab's tools.")
    : t.done === SESSIONS.length ? tx("Has completado las nueve sesiones. Mide lo aprendido en las auditorías.", "You have completed all nine sessions. Test what you learned in the audits.")
    : tx(`Llevas ${t.flags} de ${t.flagsMax} flags y ${t.xp} XP. Sigue donde lo dejaste.`, `You have ${t.flags} of ${t.flagsMax} flags and ${t.xp} XP. Pick up where you left off.`));
  return `${head("bug", "SQLi Lab", tx("Aprende inyección SQL", "Learn SQL injection"), esc(hello))}
  <div class="hero-zone">
  <section class="card hero-banner" aria-labelledby="hero-t">
    <div class="hero-copy"><span class="eyebrow">${ic("database", "sm")} ${tx("Laboratorio", "Lab")} · eWPT</span>
      <h2 id="hero-t">SQLi Lab</h2>
      <p class="lead">${tx(`${ALL_CH.length} retos en cinco motores SQL, de la primera comilla a la defensa. Todo ocurre en tu navegador, sin red y con datos ficticios.`, `${ALL_CH.length} challenges across five SQL engines, from the first quote to the defence. It all happens in your browser, with no network and fictional data.`)}</p>
      <div class="cta">${nx ? `<a class="btn primary" href="#/s/${nx.id}">${ic("play", "sm")}${sStat(nx).st === "doing" ? tx("Continuar", "Continue") : tx("Empezar", "Start")}: ${sNum(nx)}</a>` : `<a class="btn primary" href="#/auditoria">${ic("crosshair", "sm")}${tx("Ir a Auditoría", "Go to Audit")}</a>`}
      <a class="btn btn-ghost" href="#/herramientas">${ic("wrench", "sm")}${tx("Las herramientas", "The tools")} (${TOOLS.length})</a></div>
    </div>
    <div class="hero-art" aria-hidden="true"></div>
  </section>
  </div>
  <div class="split" data-sty="margin-top:18px">
    <div class="stack">
      <section class="card" aria-labelledby="h-prog">
        <h2 id="h-prog" class="sr">${tx("Tu progreso", "Your progress")}</h2>
        <div class="hero">
          <div class="ring" role="img" aria-label="${tx(`Progreso: ${pct} %`, `Progress: ${pct}%`)}"><svg viewBox="0 0 148 148" aria-hidden="true"><circle class="trk" cx="74" cy="74" r="62"/><circle class="val" cx="74" cy="74" r="62" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - t.pct)).toFixed(2)}"/></svg><div class="c" aria-hidden="true"><b>${pct}%</b><span>${tx("del ciclo", "of the path")}</span></div></div>
          <div class="stats">
            <div class="stat"><b>${t.done}<span class="muted small">/${SESSIONS.length}</span></b><span>${tx("Sesiones hechas", "Sessions done")}</span></div>
            <div class="stat"><b>${t.flags}<span class="muted small">/${t.flagsMax}</span></b><span>${tx("Flags", "Flags")}</span></div>
            <div class="stat"><b class="tm">${t.xp} XP</b><span>${esc(T(t.lvl.name))}</span></div>
            <div class="stat"><b>${t.days}</b><span>${t.days === 1 ? tx("Día con actividad", "Day with activity") : tx("Días con actividad", "Days with activity")}</span></div>
          </div>
        </div>
        ${nx ? `<a class="next" href="#/s/${nx.id}"><span class="ico">${ic(nx.icon)}</span><span class="grow"><small>${sStat(nx).st === "doing" ? tx("Sigue con", "Continue with") : tx("Siguiente sesión", "Next session")} · ${sNum(nx)} · ${nx.mins} min</small><b>${esc(T(nx.title))}</b></span>${ic("arrow-right")}</a>`
          : `<p class="next"><span class="ico">${ic("trophy")}</span><b>${tx("Sesiones completas", "Sessions complete")}</b></p>`}
      </section>
      <section aria-labelledby="h-cyc"><div class="h2row">${ic("layers")}<h2 id="h-cyc">${tx("Las sesiones", "The sessions")}</h2><span class="grow"></span><a class="btn btn-ghost btn-sm" href="#/sesiones">${tx("Ver todas", "View all")}${ic("chevron-right", "sm")}</a></div>
        <div class="cycle">${SESSIONS.map(sessCard).join("")}</div></section>
    </div>
    <div class="stack">
      ${homeTrainHtml()}
      ${calendarHtml()}
      <section class="card" aria-labelledby="h-cov"><div class="h2row">${ic("shield-check")}<h2 id="h-cov">${tx("Pruebas WSTG", "WSTG tests")}</h2></div>
        <ul class="cov">${cov.map(r => `<li><span class="grow"><b>${r.c}</b> · ${esc(T(r.name))}</span><span class="num">${r.done.length}/${r.ids.length}</span></li>`).join("")}</ul>
        <a class="btn btn-ghost btn-sm" href="#/wstg">${tx("Abrir mapa", "Open map")}${ic("chevron-right", "sm")}</a>
      </section>
    </div>
  </div>`;
}

function homeTrainHtml() {
  const d = drillTotal(), n = DRILL_ALL.length, x = nextDrill();
  return `<section class="card" aria-labelledby="h-tr"><div class="h2row">${ic("dumbbell")}<h2 id="h-tr">${tx("Entreno", "Training")}</h2><span class="grow"></span><span class="num">${d}/${n}</span></div>${meter(d / n, tx("Ejercicios resueltos", "Exercises solved"))}
    <p class="muted small">${x ? `${tx("Un minuto cada uno. Siguiente", "One minute each. Next")}: ${esc(T(x.t))}` : tx("Todos resueltos.", "All solved.")}</p><a class="btn btn-ghost btn-sm" href="${x ? drillHash(x) : "#/entreno"}">${d ? tx("Seguir entrenando", "Keep training") : tx("Hacer el primero", "Do the first one")}${ic("chevron-right", "sm")}</a></section>`;
}
function viewSessions() {
  const f = UI.sessFilter;
  const list = SESSIONS.filter(x => f === "all" || sStat(x).st === f);
  return `${head("layers", tx("Contenido", "Content"), tx("Sesiones", "Sessions"), tx(`${SESSIONS.length} sesiones, del concepto a la defensa. Cada reto da flag de usuario y de root.`, `${SESSIONS.length} sessions, from the concept to the defence. Each challenge gives a user flag and a root flag.`))}
  ${ltabsHtml({ id: "sf", label: tx("Filtrar sesiones", "Filter sessions"), items: [["all", tx("Todas", "All"), String(SESSIONS.length)], ["doing", tx("En curso", "In progress"), String(SESSIONS.filter(x => sStat(x).st === "doing").length)], ["done", tx("Hechas", "Done"), String(SESSIONS.filter(x => sStat(x).st === "done").length)], ["todo", tx("Por hacer", "To do"), String(SESSIONS.filter(x => sStat(x).st === "todo").length)]], cur: f, act: "sess-filter" })}
  <div class="lt-card"><h2 class="sr">${tx("Lista de sesiones", "Session list")}</h2><div class="cycle">${list.map(sessCard).join("") || `<p class="muted">${tx("Nada en este filtro.", "Nothing in this filter.")}</p>`}</div></div>`;
}

function viewAudits() {
  AUDITS.forEach(x => { x._audit = true; });
  return `${head("crosshair", tx("Práctica", "Practice"), tx("Auditoría", "Audit"), tx("Mini-auditorías independientes al estilo WSTG, sin el andamiaje de las sesiones.", "Independent WSTG-style mini-audits, without the session scaffolding."))}
  <h2 class="sr">${tx("Lista de auditorías", "Audit list")}</h2><div class="cycle">${AUDITS.map(auditCard).join("")}</div>`;
}

function chRow(x, c, audit) {
  const f = flagsOf(c.id), href = audit ? `#/a/${x.id}/c/${c.id}` : `#/s/${x.id}/c/${c.id}`;
  const st = f.u && f.r ? "done" : (f.u || f.r) ? "doing" : "todo";
  return `<a class="chrow ${st}" href="${href}"><span class="ch-ic">${ic(f.u && f.r ? "circle-check" : "flag")}</span><span class="ch-t"><b>${esc(T(c.t))}</b><span class="muted small">${kindName(c.kind)} · ${ctxName(c.ctx)} · WSTG-${c.wstg} · ${tx("nivel", "level")} ${c.lvl}</span></span><span class="flags-mini" role="img" aria-label="${tx("Flag de usuario", "User flag")}: ${f.u ? tx("capturada", "captured") : tx("pendiente", "pending")} · Root: ${f.r ? tx("capturada", "captured") : tx("pendiente", "pending")}"><span class="${f.u ? "on" : ""}" aria-hidden="true">U</span><span class="${f.r ? "on root" : "root"}" aria-hidden="true">R</span></span></a>`;
}

function viewSession(id) {
  const x = SESSIONS.find(s => s.id === id); if (!x) return viewSessions();
  const s = sStat(x), i = SESSIONS.indexOf(x), prev = SESSIONS[i - 1], next = SESSIONS[i + 1];
  return `${head(x.icon, `${tx("Sesión", "Session")} ${pad2(i + 1)} ${tx("de", "of")} ${pad2(SESSIONS.length)}`, esc(T(x.title)), esc(T(x.goal)), `<div class="ph-a">${meter(s.pct, sNum(x))}<span class="num">${s.d}/${s.n} flags · ${x.mins} min</span></div>`)}
  <div class="split">
    <div class="stack">
      <section class="card" aria-labelledby="h-th"><div class="h2row">${ic("book-open")}<h2 id="h-th">${tx("Teoría", "Theory")}</h2></div>
        ${x.theory.map(t => `<p class="theory">${esc(T(t))}</p>`).join("")}
        <div class="pills">${(x.wstg || []).map(wstgLink).join("")}</div>
      </section>
      <section class="card" aria-labelledby="h-ch"><div class="h2row">${ic("flag")}<h2 id="h-ch">${tx("Retos", "Challenges")}</h2><span class="grow"></span><span class="num">${s.solved}/${s.total}</span></div>
        <div class="chlist">${(x.ch || []).map(c => chRow(x, c, false)).join("")}</div>
      </section>
      ${(x.steps || []).length ? `<section class="card task-card" aria-labelledby="h-st">${auditTaskHtml(x)}</section>` : ""}
      ${(x.res || []).length ? `<section class="card" aria-labelledby="h-rs"><div class="h2row">${ic("library")}<h2 id="h-rs">${tx("Recursos de la sesión", "Session resources")}</h2></div>${x.res.map(k => RES[k] ? resRow(RES[k]) : "").join("")}</section>` : ""}
    </div>
    <div class="stack">
      <section class="card" aria-labelledby="h-nt"><div class="h2row">${ic("notebook-pen")}<h2 id="h-nt">${tx("Notas", "Notes")}</h2><span class="grow"></span><span class="small faint" data-note-st></span></div>
        <div class="notes"><textarea data-note="${x.id}" rows="8" aria-label="${tx("Notas de la sesión", "Session notes")}" placeholder="${tx("Apuntes de esta sesión…", "Notes for this session…")}">${esc(S.notes[x.id] || "")}</textarea></div>
      </section>
    </div>
  </div>
  <nav class="pager">${prev ? `<a class="btn btn-ghost" href="#/s/${prev.id}">${ic("chevron-left", "sm")}${sNum(prev)}</a>` : `<span></span>`}${next ? `<a class="btn primary" href="#/s/${next.id}">${sNum(next)}${ic("chevron-right", "sm")}</a>` : `<span></span>`}</nav>`;
}

/* Task Card (Pin UI) de la metodología: pasos marcables, progreso, estado derivado y plan. Se guarda en S.steps. */
function auditState(x) {
  const s = sStat(x), d = stepsDone(x.id).length, n = (x.steps || []).length;
  if (s.st === "done") return { k: "done", tone: "green", label: tx("Hecha", "Done"), icon: "circle-check" };
  if (s.d || d) return { k: "doing", tone: "orange", label: tx("En curso", "In progress"), icon: "activity" };
  return { k: "todo", tone: "gray", label: tx("Pendiente", "Pending"), icon: "circle-dashed" };
}
function taskProgHtml(x) {
  const d = stepsDone(x.id).length, n = (x.steps || []).length, p = n ? d / n : 0, all = n && d === n;
  return `<span class="task-prog ${all ? "all" : ""}" data-task-prog role="img" aria-label="${tx(`${d} de ${n} pasos hechos`, `${d} of ${n} steps done`)}">${ic(all ? "circle-check" : "circle-dashed", "sm")}<b class="num" aria-hidden="true">${d} ${tx("de", "of")} ${n}</b><span class="task-bar" aria-hidden="true"><i data-sty="transform:scaleX(${p.toFixed(3)})"></i></span><span class="num" aria-hidden="true">${Math.round(p * 100)}%</span></span>`;
}
function taskFootHtml(x) {
  const st = auditState(x), pl = planOf(x.id).filter(d => d >= ymd(new Date()))[0];
  return `<div class="task-f" data-task-f><span class="lbl">${tx("Estado", "Status")}</span><span class="tpill tone-${st.tone}">${ic(st.icon, "xs")}<span class="tp-l">${st.label}</span></span>
    <span class="lbl">${tx("Plan", "Plan")}</span>${pl ? `<span class="tpill tone-blue">${ic("calendar-days", "xs")}<span class="tp-l">${esc(shortDate(pl))}</span></span>` : `<button type="button" class="tpill tone-gray" data-act="plan-today" data-id="${x.id}">${ic("calendar-plus", "xs")}<span class="tp-l">${tx("Planificar hoy", "Plan for today")}</span></button>`}
    <span class="grow"></span>${(x.wstg || []).map(wstgLink).join("")}</div>`;
}
function auditTaskHtml(x) {
  const done = new Set(stepsDone(x.id));
  return `<div class="task" data-task="${x.id}">
    <div class="task-h"><div class="task-t h2row">${ic("list-checks")}<h2 id="h-st">${tx("Metodología", "Method")}</h2></div>${taskProgHtml(x)}</div>
    <ul class="task-tree" aria-label="${tx("Pasos de la metodología", "Method steps")}">${(x.steps || []).map((t, i) => `<li><label class="tsub check"><input type="checkbox" data-step="${x.id}" data-i="${i}" ${done.has(i) ? "checked" : ""}><svg class="tring" viewBox="0 0 20 20" aria-hidden="true"><circle class="tr-bg" cx="10" cy="10" r="8.4"/><circle class="tr-fill" cx="10" cy="10" r="8.4" pathLength="1"/><path class="tr-tick" d="M6.4 10.3l2.4 2.4 4.8-5" pathLength="1"/></svg><span class="tsub-l"><span class="num faint">${i + 1}.</span> ${esc(T(t))}</span></label></li>`).join("")}</ul>
    ${taskFootHtml(x)}
  </div>`;
}
function refreshTask(id) {
  const x = AUDITS.find(a => a.id === id) || SESSIONS.find(a => a.id === id), box = $(`[data-task="${id}"]`); if (!x || !box) return;
  const tmp = document.createElement("div"); tmp.innerHTML = `${taskProgHtml(x)}${taskFootHtml(x)}`; applySty(tmp);
  const [prog, foot] = tmp.children, op = $("[data-task-prog]", box), of = $("[data-task-f]", box);
  if (op && prog) { const i = $(".task-bar i", op), ni = $(".task-bar i", prog); op.className = prog.className; op.setAttribute("aria-label", prog.getAttribute("aria-label")); op.querySelector(".ic").replaceWith(prog.querySelector(".ic")); $$(".num", op).forEach((el, k) => { el.textContent = $$(".num", prog)[k].textContent; }); if (i && ni) i.style.transform = ni.style.transform; }
  if (of && foot) of.replaceWith(foot);
}

function viewAudit(id) {
  const x = AUDITS.find(s => s.id === id); if (!x) return viewAudits();
  x._audit = true;
  const s = sStat(x);
  return `${head(x.icon, tx("Auditoría", "Audit"), esc(T(x.title)), esc(T(x.goal)))}
  <div class="split">
    <div class="stack">
      <section class="card" aria-labelledby="h-sc"><div class="h2row">${ic("target")}<h2 id="h-sc">${tx("Alcance", "Scope")}</h2></div><p>${esc(T(x.brief))}</p></section>
      <section class="card" aria-labelledby="h-ch"><div class="h2row">${ic("flag")}<h2 id="h-ch">${tx("Reto", "Challenge")}</h2><span class="grow"></span><span class="num">${s.solved}/${s.total}</span></div>
        <div class="chlist">${(x.ch || []).map(c => chRow(x, c, true)).join("")}</div>
      </section>
    </div>
    <section class="card task-card" aria-labelledby="h-st">${auditTaskHtml(x)}</section>
  </div>`;
}

/* ---------- reto: laboratorio ---------- */

function openHelp() {
  if (modalStack.length) return;
  const K = isMac ? "⌘" : "Ctrl", row = (keys, t) => `<li><span class="grow">${t}</span><span>${keys.map(k => `<kbd>${k}</kbd>`).join(" ")}</span></li>`;
  openModal(`${mhead(tx("Ayuda", "Help"), "circle-help")}
    <h3 class="small">${tx("Cómo funciona", "How it works")}</h3>
    <ol class="steps"><li>${tx("Elige una sesión y un reto. Cada reto tiene un sitio simulado con su propio motor SQL (MySQL, PostgreSQL, SQL Server, Oracle o SQLite) sobre datos ficticios.", "Choose a session and a challenge. Each challenge has a simulated site with its own SQL engine (MySQL, PostgreSQL, SQL Server, Oracle or SQLite) over fictional data.")}</li>
    <li>${tx("Trabaja con las herramientas del reto: Navegador, Proxy, Repeater, Intruder, Decoder, Terminal, Escáner y Checklist WSTG. Todas hablan con el mismo sitio simulado.", "Work with the challenge's tools: Browser, Proxy, Repeater, Intruder, Decoder, Terminal, Scanner and WSTG checklist. They all talk to the same simulated site.")}</li>
    <li>${tx("Si te falta soltura, pasa antes por el Entreno: ejercicios de un minuto en los que solo practicas un gesto.", "If you need practice first, go through Training: one-minute exercises that train a single move.")}</li>
    <li>${tx("La flag se captura sola en cuanto aparece en una respuesta, en la salida de sqlmap o en el Decoder. En los retos de análisis y defensa, rellena el informe y pulsa Entregar.", "The flag is captured as soon as it appears in a response, in the sqlmap output or in the Decoder. In the analysis and defence challenges, fill in the report and press Submit.")}</li>
    <li>${tx("Al resolverlo verás por qué ocurre, cómo se corrige y la prueba WSTG que lo cubre.", "Once solved you will see why it happens, how to fix it and the WSTG test that covers it.")}</li></ol>
    <h3 class="small">${tx("Atajos de teclado", "Keyboard shortcuts")}</h3>
    <ul class="keys">${row([K, "K"], tx("Buscar", "Search"))}${row([K, "Enter"], tx("Enviar en el Repeater, la terminal o el navegador", "Send in the Repeater, the terminal or the browser"))}${row(["Shift", "T"], tx("Cambiar tema", "Change theme"))}${row(["?"], tx("Esta ayuda", "This help"))}${row(["Esc"], tx("Cerrar", "Close"))}</ul>
    <h3 class="small">${tx("Privacidad y alcance", "Privacy and scope")}</h3>
    <p class="muted small">${tx("Sin servidor, sin analítica y sin red: el motor SQL corre en tu navegador (WebAssembly) y todos los datos son ficticios. Tu progreso vive solo en este navegador (Ajustes → exportar o importar). Lo que aprendas aquí, úsalo solo en sistemas propios o con autorización por escrito.", "No server, no analytics and no network: the SQL engine runs in your browser (WebAssembly) and all the data is fictional. Your progress lives only in this browser (Settings → export or import). Use what you learn here only on your own systems or with written authorisation.")}</p>
    <div class="mfoot"><a class="btn btn-ghost" href="#/acerca" data-close>${tx("Acerca de", "About")}</a><button class="btn primary" data-close autofocus>${tx("Entendido", "Got it")}</button></div>`, { label: tx("Ayuda", "Help") });
}

function resListHtml() {
  const q = fold(UI.resQ), k = UI.resKind;
  return Object.values(RES).filter(r => (k === "all" || r.k === k) && (!q || fold(T(r.t) + " " + r.s).includes(q))).map(r => resRow(r)).join("") || `<p class="muted">${tx("Sin resultados.", "No results.")}</p>`;
}
function viewRes() {
  return `${head("library", tx("Referencias", "References"), tx("Recursos", "Resources"), tx("Lecturas de PortSwigger, OWASP y sqlmap para ampliar cada sesión. Son enlaces externos.", "Reading from PortSwigger, OWASP and sqlmap to go further in each session. These are external links."))}
  ${ltabsHtml({ id: "rk", label: tx("Tipo", "Kind"), items: [["all", tx("Todos", "All")], ["course", tx("Cursos", "Courses")], ["doc", tx("Docs", "Docs")], ["tool", tx("Herramientas", "Tools")], ["wstg", "WSTG"], ["src", tx("Código", "Source")]].map(([v, l]) => [v, l, String(Object.values(RES).filter(r => v === "all" || r.k === v).length)]).filter(it => +it[2] > 0), cur: UI.resKind, act: "res-kind" })}
  <div class="lt-card"><input class="input" id="res-q" type="search" value="${esc(UI.resQ)}" placeholder="${tx("Filtrar recursos…", "Filter resources…")}" aria-label="${tx("Filtrar", "Filter")}"><div id="res-list" data-sty="margin-top:12px">${resListHtml()}</div></div>`;
}
function viewWstg() {
  const cov = wstgCov();
  return `${head("shield-check", "WSTG", tx("Mapa WSTG", "WSTG map"), tx("Pruebas de la guía que practicas en este lab.", "Guide tests you practise in this lab."))}
  ${cov.map(r => `<section class="card" data-sty="margin-bottom:12px"><div class="h2row"><h2>${r.c} · ${esc(T(r.name))}</h2><span class="num">${r.done.length}/${r.ids.length}</span></div>
    <ul class="wlist">${r.ids.map(k => `<li id="w-${k}">${wstgLink(k)}<span class="muted small"> ${esc(T(WSTG_T[k].n))}</span></li>`).join("")}</ul></section>`).join("")}`;
}
function viewSettings() {
  const row = (t, s, ctrl) => `<div class="set-row"><div class="grow"><b>${t}</b><p class="muted small">${s}</p></div>${ctrl}</div>`;
  return `${head("settings", "App", tx("Ajustes", "Settings"), tx("Idioma, tema, acento y copia de seguridad. Todo se queda en este navegador.", "Theme, language, accent and backup. Everything stays in this browser."))}
  <div class="card stack-gap">
    ${row(tx("Perfil", "Profile"), S.profile.name ? esc(S.profile.name) : tx("En blanco. Pon aquí tu nombre, tu tipo de perfil y tu rol.", "Blank. Set your name, profile type and role here."), `<a class="btn" href="#/perfil">${ic("user-round", "sm")}${tx("Abrir perfil", "Open profile")}</a>`)}
    ${row(tx("Idioma", "Language"), tx("Cambia la interfaz, los retos y las pistas. El contenido de los sitios simulados sigue en español.", "Changes the interface, challenges and hints. The content of the simulated sites stays in Spanish."), langSeg())}
    ${row(tx("Tema", "Theme"), tx("Claro u oscuro. El interruptor de la barra usa gota, lluvia o fundido.", "Light or dark. The top-bar switch uses drop, rain or fade."), `<div class="seg">${[["dark", tx("Oscuro", "Dark")], ["light", tx("Claro", "Light")]].map(([v, l]) => `<button type="button" data-act="set-theme" data-set-theme="${v}" aria-pressed="${settings.theme === v}">${l}</button>`).join("")}</div>`)}
    ${row(tx("Efecto al cambiar el tema", "Theme-change effect"), "", `<div class="seg">${[["drop", tx("Gota", "Drop")], ["rain", tx("Lluvia", "Rain")], ["fade", tx("Fundido", "Fade")]].map(([v, l]) => `<button type="button" data-act="set-fx" data-v="${v}" aria-pressed="${fxKind() === v}">${l}</button>`).join("")}</div>`)}
    ${row(tx("Asistente", "Assistant"), tx("Dice qué falta y qué estorba mientras escribes, en el Entreno y en el Repeater. No sale en auditorías ni en defensas.", "Says what is missing and what is in the way as you type, in Training and in the Repeater. It does not appear in audits or defences."), `<div class="seg">${[["1", tx("Activado", "On")], ["0", tx("Desactivado", "Off")]].map(([v, l]) => `<button type="button" data-act="set-coach" data-v="${v}" aria-pressed="${coachOn() === (v === "1")}">${l}</button>`).join("")}</div>`)}
    ${row(tx("Color de acento", "Accent colour"), tx("Siete acentos; verde por defecto.", "Seven accents; green by default."), `<div class="accents">${ACCENTS.map(([k, es, en]) => `<button type="button" class="swatch" data-act="accent" data-v="${k}" data-sty="--sw:var(--accent)" title="${LANG === "es" ? es : en}" aria-label="${LANG === "es" ? es : en}" aria-pressed="${settings.accent === k}"></button>`).join("")}</div>`)}
  </div>
  <section class="card" data-sty="margin-top:16px" aria-labelledby="h-bak"><div class="h2row">${ic("download")}<h2 id="h-bak">${tx("Copia de seguridad", "Backup")}</h2></div>
    ${row(tx("Exportar", "Export"), tx("Descarga un JSON con flags, XP, ejercicios, perfil, notas y plan.", "Download a JSON with flags, XP, exercises, profile, notes and plan."), `<button type="button" class="btn" data-act="export">${ic("download", "sm")}${tx("Exportar", "Export")}</button>`)}
    <div class="dzwrap">${dzHtml({ title: tx("Importar progreso", "Import progress"), hint: tx("Suelta un .json de SQLi Lab o elige un archivo.", "Drop a SQLi Lab .json or choose a file.") })}</div>
    ${row(tx("Borrar progreso", "Delete progress"), tx("Deja la app como nueva en este navegador.", "Resets the app in this browser."), `<button type="button" class="btn danger" data-act="reset">${ic("trash-2", "sm")}${tx("Borrar", "Delete")}</button>`)}
  </section>
  <section class="card set-about" data-sty="margin-top:16px"><div class="h2row">${ic("info")}<h2>${tx("Acerca de", "About")}</h2></div>
    ${row(`SQLi Lab v${esc(APP_VERSION)}`, tx("Autor, ecosistema, privacidad y licencias.", "Author, ecosystem, privacy and licences."), `<a class="btn" href="#/acerca">${ic("info", "sm")}${tx("Ver «Acerca de»", "See “About”")}</a>`)}
  </section>`;
}


function navHtml() {
  const r = route(), here = p => (r.name === p || (p === "train" && r.name === "drill") || (p === "sessions" && r.name === "session") || (p === "sessions" && r.name === "challenge" && !r.audit) || (p === "audits" && (r.name === "audit" || r.audit)) ? 'aria-current="page"' : "");
  return `${PAGES.slice(0, 9).map(p => `<a href="${p.hash}" ${here(p.id)}>${ic(p.icon)}<span class="nl">${p.label()}</span></a>`).join("")}
    <p class="nav-h">${tx("Sesiones", "Sessions")}</p>
    ${SESSIONS.map(x => { const s = sStat(x); return `<a href="#/s/${x.id}" class="${s.st === "done" ? "done" : ""}" ${r.name === "session" && r.id === x.id || (r.name === "challenge" && r.sid === x.id) ? 'aria-current="page"' : ""}><span class="sn" aria-hidden="true">${s.st === "done" ? ic("check", "xs") : pad2(SESSIONS.indexOf(x) + 1)}</span><span class="nl" title="${esc(T(x.title))}">${esc(T(x.title))}</span><span class="cnt num ${s.st === "done" ? "full" : ""}"><span aria-hidden="true">${s.d}/${s.n}</span></span></a>`; }).join("")}
    <p class="nav-h">${tx("Auditoría", "Audit")}</p>
    ${AUDITS.map(x => { x._audit = true; const s = sStat(x); return `<a href="#/a/${x.id}" class="${s.st === "done" ? "done" : ""}"><span class="sn">${s.st === "done" ? ic("check", "xs") : "A" + (AUDITS.indexOf(x) + 1)}</span><span class="nl" title="${esc(T(x.title))}">${esc(T(x.title))}</span><span class="cnt num">${s.d}/${s.n}</span></a>`; }).join("")}
    <p class="nav-h">App</p><a href="#/ajustes" ${here("settings")}>${ic("settings")}<span class="nl">${tx("Ajustes", "Settings")}</span></a>
    <a href="#/acerca" ${here("about")}>${ic("info")}<span class="nl">${tx("Acerca de", "About")}</span></a>`;
}
function crumbs() {
  const r = route(), home = `<a href="#/">SQLi Lab</a>`, sep = ic("chevron-right", "xs");
  if (r.name === "home") return `<b aria-current="page">${tx("Resumen", "Overview")}</b>`;
  if (r.name === "drill") { const x = DRILL_BY.get(r.id), n = lvOf(x); return `${home}${sep}<a href="#/entreno">${tx("Entreno", "Training")}</a>${sep}<b aria-current="page">N${DRILLS.indexOf(n) + 1} · ${esc(T(x.t))}</b>`; }
  if (r.name === "session") { const x = SESSIONS.find(s => s.id === r.id); return `${home}${sep}<a href="#/sesiones">${tx("Sesiones", "Sessions")}</a>${sep}<b aria-current="page">${sNum(x)} · ${esc(T(x.title))}</b>`; }
  if (r.name === "audit") { const x = AUDITS.find(s => s.id === r.id); x._audit = true; return `${home}${sep}<a href="#/auditoria">${tx("Auditoría", "Audit")}</a>${sep}<b aria-current="page">${sNum(x)}</b>`; }
  if (r.name === "challenge") {
    const audit = !!r.audit || AUDITS.some(a => a.id === r.sid);
    const x = audit ? AUDITS.find(a => a.id === r.sid) : SESSIONS.find(s => s.id === r.sid); if (audit) x._audit = true;
    const c = chById(r.cid);
    return `${home}${sep}<a href="${audit ? "#/auditoria" : "#/sesiones"}">${audit ? tx("Auditoría", "Audit") : tx("Sesiones", "Sessions")}</a>${sep}<a href="${audit ? "#/a/" : "#/s/"}${x.id}">${sNum(x)}</a>${sep}<b aria-current="page">${esc(T(c.t))}</b>`;
  }
  return `${home}${sep}<b aria-current="page">${PAGES.find(p => p.id === r.name).label()}</b>`;
}
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
function shellHtml() {
  const t = totals();
  return `<a class="skip" href="#main" data-act="skip">${tx("Saltar al contenido", "Skip to content")}</a>
  <div class="app">
    <aside class="side" aria-label="${tx("Navegación", "Navigation")}"><div class="side-in">
      <a class="brand" href="#/"><span class="logo">${LOGO_IMG}</span><span><b>SQLi Lab</b><small>${tx("Estudio · eWPT", "Study · eWPT")}</small></span></a>
      <nav class="nav" id="nav" aria-label="${tx("Secciones", "Sections")}"></nav>
      <div class="side-foot">
        ${acctHtml()}
      </div>
    </div></aside>
    <div class="col">
      <header class="top"><div class="top-in">
        <a class="mtop" href="#/"><span class="logo">${LOGO_IMG}</span><span class="mt">SQLi Lab</span></a>
        <nav class="crumbs" id="crumbs" aria-label="${tx("Ruta", "Breadcrumb")}"></nav>
        <span class="saved" id="saved" role="status"></span>
        <div class="tacts">
          <button type="button" class="search-pill" data-act="search" data-search-pill aria-label="${tx("Buscar…", "Search…")} ${isMac ? "⌘" : "Ctrl"} K" aria-keyshortcuts="${isMac ? "Meta+K" : "Control+K"}">${ic("search", "sm")}<span class="t">${tx("Buscar…", "Search…")}</span><kbd>${isMac ? "⌘" : "Ctrl"} K</kbd></button>
          <button type="button" class="iconbtn lang-btn" data-act="lang" aria-label="${tx("ES: cambiar a inglés", "EN: switch to Spanish")}" title="${tx("Cambiar a inglés", "Switch to Spanish")}"><b aria-hidden="true">${LANG === "es" ? "ES" : "EN"}</b></button>
          ${themeBtnHtml()}
          <button type="button" class="iconbtn" data-act="help" aria-label="${tx("Ayuda y atajos", "Help and shortcuts")}" title="${tx("Ayuda y atajos (?)", "Help and shortcuts (?)")}" aria-keyshortcuts="Shift+Slash">${ic("circle-help")}</button>
          <a class="iconbtn opt" href="#/ajustes" aria-label="${tx("Ajustes", "Settings")}" title="${tx("Ajustes", "Settings")}">${ic("settings")}</a>
          ${macctHtml()}
          <a class="iconbtn" href="#/acerca" data-about-btn aria-label="${tx("Acerca de", "About")}" title="${tx("Acerca de", "About")}">${ic("info")}</a>
        </div></div></header>
      <main id="main" tabindex="-1"></main>
    </div>
  </div>
  <nav class="tabbar" id="tabbar" aria-label="${tx("Secciones", "Sections")}"></nav>
  <div id="toasts"></div>`;
}
function refreshShell() {
  const r = route();
  $("#nav").innerHTML = navHtml(); $("#crumbs").innerHTML = crumbs();
  const ab = $("[data-about-btn]"); if (r.name === "about") ab.setAttribute("aria-current", "page"); else ab.removeAttribute("aria-current");
  $("#tabbar").innerHTML = PAGES.filter(p => p.tab !== false).slice(0, 5).map(p => `<a href="${p.hash}" ${r.name === p.id || (p.id === "train" && r.name === "drill") || (p.id === "sessions" && (r.name === "session" || (r.name === "challenge" && !r.audit))) || (p.id === "audits" && (r.name === "audit" || r.audit)) ? 'aria-current="page"' : ""}>${ic(p.icon)}<span>${p.label()}</span></a>`).join("");
  refreshAcct();
  setSave();
}
function render({ keepScroll = false } = {}) {
  const r = route(), main = $("#main"), opts = NAV_OPTS, y = scrollY;
  let html;
  if (r.name === "challenge") html = viewChallenge(r.sid, r.cid);
  else if (r.name === "session") html = viewSession(r.id);
  else if (r.name === "audit") html = viewAudit(r.id);
  else if (r.name === "sessions") html = viewSessions();
  else if (r.name === "audits") html = viewAudits();
  else if (r.name === "train") html = viewTrain();
  else if (r.name === "drill") html = viewDrill(r.id);
  else if (r.name === "gloss") html = viewGloss();
  else if (r.name === "tools") html = viewTools();
  else if (r.name === "cheat") html = viewCheat();
  else if (r.name === "res") html = viewRes();
  else if (r.name === "wstg") html = viewWstg();
  else if (r.name === "settings") html = viewSettings();
  else if (r.name === "about") html = viewAbout();
  else if (r.name === "profile") html = viewProfile();
  else html = viewHome();
  main.innerHTML = html;
  applySty(main);
  document.title = (r.name === "home" ? "" : ($("h1", main)?.textContent || "") + " · ") + "SQLi Lab";
  refreshShell(); ltMount(main); calMount(main); mountLab();
  if (!REDUCED.matches && !keepScroll) { main.classList.remove("enter"); void main.offsetWidth; main.classList.add("enter"); }
  if (keepScroll) scrollTo(0, y);
  else if (!firstRender) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
  if (opts.focusDz) { const z = $(".dz", main); if (z) { z.scrollIntoView({ block: "center" }); z.focus({ preventScroll: true }); } }
  if (opts.hl) { const row = document.getElementById((r.name === "wstg" ? "w-" : "") + opts.hl); if (row) { row.scrollIntoView({ block: "center" }); } }
  NAV_OPTS = {}; firstRender = false;
  const cur = $("#nav [aria-current='page']"); cur && cur.scrollIntoView({ block: "nearest" });
}
const langSeg = () => `<div class="seg" role="group" aria-label="${tx("Idioma", "Language")}">${[["es", "Español"], ["en", "English"]].map(([v, l]) => `<button type="button" lang="${v}" data-act="set-lang" data-v="${v}" aria-pressed="${LANG === v}">${l}</button>`).join("")}</div>`;
/* Cambia el idioma sin recargar: se redibuja toda la carcasa y se conserva el trabajo de cada reto (vive en memoria). */
function setLang(v) {
  if (v === LANG || !["es", "en"].includes(v)) return;
  LANG = settings.lang = v; saveSettings(); document.documentElement.lang = v;
  const app = $("#app"); app.innerHTML = shellHtml(); applySty(app); render({ keepScroll: true });
}
function setAccent(k) {
  settings.accent = k; saveSettings(); document.documentElement.dataset.accent = k;
  if (route().name === "settings") render({ keepScroll: true });
}

document.addEventListener("click", e => {
  const b = e.target.closest?.("[data-act]"); if (!b) return;
  const a = b.dataset.act;
  if (a === "skip") { e.preventDefault(); $("#main").focus(); }
  else if (a === "theme") toggleTheme();
  else if (a === "set-theme") { if (settings.theme !== b.dataset.setTheme) switchTheme(b.dataset.setTheme); }
  else if (a === "set-fx") { settings.themeFx = b.dataset.v; saveSettings(); $$('[data-act="set-fx"]').forEach(x => x.setAttribute("aria-pressed", String(x === b))); }
  else if (a === "lang") { setLang(LANG === "es" ? "en" : "es"); $("[data-act='lang']").focus(); }
  else if (a === "set-lang") { setLang(b.dataset.v); $(`[data-act="set-lang"][data-v="${LANG}"]`)?.focus(); }
  else if (a === "accent") setAccent(b.dataset.v);
  else if (a === "search") openPalette(e);
  else if (a === "export") exportJson();
  else if (a === "reset") resetAll();
  else if (a === "pick-data") pickData(b);
  else if (a === "sess-filter") { UI.sessFilter = b.dataset.v; render({ keepScroll: true }); }
  else if (a === "res-kind") { UI.resKind = b.dataset.v; ltSelect(b); const box = $("#res-list"); if (box) box.innerHTML = resListHtml(); }
  else if (a === "plan-today") { const id = b.dataset.id, d = ymd(new Date()); if (!(S.plan[d] || []).includes(id)) (S.plan[d] = S.plan[d] || []).push(id); save(); refreshTask(id); toast(tx("Planificada para hoy", "Planned for today"), "calendar-plus"); }
  else if (a === "help") openHelp();
  else if (a === "cal-day") calSelect(b.dataset.d);
  else if (a === "cal-nav") { const d = +b.dataset.dir; cal.m += d; if (cal.m < 0) { cal.m = 11; cal.y--; } if (cal.m > 11) { cal.m = 0; cal.y++; } calRefresh({ dir: d }); }
  else if (a === "cal-today") calSelect(ymd(new Date()));
  else if (a === "pf-clear") profileClear();
  else if (a === "pf-edit") profileEdit();
  else if (a === "pf-save") profileSaved();
  else if (a === "set-coach") { setCoach(b.dataset.v === "1"); $$('[data-act="set-coach"]').forEach(x => x.setAttribute("aria-pressed", String(x === b))); }
  else if (a === "plan-del") { const l = (S.plan[cal.sel] || []).filter(i => i !== b.dataset.id); if (l.length) S.plan[cal.sel] = l; else delete S.plan[cal.sel]; save(); calRefresh(); toast(tx("Quitada del plan", "Removed from plan"), "x"); }
});
document.addEventListener("input", e => {
  const t = e.target;
  if (t.matches?.("[data-note]")) {
    const id = t.dataset.note, st = $("[data-note-st]"); if (st) st.textContent = tx("Escribiendo…", "Typing…");
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { if (t.value.trim()) S.notes[id] = t.value; else delete S.notes[id]; save(); if (st) st.textContent = saveOk ? tx("Nota guardada", "Note saved") : tx("No se pudo guardar", "Could not save"); }, 400);
  }
  if (t.id === "res-q") { UI.resQ = t.value; const box = $("#res-list"); if (box) box.innerHTML = resListHtml(); }
});
document.addEventListener("change", e => {
  const t = e.target;
  if (!t.matches?.("[data-step]")) return;
  toggleStep(t.dataset.step, +t.dataset.i, t.checked); refreshTask(t.dataset.step); refreshShell();
});
let noteTimer;
document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); if ($(".scard")) modalStack.at(-1)?.close(); else openPalette(); return; }
  if (e.key === "Escape" && modalStack.length) { e.preventDefault(); modalStack.at(-1).close(); return; }
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  if (!typing && !modalStack.length && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "t") { e.preventDefault(); toggleTheme(); }
  if (!typing && !modalStack.length && e.key === "?") { e.preventDefault(); openHelp(); }
});
addEventListener("storage", e => { if (e.key === DKEY) { S = cleanState(store.get(DKEY)); render({ keepScroll: true }); } });

/* Antes de dar el perfil por vacío se vuelve a leer: justo después de una recarga, el navegador puede no haber confirmado aún lo guardado. */
function firstRun() {
  const again = cleanState(store.get(DKEY)); if (again.updated > S.updated) { S = again; render({ keepScroll: true }); }
  if (needsWelcome() && route().name !== "profile" && !modalStack.length) openWelcome();
}
(function boot() {
  AUDITS.forEach(x => { x._audit = true; });
  const root = document.documentElement;
  root.lang = LANG; root.dataset.accent = settings.accent; applyTheme(settings.theme);
  const app = $("#app"); app.innerHTML = `<p class="boot" role="status">${tx("Cargando el motor SQL…", "Loading the SQL engine…")}</p>`;
  Promise.resolve(initEngine()).then(mod => { SQLMOD = mod; app.innerHTML = shellHtml(); applySty(app); render(); if (needsWelcome()) setTimeout(firstRun, 350); })
    .catch(err => { app.innerHTML = `<p class="boot bad" role="alert">${tx("No se pudo iniciar el motor SQL:", "The SQL engine could not start:")} ${esc(String(err && err.message || err))}</p>`; });
})();
