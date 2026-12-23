/* SQLi Lab · entreno (#/entreno), panel del asistente y glosario (#/glosario).
   Los ejercicios, el juez y el asistente viven en el motor (engine/drills.js y engine/entreno.js): aquí solo se pinta y se escucha.
   El asistente se recalcula con cada tecla, así que no lleva animaciones y sus filas están siempre a la vista. */
"use strict";
const DRILLS = SQLI.DRILLS, DRILL_ALL = SQLI.DRILL_LIST, DRILL_BY = new Map(DRILL_ALL.map(x => [x.id, x]));
const drillDone = id => !!S.drills[id];
const drillHelped = id => S.drills[id] < 0;   // resuelto después de mirar la solución
const lvOf = x => DRILLS.find(n => n.id === x.lv);
const lvStat = n => { const d = n.ex.filter(x => drillDone(x.id)).length; return { d, n: n.ex.length, pct: d / n.ex.length, st: d === 0 ? "todo" : d === n.ex.length ? "done" : "doing" }; };
const drillTotal = () => DRILL_ALL.filter(x => drillDone(x.id)).length;
const nextDrill = (list = DRILL_ALL) => list.find(x => !drillDone(x.id)) || list.find(x => drillHelped(x.id)) || null;
const drillHash = x => "#/entreno/" + x.id;
const DR = { drafts: {}, hint: {}, sol: {}, res: {} };

/* ---------- asistente ---------- */
const COACH_ROWS = {
  ctx: ["scan-text", () => tx("Dónde cae", "Where it lands")], fil: ["filter", () => tx("Filtro", "Filter")], out: ["log-out", () => tx("Salida", "Way out")], tail: ["eraser", () => tx("Lo de detrás", "What follows")],
  eng: ["database", () => tx("Motor", "Engine")], uni: ["layers", () => "UNION"], goal: ["target", () => tx("Objetivo", "Goal")],
};
const COACH_ST = { ok: () => tx("Bien", "Good"), miss: () => tx("Falta", "Missing"), extra: () => tx("Estorba", "In the way"), info: () => tx("Ojo", "Note"), wait: () => tx("Luego", "Later") };
const coachOn = () => settings.coach !== false;
const coLi = (st, icon, t, name = "") => `<li class="co-${st}"><span class="co-ic" aria-hidden="true">${ic(st === "ok" ? "check" : icon, "sm")}</span>${name ? `<b>${name}</b>` : ""}<span class="co-t">${esc(T(t))}</span>${st === "ctx" ? "" : `<span class="co-tag">${COACH_ST[st]()}</span>`}</li>`;
function coachBodyHtml(r) {
  const v = r.view;
  return `<pre class="co-line mono" tabindex="0" aria-label="${tx("Tu entrada dentro de la consulta", "Your input inside the query")}">${esc(v.pre)}<mark class="co-in">${v.mid ? esc(v.mid) : `<span class="co-caret"></span>`}</mark>${esc(v.post)}</pre>
    <ol class="co-rows">${r.order.map(k => coLi(r.steps[k].st, COACH_ROWS[k][0], r.steps[k].t, COACH_ROWS[k][1]())).join("")}</ol>
    <p class="co-sum small ${r.ready ? "ready" : ""}">${ic(r.ready ? "zap" : "lightbulb", "sm")}<span>${r.next ? `${tx("Siguiente paso", "Next step")}: ${COACH_ROWS[r.next][1]().toLowerCase()}` : esc(T(r.sum))}</span></p>`;
}
const repCoachHtml = raw => `<ul class="co-rows co-req">${SQLI.revisarPeticion(raw).map(r => coLi(r.st, r.st === "wait" ? "scan-text" : "lightbulb", r.t)).join("")}</ul>`;
function coachHtml(body, sub) {
  const on = coachOn();
  return `<section class="coach" aria-labelledby="h-co"><div class="co-h">${ic("scan-text", "sm")}<h3 id="h-co">${tx("Asistente", "Assistant")}</h3><span class="muted small co-sub">${sub}</span>
    <button type="button" class="btn btn-ghost btn-sm" data-act="coach-toggle" aria-expanded="${on}" aria-controls="co-body">${on ? tx("Ocultar", "Hide") : tx("Mostrar", "Show")}</button></div>
    <div id="co-body" ${on ? "" : "hidden"}>${on ? body() : ""}</div><p class="sr" role="status" data-co-live></p></section>`;
}
/* En los retos mira cómo viaja la petición. No sale en auditorías ni en defensas. */
const repCoachPanel = raw => { const r = route(), c = r.name === "challenge" && chById(r.cid); return !c || r.audit || c._sess === "s09" ? "" : coachHtml(() => repCoachHtml(raw), tx("Mira cómo viaja tu petición, no la envía", "Checks how your request travels, without sending it")); };
const CO = { raf: 0, say: 0 };
function coachNow() {
  const d = $("#drill-in"), p = $("#rep-req"); let live = "", html = "";
  if (d) { const r = SQLI.asistente(DRILL_BY.get(d.dataset.id), d.value); if (!r) return null; live = T(r.sum); html = coachBodyHtml(r); }
  else if (p) { html = repCoachHtml(p.value); live = T(SQLI.revisarPeticion(p.value)[0].t); } else return null;
  return { live, html };
}
function coachPaint() {
  const box = $("#co-body"); if (!box || !coachOn()) return; const r = coachNow(); if (!r) return;
  box.innerHTML = r.html; const line = $(".co-line", box), m = line && $(".co-in", line);
  if (m && line.scrollWidth > line.clientWidth) line.scrollLeft = Math.max(0, m.offsetLeft + m.offsetWidth - line.clientWidth + 40);
  clearTimeout(CO.say); CO.say = setTimeout(() => { const l = $("[data-co-live]"); if (l) l.textContent = r.live; }, 900);   // al lector de pantalla, solo el resumen y al parar de escribir
}
function coachSoon() { cancelAnimationFrame(CO.raf); CO.raf = requestAnimationFrame(coachPaint); }
function setCoach(v) { settings.coach = v; saveSettings(); }
function coachToggle() {
  setCoach(!coachOn()); const on = coachOn(), b = $('[data-act="coach-toggle"]'), box = $("#co-body"); if (!b || !box) return;
  b.setAttribute("aria-expanded", String(on)); b.textContent = on ? tx("Ocultar", "Hide") : tx("Mostrar", "Show"); box.hidden = !on; if (on) coachPaint(); else box.innerHTML = "";
}

/* ---------- páginas del entreno ---------- */
function lvCard(n, i) {
  const s = lvStat(n), to = nextDrill(n.ex) || n.ex[0], rep = n.ex.filter(x => drillHelped(x.id)).length;
  return `<a class="sesc ${s.st}" href="${drillHash(to)}"><span class="top-r"><span class="n">N${i + 1}</span>${rep ? `<span class="pill warn">${rep} ${tx("por repasar", "to review")}</span>` : s.st === "done" ? `<span class="pill ok">${ic("circle-check", "sm")}${tx("Hecho", "Done")}</span>` : s.st === "doing" ? `<span class="pill warn">${tx("En curso", "In progress")}</span>` : ""}<span class="si">${ic(n.icon)}</span></span>
    <h3>${esc(T(n.t))}</h3><p class="small muted">${esc(T(n.g))}</p>${meter(s.pct, `N${i + 1}: ${s.d} ${tx("de", "of")} ${s.n}`)}
    <span class="meta"><span class="num">${s.d}/${s.n} ${tx("ejercicios", "exercises")}</span></span></a>`;
}
function viewTrain() {
  const d = drillTotal(), n = DRILL_ALL.length, nx = nextDrill();
  return `${head("dumbbell", tx("Práctica corta", "Short practice"), tx("Entreno", "Training"), tx(`${n} ejercicios de un minuto en ${DRILLS.length} niveles y cinco motores. Escribes tú la carga, el motor la ejecuta de verdad y el asistente te dice qué falta y qué estorba.`, `${n} one-minute exercises across ${DRILLS.length} levels and five engines. You type the payload, the engine really runs it, and the assistant tells you what is missing and what is in the way.`))}
  <section class="card tr-top" aria-label="${tx("Tu avance", "Your progress")}"><div class="grow"><b class="num tr-n">${d}<span class="muted">/${n}</span></b> <span class="muted">${tx("ejercicios resueltos", "exercises solved")}</span>${meter(d / n, tx("Ejercicios resueltos", "Exercises solved"))}</div>
    ${nx ? `<a class="btn primary" href="${drillHash(nx)}">${ic("play", "sm")}${d === n ? tx("Repasar", "Review") : d ? tx("Continuar", "Continue") : tx("Empezar", "Start")}</a>` : `<a class="btn primary" href="#/sesiones">${ic("flag", "sm")}${tx("Ir a los retos", "Go to the challenges")}</a>`}</section>
  <h2 class="sr">${tx("Niveles", "Levels")}</h2><div class="cycle tr-levels">${DRILLS.map(lvCard).join("")}</div>
  <p class="small muted" data-sty="margin-top:16px">${tx("El entreno no da XP ni flags: es para coger soltura antes de los retos.", "Training gives no XP or flags: it is for getting fluent before the challenges.")}</p>`;
}
const codeHere = s => esc(s).replaceAll("$dato", `<mark class="here">$dato</mark>`);
function drillWhyHtml(x) {
  const n = lvOf(x), nx = DRILL_ALL[DRILL_ALL.indexOf(x) + 1], last = n.ex.at(-1) === x, s = SESSIONS.find(z => z.id === n.ses);
  return `<div class="dr-win" id="dr-win"><h3>${ic("circle-check")}${tx("Por qué funciona", "Why it works")}</h3><p>${esc(T(x.w))}</p>
    <div class="row-actions">${nx ? `<a class="btn primary" id="dr-next" href="${drillHash(nx)}">${last ? tx("Siguiente nivel", "Next level") : tx("Siguiente ejercicio", "Next exercise")}${ic("arrow-right", "sm")}</a>` : `<a class="btn primary" id="dr-next" href="#/entreno">${ic("trophy", "sm")}${tx("Has llegado al final", "You reached the end")}</a>`}
    ${last && s ? `<a class="btn btn-ghost" href="#/s/${s.id}">${ic("flag", "sm")}${tx("A los retos de", "To the challenges of")} ${sNum(s)}</a>` : ""}</div></div>`;
}
const drillHelpHtml = x => `${DR.hint[x.id] ? `<p class="dr-hint">${ic("lightbulb", "sm")}<span>${esc(T(x.h))}</span></p>` : ""}${DR.sol[x.id] ? `<div class="dr-sol"><p class="small muted">${tx("Una solución. Escríbela tú en el campo: así se queda. Quedará para repasar.", "One solution. Type it yourself in the field: that is how it sticks. It will be marked for review.")}</p><pre class="code mono">${esc(x.sol)}</pre></div>` : ""}`;
/* Lo que vería quien visita la página: las ciegas no enseñan ni filas ni errores. */
function drillPageHtml(x, j) {
  if (!j) return `<div class="empty-st sm">${ic("app-window")}<p class="muted">${tx("Pulsa Lanzar y verás aquí la página.", "Press Fire and you will see the page here.")}</p></div>`;
  if (x.fix && !j.log.length) return `<div class="dr-page">${ic(j.ok ? "circle-check" : "triangle-alert", "sm")}<span>${esc(T(j.msg))}</span></div>`;
  if (x.fix) return `<ul class="dr-cases">${j.log.map(l => `<li class="${l.bien ? "ok" : "bad"}">${ic(l.bien ? "circle-check" : "triangle-alert", "sm")}<code class="mono wrap-any">${l.v === "" ? tx("(vacío)", "(empty)") : esc(l.v)}</code><span class="small">${l.err ? esc(l.err) : "n" in l ? tx(`${l.n} ${l.n === 1 ? "fila" : "filas"}`, `${l.n} ${l.n === 1 ? "row" : "rows"}`) : l.pasa ? tx("pasa", "passes") : tx("se rechaza", "rejected")}</span></li>`).join("")}</ul>`;
  const r = j.r, see = x.see || "rows";
  if (j.blocked) return `<div class="dr-page bad-p">${ic("shield", "sm")}<b>403</b> ${tx("Petición bloqueada", "Request blocked")}</div>`;
  if (!r.ok) return `<div class="dr-page bad-p">${ic("triangle-alert", "sm")}<b>500</b> <span class="wrap-any">${see === "rows" || see === "first" ? esc(r.error.message) : tx("Error interno", "Internal error")}</span></div>`;
  if (see === "none") return `<div class="dr-page">${tx("Gracias por tu visita.", "Thank you for your visit.")}</div>`;
  if (see === "yes") return `<div class="dr-page">${r.rows.length ? `${ic("circle-check", "sm")}${tx("Hay resultados", "There are results")}` : `${ic("search-x", "sm")}${tx("Sin resultados", "No results")}`}</div>`;
  const rows = see === "first" ? r.rows.slice(0, 1) : r.rows;
  return rows.length ? `<div class="tbl-wrap"><table class="hist dr-tbl"><thead><tr>${r.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, 20).map(f => `<tr>${f.map(c => `<td class="wrap-any">${c == null ? `<i class="faint">NULL</i>` : esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : `<div class="dr-page">${ic("search-x", "sm")}${tx("Sin resultados", "No results")}</div>`;
}
const drillLogHtml = (x, j) => (!j || x.fix || j.blocked ? "" : `<h3 class="small">${tx("Lo que recibió el motor", "What the engine received")}</h3><pre class="code mono dr-sql">${esc(j.sql)}</pre><p class="small muted num">${fmtMs(j.r.delayMs || 0)}${j.r.ok ? ` · ${j.r.rows.length} ${j.r.rows.length === 1 ? tx("fila", "row") : tx("filas", "rows")}` : ""}</p>`);
const drillMsgHtml = j => (j ? `<p class="dr-msg ${j.ok ? "ok" : "no"}">${ic(j.ok ? "circle-check" : "triangle-alert", "sm")}<span>${esc(T(j.msg))}</span></p>` : "");
function viewDrill(id) {
  const x = DRILL_BY.get(id), n = lvOf(x), all = DRILL_ALL.indexOf(x), prev = DRILL_ALL[all - 1], nx = DRILL_ALL[all + 1], draft = DR.drafts[id] || "", done = drillDone(id), j = DR.res[id], co = SQLI.asistente(x, draft);
  const rail = n.ex.map((e, k) => `<a href="${drillHash(e)}" class="${drillHelped(e.id) ? "rev" : drillDone(e.id) ? "done" : ""}" ${e === x ? 'aria-current="page"' : ""} title="${esc(T(e.t))}" aria-label="${k + 1}. ${esc(T(e.t))}${drillHelped(e.id) ? tx(" (repasar)", " (review)") : drillDone(e.id) ? tx(" (resuelto)", " (solved)") : ""}">${drillDone(e.id) && !drillHelped(e.id) && e !== x ? ic("check", "xs") : k + 1}</a>`).join("");
  const label = x.fix === "re" ? tx("Tu expresión regular", "Your regular expression") : x.fix === "grant" ? tx("Tu sentencia", "Your statement") : x.fix ? tx("Tu consulta", "Your query") : x.url ? "GET /buscar?q=" : tx("Lo que escribes en $dato", "What you type into $dato");
  return `${head(n.icon, `${tx("Nivel", "Level")} ${DRILLS.indexOf(n) + 1} · ${esc(T(n.t))}`, esc(T(x.t)), esc(T(x.d)))}
  <nav class="dr-rail" aria-label="${tx("Ejercicios del nivel", "Exercises in this level")}">${rail}<span class="grow"></span>${drillHelped(id) ? `<span class="pill warn">${tx("Repasar", "Review")}</span>` : done ? `<span class="pill ok">${ic("circle-check", "sm")}${tx("Resuelto", "Solved")}</span>` : ""}</nav>
  <div class="lab-grid dr-grid">
    <section class="card lab-main" aria-labelledby="h-dr"><div class="h2row">${ic("code")}<h2 id="h-dr">${x.fix ? tx("Qué hay que arreglar", "What needs fixing") : tx("Qué hace la página", "What the page does")}</h2><span class="grow"></span><span class="pill">${esc(SQLI.dialectName(x.m).replace("Microsoft ", ""))}</span></div>
      <pre class="code mono dr-code" tabindex="0" aria-label="${tx("Código de la página", "Page code")}">${codeHere(SQLI.codigo(x))}</pre>
      <div class="field"><label for="drill-in">${label}</label>
        <textarea id="drill-in" class="input mono" rows="${x.sol.length > 60 ? 3 : 2}" data-id="${id}" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" enterkeyhint="send" aria-describedby="dr-help">${esc(draft)}</textarea>
        <p class="muted small" id="dr-help"><kbd>Enter</kbd> ${tx("para lanzar.", "to fire.")}</p></div>
      <div class="row-actions"><button type="button" class="btn primary" data-act="run-drill">${ic("play", "sm")}${x.fix ? tx("Probar", "Test") : tx("Lanzar", "Fire")}</button>
        <button type="button" class="btn btn-ghost" data-act="drill-hint" ${DR.hint[id] ? "disabled" : ""}>${ic("lightbulb", "sm")}${tx("Pista", "Hint")}</button>
        <button type="button" class="btn btn-ghost" data-act="drill-sol" ${DR.sol[id] ? "disabled" : ""}>${ic("eye", "sm")}${tx("Ver solución", "Show solution")}</button></div>
      <div id="dr-msg" role="status">${drillMsgHtml(j)}</div><div id="dr-aid" aria-live="polite">${drillHelpHtml(x)}</div>
      ${co ? coachHtml(() => coachBodyHtml(co), tx("Qué falta y qué estorba, sin ejecutar nada", "What is missing and what is in the way, without running anything")) : ""}
    </section>
    <aside class="stack lab-side"><div id="dr-why">${done ? drillWhyHtml(x) : ""}</div>
      <section class="card" aria-labelledby="h-pg"><div class="h2row">${ic(x.fix ? "list-checks" : "app-window")}<h2 id="h-pg">${x.fix ? tx("Pruebas", "Tests") : tx("Página", "Page")}</h2></div>
        <div id="dr-page">${drillPageHtml(x, j)}</div><div id="dr-log">${drillLogHtml(x, j)}</div></section>
    </aside>
  </div>
  <nav class="pager" aria-label="${tx("Anterior y siguiente", "Previous and next")}">${prev ? `<a class="btn btn-ghost" href="${drillHash(prev)}">${ic("chevron-left", "sm")}${tx("Anterior", "Previous")}</a>` : "<span></span>"}<a class="btn btn-ghost" href="#/entreno">${tx("Niveles", "Levels")}</a>${nx ? `<a class="btn btn-ghost" href="${drillHash(nx)}">${done ? tx("Siguiente", "Next") : tx("Saltar", "Skip")}${ic("chevron-right", "sm")}</a>` : "<span></span>"}</nav>`;
}
function runDrill() {
  const ta = $("#drill-in"); if (!ta) return; const x = DRILL_BY.get(ta.dataset.id), P = ta.value.replace(/\n+$/, "");
  if (!P.trim()) { toast(tx("Escribe algo primero", "Type something first"), "triangle-alert"); ta.focus(); return; }
  const j = DR.res[x.id] = SQLI.juzgar(SQLMOD, x, P);
  $("#dr-page").innerHTML = drillPageHtml(x, j); $("#dr-log").innerHTML = drillLogHtml(x, j); $("#dr-msg").innerHTML = drillMsgHtml(j);
  if (!j.ok) return;
  const n = lvOf(x), antes = lvStat(n).st, ayuda = DR.sol[x.id] && !(S.drills[x.id] > 0);
  if (!(S.drills[x.id] > 0)) { S.drills[x.id] = ayuda ? -Date.now() : Date.now(); save(); }
  DR.sol[x.id] = false; $("#dr-aid").innerHTML = drillHelpHtml(x); $('[data-act="drill-sol"]').disabled = false;   // la próxima vez, sin mirar
  $("#dr-why").innerHTML = drillWhyHtml(x); refreshShell();
  const cur = $(".dr-rail [aria-current]"); if (cur) cur.className = drillHelped(x.id) ? "rev" : "done";
  if (antes !== "done" && lvStat(n).st === "done") toast(tx(`Nivel ${DRILLS.indexOf(n) + 1} completado`, `Level ${DRILLS.indexOf(n) + 1} complete`), "trophy");
  $("#dr-next").focus({ preventScroll: true }); const b = $("#dr-win").getBoundingClientRect();
  if (b.bottom > innerHeight - 80 || b.top < 80) $("#dr-win").scrollIntoView({ block: "center", behavior: REDUCED.matches ? "auto" : "smooth" });
}
function drillAid(kind) {
  const ta = $("#drill-in"); if (!ta) return; const id = ta.dataset.id;
  DR[kind][id] = true; $("#dr-aid").innerHTML = drillHelpHtml(DRILL_BY.get(id)); $(`[data-act="drill-${kind}"]`).disabled = true;
}
document.addEventListener("click", e => {
  const a = e.target.closest?.("[data-act]")?.dataset.act;
  if (a === "coach-toggle") coachToggle(); else if (a === "run-drill") runDrill(); else if (a === "drill-hint") drillAid("hint"); else if (a === "drill-sol") drillAid("sol");
});
document.addEventListener("input", e => {
  if (e.target.id === "drill-in") { DR.drafts[e.target.dataset.id] = e.target.value; coachSoon(); } else if (e.target.id === "rep-req") coachSoon();
  else if (e.target.id === "gl-q") { GL.q = e.target.value; $("#gl-list").innerHTML = glListHtml(); }
});
document.addEventListener("keydown", e => { if (e.target.id === "drill-in" && e.key === "Enter" && !e.isComposing && !e.shiftKey) { e.preventDefault(); runDrill(); } });

/* ---------- glosario ---------- */
const GL = { q: "" };
const glSorted = () => GLOSSARY.map(g => ({ id: g[0], n: T(g[1]), d: T(g[2]), to: g[3] })).sort((a, b) => a.n.localeCompare(b.n, LANG));
function glListHtml() {
  const q = fold(GL.q), l = glSorted().filter(g => !q || fold(g.n + " " + g.d).includes(q));
  return l.length ? `<dl class="gl">${l.map(g => `<div id="g-${g.id}"><dt>${esc(g.n)}</dt><dd>${esc(g.d)}${g.to ? ` <a href="${g.to}">${tx("Practicarlo", "Practise it")}</a>` : ""}</dd></div>`).join("")}</dl>` : `<p class="muted">${tx("Sin resultados.", "No results.")}</p>`;
}
const viewGloss = () => `${head("book-a", tx("Referencia", "Reference"), tx("Glosario", "Glossary"), tx(`${GLOSSARY.length} términos en una o dos frases, con enlace al sitio del lab donde se practican.`, `${GLOSSARY.length} terms in one or two sentences, with a link to where the lab lets you practise them.`))}
  <div class="card"><input class="input" id="gl-q" type="search" value="${esc(GL.q)}" placeholder="${tx("Buscar un término…", "Search a term…")}" aria-label="${tx("Buscar en el glosario", "Search the glossary")}"><div id="gl-list">${glListHtml()}</div></div>`;
