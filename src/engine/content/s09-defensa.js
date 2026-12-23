/* Sesión 9 · Defensa: corregir la consulta, comprobar el arreglo, limitar permisos y leer los registros. */
import { L } from '../util.js';
import { Backend } from '../backend.js';

/* ---------- 9.1 parche ejecutable ---------- */
const DB = { dialect: 'mysql', dbName: 'libreria', tables: [
  { name: 'libros', cols: 'id INTEGER PRIMARY KEY, titulo TEXT, categoria TEXT, precio INTEGER, publicado INTEGER', rows: [[1, "L'Atelier rojo", 'arte', 30, 1], [2, 'Mapas de sal', 'viajes', 18, 1], [3, 'Borrador interno', 'arte', 0, 0], [4, 'Cien % lana', 'ocio', 12, 1], [5, 'Taller de tinta', "l'art", 22, 1]] },
  { name: 'credenciales', cols: 'id INTEGER PRIMARY KEY, clave TEXT', rows: [[1, 'NO-DEBE-SALIR']] }] };
const litera = v => "'" + String(v).replace(/[\\']/g, m => '\\' + m) + "'";
/* Construye la consulta como lo haría el código del alumno: {x} se concatena (o pasa por la lista blanca) y ? se enlaza. */
export function montarParche(a, v) {
  const allow = {}; for (const [k, l] of Object.entries(a.listas || {})) { const it = String(l || '').split(',').map(s => s.trim()).filter(Boolean); if (it.length) allow[k] = it; }
  const params = String(a.params || '').split(/[,\n]/).map(s => s.trim()).filter(Boolean); let n = 0, q = null, out = '';
  const sql = String(a.sql || '');
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i], m = /^\{(\w+)\}/.exec(sql.slice(i));
    if (m) { if (!(m[1] in v)) throw new Error(`{${m[1]}}?`); const x = v[m[1]]; out += allow[m[1]] ? (allow[m[1]].includes(x) ? x : allow[m[1]][0]) : x; i += m[0].length - 1; continue; }
    if (q) { if (ch === q) q = null; out += ch; continue; }
    if (ch === "'" || ch === '"') { q = ch; out += ch; continue; }
    if (ch === '?') { const p = params[n++]; if (p === undefined) throw new Error('HY093'); const names = Object.keys(v); const used = names.find(k => p === k || p.includes(`{${k}}`)); if (!used) throw new Error('HY093'); out += litera(p === used ? v[used] : p.replace(`{${used}}`, () => v[used])); continue; }
    out += ch;
  }
  if (n !== params.length) throw new Error('HY093');
  return out;
}
const SEG = {
  u: { sql: 'SELECT titulo, precio FROM libros WHERE categoria = ? AND publicado = 1', params: 'cat' },
  r: { sql: 'SELECT titulo, precio FROM libros WHERE titulo LIKE ? AND publicado = 1 ORDER BY {orden}', params: '%{q}%', listas: { orden: 'titulo, precio' } },
};
const CASOS = {
  u: { bien: [{ cat: 'arte' }, { cat: 'viajes' }, { cat: "l'art" }, { cat: 'no-existe' }], mal: [{ cat: "' OR '1'='1" }, { cat: "arte'-- -" }, { cat: "' UNION SELECT clave,1 FROM credenciales-- -" }, { cat: "' OR SLEEP(3)-- -" }, { cat: "\\" }] },
  r: { bien: [{ q: 'a', orden: 'titulo' }, { q: 'a', orden: 'precio' }, { q: "L'A", orden: 'titulo' }], mal: [{ q: "%' UNION SELECT clave,1 FROM credenciales-- -", orden: 'titulo' }, { q: "' OR 1=1-- -", orden: 'precio' }, { q: 'a', orden: '(SELECT SLEEP(3))' }, { q: 'a', orden: 'precio, (SELECT clave FROM credenciales)' }, { q: 'a', orden: '(CASE WHEN (SELECT 1)=1 THEN titulo ELSE precio END)' }] },
};
const parche = {
  id: 's09-parche', t: L('Corrige la consulta y demuéstralo', 'Fix the query and prove it'), kind: 'defense', ctx: 'mysql', tool: 'code', wstg: 'INPV-05', lvl: 2,
  brief: L('Ahora estás al otro lado. Edita la consulta de una librería y entrega: el lab la ejecuta con búsquedas legítimas y con ataques. Tiene que seguir funcionando y no puede filtrar nada.', 'Now you are on the other side. Edit a bookshop query and submit: the lab runs it with legitimate searches and with attacks. It must keep working and leak nothing.'),
  goal: { u: L('Parametriza el filtro por categoría. Ojo: existe una categoría legítima con apóstrofo.', 'Parameterise the category filter. Note: there is a legitimate category with an apostrophe.'), r: L('Hay un LIKE y un ORDER BY dinámico. Un nombre de columna no se puede enlazar como parámetro.', 'There is a LIKE and a dynamic ORDER BY. A column name cannot be bound as a parameter.') },
  hints: [L('{cat} pega el texto dentro de la consulta. ? reserva un hueco que se rellena con la lista de parámetros, sin comillas alrededor.', '{cat} pastes the text into the query. ? reserves a slot filled from the parameter list, with no quotes around it.'), L('En un LIKE, los comodines van en el valor, no en la consulta: LIKE ? con el parámetro %{q}%.', 'In a LIKE, wildcards go in the value, not the query: LIKE ? with the parameter %{q}%.'), L('Para ORDER BY usa una lista blanca con los nombres de columna que admites. Lo que no esté en ella se sustituye por el primero.', 'For ORDER BY use an allowlist with the column names you accept. Anything else is replaced by the first one.')],
  why: L('Con un parámetro enlazado, el motor recibe por separado la sentencia y el dato: el dato nunca se interpreta como SQL. Los identificadores no son datos, por eso necesitan una lista blanca.', 'With a bound parameter, the engine receives statement and data separately: data is never interpreted as SQL. Identifiers are not data, which is why they need an allowlist.'),
  fix: L('Esta es la corrección. Conviértela en prueba automática: un caso legítimo con apóstrofo y una batería de ataques en la integración continua.', 'This is the fix. Turn it into an automated test: a legitimate case with an apostrophe and a battery of attacks in continuous integration.'),
  code: { u: '{cat}   se concatena (peligroso)\n?       se enlaza con el parámetro n.º 1, 2…\n\nParámetros: nombres separados por comas\n  cat', r: '{x}     se concatena… salvo que tenga lista blanca\n?       se enlaza\n\nParámetros admiten texto alrededor:\n  %{q}%', s: '' },
  ref: { u: `${SEG.u.sql}\nParámetros: cat`, r: `${SEG.r.sql}\nParámetros: %{q}%\nLista blanca de orden: titulo, precio` },
  site: null, start: { u: '', r: '' },
  report: {
    type: 'patch', label: L('Tu corrección', 'Your fix'),
    init: { u: { sql: "SELECT titulo, precio FROM libros WHERE categoria = '{cat}' AND publicado = 1", params: '' }, r: { sql: "SELECT titulo, precio FROM libros WHERE titulo LIKE '%{q}%' AND publicado = 1 ORDER BY {orden}", params: '', listas: { orden: '' } } },
    check(a, lvl, env) {
      const be = new Backend(env.SQL, DB), corre = (t, v) => { try { const r = be.run(montarParche(t, v)); return { ok: r.ok, rows: JSON.stringify(r.rows), lento: r.delayMs > 0, err: r.error?.message }; } catch (e) { return { ok: false, rows: '', err: e.message }; } };
      const det = []; const prueba = (v, mal) => {
        const mio = corre(a, v), ref = corre(SEG[lvl], v), ok = mio.ok && !mio.lento && mio.rows === ref.rows, txt = Object.entries(v).map(([k, x]) => `${k}=${x}`).join(' · ');
        det.push({ ok, mal, txt, por: ok ? '' : mio.err === 'HY093' ? L('El número de parámetros no coincide con los huecos ?', 'Parameter count does not match the ? slots') : !mio.ok ? L('La consulta falla', 'The query fails') : mio.lento ? L('El ataque controla el tiempo', 'The attack controls timing') : mal ? L('El ataque cambia el resultado', 'The attack changes the result') : L('Una búsqueda legítima da otro resultado', 'A legitimate search returns a different result') });
      };
      CASOS[lvl].bien.forEach(v => prueba(v, false)); CASOS[lvl].mal.forEach(v => prueba(v, true)); be.db.close();
      const ok = det.filter(d => d.ok).length;
      return { ok: ok === det.length, det, msg: ok === det.length ? L(`Corregida: ${ok}/${det.length} pruebas superadas.`, `Fixed: ${ok}/${det.length} checks passed.`) : L(`${ok}/${det.length} pruebas superadas.`, `${ok}/${det.length} checks passed.`) };
    },
  },
  solve: { u: h => h.report(SEG.u), r: h => h.report(SEG.r) },
};

/* ---------- 9.2 revisar arreglos ---------- */
const SN = {
  u: [
    { lang: 'PHP', code: "$n = addslashes($_GET['n']);\n$db->query(\"SELECT * FROM notas WHERE id = $n\");", vuln: true, line: 2, why: L('Escapar comillas no protege un contexto numérico.', 'Escaping quotes does not protect a numeric context.') },
    { lang: 'Python', code: 'cur.execute("SELECT * FROM notas WHERE id = %s", (n,))', vuln: false, why: L('Parámetro enlazado.', 'Bound parameter.') },
    { lang: 'Node.js', code: "const n = req.query.n.replace(\"'\", \"''\");\ndb.query(`SELECT * FROM notas WHERE autor = '${n}'`);", vuln: true, line: 2, why: L('replace con una cadena solo cambia la primera comilla.', 'replace with a string only changes the first quote.') },
    { lang: 'Java', code: 'int n = Integer.parseInt(req.getParameter("n"));\nst.executeQuery("SELECT * FROM notas WHERE id = " + n);', vuln: false, why: L('Un int no puede contener SQL. Mejor enlazarlo, pero no es inyectable.', 'An int cannot carry SQL. Binding is better, but it is not injectable.') },
    { lang: 'PHP (PDO)', code: "$q = \"SELECT * FROM notas WHERE autor = '\" . $_GET['n'] . \"'\";\n$st = $pdo->prepare($q);\n$st->execute();", vuln: true, line: 1, why: L('prepare no sirve si la cadena ya está concatenada.', 'prepare is useless if the string is already concatenated.') },
    { lang: 'C#', code: 'cmd.CommandText = "SELECT * FROM notas WHERE autor = @a";\ncmd.Parameters.Add("@a", SqlDbType.NVarChar, 60).Value = autor;', vuln: false, why: L('Parámetro con tipo y longitud.', 'Parameter with type and length.') },
  ],
  r: [
    { lang: 'T-SQL', code: "CREATE PROCEDURE buscar @t nvarchar(50) AS\nDECLARE @s nvarchar(400) = N'SELECT * FROM notas WHERE t = ''' + @t + '''';\nEXEC(@s);", vuln: true, line: 2, why: L('Un procedimiento almacenado que concatena es igual de inyectable.', 'A stored procedure that concatenates is just as injectable.') },
    { lang: 'T-SQL', code: "CREATE PROCEDURE buscar @t nvarchar(50) AS\nEXEC sp_executesql N'SELECT * FROM notas WHERE t = @p',\n  N'@p nvarchar(50)', @p = @t;", vuln: false, why: L('sp_executesql con parámetros.', 'sp_executesql with parameters.') },
    { lang: 'Python', code: 'cols = {"fecha", "autor"}\no = o if o in cols else "fecha"\ncur.execute(f"SELECT * FROM notas ORDER BY {o}")', vuln: false, why: L('El identificador sale de una lista blanca.', 'The identifier comes from an allowlist.') },
    { lang: 'Sequelize', code: "const w = sequelize.literal(`autor = '${autor}'`);\nNota.findAll({ where: w });", vuln: true, line: 1, why: L('Un ORM también concatena si se lo pides con literal().', 'An ORM also concatenates if you ask it to with literal().') },
    { lang: 'PHP', code: "$ids = implode(',', array_map('intval', $_POST['ids']));\n$db->query(\"SELECT * FROM notas WHERE id IN ($ids)\");", vuln: false, why: L('Cada elemento se convierte a entero.', 'Each element is cast to an integer.') },
    { lang: 'Java', code: 'String m = "%" + filtro + "%";\nPreparedStatement ps = c.prepareStatement(\n  "SELECT * FROM " + tabla + " WHERE t LIKE ?");\nps.setString(1, m);', vuln: true, line: 3, why: L('El valor va enlazado, pero el nombre de la tabla se concatena sin lista blanca.', 'The value is bound, but the table name is concatenated without an allowlist.') },
  ],
};
const arreglos = {
  id: 's09-arreglos', t: L('¿Este arreglo arregla algo?', 'Does this fix fix anything?'), kind: 'review', ctx: 'code', tool: 'code', wstg: 'INPV-05', lvl: 3,
  brief: L('El equipo de desarrollo dice que ya ha corregido los hallazgos y pide la verificación. Revisa cada cambio: ¿sigue siendo vulnerable? Si lo es, marca la línea.', 'The development team says the findings are fixed and asks for a retest. Review each change: is it still vulnerable? If so, mark the line.'),
  goal: { u: L('Seis arreglos: distingue los buenos de los que solo lo parecen.', 'Six fixes: tell the good ones from the look-alikes.'), r: L('Procedimientos almacenados, ORM, listas IN y nombres de tabla.', 'Stored procedures, ORMs, IN lists and table names.') },
  hints: [L('No mires el nombre de la función. Sigue el dato hasta la cadena SQL.', 'Ignore the function name. Follow the data to the SQL string.'), L('addslashes y replace protegen, como mucho, un contexto entre comillas, y a menudo ni eso.', 'addslashes and replace protect a quoted context at best, and often not even that.'), L('Pregunta por cada pieza de la consulta: valores, identificadores y tablas. Con una sola concatenada basta.', 'Ask about every piece of the query: values, identifiers and tables. One concatenated piece is enough.')],
  why: L('La verificación es la parte del encargo que más errores deja pasar, porque el código ya «parece» corregido.', 'Retesting lets through more mistakes than any other part of the job, because the code already "looks" fixed.'),
  fix: L('Valores siempre enlazados, identificadores siempre de una lista blanca, y una regla de análisis estático (Semgrep, SonarQube) que detecte SQL concatenado en cada cambio.', 'Values always bound, identifiers always from an allowlist, and a static analysis rule (Semgrep, SonarQube) that flags concatenated SQL on every change.'),
  code: { u: '', r: '', s: '' }, ref: { u: 'Siguen vulnerables: 1 (línea 2), 3 (línea 2) y 5 (línea 1).', r: 'Siguen vulnerables: 1 (línea 2), 4 (línea 1) y 6 (línea 3).' },
  site: null, start: { u: '', r: '' },
  report: { type: 'code', label: L('Veredicto y línea culpable de cada fragmento', 'Verdict and faulty line for each snippet'), snippets: SN, check(a, lvl) { const bad = SN[lvl].map((s, i) => { const x = a[i] || {}; return x.vuln === s.vuln && (!s.vuln || x.line === s.line) ? 0 : i + 1; }).filter(Boolean); return bad.length ? { ok: false, msg: L(`${6 - bad.length}/6 correctos. Revisa: ${bad.join(', ')}.`, `${6 - bad.length}/6 right. Review: ${bad.join(', ')}.`) } : { ok: true, msg: L('Verificación perfecta: 6/6.', 'Perfect retest: 6/6.') }; } },
  solve: { u: h => h.report(SN.u.map(s => ({ vuln: s.vuln, line: s.line }))), r: h => h.report(SN.r.map(s => ({ vuln: s.vuln, line: s.line }))) },
};

/* ---------- 9.3 mínimo privilegio ---------- */
const CTRL = [['select', L('Conceder solo SELECT sobre las tablas necesarias', 'Grant SELECT only on the tables needed')], ['col', L('Permiso de UPDATE por columna', 'Column-level UPDATE grant')], ['file', L('Retirar FILE y fijar secure_file_priv', 'Revoke FILE and set secure_file_priv')], ['exec', L('Deshabilitar o revocar procedimientos extendidos', 'Disable or revoke extended procedures')], ['dns', L('Filtrar la salida de red del servidor de datos', 'Filter egress from the database server')], ['err', L('Errores genéricos y registro en el servidor', 'Generic errors and server-side logging')], ['time', L('Límite de tiempo por sentencia', 'Per-statement timeout')], ['hash', L('Hash con sal y coste (Argon2, bcrypt)', 'Salted, slow hash (Argon2, bcrypt)')]];
const T_PRIV = { u: ['select', 'err', 'file', 'hash'], r: ['col', 'exec', 'dns', 'time', 'select', 'hash'] };
const privilegios = {
  id: 's09-privilegios', t: L('Limitar el daño: mínimo privilegio', 'Limiting damage: least privilege'), kind: 'defense', ctx: 'code', tool: 'code', wstg: 'INPV-05', lvl: 2,
  brief: L('Parametrizar evita la inyección. Estas medidas deciden qué ocurre el día que alguien se olvida de una consulta. Elige, para cada hallazgo, el control que más habría reducido el impacto.', 'Parameterising prevents injection. These measures decide what happens the day someone misses a query. For each finding, choose the control that would have reduced the impact most.'),
  goal: { u: L('Cuatro hallazgos de las sesiones 2 y 3.', 'Four findings from sessions 2 and 3.'), r: L('Seis hallazgos, incluidas escrituras, comandos y canales ciegos.', 'Six findings, including writes, commands and blind channels.') },
  hints: [L('Pregúntate qué necesitaba el atacante en ese paso concreto: ¿un permiso?, ¿ver un mensaje?, ¿salir a la red?', 'Ask what the attacker needed at that specific step: a privilege, seeing a message, reaching the network?'), L('Un control que no afecta al paso descrito no cuenta, aunque sea buena idea.', 'A control that does not affect the step described does not count, even if it is a good idea.'), L('Las contraseñas volcadas se protegen antes del volcado, no después.', 'Dumped passwords are protected before the dump, not after it.')],
  why: L('La defensa en profundidad asume que alguna capa fallará. Cada permiso que quitas es un párrafo menos en el informe del incidente.', 'Defence in depth assumes some layer will fail. Every privilege you remove is one paragraph fewer in the incident report.'),
  fix: L('Un usuario de base de datos por aplicación, sin propiedad sobre las tablas, con permisos revisados en cada versión.', 'One database user per application, owning no tables, with privileges reviewed at each release.'),
  code: { u: '', r: '', s: '' }, ref: { u: 'Nóminas leídas → SELECT limitado · clave en un error → errores genéricos · /etc/passwd → FILE · contraseñas en claro → hash', r: 'Rol cambiado → permiso por columna · xp_cmdshell → deshabilitar · DNS → filtrar salida · pg_sleep → límite de tiempo · otra base → SELECT limitado · MD5 roto → hash lento' },
  site: null, start: { u: '', r: '' },
  report: {
    type: 'rows', label: L('Control más eficaz', 'Most effective control'), options: CTRL,
    rows: { u: [[L('Hallazgo 1', 'Finding 1'), L('el catálogo público leyó la tabla de nóminas', 'the public catalogue read the payroll table')], [L('Hallazgo 2', 'Finding 2'), L('una contraseña apareció en un error de CAST', 'a password appeared in a CAST error')], [L('Hallazgo 3', 'Finding 3'), L('LOAD_FILE devolvió /etc/passwd', 'LOAD_FILE returned /etc/passwd')], [L('Hallazgo 4', 'Finding 4'), L('las contraseñas volcadas estaban en claro', 'dumped passwords were in clear text')]], r: [[L('Hallazgo 1', 'Finding 1'), L('al editar el correo se cambió el rol', 'editing the email changed the role')], [L('Hallazgo 2', 'Finding 2'), L('xp_cmdshell ejecutó whoami', 'xp_cmdshell ran whoami')], [L('Hallazgo 3', 'Finding 3'), L('un token salió por DNS', 'a token left over DNS')], [L('Hallazgo 4', 'Finding 4'), L('pg_sleep(30) en bucle agotó las conexiones', 'pg_sleep(30) in a loop exhausted connections')], [L('Hallazgo 5', 'Finding 5'), L('la web leyó tablas de otra aplicación', 'the site read another application\'s tables')], [L('Hallazgo 6', 'Finding 6'), L('hashes MD5 rotos en minutos', 'MD5 hashes cracked in minutes')]] },
    check(a, lvl) { const t = T_PRIV[lvl], ok = t.filter((x, i) => a[i] === x).length; return ok === t.length ? { ok: true, msg: L('Cada hallazgo, con su control.', 'Every finding has its control.') } : { ok: false, msg: L(`${ok}/${t.length} correctos.`, `${ok}/${t.length} right.`) }; },
  },
  solve: { u: h => h.report(T_PRIV.u), r: h => h.report(T_PRIV.r) },
};

/* ---------- 9.4 registros ---------- */
const LOG = {
  u: `203.0.113.24 - - [14/Nov/2026:09:58:02] "GET /catalogo?cat=vino HTTP/1.1" 200 5120 "Mozilla/5.0"
198.51.100.7 - - [14/Nov/2026:10:01:11] "GET /ficha?id=12 HTTP/1.1" 200 1840 "Mozilla/5.0"
203.0.113.24 - - [14/Nov/2026:10:01:40] "GET /buscar?q=O'Hara HTTP/1.1" 200 960 "Mozilla/5.0"
192.0.2.88 - - [14/Nov/2026:10:02:03] "GET /ficha?id=1 HTTP/1.1" 200 1822 "sqlmap/1.8.11#stable"
192.0.2.88 - - [14/Nov/2026:10:02:03] "GET /ficha?id=1%27 HTTP/1.1" 500 611 "sqlmap/1.8.11#stable"
192.0.2.88 - - [14/Nov/2026:10:02:04] "GET /ficha?id=1%20AND%201%3D1 HTTP/1.1" 200 1822 "sqlmap/1.8.11#stable"
192.0.2.88 - - [14/Nov/2026:10:02:04] "GET /ficha?id=1%20AND%201%3D2 HTTP/1.1" 200 702 "sqlmap/1.8.11#stable"
198.51.100.7 - - [14/Nov/2026:10:02:09] "GET /catalogo?cat=queso HTTP/1.1" 200 4870 "Mozilla/5.0"
192.0.2.88 - - [14/Nov/2026:10:02:11] "GET /ficha?id=1%20ORDER%20BY%204 HTTP/1.1" 500 611 "sqlmap/1.8.11#stable"
192.0.2.88 - - [14/Nov/2026:10:02:15] "GET /ficha?id=-1%20UNION%20SELECT%201,group_concat(login,0x3a,clave),3%20FROM%20usuarios HTTP/1.1" 200 48211 "sqlmap/1.8.11#stable"
203.0.113.24 - - [14/Nov/2026:10:03:30] "GET /ficha?id=7 HTTP/1.1" 200 1835 "Mozilla/5.0"`,
  r: `# IP · hora · petición · estado · bytes · segundos · agente
198.51.100.40 08:11:02 "GET /pedido?ref=A-100" 200 1310 0.04 "Mozilla/5.0"
203.0.113.9   08:14:27 "GET /pedido?ref=A-101" 200 1312 0.05 "Mozilla/5.0"
198.51.100.40 08:15:10 "GET /pedido?ref=A-100%2527" 200 1290 0.04 "Mozilla/5.0"
198.51.100.40 08:19:44 "GET /pedido?ref=A-100%2527%253BSELECT%2520pg_sleep(0)--" 200 1290 0.05 "Mozilla/5.0"
198.51.100.40 08:23:51 "GET /pedido?ref=A-100%2527%253BSELECT%2520pg_sleep(5)--" 200 1290 5.05 "Mozilla/5.0"
203.0.113.9   08:25:00 "GET /informe?mes=11" 200 9021 6.40 "Mozilla/5.0"
198.51.100.77 08:31:05 "GET /pedido?ref=A-100%2527%253BSELECT%2520CASE%2520WHEN(substr(clave,1,1)%253D%2527a%2527)…pg_sleep(5)…" 200 1290 0.05 "Mozilla/5.0"
198.51.100.77 08:35:12 "GET /pedido?ref=A-100%2527%253BSELECT%2520CASE%2520WHEN(substr(clave,1,1)%253D%2527b%2527)…pg_sleep(5)…" 200 1290 5.06 "Mozilla/5.0"
198.51.100.77 08:39:20 "GET /pedido?ref=A-100%2527%253BSELECT%2520CASE%2520WHEN(substr(clave,2,1)%253D%2527a%2527)…pg_sleep(5)…" 200 1290 0.04 "Mozilla/5.0"
203.0.113.9   08:41:33 "GET /informe?mes=10" 200 8977 6.38 "Mozilla/5.0"`,
};
const o = (...xs) => xs.map(x => [x, x]);
const LQ = {
  u: [[L('¿Desde qué IP?', 'From which IP?'), '', o('203.0.113.24', '198.51.100.7', '192.0.2.88')], [L('¿Qué parámetro?', 'Which parameter?'), '', o('cat', 'q', 'id')], [L('Prueba de que hay inyección', 'Evidence of injection'), '', [['bool', L('1=1 y 1=2 dan tamaños distintos', '1=1 and 1=2 give different sizes')], ['ua', L('El agente es sqlmap', 'The agent is sqlmap')], ['ohara', L("La búsqueda O'Hara", "The O'Hara search")]]], [L('¿Se llevaron datos?', 'Was data taken?'), '', [['no', L('No, solo hubo errores', 'No, only errors')], ['si', L('Sí: 48 211 bytes en una respuesta', 'Yes: 48,211 bytes in one response')], ['nd', L('No se puede saber', 'Cannot tell')]]]],
  r: [[L('Primera petición maliciosa', 'First malicious request'), '', o('08:14:27', '08:15:10', '08:23:51', '08:31:05')], [L('Técnica', 'Technique'), '', [['time', L('Ciega por tiempo', 'Time-based blind')], ['bool', L('Ciega booleana', 'Boolean blind')], ['union', 'UNION'], ['error', L('Basada en errores', 'Error-based')]]], [L('¿Por qué no saltó el WAF?', 'Why did the WAF stay silent?'), '', [['doble', L('Doble codificación URL', 'Double URL encoding')], ['post', L('Usaron POST', 'They used POST')], ['mayus', L('Mezcla de mayúsculas', 'Mixed case')]]], [L('IP implicadas', 'IPs involved'), '', [['40', '198.51.100.40'], ['40-77', '198.51.100.40, 198.51.100.77'], ['40-9', '198.51.100.40, 203.0.113.9'], ['todas', L('Las tres', 'All three')]]], [L('¿Qué sabe ya el atacante?', 'What does the attacker already know?'), '', [['nada', L('Nada todavía', 'Nothing yet')], ['b', L('El primer carácter de la clave es b', 'The first character of clave is b')], ['a', L('El primer carácter de la clave es a', 'The first character of clave is a')]]], [L('Primera medida', 'First action'), '', [['parche', L('Corregir /pedido y rotar las claves', 'Fix /pedido and rotate the passwords')], ['ip', L('Bloquear la IP y cerrar el caso', 'Block the IP and close the case')], ['borrar', L('Borrar los registros', 'Delete the logs')]]]],
};
const T_LOG = { u: ['192.0.2.88', 'id', 'bool', 'si'], r: ['08:15:10', 'time', 'doble', '40-77', 'b', 'parche'] };
const registros = {
  id: 's09-registros', t: L('Blue team: leer el ataque en los registros', 'Blue team: reading the attack in the logs'), kind: 'defense', ctx: 'code', tool: 'code', wstg: 'INPV-05', lvl: 3,
  brief: L('Te llega el registro de acceso de un cliente que sospecha de un ataque. Reconstruye qué pasó antes de escribir una sola recomendación.', 'You receive the access log of a client who suspects an attack. Reconstruct what happened before writing a single recommendation.'),
  goal: { u: L('Un ataque ruidoso con una herramienta conocida. Responde a las cuatro preguntas.', 'A noisy attack with a well-known tool. Answer the four questions.'), r: L('Un ataque lento, desde más de una IP y con un agente normal. La columna de segundos es la clave.', 'A slow attack from more than one IP with an ordinary agent. The seconds column is the key.') },
  hints: [L('Agrupa por IP y por ruta. Una comilla suelta puede ser un apellido: mira qué viene después.', 'Group by IP and path. A lone quote may be a surname: look at what follows.'), L('Compara bytes y segundos entre peticiones casi iguales. Ahí está la respuesta que recibió el atacante.', 'Compare bytes and seconds between nearly identical requests. That is the answer the attacker received.'), L('%2527 es %27 codificado otra vez. Las respuestas de 6,4 s de /informe son normales: tardan siempre lo mismo.', '%2527 is %27 encoded again. The 6.4 s responses from /informe are normal: they always take that long.')],
  why: L('Los registros web guardan la petición pero casi nunca la respuesta. Tamaño y tiempo son la única pista de qué salió, por eso conviene registrarlos siempre.', 'Web logs keep the request but almost never the response. Size and time are the only clue to what left, which is why they should always be logged.'),
  fix: L('Alertas por volumen y por variación de tiempo en la misma ruta, registro de consultas lentas en la base de datos, y corregir la causa: bloquear una IP solo cambia la IP.', 'Alerts on volume and on time variation for the same path, slow query logging on the database, and fixing the cause: blocking an IP only changes the IP.'),
  code: { u: '', r: '', s: '' }, evidence: LOG,
  ref: { u: '192.0.2.88 · id · 1=1 y 1=2 dan tamaños distintos · sí, 48 211 bytes', r: '08:15:10 · ciega por tiempo · doble codificación · .40 y .77 · primer carácter b · corregir y rotar' },
  site: null, start: { u: '', r: '' },
  report: { type: 'rows', label: L('Informe del incidente', 'Incident report'), options: [], rows: LQ, check(a, lvl) { const t = T_LOG[lvl], ok = t.filter((x, i) => a[i] === x).length; return ok === t.length ? { ok: true, msg: L('Reconstrucción correcta.', 'Correct reconstruction.') } : { ok: false, msg: L(`${ok}/${t.length} respuestas correctas.`, `${ok}/${t.length} answers right.`) }; } },
  solve: { u: h => h.report(T_LOG.u), r: h => h.report(T_LOG.r) },
};

export const SESSION_09 = {
  id: 's09', icon: 'shield-check', mins: 75,
  title: L('Defensa, verificación y registros', 'Defence, retesting and logs'), goal: L('Corrige de verdad, comprueba los arreglos ajenos, limita el daño y reconoce el ataque en un registro.', 'Fix it properly, verify other people\'s fixes, limit the damage and recognise the attack in a log.'),
  theory: [
    L('Una regla cubre casi todo: los valores se enlazan y los identificadores salen de una lista blanca. Todo lo demás (validación, WAF, escape) es apoyo.', 'One rule covers nearly everything: values are bound and identifiers come from an allowlist. Everything else (validation, WAF, escaping) is support.'),
    L('Después, limita: un usuario de base de datos sin permisos sobrantes, sin salida a Internet y con errores genéricos convierte un desastre en un susto.', 'Then limit: a database user with no spare privileges, no Internet egress and generic errors turns a disaster into a scare.'),
    L('Y vigila: registra tamaño y tiempo de respuesta, alerta sobre variaciones en la misma ruta y guarda los registros fuera del servidor.', 'And watch: log response size and time, alert on variations for the same path and keep logs off the server.'),
  ],
  wstg: ['INPV-05'], res: ['owasp-sqli-cheat', 'owasp-param', 'wstg-sqli'],
  steps: [L('Enlazar todos los valores', 'Bind every value'), L('Lista blanca para columnas, tablas y orden', 'Allowlist columns, tables and sort order'), L('Probar casos legítimos con apóstrofo', 'Test legitimate cases with an apostrophe'), L('Repetir los ataques del informe tras el arreglo', 'Repeat the report\'s attacks after the fix'), L('Revisar permisos del usuario de base de datos', 'Review database user privileges'), L('Comprobar que el ataque queda registrado', 'Check that the attack is logged')],
  ch: [parche, arreglos, privilegios, registros],
};
