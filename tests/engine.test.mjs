/* SQLi Lab · pruebas del contrato entre el motor y la interfaz (solo API pública). Uso: npm test */
import test from 'node:test';
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
import * as E from '../src/engine/index.js';
import { atacante, resolver } from './lib/atacante.mjs';

const SQL = await initSqlJs();
const all = [...E.SESSIONS.flatMap(s => s.ch), ...E.AUDITS.flatMap(a => a.ch)];

test('las sesiones y auditorías cumplen el contrato que usa la interfaz', () => {
  for (const x of [...E.SESSIONS, ...E.AUDITS]) { assert.ok(x.id && x.title && x.goal && x.icon && x.mins > 0, x.id); assert.ok(x.ch.length > 0); }
  for (const c of all) {
    for (const f of ['id', 't', 'brief', 'kind', 'ctx', 'tool', 'wstg', 'why', 'fix']) assert.ok(c[f] !== undefined, `${c.id}.${f}`);
    assert.equal(c.hints.length, 3, c.id); assert.ok(c.goal.u && c.goal.r, c.id); assert.ok(c.ref.u && c.ref.r, c.id); assert.ok(['vectors', 'rows', 'code', 'flag', 'patch'].includes(c.report.type), c.id);
  }
  assert.equal(new Set(all.map(c => c.id)).size, all.length, 'ids únicos');
});
test('las flags son deterministas y distintas por variante', () => {
  for (const c of all) { assert.equal(E.flagOf(c.id, 'u'), E.flagOf(c.id, 'u')); assert.notEqual(E.flagOf(c.id, 'u'), E.flagOf(c.id, 'r')); assert.match(E.flagOf(c.id, 'u'), new RegExp(E.FLAG_RE.source, 'i')); }
});
test('cada reto con sitio responde 200 a su petición inicial en ambas variantes', () => {
  for (const c of all.filter(c => c.site)) for (const k of ['u', 'r']) {
    const site = new E.Site(SQL, c.site, { level: k, id: c.id }); const m = /^(\S+)\s+(\S+)/.exec(c.start[k]);
    const r = E.serve(site, E.buildRaw({ method: m[1], url: m[2], host: site.host }));
    assert.equal(r.status, 200, `${c.id}/${k}`); assert.ok(r.ms >= 0 && r.raw.startsWith('HTTP/1.1 200'));
  }
});
test('la solución de referencia captura la flag en las 68 variantes', () => {
  assert.equal(all.length, 34);
  for (const c of all) for (const k of ['u', 'r']) { const r = resolver(SQL, c, k); assert.ok(r.ok, `${c.id}/${k}: ${JSON.stringify(r.informe) || r.out.slice(0, 200)}`); }
});
test('ninguna solución de usuario sirve tal cual para la variante de root', () => {
  for (const c of all.filter(c => c.site && c.report.type !== 'rows')) {   // en los de análisis, root pide el motivo exacto sobre las mismas páginas
    const h = atacante(SQL, c, 'r'); let out = ''; try { const r = c.solve.u(h); out = String(r?.body ?? r ?? ''); } catch { /* que se atasque también vale */ }
    assert.ok(!out.includes(E.flagOf(c.id, 'r')) && !h.informe?.ok, c.id);
  }
});
test('un informe vacío, el código de partida o una flag de otra variante no se aceptan', () => {
  for (const c of all) for (const k of ['u', 'r']) {
    const t = c.report.type, a = t === 'patch' ? c.report.init[k] : t === 'flag' ? E.flagOf(c.id, k === 'u' ? 'r' : 'u') : t === 'vectors' ? '' : [];
    assert.equal(c.report.check(a, k, { SQL }).ok, false, `${c.id}/${k}`);
  }
});
test('la petición inicial de cada reto no contiene la flag', () => {
  for (const c of all.filter(c => c.site)) for (const k of ['u', 'r']) { const h = atacante(SQL, c, k), u = c.start[k].split(' ')[1]; assert.ok(!E.serve(h.site, E.buildRaw({ method: 'GET', url: u, host: h.site.host })).raw.includes(E.flagOf(c.id, k)), `${c.id}/${k}`); }
});
test('la chuleta hace lo que dice en los cinco motores', () => {
  let n = 0;
  for (const m of E.DIALECTS) for (const e of E.CHULETA[m]) {
    const b = new E.Backend(SQL, { dialect: m, tables: E.CH_TABLAS, opts: { networkAcl: true } }), r = b.run(E.chSql(m, e), { typeHint: e.c === 'exp' ? undefined : ['text', 'int'] }); n++;
    assert.ok(E.chOk(e, { ok: r.ok, rows: r.rows, error: r.error?.message, ms: r.delayMs, oob: r.oob }), `${m}: ${e.p}`);
  }
  assert.equal(n, 111);
});
test('sqlmap simulado: detecta, respeta el filtro, no inventa y no sale del sitio', () => {
  const by = Object.fromEntries(all.map(c => [c.id, c]));
  const lanza = (id, linea, lang) => { const c = by[id], s = new E.Site(SQL, c.site, { level: 'u', id }); return E.sqlmap(linea.replace('HOST', 'http://' + s.host), { host: s.host, lang, send: raw => E.serve(s, E.fixLength(raw)) }); };
  const txt = r => r.lines.map(l => l.t).join('\n');
  assert.ok(lanza('s06-sqlmap', 'sqlmap -u "HOST/articulo?id=1" --batch').found);
  assert.ok(!lanza('s06-tamper', 'sqlmap -u "HOST/ficha?id=1" --batch').found, 'sin tamper, el filtro lo para');
  const fuera = lanza('s06-sqlmap', 'sqlmap -u "http://example.com/?id=1"'); assert.equal(fuera.requests, 0); assert.match(txt(fuera), /solo alcanza/);
  assert.match(txt(lanza('s06-sqlmap', 'sqlmap -u "HOST/articulo?id=1" --batch', 'en')), /seems injectable|is injectable/);
  assert.doesNotMatch(txt(lanza('s06-sqlmap', 'sqlmap -u "HOST/articulo?id=1" --batch --dump', 'en')), /[áéíóúñ]\w* (parámetro|petición)|parece|peticiones/);
});
test('todo el texto que ve el alumno está en español y en inglés', () => {
  const falta = [], par = (o, d) => { if (!(o && typeof o === 'object' && o.es && o.en)) falta.push(d); };
  for (const x of [...E.SESSIONS, ...E.AUDITS]) { par(x.title, x.id + '.title'); par(x.goal, x.id + '.goal'); (x.theory || []).forEach((t, i) => par(t, `${x.id}.theory${i}`)); (x.steps || []).forEach((t, i) => par(t, `${x.id}.steps${i}`)); if (x.brief) par(x.brief, x.id + '.brief'); }
  for (const c of all) {
    for (const f of ['t', 'brief', 'why', 'fix']) par(c[f], `${c.id}.${f}`);
    c.hints.forEach((h, i) => par(h, `${c.id}.hints${i}`)); for (const k of ['u', 'r']) par(c.goal[k], `${c.id}.goal.${k}`); par(c.report.label, `${c.id}.report.label`);
    par(c.report.check(c.report.type === 'patch' ? c.report.init.u : c.report.type === 'vectors' || c.report.type === 'flag' ? '' : [], 'u', { SQL }).msg, `${c.id}.report.msg`);
  }
  assert.deepEqual(falta, []);
});
test('parseRequest explica una petición mal formada y fixLength recalcula Content-Length', () => {
  assert.ok(E.parseRequest('esto no es http').error);
  const raw = 'POST /login HTTP/1.1\nHost: x\nContent-Length: 1\n\nuser=ana&pass=1';
  assert.match(E.fixLength(raw), /Content-Length: 15/);
});
test('reiniciar un sitio vuelve a su estado inicial', () => {
  const c = all.find(c => c.site), site = new E.Site(SQL, c.site, { level: 'u', id: c.id });
  const raw = E.buildRaw({ method: 'GET', url: '/', host: site.host }); const a = E.serve(site, raw).body; site.reset(); assert.equal(E.serve(site, raw).body, a);
});
