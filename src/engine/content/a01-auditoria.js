/* Auditoría A01 · caja negra: intranet con ocho entradas. Hay que decidir cuáles son vulnerables y cómo se detectan. */
import { esc, L } from '../util.js';

const OPT = [['no', 'No vulnerable'], ['error', 'SQLi basada en errores'], ['bool', 'SQLi booleana (ciega)'], ['time', 'SQLi por tiempo (ciega)']];
const db = F => ({ tables: [
  { name: 'staff', cols: 'id INTEGER PRIMARY KEY, name TEXT, dept TEXT', rows: [[1, 'Ana Gil', 'Compras'], [2, 'Luis Mora', 'Sistemas'], [3, 'Eva Pons', 'Finanzas']] },
  { name: 'docs', cols: 'id INTEGER PRIMARY KEY, title TEXT, dept TEXT', rows: [[1, 'Manual de acogida', 'Todos'], [2, 'Política de gastos', 'Finanzas'], [3, 'Guía de VPN', 'Sistemas']] },
  { name: 'visits', cols: 'id INTEGER PRIMARY KEY, ua TEXT', rows: [] },
  { name: 'secrets', cols: 'v TEXT', rows: [[F]] },
] });
const ROWS = [
  ['GET /empleado?id=', 'GET id en /empleado'], ['GET /buscar?q=', 'GET q en /buscar'], ['GET /documento?ref=', 'GET ref en /documento'], ['POST /login (usuario)', 'POST usuario en /login'],
  ['Cookie idioma', 'Cookie «idioma» (/panel)'], ['Cabecera User-Agent', 'Cabecera User-Agent (/inicio)'], ['JSON /api/depto', 'JSON «dept» en POST /api/depto'], ['GET /informe?mes=', 'GET mes en /informe'],
];
const TRUTH = ['bool', 'no', 'error', 'no', 'time', 'time', 'bool', 'no'];
export const AUDIT_01 = {
  id: 'a01', icon: 'crosshair', mins: 45, title: 'Intranet Orión (caja negra)',
  goal: 'Audita una intranet sin ver el código: decide qué entradas son inyectables y con qué técnica se detectan, siguiendo la metodología WSTG-INPV-05.',
  brief: 'Alcance: intranet.lab (MySQL). Ocho entradas en GET, POST, cookie, cabecera y JSON. Usa el navegador y el Repeater. Reglas del encargo: solo detección, sin extraer datos reales.',
  wstg: ['INPV-05'],
  steps: ['Mapear el sitio y listar las ocho entradas (GET, POST, cookie, cabecera, JSON)', 'Línea base: guarda la respuesta normal de cada entrada (código, longitud, tiempo)', 'Comilla simple en cada entrada: ¿error visible?', 'Par booleano AND 1=1 / AND 1=2: ¿cambia el contenido?', 'Retardo controlado (SLEEP) frente a retardo cero', 'Descartar falsos positivos (validación, preparadas, tiempo constante)', 'Redactar el informe: entrada, técnica, evidencia y riesgo', 'Proponer la corrección: parametrizar y validar'],
  ch: [{
    id: 'a01-intranet', t: 'Informe de la intranet Orión', kind: 'detect', ctx: 'mysql', tool: 'burp', wstg: 'INPV-05', lvl: 3,
    brief: 'Entrega el veredicto de las ocho entradas. Hay cinco vulnerables, con técnicas distintas.',
    goal: { u: 'Acierta al menos 6 de las 8 entradas.', r: 'Acierta las 8 con la técnica exacta.' },
    hints: ['Empieza por la línea base: guarda longitud y tiempo de cada respuesta normal.', 'Las cookies y las cabeceras se editan en el Repeater. El JSON se edita en el cuerpo y se vuelve a enviar.', 'Los retardos solo cuentan si cambian al variar el valor: compara SLEEP(3) con SLEEP(0).'],
    why: 'Una auditoría de caja negra combina cobertura (todas las entradas) con evidencia (dos pruebas independientes por hallazgo).', fix: 'Consultas parametrizadas en las ocho entradas; el origen del dato no cambia nada.',
    code: { u: '', r: '', s: '' }, ref: { u: 'Vulnerables: empleado (bool), documento (error), cookie idioma (tiempo), User-Agent (tiempo), JSON dept (bool).', r: 'Veredictos: bool, no, error, no, time, time, bool, no.' },
    site: {
      host: 'intranet.lab', dbms: 'mysql', title: 'Intranet Orión', nav: [['/empleado?id=1', 'Empleados'], ['/buscar?q=ana', 'Buscar'], ['/documento?ref=1', 'Documentos'], ['/informe?mes=1', 'Informe']],
      db: F => db(F),
      pages: {
        '/': c => c.page('Inicio', '<h1>Intranet Orión</h1>'),
        '/inicio': c => { const ua = c.header('user-agent') || ''; c.q(`INSERT INTO visits (ua) VALUES ('${ua}')`); return c.page('Inicio', '<h1>Bienvenido</h1><p>Visita registrada.</p>'); },
        '/empleado': c => { const r = c.q(`SELECT name, dept FROM staff WHERE id = ${c.get('id') ?? '1'}`); return c.page('Empleado', r.ok && r.rows.length ? `<h1>${esc(r.rows[0][0])}</h1><p>${esc(r.rows[0][1])}</p>` : '<h1>Empleado no encontrado</h1>'); },
        '/buscar': c => { const r = c.safe('SELECT name FROM staff WHERE name LIKE ?', ['%' + (c.get('q') ?? '') + '%']); return c.page('Buscar', r.rows.length ? `<ul>${r.rows.map(x => `<li>${esc(x[0])}</li>`).join('')}</ul>` : '<p>Sin resultados.</p>'); },
        '/documento': c => { const r = c.q(`SELECT title FROM docs WHERE id = '${c.get('ref') ?? '1'}'`); if (!r.ok) return c.page('Documento', c.dbError(r)); return c.page('Documento', r.rows.length ? `<h1>${esc(r.rows[0][0])}</h1>` : '<h1>No encontrado</h1>'); },
        '/login': c => { if (c.req.method !== 'POST') return c.page('Acceso', '<h1>Acceso</h1><form method="POST" action="/login"><input name="usuario"><input name="clave" type="password"><button>Entrar</button></form>'); const r = c.safe('SELECT id FROM staff WHERE name = ?', [c.post('usuario') ?? '']); return c.page('Acceso', r.rows.length ? '<h1>Hola</h1>' : '<h1>Credenciales no válidas</h1>'); },
        '/panel': c => { const l = c.cookie('idioma') ?? 'es'; c.q(`SELECT '${l}'`); return c.page('Panel', `<h1>Panel</h1><p>Idioma: ${esc(l)}</p>`); },
        '/api/depto': c => { const d = c.req.json?.dept ?? 'Compras'; const r = c.q(`SELECT name FROM staff WHERE dept = '${d}'`); return c.json({ total: r.ok ? r.rows.length : 0 }); },
        '/informe': c => { const m = parseInt(c.get('mes') ?? '1', 10) || 1; return c.page('Informe', `<h1>Informe del mes ${m}</h1><p>Documentos: ${m % 3}</p>`); },
      },
    },
    start: { u: 'GET /empleado?id=1 HTTP/1.1', r: 'GET /empleado?id=1 HTTP/1.1' },
    report: {
      type: 'rows', label: 'Informe de la auditoría', options: OPT, rows: { u: ROWS, r: ROWS }, truth: { u: TRUTH, r: TRUTH },
      check(ans, lvl) { const ok = TRUTH.filter((t, i) => ans[i] === t).length, need = lvl === 'u' ? 6 : 8; return ok >= need ? { ok: true, msg: L(`${ok}/8 correctas.`, `${ok}/8 right.`) } : { ok: false, msg: L(`${ok}/8 correctas. Necesitas ${need}.`, `${ok}/8 right. You need ${need}.`) }; },
    },
    solve: { u: h => h.report(TRUTH), r: h => h.report(TRUTH) },
  }],
};
