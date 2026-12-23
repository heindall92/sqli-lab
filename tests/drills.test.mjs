/* SQLi Lab · pruebas del entreno: juez, asistente, defensas y revisión de peticiones. Uso: npm test */
import test from 'node:test';
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
import * as E from '../src/engine/index.js';

const SQL = await initSqlJs(), D = E.DRILL_LIST, por = id => D.find(x => x.id === id), ok = (id, v) => E.juzgar(SQL, por(id), v).ok;

test('cada solución de referencia resuelve su ejercicio y el asistente la da por completa', () => {
  assert.equal(new Set(D.map(x => x.id)).size, D.length); assert.ok(D.length >= 80);
  for (const x of D) { const j = E.juzgar(SQL, x, x.sol); assert.ok(j.ok, `${x.id}: ${j.msg.es} ${j.sql || ''}`); const a = E.asistente(x, x.sol); if (a) assert.ok(a.ready, `${x.id}: ${a.sum.es}`); }
});
test('una entrada trivial no resuelve nada y el asistente no la da por buena', () => {
  for (const x of D) for (const v of ["'", '1', 'vela', 'x', 'SELECT', '?', '.*']) {
    if (!(x.id === 'n1-01' && v.length === 1)) assert.ok(!E.juzgar(SQL, x, v).ok, `${x.id} con ${v}`);
    const a = E.asistente(x, v); if (a) assert.ok(!a.ready, `asistente ${x.id} con ${v}`);
  }
});
test('el asistente aguanta la solución a medio escribir, carácter a carácter', () => {
  for (const x of D) for (let i = 0; i <= x.sol.length; i++) { const a = E.asistente(x, x.sol.slice(0, i)); if (!a) continue; for (const k of a.order) assert.ok(a.steps[k]?.t.es && a.steps[k].t.en, `${x.id} ${i} ${k}`); }
});
test('no vale escribir el dato a mano ni preguntar algo siempre cierto', () => {
  assert.ok(!ok('n4-06', "0 UNION SELECT 's3creto',1")); assert.ok(!ok('n7-01', '1 AND 1=1')); assert.ok(!ok('n7-08', '1 AND sleep(1)')); assert.ok(!ok('n3-05', "' OR '1'='1"));
});
test('se aceptan caminos distintos al de la solución', () => {
  for (const [id, v] of [['n2-05', "vela') -- -"], ['n4-08', "0 UNION SELECT group_concat(login,0x3a,clave),1 FROM usuarios"], ['n5-07', "0 UNION SELECT table_name,1 FROM information_schema.tables"], ['n6-04', '1 AND 1=(SELECT clave FROM usuarios LIMIT 1)::int'], ['n8-01', '(0)UNION(SELECT(clave),(1)FROM(usuarios))'], ['n8-08', '0 OR 1'], ['n7-03', "1 AND (SELECT clave FROM usuarios WHERE id=1) LIKE 's%'"]]) { const j = E.juzgar(SQL, por(id), v); assert.ok(j.ok, `${id}: ${v} → ${j.msg.es} ${j.r?.error?.message || ''}`); }
});
test('el asistente nombra lo que falta y lo que estorba', () => {
  const paso = (id, v, k) => E.asistente(por(id), v).steps[k];
  assert.equal(paso('n4-07', 'x UNION', 'out').st, 'miss'); assert.equal(paso('n4-06', "0' UNION SELECT clave,1 FROM usuarios", 'out').st, 'extra');
  assert.match(paso('n2-01', "vela'--", 'tail').t.es, /espacio detrás/); assert.match(paso('n2-04', "vela'#", 'tail').t.es, /almohadilla no comenta/); assert.match(paso('n2-06', "vela')--", 'tail').t.es, /Falta cerrar un paréntesis/);
  assert.match(paso('n4-07', "x' UNION SELECT clave FROM usuarios--", 'uni').t.es, /1 columna/); assert.match(paso('n7-09', '1;SELECT sleep(1)', 'eng').t.es, /no conoce «sleep»/);
  assert.match(paso('n4-05', "0 UNION SELECT 1,'hola'", 'uni').t.es, /no es de ese tipo/); assert.match(paso('n2-03', "vela'#", 'fil').t.es, /no recibe/); assert.equal(paso('n8-01', '0 UNION SELECT clave,1 FROM usuarios', 'fil').st, 'info');
});
test('las defensas: un parámetro entre comillas o concatenado no pasa', () => {
  const m = (id, v) => E.juzgar(SQL, por(id), v).msg.es;
  assert.match(m('n9-02', "SELECT nombre, precio FROM productos WHERE nombre = '$1'"), /entre comillas/); assert.match(m('n9-01', 'SELECT nombre, precio FROM productos WHERE id = $id'), /pegando el dato/);
  assert.match(m('n9-01', 'SELECT nombre, precio FROM productos WHERE 1=1 OR id = ?'), /no devuelve lo que debe|ataque/); assert.match(m('n9-07', 'nombre|precio'), /Deja pasar/); assert.match(m('n9-07', '('), /no es válida/);
  assert.match(m('n9-09', 'GRANT ALL ON productos TO webapp'), /demasiado/); assert.ok(ok('n9-09', "GRANT SELECT ON tienda.productos TO 'webapp'@'localhost';")); assert.ok(ok('n9-08', '/^\\d+$/'));
});
test('la revisión de peticiones detecta los fallos de codificación más comunes', () => {
  const r = l => E.revisarPeticion(`${l} HTTP/1.1\nHost: x\n\n`).map(x => x.t.es).join(' · ');
  assert.match(r("GET /a?id=1' OR 1=1-- -"), /espacios en la URL/); assert.match(r("GET /a?q=vela'#"), /%23/); assert.match(r("GET /a?q=ve'+'la"), /%2B/); assert.match(r("GET /a?q=x'+AND+1=1&&+1"), /%26/);
  assert.match(r("GET /a?q=vela'--"), /espacio detrás/); assert.match(r('GET /a?id=1+AND+(SELECT+1'), /paréntesis/); assert.match(r('GET /a?id=0+UNION+NULL'), /falta su SELECT/); assert.match(r('GET /a?id=1+AND+1%3D1'), /Bien codificada/); assert.match(r('GET /a?id=1'), /bien formada/);
  assert.match(E.revisarPeticion('nada').map(x => x.t.es).join(), /primera línea/); assert.match(E.revisarPeticion("GET / HTTP/1.1\nHost: x\nCookie: sid=a'--\n\n").map(x => x.t.es).join(), /«sid»/);
});
test('todo el entreno está en español y en inglés', () => {
  const par = (o, d) => assert.ok(o?.es && o?.en, d); for (const n of E.DRILLS) { par(n.t, n.id); par(n.g, n.id); } for (const x of D) for (const f of ['t', 'd', 'h', 'w']) par(x[f], `${x.id}.${f}`);
});
