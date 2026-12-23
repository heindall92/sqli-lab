/* Contrasta el motor del lab con motores reales. Uso (con Docker):
     docker run -d --name my  -e MYSQL_ROOT_PASSWORD=lab -p 13306:3306 mysql:8.0
     docker run -d --name pg  -e POSTGRES_PASSWORD=lab -p 15432:5432 postgres:16
     docker run -d --name ms  -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD='Lab_Passw0rd!' -p 11433:1433 mcr.microsoft.com/mssql/server:2019-latest
     docker run -d --name ora -e ORACLE_PASSWORD=lab -e APP_USER=appuser -e APP_USER_PASSWORD=lab -p 11521:1521 gvenzl/oracle-free:23-slim
     cd scripts/validacion && npm i && node validar.mjs
   Solo se conecta a 127.0.0.1. Escribe docs/VALIDACION-PAYLOADS.md. */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as E from '../../src/engine/index.js';
import { resolver } from '../../tests/lib/atacante.mjs';
const require = createRequire(import.meta.url), rq2 = createRequire(new URL('../../package.json', import.meta.url));
const SQL = await rq2('sql.js')();

/* ---------- conectores: cada uno crea una base limpia y devuelve q(sql) → { ok, rows, error, ms } ---------- */
const TY = { mysql: ['INT', 'VARCHAR(255)', 'DECIMAL(10,2)'], postgres: ['INT', 'VARCHAR(2000)', 'NUMERIC'], mssql: ['INT', 'VARCHAR(400)', 'DECIMAL(10,2)'], oracle: ['NUMBER', 'VARCHAR2(2000)', 'NUMBER'] };
const AUTO = { mysql: 'INT AUTO_INCREMENT PRIMARY KEY', postgres: 'SERIAL PRIMARY KEY', mssql: 'INT IDENTITY(1,1) PRIMARY KEY', oracle: 'NUMBER PRIMARY KEY' };
const ddl = (d, t) => `CREATE TABLE ${t.name} (${t.cols.replace(/INTEGER PRIMARY KEY/g, AUTO[d]).replace(/\bINTEGER\b/g, TY[d][0]).replace(/\bTEXT\b/g, TY[d][1]).replace(/\bREAL\b/g, TY[d][2])})`;
const lit = (d, v) => (v == null ? 'NULL' : typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''").replace(/\\/g, d === 'mysql' ? '\\\\' : '\\') + "'");
const carga = (d, ts) => ts.flatMap(t => [ddl(d, t), ...(d === 'mssql' && /PRIMARY KEY/.test(t.cols) && t.rows.length ? [[`SET IDENTITY_INSERT ${t.name} ON`, ...t.rows.map(r => `INSERT INTO ${t.name} (${t.cols.split(',').map(c => c.trim().split(' ')[0]).join(',')}) VALUES (${r.map(v => lit(d, v)).join(',')})`), `SET IDENTITY_INSERT ${t.name} OFF`].join(';')] : t.rows.map(r => `INSERT INTO ${t.name} VALUES (${r.map(v => lit(d, v)).join(',')})`)), ...(d === 'postgres' && /INTEGER PRIMARY KEY/.test(t.cols) ? [`SELECT setval(pg_get_serial_sequence('${t.name}','id'), 100)`] : [])]);
const medir = f => async sql => { const t = Date.now(); try { const rows = await f(sql); return { ok: true, rows, ms: Date.now() - t }; } catch (e) { return { ok: false, rows: [], error: String(e.sqlMessage || e.message), ms: Date.now() - t }; } };
const con = {
  async mysql(db, ts) {
    const m = require('mysql2/promise'), c = await m.createConnection({ host: '127.0.0.1', port: 13306, user: 'root', password: 'lab', rowsAsArray: true, allowPublicKeyRetrieval: true });
    await c.query(`DROP DATABASE IF EXISTS ${db}`); await c.query(`CREATE DATABASE ${db}`); await c.query(`USE ${db}`); for (const s of carga('mysql', ts)) await c.query(s);
    return { v: (await c.query('SELECT version()'))[0][0][0], q: medir(async s => { const [r] = await c.query(s); return Array.isArray(r) ? r.map(f => f.map(texto)) : []; }), fin: () => c.end() };
  },
  async postgres(db, ts) {
    const { Client } = require('pg'), o = { host: '127.0.0.1', port: 15432, user: 'postgres', password: 'lab' }, a = new Client(o); await a.connect(); await a.query(`DROP DATABASE IF EXISTS ${db}`); await a.query(`CREATE DATABASE ${db}`); await a.end();
    const c = new Client({ ...o, database: db }); await c.connect(); for (const s of carga('postgres', ts)) await c.query(s);
    return { v: (await c.query('SHOW server_version')).rows[0].server_version, q: medir(async s => { const r = await c.query({ text: s, rowMode: 'array' }), l = Array.isArray(r) ? r.filter(x => x.fields.length).pop() : r; return l?.rows || []; }), fin: () => c.end() };
  },
  async mssql(db, ts) {
    const m = require('mssql'), o = { server: '127.0.0.1', port: 11433, user: 'sa', password: 'Lab_Passw0rd!', options: { encrypt: false, trustServerCertificate: true }, arrayRowMode: true, requestTimeout: 60000 };
    const a = await new m.ConnectionPool({ ...o, database: 'master' }).connect(); await a.request().batch(`IF DB_ID('${db}') IS NOT NULL BEGIN ALTER DATABASE ${db} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${db} END`); await a.request().batch(`CREATE DATABASE ${db}`); await a.close();
    const c = await new m.ConnectionPool({ ...o, database: db }).connect(); for (const s of carga('mssql', ts)) await c.request().batch(s);
    const v = (await c.request().query("SELECT CAST(SERVERPROPERTY('ProductVersion') AS varchar(40))")).recordset[0][0];
    return { v, q: medir(async s => (await c.request().batch(s)).recordsets[0] || []), fin: () => c.close() };
  },
  async oracle(db, ts) {
    const m = require('oracledb'), sys = await m.getConnection({ user: 'system', password: 'lab', connectString: '127.0.0.1:11521/FREEPDB1' }); await sys.execute('GRANT CREATE TABLE, CREATE SESSION, UNLIMITED TABLESPACE TO appuser'); await sys.close();
    const s0 = await m.getConnection({ user: 'sys', password: 'lab', connectString: '127.0.0.1:11521/FREEPDB1', privilege: m.SYSDBA }); await s0.execute('GRANT EXECUTE ON DBMS_PIPE TO appuser'); await s0.close();
    const c = await m.getConnection({ user: 'appuser', password: 'lab', connectString: '127.0.0.1:11521/FREEPDB1' });
    for (const [t] of (await c.execute('SELECT table_name FROM user_tables')).rows) await c.execute(`DROP TABLE "${t}" CASCADE CONSTRAINTS PURGE`);
    for (const s of carga('oracle', ts)) await c.execute(s, [], { autoCommit: true });
    return { v: c.oracleServerVersionString, q: medir(async s => (await c.execute(s, [], { autoCommit: true })).rows || []), fin: () => c.close() };
  },
};
const MOT = Object.keys(con), sinPermiso = e => !!e.e.oob;
const texto = v => (Buffer.isBuffer(v) ? v.toString() : v), listaOrd = s => (/^[\w ]+(,[\w ]+)+$/.test(s) ? s.split(',').sort().join() : s);   // el orden de GROUP_CONCAT sin ORDER BY no está garantizado
const norm = rows => JSON.stringify(rows.map(r => r.map(v => (v == null ? null : v instanceof Date ? v.toISOString() : /^-?\d+(\.\d+)?$/.test(String(v)) ? String(+v) : listaOrd(String(v))))).sort());
const ver = {}, chu = [], sol = [], ent = [];

/* 0. entreno: la solución de cada ejercicio de ataque debe cumplir lo mismo en el motor real; las de defensa, devolver las mismas filas */
for (const m of MOT) {
  const r = await con[m]('entreno', E.CH_TABLAS); ver[m] = r.v;
  for (const x of E.DRILL_LIST.filter(x => x.m === m)) {
    if (!x.fix) { const sql = x.q.replace('{{}}', () => E.preparar(x, x.sol).P), y = await r.q(sql); ent.push({ x, m, sql, y, ok: E.cumple(x.e, { ok: y.ok, rows: y.rows, error: { message: y.error }, delayMs: y.ms }) }); }
    else if (x.fix === 'sql') for (const [vals, n] of x.casos) { const { sql } = E.enlazar(m, x.sol, vals), y = await r.q(sql); ent.push({ x, m, sql, y, ok: y.ok && y.rows.length === n }); }
  }
  await r.fin();
}
const malE = ent.filter(e => !e.ok);
for (const e of malE) console.log('ENTRENO', e.x.id, e.m, e.sql, '\n   ', JSON.stringify(e.y).slice(0, 260));
console.log(`entreno ${ent.length - malE.length}/${ent.length}`);
if (process.env.SOLO === 'entreno') process.exit(malE.length ? 1 : 0);

/* 1. chuleta */
for (const m of MOT) {
  const r = await con[m]('chuleta', E.CH_TABLAS); ver[m] = r.v;
  for (const e of E.CHULETA[m]) { if (sinPermiso(e)) { chu.push({ m, e, r: null }); continue; } const x = await r.q(E.chSql(m, e)); chu.push({ m, e, r: x, ok: E.chOk(e, x) }); }
  await r.fin();
}
/* 2. cada consulta que generan las soluciones de referencia, en el lab y en el motor real */
for (const c of [...E.SESSIONS, ...E.AUDITS].flatMap(s => s.ch)) for (const k of ['u', 'r']) {
  const d = c.site?.dbms; if (!d || !con[d]) continue;
  const h = resolver(SQL, c, k).h, consultas = [...new Set(h.sql)]; if (!consultas.length) continue;
  const site = new E.Site(SQL, c.site, { level: k, id: c.id }), r = await con[d](site.backend.dbName, site.backend.spec.tables);
  /* Las extracciones carácter a carácter repiten la misma consulta con otros números: basta una muestra repartida. */
  const escribe = consultas.some(s => /^\s*(insert|update|delete)/i.test(s)), paso = escribe ? 1 : Math.max(1, Math.ceil(consultas.length / (/(sleep|waitfor|receive_message)/i.test(consultas[1] || '') ? 14 : 40)));
  for (let i = 0; i < consultas.length; i += paso) {
    const s = consultas[i]; if (/xp_dirtree|utl_inaddr/i.test(s)) continue;
    const a = site.backend.run(s), b = await r.q(s), lab = { ok: a.ok, rows: a.rows, error: a.error?.message, ms: a.delayMs };
    const dato = t => { const m = /syntax error: '~?([^']*)|value '([^']*)' to|integer: "([^"]*)"|(ORA-\d+)/.exec(t || ''); return m ? m[1] ?? m[2] ?? m[3] ?? m[4] : ''; };
    const igual = lab.ok === b.ok && (lab.ok ? (norm(lab.rows) === norm(b.rows) || /version|current_user|user_tables|all_tables/i.test(s)) : dato(lab.error) === dato(b.error)) && Math.abs(lab.ms - b.ms) < 700;
    sol.push({ id: c.id, k, d, s, lab, b, igual });
  }
  await r.fin();
}
const malC = chu.filter(x => x.r && !x.ok), malS = sol.filter(x => !x.igual);
for (const x of malC) console.log('CHULETA', x.m, x.e.p, '→', JSON.stringify(x.r).slice(0, 260));
for (const x of malS) console.log('SOLUCIÓN', x.id, x.k, x.d, '\n  ', x.s.slice(0, 300), '\n   lab :', JSON.stringify(x.lab).slice(0, 260), '\n   real:', JSON.stringify(x.b).slice(0, 260));
const nr = chu.filter(x => !x.r).length;
console.log(`chuleta ${chu.length - nr - malC.length}/${chu.length - nr} (${nr} sin probar) · soluciones ${sol.length - malS.length}/${sol.length}`);
if (process.argv.includes('--doc')) {
  const cel = s => '`' + String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ') + '`', res = x => (!x.r ? 'no contrastado' : x.ok ? (x.e.e.ms ? `correcto, ${(x.r.ms / 1000).toFixed(1)} s` : 'correcto') : 'DIFERENTE');
  const por = MOT.map(m => { const l = sol.filter(x => x.d === m); return `| ${E.dialectName(m)} | ${ver[m]} | ${chu.filter(x => x.m === m && x.ok).length}/${chu.filter(x => x.m === m && x.r).length} | ${l.filter(x => x.igual).length}/${l.length} | ${ent.filter(e => e.m === m && e.ok).length}/${ent.filter(e => e.m === m).length} |`; }).join('\n');
  writeFileSync(new URL('../../docs/VALIDACION-PAYLOADS.md', import.meta.url), `# Contraste con motores reales

El motor del lab es una emulación. Para comprobar que enseña cosas ciertas, \`scripts/validacion/validar.mjs\` lanza contra motores reales en Docker:

1. cada entrada de la chuleta, sobre las mismas tablas;
2. las consultas que generan las soluciones de referencia de los retos, comparando filas, dato filtrado en el error y retardo;
3. las soluciones del Entreno, que deben cumplir en el motor real la misma condición que comprueba el juez.

| Motor | Versión real | Chuleta | Consultas de soluciones | Entreno |
|---|---|---|---|---|
${por}

En las extracciones carácter a carácter se prueba una muestra repartida, no las decenas de consultas casi idénticas.

## Sin contrastar

Las ${nr} entradas fuera de banda (\`xp_dirtree\`, \`UTL_INADDR\`) y las consultas de la sesión 5 que las usan. Dependen de permisos, del sistema operativo y de la salida de red: en los contenedores de prueba no se comportan como en un servidor Windows o con ACL de red. SQLite no figura porque es el motor que ejecuta el lab.

## Chuleta, entrada por entrada

${MOT.map(m => `### ${E.dialectName(m)}\n\n| Carga | Se prueba en | Resultado |\n|---|---|---|\n${chu.filter(x => x.m === m).map(x => `| ${cel(x.e.p)} | ${{ num: 'WHERE id = …', str: "WHERE nombre = '…'", exp: 'SELECT …' }[x.e.c]} | ${res(x)} |`).join('\n')}`).join('\n\n')}
`);
}
process.exit(malC.length + malS.length + malE.length ? 1 : 0);
