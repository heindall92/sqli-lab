/* SQLi Lab · Intruder, Collaborator, Decoder y las órdenes sqlmap, md5, hex y diccionario de la Terminal.
   Todo trabaja contra el sitio en memoria del reto (sendRaw): ninguna de estas herramientas puede salir a la red. */
"use strict";

/* ---------- Intruder ---------- */
const MAX_INTR = 5000;
const LISTAS = {
  acceso: [L("Acceso", "Login"), ["' OR 1=1-- -", "' OR '1'='1", "' OR 1=1#", "admin'-- -", "admin'#", "' or 1=1/*", "') OR ('1'='1", "' OR 'a'='a", "'/**/OR/**/1=1#", "'||1=1#", "'||'1'='1", "'||'1", "'|'1", "'-'", "'^'", "'*'", "'+'", "'xor'1", "'like'%", "'&&'1", "\\", "''='"]],
  limites: [L("Límites", "Boundaries"), ["'", '"', "`", ")", "')", '")', "'))", "%'", "%')", "' '", "''", "\\", ";", "'-- -", ")-- -", "')-- -", "'#"]],
  filtro: [L("Qué bloquea el filtro", "What the filter blocks"), ["'", '"', "`", "-", "--", "#", "/*", "*/", "/**/", "(", ")", ",", "=", "<", ">", "|", "||", "&&", ";", "%", " ", "\t", "\n", "\u000b", "+", "union", "UNION", "UnIoN", "select", "SELECT", "SeLeCt", "union select", "union all select", "or", "OR", "and", "AND", "sleep", "from", "information_schema"]],
  espacios: [L("Sustitutos del espacio", "Space substitutes"), [" ", "\t", "\n", "\u000b", "\f", "\r", "/**/", "/*x*/", "+", "%20", "(", ")"]],
};
const CHARS = { minnum: ["a-z 0-9", "abcdefghijklmnopqrstuvwxyz0123456789"], hex: ["0-9 a-f", "0123456789abcdef"], todo: [L("Imprimibles", "Printable"), Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).join("")] };
const cargaIni = i => (i ? { src: "chars", chars: "minnum", from: 1, to: 10, own: "" } : { src: "lista", lista: "acceso", chars: "minnum", from: 1, to: 10, own: "" });
function intrOf(w) {
  if (w.intr) return w.intr;
  const s = w.c.startBody, raw = s ? SQLI.buildRaw({ method: s.method, url: s.url, host: w.site.host, headers: [["Content-Type", "application/x-www-form-urlencoded"]], body: s.body }) : w.startRaw;
  return (w.intr = { tpl: raw, mode: "sniper", sets: [cargaIni(0), cargaIni(1)], grep: "", res: [], sort: "n", dir: 1, sel: 0, run: false, stop: false, msg: "" });
}
function listaDe(st) {
  if (st.src === "lista") return LISTAS[st.lista][1];
  if (st.src === "chars") return [...CHARS[st.chars][1]];
  if (st.src === "num") { const a = Math.trunc(+st.from) || 0, b = Math.trunc(+st.to) || 0, o = []; for (let i = a; i <= b && o.length < MAX_INTR; i++) o.push(String(i)); return o; }
  return st.own.split("\n").filter(x => x !== "");
}
/* Trocea la plantilla por las marcas § y anota si cada posición necesita codificarse como URL (línea de petición o formulario). */
function posiciones(tpl) {
  const p = tpl.split("§"); if (p.length < 3 || p.length % 2 === 0) return null;
  const nl = tpl.indexOf("\n"), cuerpo = tpl.search(/\r?\n\r?\n/), form = /content-type:\s*application\/x-www-form-urlencoded/i.test(tpl); let at = 0; const pos = [];
  p.forEach((x, i) => { if (i % 2) pos.push({ v: x, url: at < nl || (cuerpo >= 0 && at > cuerpo && form) }); at += x.length + 1; });
  return { trozos: p.filter((_, i) => i % 2 === 0), pos };
}
function planIntr(it) {
  const p = posiciones(it.tpl); if (!p) return { error: tx("Marca al menos una posición: selecciona un texto de la petición y pulsa «Marcar §».", "Mark at least one position: select some text in the request and press “Mark §”.") };
  const l1 = listaDe(it.sets[0]);
  if (it.mode === "sniper") return { p, n: p.pos.length * l1.length, gen: function* () { for (let j = 0; j < p.pos.length; j++) for (const x of l1) yield p.pos.map((q, i) => (i === j ? x : null)); } };
  if (p.pos.length > 2) return { error: tx("El modo bomba admite dos posiciones como máximo.", "Cluster bomb mode takes at most two positions.") };
  const ls = p.pos.map((_, i) => listaDe(it.sets[i]));
  return { p, n: ls.reduce((a, x) => a * x.length, 1), gen: function* () { for (const a of ls[0]) { if (ls.length === 1) yield [a]; else for (const b of ls[1]) yield [a, b]; } } };
}
const arma = (p, vals) => p.trozos.map((x, i) => x + (i < p.pos.length ? (vals[i] == null ? p.pos[i].v : p.pos[i].url ? SQLI.urlEncode(vals[i]) : vals[i]) : "")).join("");
function setHtml(it, i) {
  const s = it.sets[i], opt = (v, l, c) => `<option value="${v}" ${c === v ? "selected" : ""}>${esc(T(l))}</option>`;
  return `<fieldset class="pset"><legend class="small"><b>${tx("Carga", "Payload")} ${i + 1}</b> <span class="faint num" data-pcount="${i}">${listaDe(s).length}</span></legend>
    <label class="sr" for="in-src${i}">${tx("Origen de la carga", "Payload source")} ${i + 1}</label><select class="input sm" id="in-src${i}" data-in="src" data-i="${i}">${opt("lista", L("Lista incluida", "Built-in list"), s.src)}${opt("num", L("Números", "Numbers"), s.src)}${opt("chars", L("Caracteres", "Characters"), s.src)}${opt("own", L("Mi lista", "My list"), s.src)}</select>
    ${s.src === "lista" ? `<label class="sr" for="in-l${i}">${tx("Lista", "List")}</label><select class="input sm" id="in-l${i}" data-in="lista" data-i="${i}">${Object.entries(LISTAS).map(([k, v]) => opt(k, v[0], s.lista)).join("")}</select>`
    : s.src === "chars" ? `<label class="sr" for="in-c${i}">${tx("Juego de caracteres", "Character set")}</label><select class="input sm" id="in-c${i}" data-in="chars" data-i="${i}">${Object.entries(CHARS).map(([k, v]) => opt(k, v[0], s.chars)).join("")}</select>`
    : s.src === "num" ? `<span class="rng"><label class="small" for="in-a${i}">${tx("de", "from")}</label><input class="input sm num" id="in-a${i}" type="number" value="${esc(s.from)}" data-in="from" data-i="${i}"><label class="small" for="in-b${i}">${tx("a", "to")}</label><input class="input sm num" id="in-b${i}" type="number" value="${esc(s.to)}" data-in="to" data-i="${i}"></span>`
    : `<label class="sr" for="in-o${i}">${tx("Una carga por línea", "One payload per line")}</label><textarea class="input mono" id="in-o${i}" rows="4" spellcheck="false" data-in="own" data-i="${i}" placeholder="${tx("Una carga por línea", "One payload per line")}">${esc(s.own)}</textarea>`}</fieldset>`;
}
const nPos = p => { const n = p ? p.pos.length : 0; return tx(`${n} ${n === 1 ? "posición" : "posiciones"}`, `${n} ${n === 1 ? "position" : "positions"}`); };
function panelIntruder(w) {
  const it = intrOf(w), p = posiciones(it.tpl);
  return `<div class="rep-grid"><div class="rep-col"><div class="h2row"><h3 class="small">${tx("Plantilla", "Template")}</h3><span class="faint small num" id="in-npos">${nPos(p)}</span><span class="grow"></span>
      <button type="button" class="btn btn-ghost btn-sm" data-lab="in-mark" title="${tx("Rodea con § el texto seleccionado", "Wraps the selected text in §")}">${ic("text-cursor-input", "sm")}${tx("Marcar §", "Mark §")}</button><button type="button" class="btn btn-ghost btn-sm" data-lab="in-clear">${tx("Quitar §", "Clear §")}</button></div>
      <label class="sr" for="in-tpl">${tx("Petición con posiciones", "Request with positions")}</label><textarea class="input mono req-ed" id="in-tpl" rows="11" spellcheck="false" autocapitalize="off">${esc(it.tpl)}</textarea></div>
    <div class="rep-col stack-s"><div class="h2row"><h3 class="small">${tx("Ataque", "Attack")}</h3><span class="grow"></span><div class="seg sm" role="group" aria-label="${tx("Modo", "Mode")}">${[["sniper", tx("Francotirador", "Sniper"), tx("Una lista, una posición cada vez", "One list, one position at a time")], ["bomb", tx("Bomba", "Cluster bomb"), tx("Todas las combinaciones de dos listas", "Every combination of two lists")]].map(([v, l, h]) => `<button type="button" data-lab="in-mode" data-v="${v}" aria-pressed="${it.mode === v}" title="${h}">${l}</button>`).join("")}</div></div>
      ${setHtml(it, 0)}${it.mode === "bomb" ? setHtml(it, 1) : ""}
      <label class="small" for="in-grep">${tx("Marcar respuestas que contengan", "Flag responses containing")}</label><input class="input sm" id="in-grep" value="${esc(it.grep)}" placeholder="${tx("texto (opcional)", "text (optional)")}" data-in="grep">
      <div class="row-actions"><button type="button" class="btn primary" data-lab="in-run" ${it.run ? "hidden" : ""}>${ic("play", "sm")}${tx("Lanzar", "Start")}</button><button type="button" class="btn danger" data-lab="in-stop" ${it.run ? "" : "hidden"}>${ic("x", "sm")}${tx("Parar", "Stop")}</button><span class="small faint" id="in-msg" role="status" aria-live="polite">${esc(it.msg)}</span></div></div></div>
  <div id="in-res">${intrRes(w)}</div>
  ${helpLine(tx("Las cargas se codifican solas en la URL y en los formularios. Ordena por estado, longitud o tiempo: la respuesta que se sale de lo normal es la que importa.", "Payloads are encoded automatically in the URL and in forms. Sort by status, length or time: the response that stands out is the one that matters."))}`;
}
function intrRes(w) {
  const it = intrOf(w); if (!it.res.length) return "";
  const cnt = new Map(); it.res.forEach(r => { const k = r.st + "|" + r.len; cnt.set(k, (cnt.get(k) || 0) + 1); });
  const max = Math.max(...cnt.values()), raro = r => it.res.length > 5 && max >= it.res.length * .4 && cnt.get(r.st + "|" + r.len) < max && cnt.get(r.st + "|" + r.len) <= it.res.length * .25;   // se resalta lo que se sale del grupo mayoritario
  const val = { n: r => r.n, p: r => r.p.join(" "), st: r => r.st, len: r => r.len, ms: r => r.ms, g: r => (r.g ? 0 : 1) }[it.sort];
  const l = it.res.slice().sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : a.n - b.n) * it.dir; });
  const th = (k, t) => `<th aria-sort="${it.sort === k ? (it.dir > 0 ? "ascending" : "descending") : "none"}"><button type="button" class="thb" data-lab="in-sort" data-v="${k}">${t}${it.sort === k ? (it.dir > 0 ? " ↑" : " ↓") : ""}</button></th>`;
  const ver = s => esc(s == null ? "·" : s.replace(/\t/g, "⇥").replace(/\n/g, "⏎").replace(/ /g, "␣"));
  const e = it.sel && w.hist.find(x => x.n === it.sel);
  return `<div class="tbl-wrap"><table class="hist"><thead><tr>${th("n", "#")}${th("p", tx("Carga", "Payload"))}${th("st", tx("Estado", "Status"))}${th("len", tx("Longitud", "Length"))}${th("ms", tx("Tiempo", "Time"))}${it.grep ? th("g", tx("Contiene", "Contains")) : ""}</tr></thead><tbody>${l.slice(0, 300).map(r => `<tr data-lab="in-sel" data-n="${r.h}" tabindex="0" aria-selected="${it.sel === r.h}" class="${it.sel === r.h ? "sel" : ""} ${raro(r) ? "odd" : ""}"><td class="num">${r.n}</td><td class="mono"><span class="cut">${r.p.map(ver).join(" · ")}</span></td><td><span class="st st-${statusTone(r.st)} num">${r.st}</span></td><td class="num">${fmtB(r.len)}</td><td class="num ${r.ms >= 900 ? "slow" : ""}">${fmtMs(r.ms)}</td>${it.grep ? `<td>${r.g ? ic("check", "sm") + `<span class="sr">${tx("sí", "yes")}</span>` : `<span class="faint">—</span>`}</td>` : ""}</tr>`).join("")}</tbody></table></div>
  ${l.length > 300 ? `<p class="small faint">${tx(`Se muestran 300 de ${l.length}. Cambia el orden para ver las demás.`, `Showing 300 of ${l.length}. Change the order to see the rest.`)}</p>` : ""}<div id="in-det">${e ? histDetail(e) : ""}</div>`;
}
function intrMsg(it, t) { it.msg = t; const m = $("#in-msg"); if (m) m.textContent = t; }
async function intrRun(w) {
  const it = intrOf(w), pl = planIntr(it); if (it.run) return;
  if (pl.error) return intrMsg(it, pl.error); if (!pl.n) return intrMsg(it, tx("La lista de cargas está vacía.", "The payload list is empty."));
  if (pl.n > MAX_INTR) return intrMsg(it, tx(`Son ${pl.n} peticiones y el máximo es ${MAX_INTR}. Reduce las listas.`, `That is ${pl.n} requests and the maximum is ${MAX_INTR}. Shorten the lists.`));
  it.run = true; it.stop = false; it.res = []; it.sel = 0; it.sort = "n"; it.dir = 1; if (w.tool === "intruder") paintTool(w); let n = 0;
  for (const vals of pl.gen()) {
    if (it.stop) break;
    const e = sendRaw(w, withCookies(w, arma(pl.p, vals)), "intruder"), r = e.res;
    it.res.push({ n: ++n, h: e.n, p: vals, st: r.status, len: r.len, ms: r.ms, g: !!it.grep && r.body.toLowerCase().includes(it.grep.toLowerCase()) });
    if (n % 60 === 0) { intrMsg(it, `${n}/${pl.n}`); await sleep(0); }
  }
  it.run = false; it.msg = it.stop ? tx(`Parado tras ${n} peticiones`, `Stopped after ${n} requests`) : tx(`${n} peticiones enviadas`, `${n} requests sent`);
  if (w.tool === "intruder") paintTool(w); labStatus(w);
}
function toIntruder(w, raw) { const it = intrOf(w); it.tpl = raw; it.res = []; it.msg = ""; w.tool = "intruder"; ltSelectTo("tool", "intruder"); paintTool(w); toast(tx("Petición enviada al Intruder", "Request sent to Intruder"), "target"); }

/* ---------- Collaborator ---------- */
function panelCollab(w) {
  const l = w.hist.flatMap(e => (e.res.oob || []).map(o => ({ ...o, n: e.n }))), dom = w.site.backend.opts.collab;
  return `<div class="tool-bar"><span class="small">${tx("Tu dominio de escucha", "Your listening domain")}</span><code class="mono pill">${esc(dom)}</code><button type="button" class="btn btn-ghost btn-sm" data-lab="copy" data-t="${esc(dom)}">${ic("copy", "sm")}${tx("Copiar", "Copy")}</button><span class="grow"></span><button type="button" class="btn btn-ghost btn-sm" data-lab="co-ref">${ic("rotate-ccw", "sm")}${tx("Consultar", "Poll")}</button></div>
  ${l.length ? `<div class="tbl-wrap"><table class="hist"><thead><tr><th>#</th><th>${tx("Tipo", "Type")}</th><th>${tx("Nombre solicitado", "Requested name")}</th><th>${tx("Origen", "Source")}</th><th><span class="sr">${tx("Acciones", "Actions")}</span></th></tr></thead><tbody>${l.map(o => `<tr><td class="num">${o.n}</td><td><span class="pill">${esc(o.type.toUpperCase())}</span></td><td class="mono wrap-any">${esc(o.host)}</td><td class="faint small">${esc(o.via)}</td><td><button type="button" class="btn btn-ghost btn-sm" data-lab="to-dec" data-t="${esc(o.host.slice(0, -dom.length - 1))}">${ic("arrow-right", "sm")}Decoder</button></td></tr>`).join("")}</tbody></table></div>`
    : `<div class="empty-st">${ic("satellite-dish")}<p><b>${tx("Nadie ha llamado todavía.", "Nobody has called yet.")}</b></p><p class="muted small">${tx("Cuando la base de datos resuelva un nombre bajo este dominio, la consulta DNS aparecerá aquí.", "When the database resolves a name under this domain, the DNS lookup will show up here.")}</p></div>`}
  ${helpLine(tx("Una etiqueta DNS admite 63 caracteres y el nombre completo 253, y algunos símbolos no son válidos. Si el dato no cabe, trocéalo o pásalo a hexadecimal.", "A DNS label takes 63 characters and the full name 253, and some symbols are not valid. If the data does not fit, split it or convert it to hexadecimal."))}`;
}

/* ---------- Decoder ---------- */
const DEC = [
  ["urld", () => tx("Decodificar URL", "URL decode"), s => SQLI.urlDecode(s)], ["urle", () => tx("Codificar URL", "URL encode"), s => SQLI.urlEncode(s)], ["urlt", () => tx("Codificar todo", "Encode everything"), s => [...new TextEncoder().encode(s)].map(b => "%" + b.toString(16).toUpperCase().padStart(2, "0")).join("")],
  ["hexd", () => tx("De hexadecimal", "From hex"), s => { const h = s.replace(/^0x/i, "").replace(/[\s.]/g, ""); if (!h || h.length % 2 || /[^0-9a-f]/i.test(h)) throw 0; return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(h.match(/../g), x => parseInt(x, 16))); }],
  ["hexe", () => tx("A hexadecimal (0x)", "To hex (0x)"), s => "0x" + [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, "0")).join("")], ["b64d", () => tx("De Base64", "From Base64"), s => SQLI.unb64(s.trim())], ["b64e", () => tx("A Base64", "To Base64"), s => SQLI.b64(s)],
  ["chr", () => "CHR()||CHR()", s => [...s].map(c => `CHR(${c.codePointAt(0)})`).join("||")], ["char", () => "CHAR(,)", s => `CHAR(${[...s].map(c => c.codePointAt(0)).join(",")})`], ["md5", () => "MD5", s => SQLI.md5(s)],
];
function panelDecoder(w) {
  const d = w.dec || (w.dec = { in: "", out: "", err: "" });
  return `<label class="small" for="dc-in">${tx("Entrada", "Input")}</label><textarea class="input mono" id="dc-in" rows="4" spellcheck="false">${esc(d.in)}</textarea>
  <div class="dc-ops">${DEC.map(([k, n]) => `<button type="button" class="btn btn-ghost btn-sm" data-lab="dc" data-v="${k}">${esc(n())}</button>`).join("")}</div>
  <label class="small" for="dc-out">${tx("Salida", "Output")}</label><textarea class="input mono" id="dc-out" rows="4" readonly>${esc(d.out)}</textarea><p class="small ${d.err ? "bad-t" : "faint"}" id="dc-err" role="status">${esc(d.err)}</p>
  <div class="row-actions"><button type="button" class="btn btn-ghost btn-sm" data-lab="dc-up">${ic("arrow-right", "sm")}${tx("Usar la salida como entrada", "Use output as input")}</button><button type="button" class="btn btn-ghost btn-sm" data-lab="copy" data-from="#dc-out">${ic("copy", "sm")}${tx("Copiar", "Copy")}</button></div>
  ${helpLine(tx("Encadena operaciones para codificar dos veces. Un hash no se decodifica: compáralo con palabras usando «diccionario HASH» en la Terminal.", "Chain operations to encode twice. A hash cannot be decoded: compare it with words using “diccionario HASH” in the Terminal."))}`;
}

/* ---------- Terminal: sqlmap, md5, hex, diccionario ---------- */
const PALABRAS = (() => {
  const b = "admin password clave secreto root usuario acceso hospital clinica gerencia direccion verano invierno otono primavera enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre lunes viernes madrid barcelona sevilla valencia huelva futbol betis dragon princesa estrella mariposa chocolate guitarra tesoro amigos familia bienvenido temporal cambiame qwerty letmein welcome monkey sunshine football summer winter spring autumn".split(" "), s = ["", "1", "12", "123", "1234", "!", "2020", "2021", "2022", "2023", "2024", "2025", "2026"];
  return [...b.flatMap(x => s.flatMap(y => [x + y, x[0].toUpperCase() + x.slice(1) + y])), "123456", "12345678", "123456789", "111111", "abc123", "iloveyou"];
})();
function termSqlmap(w, linea) {
  const r = SQLI.sqlmap(linea, { host: w.site.host, lang: LANG, send: raw => sendRaw(w, raw, "sqlmap").res });
  let previo = null; for (const l of r.lines) { if (l.k === previo && l.t.startsWith("[")) w.term[w.term.length - 1].t += "\n" + l.t; else termSay(w, l.k, l.t); previo = l.t.startsWith("[") ? l.k : null; }
  premia(w, r.lines.map(l => l.t).join("\n")); labStatus(w);
}
function termExtra(w, cmd, args) {
  if (cmd === "md5") termSay(w, args.length ? "out" : "err", args.length ? SQLI.md5(args.join(" ")) : tx("Uso: md5 TEXTO", "Usage: md5 TEXT"));
  else if (cmd === "hex") termSay(w, args.length ? "out" : "err", args.length ? DEC.find(d => d[0] === "hexe")[2](args.join(" ")) : tx("Uso: hex TEXTO", "Usage: hex TEXT"));
  else {
    const h = (args[0] || "").toLowerCase(); if (!/^[0-9a-f]{32}$/.test(h)) return termSay(w, "err", tx("Uso: diccionario HASH (MD5, 32 caracteres hexadecimales)", "Usage: diccionario HASH (MD5, 32 hexadecimal characters)"));
    const p = PALABRAS.find(x => SQLI.md5(x) === h);
    termSay(w, p ? "out" : "warn", p ? `${h}:${p}` : tx(`Sin coincidencias en ${PALABRAS.length} palabras.`, `No match in ${PALABRAS.length} words.`));
  }
}
async function copiar(t) {
  try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement("textarea"); a.value = t; a.className = "sr"; document.body.appendChild(a); a.select(); try { document.execCommand("copy"); } catch { /* sin portapapeles */ } a.remove(); }
  toast(tx("Copiado", "Copied"), "copy");
}

/* ---------- eventos ---------- */
document.addEventListener("click", e => {
  const l = e.target.closest?.("[data-lab]"); if (!l) return; const d = l.dataset.lab;
  if (d === "copy") return void copiar(l.dataset.from ? $(l.dataset.from).value : l.dataset.t);
  const w = curW(); if (!w) return; const it = w.intr;
  if (d === "in-mark") {
    const t = $("#in-tpl"), a = t.selectionStart, b = t.selectionEnd; if (a === b) return intrMsg(it, tx("Selecciona primero el texto que quieres sustituir.", "First select the text you want to replace."));
    it.tpl = t.value.slice(0, a) + "§" + t.value.slice(a, b).replace(/§/g, "") + "§" + t.value.slice(b); paintTool(w);
  } else if (d === "in-clear") { it.tpl = $("#in-tpl").value.replace(/§/g, ""); paintTool(w); }
  else if (d === "in-mode") { it.mode = l.dataset.v; paintTool(w); }
  else if (d === "in-run") intrRun(w);
  else if (d === "in-stop") it.stop = true;
  else if (d === "in-sort") { if (it.sort === l.dataset.v) it.dir *= -1; else { it.sort = l.dataset.v; it.dir = 1; } $("#in-res").innerHTML = intrRes(w); $(`[data-lab="in-sort"][data-v="${it.sort}"]`).focus(); }
  else if (d === "in-sel") { it.sel = +l.dataset.n; $("#in-res").innerHTML = intrRes(w); }
  else if (d === "rep-intr") toIntruder(w, $("#rep-req").value);
  else if (d === "h-intr") { const h = w.hist.find(x => x.n === +l.dataset.n); if (h) toIntruder(w, h.raw); }
  else if (d === "co-ref") { paintTool(w); toast(tx("Bandeja actualizada", "Inbox refreshed"), "rotate-ccw"); }
  else if (d === "to-dec") { w.dec = { in: l.dataset.t, out: "", err: "" }; w.tool = "decoder"; ltSelectTo("tool", "decoder"); paintTool(w); }
  else if (d === "dc") {
    w.dec.in = $("#dc-in").value; try { w.dec.out = DEC.find(x => x[0] === l.dataset.v)[2](w.dec.in); w.dec.err = ""; } catch { w.dec.err = tx("La entrada no tiene ese formato.", "The input is not in that format."); }
    $("#dc-out").value = w.dec.out; const m = $("#dc-err"); m.textContent = w.dec.err; m.className = "small " + (w.dec.err ? "bad-t" : "faint"); premia(w, w.dec.out);
  } else if (d === "dc-up") { w.dec.in = w.dec.out; w.dec.out = ""; paintTool(w); }
});
document.addEventListener("input", e => {
  const t = e.target, w = curW(); if (!w) return;
  if (t.id === "in-tpl") { w.intr.tpl = t.value; const p = posiciones(t.value); $("#in-npos").textContent = nPos(p); }
  else if (t.id === "dc-in") w.dec.in = t.value;
  else if (t.dataset?.in === "grep") w.intr.grep = t.value;
  else if (["from", "to", "own"].includes(t.dataset?.in)) { const s = w.intr.sets[+t.dataset.i]; s[t.dataset.in] = t.value; const c = $(`[data-pcount="${t.dataset.i}"]`); if (c) c.textContent = listaDe(s).length; }
});
document.addEventListener("change", e => {
  const t = e.target, w = curW(); if (!w || !["src", "lista", "chars"].includes(t.dataset?.in)) return;
  w.intr.sets[+t.dataset.i][t.dataset.in] = t.value; const id = t.id; paintTool(w); $("#" + id)?.focus();
});
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("tr[data-lab='in-sel']")) { e.preventDefault(); e.target.click(); } });

/* ---------- chuleta por motor ---------- */
const CH_UI = { m: "mysql", q: "", res: {} };
const esperado = e => { const x = e.e; return x.err ? tx("Error con", "Error with") + ` «${x.err}»` : x.oob ? `DNS: ${x.oob}` : x.ms ? tx("Tarda 1 s", "Takes 1 s") : x.v ? tx("Devuelve", "Returns") + ` «${x.v}»` : e.c === "exp" ? tx("Devuelve un valor", "Returns a value") : x.n ? tx(`${x.n} ${x.n === 1 ? "fila" : "filas"}`, `${x.n} ${x.n === 1 ? "row" : "rows"}`) : tx("Sin filas", "No rows"); };
function chListHtml() {
  const q = fold(CH_UI.q), l = SQLI.CHULETA[CH_UI.m].map((e, i) => ({ e, i })).filter(({ e }) => !q || fold(e.p + " " + T(e.n)).includes(q));
  return SQLI.CH_GRUPOS.map(g => { const li = l.filter(x => x.e.g === g.id); return li.length ? `<section class="card ch-g" aria-labelledby="cg-${g.id}"><div class="h2row">${ic(g.icon)}<h2 id="cg-${g.id}">${esc(T(g.n))}</h2></div><p class="muted small">${esc(T(g.d))}</p><ul class="ch-l">${li.map(({ e, i }) => `<li><div class="ch-r"><div class="grow"><code class="mono wrap-any">${esc(e.p)}</code><p class="small muted">${esc(T(e.n))} · <span class="faint">${esc(esperado(e))}</span></p></div><button type="button" class="iconbtn" data-ch="copy" data-i="${i}" aria-label="${tx("Copiar", "Copy")}: ${esc(e.p)}" title="${tx("Copiar", "Copy")}">${ic("copy", "sm")}</button><button type="button" class="btn btn-ghost btn-sm" data-ch="run" data-i="${i}" aria-label="${tx("Probar", "Try")}: ${esc(e.p)}">${ic("play", "sm")}${tx("Probar", "Try")}</button></div><div class="ch-o" id="co-${i}" role="status">${CH_UI.res[CH_UI.m + i] || ""}</div></li>`).join("")}</ul></section>` : ""; }).join("") || `<p class="muted">${tx("Sin resultados.", "No results.")}</p>`;
}
function viewCheat() {
  const n = Object.values(SQLI.CHULETA).reduce((a, x) => a + x.length, 0);
  return `${head("book-open", tx("Referencia", "Reference"), tx("Chuleta por motor", "Cheat sheet by engine"), tx(`${n} cargas en cinco motores. Pulsa Probar para ejecutarlas sobre dos tablas de ejemplo: productos(id, nombre, precio) y usuarios(id, login, clave).`, `${n} payloads across five engines. Press Try to run them on two sample tables: productos(id, nombre, precio) and usuarios(id, login, clave).`))}
  ${ltabsHtml({ id: "ch", label: tx("Motor", "Engine"), items: SQLI.DIALECTS.map(d => [d, SQLI.dialectName(d).replace("Microsoft ", ""), String(SQLI.CHULETA[d].length)]), cur: CH_UI.m, act: "ch-eng" })}
  <div class="lt-card"><input class="input" id="ch-q" type="search" value="${esc(CH_UI.q)}" placeholder="${tx("Filtrar: tiempo, comentario, group_concat…", "Filter: delay, comment, group_concat…")}" aria-label="${tx("Filtrar cargas", "Filter payloads")}"><div id="ch-list" class="ch-list">${chListHtml()}</div></div>
  <p class="small muted" data-sty="margin-top:16px">${tx("Para leer más:", "Further reading:")} <a href="#/recursos">${tx("recursos", "resources")}</a> · <a href="#/wstg">${tx("mapa WSTG", "WSTG map")}</a></p>`;
}
function chRun(i) {
  const m = CH_UI.m, e = SQLI.CHULETA[m][i], b = new SQLI.Backend(SQLMOD, { dialect: m, tables: SQLI.CH_TABLAS, opts: { networkAcl: true } }), sql = SQLI.chSql(m, e), r = b.run(sql, e.c === "exp" ? {} : { typeHint: ["text", "int"] }); b.db.close();
  const out = r.oob.length ? r.oob.map(o => `${o.type.toUpperCase()} ${o.host}`).join("\n") : !r.ok ? r.error.message : r.rows.length ? r.rows.map(f => f.map(v => (v == null ? "NULL" : v)).join(" | ")).join("\n") : tx("(sin filas)", "(no rows)");
  CH_UI.res[m + i] = `<pre class="code mono">${esc(sql)}\n\n${esc(clip(out, 900))}${r.delayMs ? `\n\n${fmtMs(r.delayMs)}` : ""}</pre>`; $("#co-" + i).innerHTML = CH_UI.res[m + i];
}
document.addEventListener("click", e => {
  const a = e.target.closest?.("[data-act='ch-eng']"), c = e.target.closest?.("[data-ch]");
  if (a) { CH_UI.m = a.dataset.v; ltSelect(a); $("#ch-list").innerHTML = chListHtml(); }
  if (c) { if (c.dataset.ch === "copy") copiar(SQLI.CHULETA[CH_UI.m][+c.dataset.i].p); else chRun(+c.dataset.i); }
});
document.addEventListener("input", e => { if (e.target.id === "ch-q") { CH_UI.q = e.target.value; $("#ch-list").innerHTML = chListHtml(); } });
