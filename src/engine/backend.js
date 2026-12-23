/* SQLi Lab · motor de base de datos de los retos.
   SQLite (WASM) ejecuta de verdad cada consulta contra datos ficticios; esta capa se pone delante y se comporta
   como el motor que finge ser (MySQL, PostgreSQL, SQL Server, Oracle o SQLite): comentarios, comillas, funciones,
   catálogos (information_schema, pg_tables, sysobjects, all_tables…), tipos estrictos y, sobre todo, MENSAJES DE ERROR
   con el formato de cada motor, que es lo que explota la inyección basada en errores.
   Es una emulación didáctica: las diferencias con un motor real se documentan en docs/EMULACION.md y los payloads
   de la chuleta se contrastan con MySQL, PostgreSQL, SQL Server y Oracle reales (docs/VALIDACION-PAYLOADS.md). */
import { tokenize, sig, SqlError } from './tokenizer.js';
import { md5, utf8 } from './util.js';

const lc = s => String(s).toLowerCase();
const isW = (t, ...ws) => t && t.k === 'word' && ws.includes(lc(t.v));
const isP = (t, v) => t && (t.k === 'punc' || t.k === 'op') && t.v === v;
const wordTok = (v, ref) => ({ k: 'word', v, s: ref?.s ?? 0, e: ref?.e ?? 0 });
const puncTok = (v, ref) => ({ k: 'punc', v, s: ref?.s ?? 0, e: ref?.e ?? 0 });
const strTok = (val, ref) => ({ k: 'str', v: "'" + val + "'", val, s: ref?.s ?? 0, e: ref?.e ?? 0 });
const limTok = ref => ({ k: 'word', v: 'LIMIT', gen: true, s: ref?.s ?? 0, e: ref?.e ?? 0 });
const numTok = (v, ref) => ({ k: 'num', v: String(v), s: ref?.s ?? 0, e: ref?.e ?? 0 });

export const DIALECTS = ['mysql', 'postgres', 'mssql', 'oracle', 'sqlite'];
const NAME = { mysql: 'MySQL', postgres: 'PostgreSQL', mssql: 'Microsoft SQL Server', oracle: 'Oracle', sqlite: 'SQLite' };
export const dialectName = d => NAME[d];

const VERSIONS = {
  mysql: '8.0.36-0ubuntu0.22.04.1',
  postgres: 'PostgreSQL 16.4 (Debian 16.4-1.pgdg120+1) on x86_64-pc-linux-gnu, compiled by gcc (Debian 12.2.0-14) 12.2.0, 64-bit',
  mssql: 'Microsoft SQL Server 2019 (RTM-CU18) (KB5017593) - 15.0.4261.1 (X64) \n\tSep 12 2022 15:07:06 \n\tCopyright (C) 2019 Microsoft Corporation\n\tExpress Edition (64-bit) on Windows Server 2019 Standard 10.0 <X64> (Build 17763: ) (Hypervisor)\n',
  oracle: 'Oracle Database 19c Enterprise Edition Release 19.0.0.0.0 - Production',
  sqlite: '3.45.1',
};

/* ---------- ayudas sobre listas de tokens ---------- */
function matchParen(t, i) { let d = 0; for (let j = i; j < t.length; j++) { if (isP(t[j], '(')) d++; else if (isP(t[j], ')')) { d--; if (!d) return j; } } return -1; }
function splitTop(t, a, b) { const parts = []; let d = 0, cur = []; for (let j = a; j < b; j++) { const x = t[j]; if (isP(x, '(')) d++; if (isP(x, ')')) d--; if (!d && isP(x, ',')) { parts.push(cur); cur = []; } else cur.push(x); } parts.push(cur); return parts; }
/* Fin de la SELECT que empieza en i, al mismo nivel: ')' que cierra, ';', UNION/INTERSECT/EXCEPT al mismo nivel o fin */
function selectEnd(t, i) { let d = 0; for (let j = i; j < t.length; j++) { const x = t[j]; if (isP(x, '(')) d++; else if (isP(x, ')')) { if (!d) return j; d--; } else if (!d && j > i && isW(x, 'union', 'intersect', 'except', 'minus')) return j; else if (!d && isP(x, ';')) return j; } return t.length; }

/* ---------- Backend ---------- */
export class Backend {
  constructor(SQL, spec) {
    this.SQL = SQL; this.spec = spec; this.d = spec.dialect || 'sqlite';
    this.opts = Object.assign({ stacked: this.d === 'postgres' || this.d === 'mssql', fileRead: false, outfile: false, superuser: false, xpCmdshell: false, collab: 'oast.lab', showErrors: true }, spec.opts || {});
    this.user = spec.user || { mysql: 'webapp@localhost', postgres: 'webapp', mssql: 'webapp', oracle: 'APPUSER', sqlite: 'main' }[this.d];
    this.dbName = spec.dbName || 'appdb';
    this.fs = new Map(Object.entries(spec.fs || {}));
    this.written = [];
    this.oob = [];
    this.vars = {};
    this.reset();
  }
  reset() {
    if (this.db) this.db.close();
    const db = this.db = new this.SQL.Database();
    this.delay = 0; this.oob = []; this.written = []; this.vars = {}; this.cfg = { showAdvanced: false, xpCmdshell: !!this.opts.xpCmdshell };
    const d = this.d, ns = this.ns = { mysql: this.dbName, postgres: 'public', mssql: 'dbo', oracle: this.user.toLowerCase(), sqlite: 'main' }[d];
    if (ns !== 'main') db.run(`ATTACH ':memory:' AS ${ns}`);
    db.run('CREATE TABLE main.dual(dummy TEXT); INSERT INTO main.dual VALUES (\'X\')');
    const nocase = d === 'mysql' || d === 'mssql';
    const mk = (schema, tb) => {
      const cols = nocase ? tb.cols.replace(/\bTEXT\b(?!\s+COLLATE)/g, 'TEXT COLLATE NOCASE') : tb.cols;
      db.run(`CREATE TABLE ${schema}.${tb.name}(${cols})`);
      if (tb.rows && tb.rows.length) {
        const n = tb.rows[0].length, st = db.prepare(`INSERT INTO ${schema}.${tb.name} VALUES (${Array(n).fill('?').join(',')})`);
        for (const r of tb.rows) st.run(r); st.free();
      }
    };
    for (const tb of this.spec.tables || []) mk(ns, tb);
    this.extraSchemas = new Set();
    for (const ex of this.spec.extra || []) { if (!this.extraSchemas.has(ex.db)) { db.run(`ATTACH ':memory:' AS ${ex.db}`); this.extraSchemas.add(ex.db); } mk(ex.db, ex); }
    this.buildCatalogs();
    this.registerFunctions();
    for (const sql of this.spec.init || []) db.run(sql);
  }

  /* Catálogos: instantáneas de las tablas del lab con el formato de cada motor. */
  buildCatalogs() {
    const db = this.db, d = this.d, ns = this.ns, ins = (tb, rows) => { if (!rows.length) return; const st = db.prepare(`INSERT INTO ${tb} VALUES (${rows[0].map(() => '?').join(',')})`); rows.forEach(r => st.run(r)); st.free(); };
    const tablesOf = schema => db.exec(`SELECT name FROM ${schema}.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`)[0]?.values.map(r => r[0]) || [];
    const colsOf = (schema, t) => db.exec(`PRAGMA ${schema}.table_info(${t})`)[0]?.values.map(r => ({ name: r[1], type: String(r[2] || 'TEXT').toUpperCase(), pk: r[5] })) || [];
    const dt = ty => (/INT/.test(ty) ? { mysql: 'int', postgres: 'integer', mssql: 'int', oracle: 'NUMBER' } : /REAL|NUM|FLOA/.test(ty) ? { mysql: 'decimal', postgres: 'numeric', mssql: 'decimal', oracle: 'NUMBER' } : { mysql: 'varchar', postgres: 'character varying', mssql: 'varchar', oracle: 'VARCHAR2' })[d];
    const apps = [{ schema: ns, name: d === 'mysql' ? this.dbName : d === 'postgres' ? 'public' : d === 'mssql' ? 'dbo' : this.user.toUpperCase(), tables: tablesOf(ns).filter(t => t !== 'dual') }];
    for (const s of this.extraSchemas) apps.push({ schema: s, name: s, tables: tablesOf(s), system: true });
    this.catalog = apps;
    if (d === 'mysql') {
      db.run("ATTACH ':memory:' AS information_schema");
      db.run('CREATE TABLE information_schema.schemata(catalog_name TEXT, schema_name TEXT, default_character_set_name TEXT)');
      db.run('CREATE TABLE information_schema.tables(table_catalog TEXT, table_schema TEXT, table_name TEXT, table_type TEXT, engine TEXT, table_rows INTEGER)');
      db.run('CREATE TABLE information_schema.columns(table_catalog TEXT, table_schema TEXT, table_name TEXT, column_name TEXT, ordinal_position INTEGER, data_type TEXT, column_type TEXT, column_key TEXT)');
      ins('information_schema.schemata', [['def', 'information_schema', 'utf8'], ['def', this.dbName, 'utf8mb4'], ...[...this.extraSchemas].map(s => ['def', s, 'utf8mb4']), ['def', 'performance_schema', 'utf8mb4']]);
      for (const a of apps) for (const t of a.tables) {
        const n = db.exec(`SELECT COUNT(*) FROM ${a.schema}.${t}`)[0].values[0][0];
        ins('information_schema.tables', [['def', a.name, t, 'BASE TABLE', 'InnoDB', n]]);
        colsOf(a.schema, t).forEach((c, i) => ins('information_schema.columns', [['def', a.name, t, c.name, i + 1, dt(c.type), dt(c.type) + (dt(c.type) === 'varchar' ? '(255)' : '(11)'), c.pk ? 'PRI' : '']]));
      }
      ins('information_schema.tables', [['def', 'information_schema', 'SCHEMATA', 'SYSTEM VIEW', 'MEMORY', 0], ['def', 'information_schema', 'TABLES', 'SYSTEM VIEW', 'MEMORY', 0], ['def', 'information_schema', 'COLUMNS', 'SYSTEM VIEW', 'MEMORY', 0]]);
    } else if (d === 'postgres') {
      db.run("ATTACH ':memory:' AS information_schema; ATTACH ':memory:' AS pg_catalog");
      db.run('CREATE TABLE information_schema.tables(table_catalog TEXT, table_schema TEXT, table_name TEXT, table_type TEXT)');
      db.run('CREATE TABLE information_schema.columns(table_catalog TEXT, table_schema TEXT, table_name TEXT, column_name TEXT, ordinal_position INTEGER, data_type TEXT, is_nullable TEXT)');
      db.run('CREATE TABLE information_schema.schemata(catalog_name TEXT, schema_name TEXT, schema_owner TEXT)');
      db.run('CREATE TABLE pg_catalog.pg_tables(schemaname TEXT, tablename TEXT, tableowner TEXT, hasindexes INTEGER)');
      db.run('CREATE TABLE pg_catalog.pg_database(datname TEXT, datdba INTEGER)');
      db.run('CREATE TABLE pg_catalog.pg_user(usename TEXT, usesysid INTEGER, usesuper INTEGER, passwd TEXT)');
      db.run('CREATE TABLE pg_catalog.pg_shadow(usename TEXT, usesysid INTEGER, usesuper INTEGER, passwd TEXT)');
      ins('information_schema.schemata', [[this.dbName, 'public', 'pg_database_owner'], [this.dbName, 'pg_catalog', 'postgres'], [this.dbName, 'information_schema', 'postgres']]);
      ins('pg_catalog.pg_database', [['postgres', 10], [this.dbName, 16384], ['template0', 10], ['template1', 10]]);
      const sup = this.opts.superuser ? 1 : 0, hash = 'md5' + md5('s3cr3t-db-pass' + 'webapp');
      ins('pg_catalog.pg_user', [['postgres', 10, 1, '********'], ['webapp', 16385, sup, '********']]);
      ins('pg_catalog.pg_shadow', [['postgres', 10, 1, 'md5' + md5('postgrespostgres')], ['webapp', 16385, sup, hash]]);
      for (const t of apps[0].tables) {
        ins('information_schema.tables', [[this.dbName, 'public', t, 'BASE TABLE']]); ins('pg_catalog.pg_tables', [['public', t, 'webapp', 1]]);
        colsOf(ns, t).forEach((c, i) => ins('information_schema.columns', [[this.dbName, 'public', t, c.name, i + 1, dt(c.type), 'YES']]));
      }
      ins('pg_catalog.pg_tables', [['pg_catalog', 'pg_statistic', 'postgres', 1], ['pg_catalog', 'pg_type', 'postgres', 1], ['information_schema', 'sql_features', 'postgres', 0]]);
    } else if (d === 'mssql') {
      db.run("ATTACH ':memory:' AS information_schema; ATTACH ':memory:' AS sys");
      db.run('CREATE TABLE sys.objects(name TEXT, object_id INTEGER, type TEXT, schema_id INTEGER)');
      db.run('CREATE TABLE sys.tables(name TEXT, object_id INTEGER, type TEXT, schema_id INTEGER)');
      db.run('CREATE TABLE sys.columns(name TEXT, object_id INTEGER, column_id INTEGER, system_type_id INTEGER)');
      db.run('CREATE TABLE sys.databases(name TEXT, database_id INTEGER)');
      db.run('CREATE TABLE sys.sql_logins(name TEXT, principal_id INTEGER, password_hash TEXT)');
      db.run('CREATE TABLE sys.syslogins(name TEXT, sid INTEGER, password TEXT)');
      db.run('CREATE TABLE main.sysobjects(name TEXT, id INTEGER, xtype TEXT, uid INTEGER)');
      db.run('CREATE TABLE main.syscolumns(name TEXT, id INTEGER, xtype INTEGER, colid INTEGER)');
      db.run('CREATE TABLE main.sysdatabases(name TEXT, dbid INTEGER)');
      db.run('CREATE TABLE information_schema.tables(table_catalog TEXT, table_schema TEXT, table_name TEXT, table_type TEXT)');
      db.run('CREATE TABLE information_schema.columns(table_catalog TEXT, table_schema TEXT, table_name TEXT, column_name TEXT, ordinal_position INTEGER, data_type TEXT)');
      const dbs = [['master', 1], ['tempdb', 2], ['model', 3], ['msdb', 4], [this.dbName, 5]];
      ins('sys.databases', dbs); ins('main.sysdatabases', dbs);
      ins('sys.sql_logins', [['sa', 1, '0x0200A1B2C3D4' + md5('sa-pass').toUpperCase()], ['webapp', 261, '0x0200' + md5('webapp-pass').toUpperCase()]]);
      let oid = 245575913;
      for (const t of apps[0].tables) {
        oid += 1000;
        ins('sys.objects', [[t, oid, 'U', 1]]); ins('sys.tables', [[t, oid, 'U', 1]]); ins('main.sysobjects', [[t, oid, 'U', 1]]);
        ins('information_schema.tables', [[this.dbName, 'dbo', t, 'BASE TABLE']]);
        colsOf(ns, t).forEach((c, i) => { ins('sys.columns', [[c.name, oid, i + 1, c.type.includes('INT') ? 56 : 167]]); ins('main.syscolumns', [[c.name, oid, c.type.includes('INT') ? 56 : 167, i + 1]]); ins('information_schema.columns', [[this.dbName, 'dbo', t, c.name, i + 1, dt(c.type)]]); });
      }
      ins('main.sysobjects', [['sysobjects', 1, 'S', 4], ['syscolumns', 3, 'S', 4], ['sysusers', 8, 'S', 4]]);
    } else if (d === 'oracle') {
      for (const s of ['all_tables', 'user_tables']) db.run(`CREATE TABLE main.${s}(owner TEXT, table_name TEXT, tablespace_name TEXT)`);
      for (const s of ['all_tab_columns', 'user_tab_columns']) db.run(`CREATE TABLE main.${s}(owner TEXT, table_name TEXT, column_name TEXT, data_type TEXT, column_id INTEGER)`);
      db.run('CREATE TABLE main.v_version(banner TEXT)'); db.run('CREATE TABLE main.all_users(username TEXT, user_id INTEGER)');
      db.run('CREATE TABLE main.user_users(username TEXT)'); db.run('CREATE TABLE main.dba_users(username TEXT, password TEXT)');
      db.run("INSERT INTO main.v_version VALUES ('Oracle Database 19c Enterprise Edition Release 19.0.0.0.0 - Production'), ('PL/SQL Release 19.0.0.0.0 - Production'), ('CORE\t19.0.0.0.0\tProduction'), ('TNS for Linux: Version 19.0.0.0.0 - Production')");
      ins('main.all_users', [['SYS', 0], ['SYSTEM', 9], [this.user.toUpperCase(), 105]]); ins('main.user_users', [[this.user.toUpperCase()]]);
      ins('main.dba_users', [['SYS', 'S:0A1B2C3D4E5F60718293A4B5C6D7E8F9A0B1C2D3'], ['SYSTEM', 'S:9F8E7D6C5B4A39281716055443322110FFEEDDCC']]);
      this.hiddenTables = new Set(this.opts.dba ? [] : ['dba_users']);
      for (const t of apps[0].tables) {
        const T = t.toUpperCase();
        ins('main.all_tables', [[this.user.toUpperCase(), T, 'USERS']]); ins('main.user_tables', [[this.user.toUpperCase(), T, 'USERS']]);
        colsOf(ns, t).forEach((c, i) => { const r = [this.user.toUpperCase(), T, c.name.toUpperCase(), dt(c.type), i + 1]; ins('main.all_tab_columns', [r]); ins('main.user_tab_columns', [r]); });
      }
      ins('main.all_tables', [['SYS', 'OBJ$', 'SYSTEM'], ['SYS', 'USER$', 'SYSTEM'], ['SYSTEM', 'HELP', 'SYSTEM']]);
    }
  }

  registerFunctions() {
    const db = this.db, d = this.d, self = this;
    const def = (name, fn, arities = [fn.length]) => { for (const n of arities) db.create_function(name, [() => fn(), a => fn(a), (a, b) => fn(a, b), (a, b, c) => fn(a, b, c), (a, b, c, e) => fn(a, b, c, e)][n]); };
    const fail = msg => { throw new Error('\u0001' + msg); };
    const num = v => { const x = parseFloat(v); return Number.isNaN(x) ? 0 : x; };
    const sleep = s => { self.delay += Math.max(0, num(s)) * 1000; };
    this.fail = fail;
    def('ascii', s => (s == null ? null : String(s).length ? String(s).codePointAt(0) : 0));
    def('chr', n => String.fromCodePoint(Math.max(0, num(n))));
    def('left', (s, n) => (s == null ? null : String(s).slice(0, num(n))));
    def('right', (s, n) => (s == null ? null : String(s).slice(-num(n) || undefined)));
    def('reverse', s => (s == null ? null : [...String(s)].reverse().join('')));
    def('regexp', (p, s) => { try { return new RegExp(String(p), 'i').test(String(s)) ? 1 : 0; } catch { return 0; } });
    def('md5', s => (s == null ? null : md5(String(s))));
    def('getdate', () => new Date().toISOString().replace('T', ' ').slice(0, 19)); def('now', () => new Date().toISOString().replace('T', ' ').slice(0, 19));
    def('rand', () => Math.random(), [0]); def('random', () => Math.random(), [0]);
    def('array_to_string', (j, sep) => { try { return JSON.parse(j).join(sep ?? ','); } catch { return j; } });
    // CONCAT con 1 a 12 argumentos (sql.js mira fn.length para fijar la aridad): NULL si alguno es NULL, como en los motores reales
    for (let n = 1; n <= 12; n++) { const f = (...a) => (a.some(x => x == null) ? null : a.map(String).join('')); Object.defineProperty(f, 'length', { value: n }); db.create_function('__concat', f); }
    for (let n = 2; n <= 12; n++) { const f = (sep, ...a) => (sep == null ? null : a.filter(x => x != null).map(String).join(String(sep))); Object.defineProperty(f, 'length', { value: n }); db.create_function('__concat_ws', f); }
    def('__fail', m => fail(String(m)));
    if (d === 'mysql') {
      def('sleep', s => { sleep(s); return 0; });
      def('benchmark', n => { self.delay += num(n) / 4e6 * 1000; return 0; });
      def('version', () => VERSIONS.mysql, [0]); def('database', () => self.dbName, [0]); def('schema', () => self.dbName, [0]);
      for (const f of ['user', 'current_user', 'system_user', 'session_user']) def(f, () => self.user, [0]);
      def('connection_id', () => 42, [0]);
      def('if', (c, a, b) => (c && c !== '0' ? a : b));
      def('ord', s => (s == null || !String(s).length ? (s == null ? null : 0) : utf8(String(s))[0]));
      def('hex', s => (s == null ? null : [...utf8(String(s))].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase()));
      def('char_length', s => (s == null ? null : [...String(s)].length)); def('lcase', s => String(s).toLowerCase()); def('ucase', s => String(s).toUpperCase());
      def('locate', (a, b) => String(b).toLowerCase().indexOf(String(a).toLowerCase()) + 1);
      def('curdate', () => new Date().toISOString().slice(0, 10), [0]); def('sysdate', () => new Date().toISOString().slice(0, 19).replace('T', ' '), [0]);
      def('__sysvar', n => ({ version: VERSIONS.mysql, version_comment: 'Ubuntu', datadir: '/var/lib/mysql/', hostname: 'db01', basedir: '/usr/', tmpdir: '/tmp', port: 3306, version_compile_os: 'Linux', secure_file_priv: self.opts.outfile ? '' : '/var/lib/mysql-files/', plugin_dir: '/usr/lib/mysql/plugin/', 'global.version': VERSIONS.mysql, character_set_database: 'utf8mb4', autocommit: 1 }[lc(n)] ?? null));
      def('load_file', p => { if (!self.opts.fileRead) return null; const v = self.fs.get(String(p)); return v === undefined ? null : v; });
      const xp = (x, path) => { let p = String(path ?? ''); if (/^\s*\//.test(p) || x == null) return null; p = p.replace(/^[A-Za-z_][\w.-]*/, ''); if (!p) return null; fail(`XPATH syntax error: '${p.slice(0, 32)}'`); };
      def('extractvalue', xp); def('updatexml', (x, p) => xp(x, p), [3]);
      def('sha1', s => (s == null ? null : sha1(String(s)))); def('sha', s => (s == null ? null : sha1(String(s))));
      def('strcmp', (a, b) => (a < b ? -1 : a > b ? 1 : 0));
    }
    if (d === 'postgres') {
      def('version', () => VERSIONS.postgres, [0]); def('current_database', () => self.dbName, [0]); def('current_schema', () => 'public', [0]);
      def('__pg_user', () => self.user, [0]); def('pg_sleep', s => { sleep(s); return ''; });
      def('pg_read_file', p => { if (!self.opts.superuser) fail('ERROR:  permission denied for function pg_read_file'); const v = self.fs.get(String(p)); if (v === undefined) fail(`ERROR:  could not open file "${p}" for reading: No such file or directory`); return v; });
      def('current_setting', n => ({ is_superuser: self.opts.superuser ? 'on' : 'off', server_version: '16.4', data_directory: '/var/lib/postgresql/16/main' }[lc(n)] ?? fail(`ERROR:  unrecognized configuration parameter "${n}"`)));
      def('__pgint', v => { if (v == null) return null; const s = String(v).trim(); if (/^[+-]?\d+$/.test(s)) return parseInt(s, 10); fail(`ERROR:  invalid input syntax for type integer: "${v}"`); });
      def('to_hex', n => num(n).toString(16)); def('pg_typeof', () => 'text');
    }
    if (d === 'mssql') {
      def('db_name', () => self.dbName, [0, 1]); def('user_name', () => 'dbo', [0, 1]); def('suser_sname', () => self.user, [0, 1]); def('suser_name', () => self.user, [0, 1]);
      def('host_name', () => 'WIN-WEB01', [0]); def('__sysvar', n => ({ version: VERSIONS.mssql, servername: 'WIN-WEB01\\SQLEXPRESS', language: 'us_english', spid: 57, servicename: 'MSSQL$SQLEXPRESS', rowcount: 0, error: 0 }[lc(n)] ?? null));
      def('len', s => (s == null ? null : String(s).replace(/\s+$/, '').length)); def('datalength', s => (s == null ? null : utf8(String(s)).length));
      def('charindex', (a, b) => String(b).toLowerCase().indexOf(String(a).toLowerCase()) + 1, [2]);
      def('is_srvrolemember', r => (self.opts.superuser && lc(r) === 'sysadmin' ? 1 : 0)); def('is_member', () => 0);
      def('__msint', v => { if (v == null) return null; const s = String(v).trim(); if (/^[+-]?\d+$/.test(s)) return parseInt(s, 10); fail(`Conversion failed when converting the ${typeof v === 'string' ? 'nvarchar' : 'varchar'} value '${v}' to data type int.`); });
      def('__mschar', v => (v == null ? null : String(v)));
      def('unicode', s => (s == null || !String(s).length ? null : String(s).codePointAt(0)));
      def('replicate', (s, n) => String(s).repeat(Math.max(0, num(n)))); def('space', n => ' '.repeat(Math.max(0, num(n))));
    }
    if (d === 'oracle') {
      def('__pipe', (n, t) => { sleep(t); return 1; });
      def('__dbms_lock_sleep', () => fail('ORA-06553: PLS-221: \'SLEEP\' is not a procedure or is undefined'), [0, 1]);
      def('__utl_inaddr_host', h => self.dns(h, 'UTL_INADDR.GET_HOST_NAME'));
      def('__utl_inaddr_addr', h => self.dns(h, 'UTL_INADDR.GET_HOST_ADDRESS'));
      def('__utl_http', u => { const m = /^https?:\/\/([^/:]+)/i.exec(String(u)); if (!m) fail('ORA-29268: HTTP client error 400 - Bad Request'); if (!self.opts.networkAcl) { self.dns(m[1], 'UTL_HTTP.REQUEST', true); fail('ORA-24247: network access denied by access control list (ACL)'); } return self.dns(m[1], 'UTL_HTTP.REQUEST', false, 'http') || '<html/>'; });
      def('__ctxsys_sn', (a, b) => fail(`ORA-20000: Oracle Text error:\nDRG-11701: thesaurus ${b} does not exist\nORA-06512: at "CTXSYS.DRUE", line 160`));
      def('sys_context', (ns, p) => ({ current_user: self.user, session_user: self.user, db_name: 'ORCLCDB', server_host: 'ora19c', ip_address: '10.0.0.15', instance_name: 'ORCLCDB' }[lc(p)] ?? null));
      def('__ora_user', () => self.user, [0]);
      def('rawtohex', v => (v == null ? null : [...utf8(String(v))].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase()));
      def('to_char', (a, b) => (a == null ? null : String(a)), [1, 2]); def('to_number', a => (a == null ? null : num(a)));
      def('__oraint', v => { if (v == null) return null; const s = String(v).trim(); if (/^[+-]?\d+(\.\d+)?$/.test(s)) return +s; fail('ORA-01722: invalid number'); });
    }
    if (d === 'sqlite') { def('sleep', () => 0); }
  }

  /* DNS / HTTP salientes (OOB): solo hacia el dominio del Collaborator simulado; el resto «no resuelve». */
  dns(host, via, quiet, proto = 'dns') {
    host = String(host == null ? '' : host).replace(/^\\\\/, '').split(/[\\/:]/)[0];
    const dom = this.opts.collab;
    if (host.split('.').some(l => !l.length || l.length > 63) || host.length > 253 || !/^[\w.-]+$/.test(host)) { if (quiet) return null; this.fail(`ORA-29257: host ${host} unknown\nORA-06512: at "SYS.UTL_INADDR", line 4`); }   // límites reales de DNS: 63 caracteres por etiqueta, 253 en total
    if (host.toLowerCase().endsWith('.' + dom) || host.toLowerCase() === dom) { this.oob.push({ type: 'dns', host, via }); if (proto === 'http') this.oob.push({ type: 'http', host, via }); return '10.13.37.2'; }
    if (quiet) return null;
    this.fail(`ORA-29257: host ${host} unknown\nORA-06512: at "SYS.UTL_INADDR", line 4`);
  }

  /* ---------- API principal ---------- */
  run(sqlText, o = {}) {
    const res = { ok: true, sets: [], cols: [], rows: [], error: null, delayMs: 0, oob: [], affected: 0, sql: [], statements: 0 };
    const d0 = this.delay, o0 = this.oob.length;
    try {
      const tokens = sig(tokenize(sqlText, this.d));
      const stmts = this.splitStatements(tokens, sqlText);
      for (const st of stmts) {
        res.statements++;
        const r = this.execStatement(st, sqlText, o);
        if (r.sql) res.sql.push(r.sql);
        if (r.set) res.sets.push(r.set);
        res.affected += r.affected || 0;
      }
      const withCols = res.sets.filter(s => s.cols.length);
      const pick = this.d === 'postgres' ? withCols[withCols.length - 1] : withCols[0];
      if (pick) { res.cols = pick.cols; res.rows = pick.rows; }
    } catch (e) { res.ok = false; res.error = this.mapError(e, sqlText); }
    res.delayMs = this.delay - d0; res.oob = this.oob.slice(o0);
    return res;
  }

  splitStatements(t, sql) {
    const out = []; let cur = [], d = 0;
    for (const x of t) { if (isP(x, '(')) d++; if (isP(x, ')')) d--; if (!d && isP(x, ';')) { if (cur.length) out.push(cur); cur = []; if (!this.opts.stacked || this.d === 'oracle') { cur = null; break; } } else cur.push(x); }
    if (cur && cur.length) out.push(cur);
    if (cur === null) {                                          // ';' donde el motor no admite consultas apiladas
      const semi = t.find((x, i) => isP(x, ';'));
      const more = t.slice(t.indexOf(semi) + 1);
      if (this.d === 'oracle') throw new SqlError('ORA-00911: invalid character', { kind: 'oracle-911', at: semi.s });
      if (more.length) throw new SqlError('stacked', { kind: 'syntax', at: more[0].s, tok: more[0].v });
    }
    if (!out.length) throw new SqlError('empty', { kind: 'empty' });
    return out;
  }

  execStatement(t, sql, o) {
    const d = this.d, first = lc(t[0].v);
    if (['attach', 'detach', 'pragma', 'vacuum', 'reindex', 'analyze'].includes(first) || (d !== 'sqlite' && first === 'explain')) throw new SqlError('blocked', { kind: 'syntax', at: t[0].s, tok: t[0].v });
    if (d === 'mssql') { const r = this.mssqlStatement(t, sql, o); if (r) return r; }
    if (d === 'postgres') { const r = this.pgStatement(t, sql, o); if (r) return r; }
    const ctx = { outfile: null };
    const tr = this.translate(t, sql, o, ctx);
    let set = null, affected = 0;
    try {
      const r = this.db.exec(tr.sql);
      if (r.length) set = { cols: r[0].columns, rows: r[0].values };
      else if (/^\s*select/i.test(tr.sql)) set = { cols: [], rows: [] };
      else affected = this.db.getRowsModified();
    } catch (e) { e.tr = tr; throw e; }
    if (ctx.outfile && set) this.writeOutfile(ctx.outfile, set);
    if (set && !set.cols.length && /^\s*select/i.test(tr.sql)) set.cols = [];
    return { set, affected, sql: tr.sql };
  }

  writeOutfile(path, set) {
    if (!this.opts.outfile) throw new Error('\u0001' + (/(^|\/)(var\/lib\/mysql-files)\//.test(path) ? 'ERROR 1086 (HY000): File \'' + path + '\' already exists' : "ERROR 1290 (HY000): The MySQL server is running with the --secure-file-priv option so it cannot execute this statement"));
    const text = set.rows.map(r => r.join('\t')).join('\n') + '\n';
    this.fs.set(path, text); this.written.push({ path, text });
  }

  /* ---------- traducción a SQLite ---------- */
  translate(tokIn, sql, o, ctx = {}) {
    const d = this.d; let t = tokIn.map(x => ({ ...x }));
    // 0. objetos internos de SQLite que un motor real no tiene
    if (d !== 'sqlite') for (const x of t) if (x.k === 'word' && /^(sqlite_|pragma_|load_extension$|readfile$|writefile$|randomblob$|zeroblob$|printf$|typeof$|hex_sqlite)/i.test(x.v) && !/^printf$/i.test(x.v)) throw new SqlError('no such table: ' + x.v, { kind: /\(/.test('') ? 'x' : (isP(t[t.indexOf(x) + 1], '(') ? 'no-function' : 'no-table'), name: x.v, at: x.s });
    // 1. literales
    t = t.map(x => {
      if (x.k === 'hex') return (d === 'mysql' || d === 'mssql') ? { ...x, k: 'raw', v: `CAST(x'${x.v.slice(2)}' AS TEXT)` } : x;
      return x;
    });
    // 2. pasadas por dialecto
    if (d === 'mysql') t = this.passMysql(t, ctx);
    if (d === 'postgres') t = this.passPg(t);
    if (d === 'mssql') t = this.passMssql(t);
    if (d === 'oracle') t = this.passOracle(t);
    t = this.passUnionParens(t);
    if (d === 'postgres' || d === 'mssql' || d === 'oracle') t = this.passDivZero(t);
    t = this.passPaging(t);
    if (o.typeHint) this.checkUnionTypes(t, o.typeHint);
    this.checkStructure(t);
    if (d !== 'sqlite') this.passConstErrors(t);
    return this.render(t);
  }

  /* Los motores reales evalúan antes de leer filas las condiciones que no dependen de ninguna columna, así que un error
     provocado ahí salta aunque el resto del WHERE no encuentre nada. SQLite no lo hace: se adelanta aquí. */
  passConstErrors(t) {
    let w = -1; for (let i = 0, dep = 0; i < t.length; i++) { if (isP(t[i], '(')) dep++; else if (isP(t[i], ')')) dep--; else if (!dep && isW(t[i], 'where')) { w = i; break; } }
    if (w < 0) return;
    const terms = []; let cur = [], dep = 0;
    for (let i = w + 1; i < t.length; i++) {
      const x = t[i]; if (isP(x, '(')) dep++; else if (isP(x, ')')) dep--;
      if (!dep && isW(x, 'union', 'order', 'group', 'limit', 'having', 'intersect', 'except')) break;
      if (!dep && isW(x, 'or')) return;
      if (!dep && isW(x, 'and')) { terms.push(cur); cur = []; } else cur.push(x);
    }
    terms.push(cur);
    for (const term of terms) {
      if (!term.some(x => isW(x, '__pgint', '__msint', '__oraint', '__fail', 'extractvalue', 'updatexml')) || term.some(x => isW(x, 'sleep', 'pg_sleep', 'benchmark', '__pipe'))) continue;
      const n = this.oob.length, dl = this.delay;
      try { const r = this.render([wordTok('SELECT', term[0]), ...term]); this.db.exec(r.sql); } catch (e) { if (String(e.message).includes('\u0001')) throw e; } finally { this.oob.length = n; this.delay = dl; }
    }
  }

  /* UNION (SELECT …): SQLite no admite los paréntesis; los motores reales sí. */
  passUnionParens(t) {
    t = t.slice();
    for (let i = 0; i < t.length; i++) if (isW(t[i], 'union')) {
      const p = isW(t[i + 1], 'all', 'distinct') ? i + 2 : i + 1;
      if (isP(t[p], '(') && isW(t[p + 1], 'select')) { const e = matchParen(t, p); if (e > 0) { t.splice(e, 1); t.splice(p, 1); } }
      if (isW(t[i + 1], 'distinct')) t.splice(i + 1, 1);
    }
    return t;
  }
  /* x/0: SQLite (y MySQL) devuelven NULL; PostgreSQL, SQL Server y Oracle lanzan error. */
  passDivZero(t) {
    const msg = { postgres: 'ERROR:  division by zero', mssql: 'Divide by zero error encountered.', oracle: 'ORA-01476: divisor is equal to zero' }[this.d];
    const out = [];
    for (let i = 0; i < t.length; i++) {
      if (t[i].k === 'num' && isP(t[i + 1], '/') && t[i + 2]?.k === 'num' && +t[i + 2].v === 0) { out.push(wordTok('__fail', t[i]), puncTok('(', t[i]), strTok(msg, t[i]), puncTok(')', t[i])); i += 2; } else out.push(t[i]);
    }
    return out;
  }

  /* Dos rarezas de MySQL que SQLite no comparte: LIKE se evalúa antes que «=», y al comparar texto con un número
     el texto se convierte a número ('abc' vale 0). De ahí salen cargas como '-' en un acceso. */
  passMysqlTipos(t) {
    t = t.slice(); const esOp = (x, ...v) => x && (x.k === 'op' || x.k === 'punc') && v.includes(x.v), nv = x => parseFloat(x.val) || 0;
    this.textCols ??= (() => { const tx = new Set(), otras = new Set(); for (const tb of [...(this.spec.tables || []), ...(this.spec.extra || [])]) for (const c of tb.cols.split(',')) { const [n, ty] = c.trim().split(/\s+/); (/TEXT/i.test(ty || '') ? tx : otras).add(lc(n)); } for (const n of otras) tx.delete(n); return tx; })();
    for (let i = 1; i < t.length; i++) if (esOp(t[i], '=')) {
      if (t[i + 1]?.k === 'str' && esOp(t[i + 2], '-', '+', '*', '^') && t[i + 3]?.k === 'str' && t[i + 3].s >= 0) { const a = nv(t[i + 1]), b = nv(t[i + 3]), o = t[i + 2].v; t.splice(i + 1, 3, numTok(o === '-' ? a - b : o === '+' ? a + b : o === '*' ? a * b : a ^ b, t[i + 1])); }
      if (['str', 'word', 'num'].includes(t[i + 1]?.k) && isW(t[i + 2], 'like') && t[i + 3]) { t.splice(i + 4, 0, puncTok(')', t[i + 3])); t.splice(i + 1, 0, puncTok('(', t[i + 1])); }
      const num = t[i + 1]?.k === 'num' || (isP(t[i + 1], '(') && isW(t[i + 3], 'like'));
      if (num && t[i - 1].k === 'word' && this.textCols.has(lc(t[i - 1].v)) && !isP(t[i - 2], '.')) { const c = t[i - 1]; t.splice(i - 1, 1, wordTok('CAST', c), puncTok('(', c), c, wordTok('AS', c), wordTok('REAL', c), puncTok(')', c)); i += 5; }
    }
    return t;
  }
  passMysql(t, ctx) {
    const out = []; t = this.passMysqlTipos(t);
    for (let i = 0; i < t.length; i++) {
      const x = t[i], nx = t[i + 1];
      if (x.k === 'op' && x.v === '||') { out.push(wordTok('OR', x)); continue; }
      if (x.k === 'op' && x.v === '&&') { out.push(wordTok('AND', x)); continue; }
      if (x.k === 'var') { const m = /^@@(?:global\.|session\.)?(.+)$/i.exec(x.v); if (m) { out.push(wordTok('__sysvar', x), puncTok('(', x), strTok(m[1], x), puncTok(')', x)); } else out.push(wordTok('NULL', x)); continue; }
      if (isW(x, 'if') && isP(nx, '(')) { out.push(wordTok('iif', x)); continue; }
      if (isW(x, 'concat') && isP(nx, '(')) { out.push(wordTok('__concat', x)); continue; }
      if (isW(x, 'concat_ws') && isP(nx, '(')) { out.push(wordTok('__concat_ws', x)); continue; }
      if (isW(x, 'group_concat') && isP(nx, '(')) {               // GROUP_CONCAT(a, b, … [ORDER BY …] [SEPARATOR s]): la coma concatena, no separa
        const e = matchParen(t, i + 1);
        if (e > 0) {
          let inner = t.slice(i + 2, e), sep = null, dd = 0, cut = inner.length;
          for (let j = 0; j < inner.length; j++) { if (isP(inner[j], '(')) dd++; else if (isP(inner[j], ')')) dd--; else if (!dd && isW(inner[j], 'separator')) { sep = inner[j + 1]; cut = Math.min(cut, j); } else if (!dd && isW(inner[j], 'order')) cut = Math.min(cut, j); }
          inner = inner.slice(0, cut); const dis = isW(inner[0], 'distinct') ? inner.shift() : null, args = splitTop(inner, 0, inner.length), body = this.passMysql(inner, ctx);
          out.push(wordTok('group_concat', x), puncTok('(', x), ...(dis ? [dis] : []), ...(args.length > 1 ? [wordTok('__concat', x), puncTok('(', x), ...body, puncTok(')', x)] : body), ...(sep && !dis ? [puncTok(',', x), sep] : []), puncTok(')', x));
          i = e; continue;
        }
      }
      if (isW(x, 'mid') && isP(nx, '(')) { out.push(wordTok('substr', x)); continue; }
      if (isW(x, 'signed', 'unsigned')) { out.push(wordTok('INTEGER', x)); continue; }
      if (isW(x, 'rlike')) { out.push(wordTok('REGEXP', x)); continue; }
      if (isW(x, 'into') && isW(nx, 'outfile', 'dumpfile') && t[i + 2]?.k === 'str') { ctx.outfile = t[i + 2].val; i += 2; continue; }
      out.push(x);
    }
    return out;
  }

  passPg(t) {
    // CAST(x AS int) y x::int → __pgint(x) (error de tipos de PostgreSQL); x::text se deja pasar
    t = t.slice();
    for (let i = 0; i < t.length; i++) {
      if (isW(t[i], 'cast') && isP(t[i + 1], '(')) {
        const e = matchParen(t, i + 1); if (e < 0) continue;
        let as = -1, dd = 0; for (let j = i + 2; j < e; j++) { if (isP(t[j], '(')) dd++; if (isP(t[j], ')')) dd--; if (!dd && isW(t[j], 'as')) as = j; }
        if (as > 0 && isW(t[as + 1], 'int', 'integer', 'bigint', 'smallint', 'numeric')) t.splice(i, e - i + 1, wordTok('__pgint', t[i]), puncTok('(', t[i]), ...t.slice(i + 2, as), puncTok(')', t[i]));
        else if (as > 0) t.splice(i, e - i + 1, wordTok('CAST', t[i]), puncTok('(', t[i]), ...t.slice(i + 2, as), wordTok('AS', t[i]), wordTok(/char|text|varchar/i.test(t[as + 1].v) ? 'TEXT' : t[as + 1].v, t[i]), puncTok(')', t[i]));
      }
    }
    for (let i = 0; i < t.length; i++) {
      if (isP(t[i], '::') && t[i + 1]?.k === 'word') {
        let a = i - 1; if (isP(t[a], ')')) { let dd = 0; for (; a >= 0; a--) { if (isP(t[a], ')')) dd++; if (isP(t[a], '(')) { dd--; if (!dd) break; } } if (a > 0 && t[a - 1].k === 'word') a--; }
        const ty = lc(t[i + 1].v); let drop = 2; if (isP(t[i + 2], '(')) drop = matchParen(t, i + 2) - i + 1;
        const operand = t.slice(a, i);
        const rep = /^(int|integer|bigint|smallint|numeric)$/.test(ty) ? [wordTok('__pgint', t[i]), puncTok('(', t[i]), ...operand, puncTok(')', t[i])] : [wordTok('CAST', t[i]), puncTok('(', t[i]), ...operand, wordTok('AS', t[i]), wordTok('TEXT', t[i]), puncTok(')', t[i])];
        t.splice(a, i - a + drop, ...rep); i = a + rep.length - 1;
      }
    }
    const out = [];
    for (let i = 0; i < t.length; i++) {
      const x = t[i], nx = t[i + 1];
      if (isW(x, 'current_user', 'session_user', 'user') && !isP(nx, '(')) { out.push(wordTok('__pg_user', x), puncTok('(', x), puncTok(')', x)); continue; }
      if (isW(x, 'pg_sleep') && isP(nx, '(') && isW(t[i - 1], 'from', ',')) { const e = matchParen(t, i + 1); out.push(puncTok('(', x), wordTok('SELECT', x), strTok('', x), wordTok('AS', x), wordTok('pg_sleep', x), wordTok('WHERE', x), ...t.slice(i, e + 1), wordTok('IS', x), wordTok('NOT', x), wordTok('NULL', x), puncTok(')', x));   /* en el WHERE para que SQLite no la descarte por no usarse */ i = e; continue; }
      if (isW(x, 'string_agg') && isP(nx, '(')) { out.push(wordTok('group_concat', x)); continue; }
      if (isW(x, 'array_agg') && isP(nx, '(')) { out.push(wordTok('json_group_array', x)); continue; }
      if (isW(x, 'chr') && isP(nx, '(')) { out.push(wordTok('chr', x)); continue; }
      if (isW(x, 'substring') && isP(nx, '(')) { const e = matchParen(t, i + 1); let dd = 0; const inner = this.passPg(t.slice(i + 2, e).map(y => { if (isP(y, '(')) dd++; else if (isP(y, ')')) dd--; return !dd && isW(y, 'from', 'for') ? puncTok(',', y) : y; })); out.push(wordTok('substr', x), puncTok('(', x), ...inner, puncTok(')', x)); i = e; continue; }
      if (x.k === 'word' && /^pg_catalog$/i.test(x.v) && isP(nx, '.') && t[i + 2]?.k === 'word' && /^(version|current_database|current_schema|pg_sleep|current_setting|pg_read_file)$/i.test(t[i + 2].v)) { i += 1; continue; }
      out.push(x);
    }
    // tipos estrictos: AND/OR/WHERE esperan booleanos
    for (let i = 0; i < out.length; i++) {
      const x = out[i], nx = out[i + 1];
      if (isW(x, 'and', 'or', 'where')) {
        const kw = lc(x.v).toUpperCase();
        let n = nx, j = i + 1, par = false; if (isP(n, '(') && isW(out[j + 1], 'select')) { par = true; j++; n = out[j + 1]; j++; }
        const isNum = n && n.k === 'num' && (par ? (isW(out[j + 1], 'from') || isP(out[j + 1], ')')) : !isP(out[j + 1], '.') && !['=', '<', '>', '<=', '>=', '<>', '!=', '+', '-', '*', '/', '%'].includes(out[j + 1]?.v) && !isW(out[j + 1], 'is', 'in', 'like', 'between'));
        if (isNum) throw new SqlError(`argument of ${kw} must be type boolean, not type integer`, { kind: 'pg-type', msg: `ERROR:  argument of ${kw} must be type boolean, not type integer`, at: n.s });
      }
    }
    return out;
  }

  passMssql(t) {
    t = t.slice();
    // 3 partes y «..»: db.dbo.tabla, master..tabla
    for (let i = 0; i < t.length; i++) {
      if (t[i].k === 'word' && isP(t[i + 1], '.') && isP(t[i + 2], '.') && t[i + 3]?.k === 'word') t.splice(i, 3);
      else if ((t[i].k === 'word' || t[i].k === 'qid') && isP(t[i + 1], '.') && (t[i + 2]?.k === 'word' || t[i + 2]?.k === 'qid') && isP(t[i + 3], '.') && t[i + 4]) t.splice(i, 2);
    }
    // FOR XML PATH('') → group_concat
    for (let i = 0; i < t.length; i++) {
      if (isW(t[i], 'for') && isW(t[i + 1], 'xml') && isW(t[i + 2], 'path') && isP(t[i + 3], '(')) {
        const e = matchParen(t, i + 3); t.splice(i, e - i + 1);
        let s = i - 1, dd = 0; for (; s >= 0; s--) { if (isP(t[s], ')')) dd++; if (isP(t[s], '(')) { if (!dd) break; dd--; } if (!dd && isW(t[s], 'select')) break; }
        if (s >= 0 && isW(t[s], 'select')) { let f = s + 1, d2 = 0; for (; f < i; f++) { if (isP(t[f], '(')) d2++; if (isP(t[f], ')')) d2--; if (!d2 && isW(t[f], 'from')) break; } t.splice(f, 0, puncTok(',', t[f]), strTok('', t[f]), puncTok(')', t[f])); t.splice(s + 1, 0, wordTok('group_concat', t[s]), puncTok('(', t[s])); }
        break;
      }
    }
    const out = [];
    for (let i = 0; i < t.length; i++) {
      const x = t[i], nx = t[i + 1];
      if (x.k === 'var') { const m = /^@@(.+)$/.exec(x.v); if (m) out.push(wordTok('__sysvar', x), puncTok('(', x), strTok(m[1], x), puncTok(')', x)); else if (this.vars[lc(x.v)] !== undefined) out.push(strTok(String(this.vars[lc(x.v)]).replace(/'/g, "''"), x)); else out.push(wordTok('NULL', x)); continue; }
      if (x.k === 'op' && x.v === '+') { const p = out[out.length - 1]; if (!((p && p.k === 'num') || (nx && nx.k === 'num'))) { out.push({ ...x, v: '||' }); continue; } }
      if (isW(x, 'isnull') && isP(nx, '(')) { out.push(wordTok('ifnull', x)); continue; }
      if (isW(x, 'string_agg') && isP(nx, '(')) { out.push(wordTok('group_concat', x)); continue; }
      if (isW(x, 'substring') && isP(nx, '(')) { out.push(wordTok('substr', x)); continue; }
      if (isW(x, 'system_user', 'current_user', 'user', 'session_user') && !isP(nx, '(')) { out.push(wordTok(isW(x, 'system_user') ? 'suser_sname' : 'user_name', x), puncTok('(', x), puncTok(')', x)); continue; }
      if ((isW(x, 'cast') && isP(nx, '(')) ) {
        const e = matchParen(t, i + 1); let as = -1, dd = 0; for (let j = i + 2; j < e; j++) { if (isP(t[j], '(')) dd++; if (isP(t[j], ')')) dd--; if (!dd && isW(t[j], 'as')) as = j; }
        if (as > 0) { const intish = isW(t[as + 1], 'int', 'integer', 'bigint', 'smallint', 'tinyint', 'numeric', 'decimal'); out.push(wordTok(intish ? '__msint' : '__mschar', x), puncTok('(', x), ...this.passMssql(t.slice(i + 2, as)), puncTok(')', x)); i = e; continue; }
      }
      if (isW(x, 'convert') && isP(nx, '(')) {
        const e = matchParen(t, i + 1), parts = splitTop(t, i + 2, e), ty = parts[0];
        const intish = ty[0] && isW(ty[0], 'int', 'integer', 'bigint', 'smallint', 'tinyint', 'numeric', 'decimal');
        out.push(wordTok(intish ? '__msint' : '__mschar', x), puncTok('(', x), ...this.passMssql(parts[1] || []), puncTok(')', x)); i = e; continue;
      }
      out.push(x);
    }
    // comparación entero = (SELECT texto): SQL Server convierte a int de forma implícita y falla con el valor en el mensaje
    for (let i = 0; i < out.length; i++) if (out[i].k === 'num' && ['=', '<', '>', '<>', '!='].includes(out[i + 1]?.v)) {
      const a = i + 2; let e = -1;
      if (isP(out[a], '(') && isW(out[a + 1], 'select')) { const inner = out.slice(a + 2, matchParen(out, a)); if (!isW(inner[0], 'count', 'len', 'ascii', 'unicode', 'case') && inner[0]?.k !== 'num') e = matchParen(out, a); }
      else if (isW(out[a], '__sysvar', 'db_name', 'user_name', 'suser_sname') && isP(out[a + 1], '(')) e = matchParen(out, a + 1);
      if (e > 0) { out.splice(e + 1, 0, puncTok(')', out[a])); out.splice(a, 0, wordTok('__msint', out[a]), puncTok('(', out[a])); }
    }
    // TOP n → subconsulta con LIMIT
    for (let i = out.length - 1; i >= 0; i--) {
      if (isW(out[i], 'select')) {
        let j = i + 1; if (isW(out[j], 'distinct', 'all')) j++;
        if (isW(out[j], 'top')) {
          let n, drop; if (isP(out[j + 1], '(') && out[j + 2]?.k === 'num' && isP(out[j + 3], ')')) { n = out[j + 2]; drop = 4; } else if (out[j + 1]?.k === 'num') { n = out[j + 1]; drop = 2; }
          if (n) { out.splice(j, drop); const end = selectEnd(out, i); out.splice(end, 0, limTok(n), n, puncTok(')', n)); out.splice(i, 0, wordTok('SELECT', n), puncTok('*', n), wordTok('FROM', n), puncTok('(', n)); }
        }
      }
    }
    return out;
  }

  passOracle(t) {
    t = t.slice();
    const out = [];
    for (let i = 0; i < t.length; i++) {
      const x = t[i], nx = t[i + 1];
      if (x.k === 'word' && isP(nx, '.') && t[i + 2]?.k === 'word') {            // paquetes: DBMS_PIPE.RECEIVE_MESSAGE, UTL_INADDR.GET_HOST_NAME…
        const full = lc(x.v + '.' + t[i + 2].v), map = { 'dbms_pipe.receive_message': '__pipe', 'dbms_lock.sleep': '__dbms_lock_sleep', 'utl_inaddr.get_host_name': '__utl_inaddr_host', 'utl_inaddr.get_host_address': '__utl_inaddr_addr', 'utl_http.request': '__utl_http', 'ctxsys.drithsx.sn': '__ctxsys_sn' };
        if (map[full] && isP(t[i + 3], '(')) { out.push(wordTok(map[full], x)); i += 2; continue; }
        if (lc(x.v) === 'ctxsys' && lc(t[i + 2].v) === 'drithsx' && isP(t[i + 3], '.') && lc(t[i + 4]?.v) === 'sn') { out.push(wordTok('__ctxsys_sn', x)); i += 4; continue; }
      }
      if (isW(x, 'user') && !isP(nx, '(') && !isP(t[i - 1], '.')) { out.push(wordTok('__ora_user', x), puncTok('(', x), puncTok(')', x)); continue; }
      if (isW(x, 'nvl') && isP(nx, '(')) { out.push(wordTok('ifnull', x)); continue; }
      if (isW(x, 'listagg') && isP(nx, '(')) { out.push(wordTok('group_concat', x)); continue; }
      if (isW(x, 'within') && isW(nx, 'group') && isP(t[i + 2], '(')) { i = matchParen(t, i + 2); continue; }
      if (isW(x, 'sysdate') && !isP(nx, '(')) { out.push(wordTok('now', x), puncTok('(', x), puncTok(')', x)); continue; }
      if (isW(x, 'minus')) { out.push(wordTok('EXCEPT', x)); continue; }
      if (x.k === 'word' && /^v\$version$/i.test(x.v)) { out.push(wordTok('v_version', x)); continue; }
      if (x.k === 'word' && this.hiddenTables?.has(lc(x.v)) && isW(t[i - 1], 'from', 'join')) throw new SqlError('no such table', { kind: 'no-table', name: x.v, at: x.s });
      out.push(x);
    }
    // ROWNUM
    for (let i = 0; i < out.length; i++) {
      if (isW(out[i], 'rownum') && ['=', '<=', '<'].includes(out[i + 1]?.v) && out[i + 2]?.k === 'num') {
        const op = out[i + 1].v, n = +out[i + 2].v, lim = op === '<' ? n - 1 : n;
        let a = i, b = i + 3; if (isW(out[a - 1], 'and')) a--; else if (isW(out[a - 1], 'where')) { a--; if (isW(out[b], 'and')) b++; }
        out.splice(a, b - a);
        let s = a - 1, dd = 0; for (; s >= 0; s--) { if (isP(out[s], ')')) dd++; if (isP(out[s], '(')) { if (!dd) break; dd--; } if (!dd && isW(out[s], 'select')) break; }
        if (s < 0) s = 0;
        const end = selectEnd(out, s); out.splice(end, 0, limTok(out[s]), numTok(lim, out[s]), puncTok(')', out[s])); out.splice(s, 0, wordTok('SELECT', out[s]), puncTok('*', out[s]), wordTok('FROM', out[s]), puncTok('(', out[s]));
        i = s;
      }
    }
    return out;
  }

  /* OFFSET … ROWS FETCH NEXT … ROWS ONLY (MSSQL, Oracle 12c) → LIMIT/OFFSET. MySQL/PG/SQLite ya traen LIMIT. */
  passPaging(t) {
    if (this.d !== 'mssql' && this.d !== 'oracle') return t;
    t = t.slice();
    for (let i = 0; i < t.length; i++) {
      if (isW(t[i], 'offset') && t[i + 1]?.k === 'num' && isW(t[i + 2], 'rows', 'row')) {
        let n = null, k = i + 3; if (isW(t[k], 'fetch') && isW(t[k + 1], 'next', 'first') && t[k + 2]?.k === 'num') { n = t[k + 2]; k += 3; if (isW(t[k], 'row', 'rows')) k++; if (isW(t[k], 'only')) k++; }
        t.splice(i, k - i, limTok(t[i]), n || numTok(-1, t[i]), wordTok('OFFSET', t[i]), t[i + 1]);
      } else if (isW(t[i], 'fetch') && isW(t[i + 1], 'first', 'next') && t[i + 2]?.k === 'num' && isW(t[i + 3], 'row', 'rows') && isW(t[i + 4], 'only')) t.splice(i, 5, limTok(t[i]), t[i + 2]);
    }
    return t;
  }

  /* Comprobaciones estructurales que el SQLite real no hace (o hace distinto). */
  checkStructure(t) {
    const d = this.d;
    if (d === 'mssql' || d === 'oracle') for (let i = 0; i < t.length; i++) if (isW(t[i], 'limit') && !t[i].synthetic && !t[i].gen) throw new SqlError('limit', { kind: d === 'oracle' ? 'oracle-933' : 'syntax', at: t[i].s, tok: t[i].v });
    if (d === 'oracle') {                                          // SELECT sin FROM → ORA-00923
      for (let i = 0; i < t.length; i++) if (isW(t[i], 'select')) {
        let dd = 0, hasFrom = false, j = i + 1; for (; j < t.length; j++) { const x = t[j]; if (isP(x, '(')) dd++; else if (isP(x, ')')) { if (!dd) break; dd--; } else if (!dd && isW(x, 'from')) { hasFrom = true; break; } else if (!dd && (isW(x, 'union', 'intersect', 'except') || isP(x, ';'))) break; }
        if (!hasFrom) throw new SqlError('FROM keyword', { kind: 'oracle-923', at: (t[j] || t[t.length - 1]).s });
      }
    }
  }

  /* UNION de tipos distintos: PostgreSQL, Oracle y SQL Server son estrictos (MySQL y SQLite no). */
  checkUnionTypes(t, hint) {
    if (this.d === 'mysql' || this.d === 'sqlite') return;
    for (let i = 0; i < t.length; i++) {
      if (isW(t[i], 'union') && (isW(t[i + 1], 'select') || (isW(t[i + 1], 'all') && isW(t[i + 2], 'select')))) {
        const s = i + (isW(t[i + 1], 'all') ? 3 : 2); let e = s, dd = 0; for (; e < t.length; e++) { if (isP(t[e], '(')) dd++; if (isP(t[e], ')')) { if (!dd) break; dd--; } if (!dd && (isW(t[e], 'from', 'where', 'union', 'order', 'limit') || isP(t[e], ';'))) break; }
        splitTop(t, s, e).forEach((it, k) => {
          if (it.length !== 1 || !hint[k]) return; const x = it[0], lit = x.k === 'num' ? 'int' : x.k === 'str' ? 'text' : null;
          if (!lit || lit === hint[k]) return;
          if (this.d === 'postgres' && lit === 'text') { if (/^\s*[+-]?\d+\s*$/.test(x.val)) return; throw new SqlError('pg-literal', { kind: 'pg-type', msg: `ERROR:  invalid input syntax for type integer: "${x.val}"`, at: x.s }); }   // un literal suelto aún no tiene tipo: se intenta convertir
          if (this.d === 'postgres') throw new SqlError('union types', { kind: 'pg-type', msg: `ERROR:  UNION types ${hint[k] === 'text' ? 'character varying' : 'integer'} and ${lit === 'text' ? 'text' : 'integer'} cannot be matched`, at: x.s });
          if (this.d === 'oracle') throw new SqlError('ora-01790', { kind: 'raw', msg: 'ORA-01790: expression must have same datatype as corresponding expression', at: x.s });
          if (this.d === 'mssql' && lit === 'text') throw new SqlError('conv', { kind: 'raw', msg: `Conversion failed when converting the varchar value '${x.val}' to data type int.`, at: x.s });
        });
      }
    }
  }

  render(t) {
    let sql = '', toks = [];
    for (const x of t) {
      const text = x.k === 'str' ? "'" + String(x.val ?? x.v.slice(1, -1)).replace(/'/g, "''") + "'" : x.k === 'qid' ? '"' + String(x.val).replace(/"/g, '""') + '"' : x.v;
      toks.push({ text, s: x.s, os: sql.length }); sql += (sql ? ' ' : '') + text; toks[toks.length - 1].os = sql.length - text.length;
    }
    return { sql, toks };
  }

  /* ---------- sentencias propias de T-SQL ---------- */
  mssqlStatement(t, sql, o) {
    const w = lc(t[0].v);
    const lit = (arr) => { const tk = arr.filter(x => x.k !== 'ws'); return tk.length === 1 && tk[0].k === 'str' ? tk[0].val : null; };
    if (w === 'waitfor' && isW(t[1], 'delay', 'time') && t[2]?.k === 'str') {
      const m = /^(\d+):(\d+):(\d+)(?:\.\d+)?$/.exec(t[2].val); if (!m) throw new SqlError('bad time', { kind: 'raw', msg: 'Incorrect syntax near \'' + t[2].val + '\'.', at: t[2].s });
      if (lc(t[1].v) === 'delay') this.delay += (+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000;
      return { set: null, sql: 'WAITFOR' };
    }
    if (w === 'if') {                                           // IF (cond) stmt [ELSE stmt]
      let i = 1, condEnd; if (isP(t[1], '(')) { condEnd = matchParen(t, 1); } else { condEnd = t.findIndex((x, k) => k > 1 && isW(x, 'waitfor', 'select', 'exec', 'execute', 'insert', 'update', 'delete', 'set')) - 1; }
      const cond = t.slice(1, condEnd + 1); let rest = t.slice(condEnd + 1), elseP = rest.findIndex(x => isW(x, 'else')), thenT = elseP >= 0 ? rest.slice(0, elseP) : rest, elseT = elseP >= 0 ? rest.slice(elseP + 1) : null;
      const ev = this.translate([wordTok('SELECT', t[0]), ...cond.map(x => ({ ...x }))], sql, o, {});
      let truth; try { truth = this.db.exec(ev.sql)[0].values[0][0]; } catch (e) { e.tr = ev; throw e; }
      const branch = truth && truth !== '0' ? thenT : elseT;
      return branch && branch.length ? this.execStatement(branch, sql, o) : { set: null, sql: 'IF' };
    }
    if (w === 'declare' && t[1]?.k === 'var') { this.vars[lc(t[1].v)] = null; return { set: null, sql: 'DECLARE' }; }
    if (w === 'set' && t[1]?.k === 'var' && isP(t[2], '=')) {
      const ev = this.translate([wordTok('SELECT', t[0]), ...t.slice(3)], sql, o, {}); let v; try { v = this.db.exec(ev.sql)[0].values[0][0]; } catch (e) { e.tr = ev; throw e; }
      this.vars[lc(t[1].v)] = v; return { set: null, sql: 'SET' };
    }
    if (w === 'reconfigure') { return { set: null, sql: 'RECONFIGURE' }; }
    if (w === 'exec' || w === 'execute') {
      let k = 1; if (t[k]?.k === 'word' && isP(t[k + 1], '.') && isP(t[k + 2], '.')) k += 3; else if (t[k]?.k === 'word' && isP(t[k + 1], '.') && t[k + 2]?.k === 'word' && isP(t[k + 3], '.')) k += 4;
      const name = lc(t[k]?.v || ''), args = splitTop(t, k + 1, t.length).filter(a => a.length);
      const argv = args.map(a => (a[0].k === 'var' && a.length === 1 ? this.vars[lc(a[0].v)] : this.evalConcat(a, sql, o)));
      if (isP(t[1], '(')) { const e = matchParen(t, 1); const inner = this.evalConcat(t.slice(2, e), sql, o); return this.run1(inner, o); }
      if (name === 'sp_configure') {
        const opt = lc(argv[0] ?? ''), val = +argv[1];
        if (!this.opts.superuser) throw new SqlError('perm', { kind: 'raw', msg: "User does not have permission to perform this action.", at: t[0].s });
        if (opt === 'show advanced options') { this.cfg.showAdvanced = !!val; return { set: null, sql: 'sp_configure' }; }
        if (opt === 'xp_cmdshell') { if (!this.cfg.showAdvanced) throw new SqlError('adv', { kind: 'raw', msg: "The configuration option 'xp_cmdshell' does not exist, or it may be an advanced option.", at: t[0].s }); this.pendingXp = !!val; return { set: null, sql: 'sp_configure' }; }
        return { set: null, sql: 'sp_configure' };
      }
      if (name === 'xp_cmdshell') {
        if (this.pendingXp !== undefined && !this.reconf) { /* RECONFIGURE llega después */ }
        if (!this.cfg.xpCmdshell && this.pendingXp !== true) throw new SqlError('xp', { kind: 'raw', msg: "SQL Server blocked access to procedure 'sys.xp_cmdshell' of component 'xp_cmdshell' because this component is turned off as part of the security configuration for this server. A system administrator can enable the use of 'xp_cmdshell' by using sp_configure. For more information about enabling 'xp_cmdshell', search for 'xp_cmdshell' in SQL Server Books Online.", at: t[0].s });
        const out = this.shell(String(argv[0] ?? '')); return { set: { cols: ['output'], rows: out.map(l => [l]).concat(out.length ? [[null]] : []) }, sql: 'xp_cmdshell' };
      }
      if (name === 'xp_dirtree' || name === 'xp_fileexist' || name === 'xp_subdirs') { this.dns(String(argv[0] ?? ''), 'xp_dirtree', true, 'smb'); this.oob.push({ type: 'smb', host: String(argv[0] ?? ''), via: name }); return { set: { cols: ['subdirectory', 'depth'], rows: [] }, sql: name }; }
      throw new SqlError('nosp', { kind: 'raw', msg: `Could not find stored procedure '${t[k]?.v}'.`, at: t[k]?.s });
    }
    return null;
  }
  run1(sqlText, o) { const tokens = sig(tokenize(sqlText, this.d)); let last = { set: null }; for (const st of this.splitStatements(tokens, sqlText)) last = this.execStatement(st, sqlText, o); return last; }
  evalConcat(a, sql, o) { const ev = this.translate([wordTok('SELECT', a[0]), ...a], sql, o, {}); try { return this.db.exec(ev.sql)[0].values[0][0]; } catch (e) { e.tr = ev; throw e; } }
  shell(cmd) {
    const c = cmd.trim().toLowerCase();
    if (!this.opts.shellOut) return ['(salida simulada: este lab no ejecuta comandos reales)'];
    return this.opts.shellOut[c] || this.opts.shellOut[c.split(/\s+/)[0]] || [`'${cmd.trim().split(/\s+/)[0]}' is not recognized as an internal or external command,`, 'operable program or batch file.'];
  }

  /* ---------- sentencias propias de PostgreSQL ---------- */
  pgStatement(t, sql, o) {
    const w = lc(t[0].v);
    if (w === 'copy') {
      const prog = t.findIndex(x => isW(x, 'program')), to = t.findIndex(x => isW(x, 'to')), from = t.findIndex(x => isW(x, 'from'));
      const needSuper = () => { if (!this.opts.superuser) throw new SqlError('perm', { kind: 'raw', msg: 'ERROR:  permission denied to COPY to or from an external program\nDETAIL:  Only roles with privileges of the "pg_execute_server_program" role may COPY to or from an external program.\nHINT:  Anyone can COPY to stdout or from stdin. psql\'s \\copy command also works for anyone.', at: t[0].s }); };
      if (prog > 0 && from > 0 && from < prog) {
        needSuper(); const table = t[1].v, cmd = t[prog + 1]?.val ?? ''; const lines = this.shell(cmd);
        this.db.run(`INSERT INTO ${this.ns}.${table} VALUES ${lines.map(() => '(?)').join(',')}`, lines);
        return { set: null, sql: 'COPY', affected: lines.length };
      }
      if (to > 0 && isP(t[1], '(')) {
        if (!this.opts.superuser) throw new SqlError('perm', { kind: 'raw', msg: 'ERROR:  permission denied to COPY to or from a file\nDETAIL:  Only roles with privileges of the "pg_write_server_files" role may COPY to a file.', at: t[0].s });
        const e = matchParen(t, 1); const r = this.execStatement(t.slice(2, e), sql, o); const path = t[e + 2]?.val; const text = (r.set?.rows || []).map(x => x.join('\t')).join('\n') + '\n';
        this.fs.set(path, text); this.written.push({ path, text }); return { set: null, sql: 'COPY' };
      }
    }
    if (w === 'set' || w === 'show') return { set: null, sql: w };
    return null;
  }

  /* ---------- errores con formato de cada motor ---------- */
  mapError(e, sqlText) {
    const d = this.d; let msg = String(e.message || e);
    if (e.name === 'SqlError') return this.mapSqlError(e, sqlText);
    if (msg.startsWith('\u0001')) return { message: msg.slice(1), raw: msg.slice(1), code: 0, custom: true };
    const tr = e.tr;
    let m;
    if (d === 'sqlite') return { message: msg, raw: msg };
    const near = () => { // texto original a partir del token ofensivo
      if (/incomplete input/.test(msg) || !(m = /near "(.*)": syntax error/s.exec(msg))) return { tok: null, s: sqlText.length };
      const want = m[1], hits = (tr?.toks || []).filter(x => lc(x.text) === lc(want));
      const h = hits[hits.length - 1];
      return { tok: want, s: h ? h.s : Math.max(0, sqlText.lastIndexOf(want)) };
    };
    if (/syntax error|incomplete input|unrecognized token|near ".*"/.test(msg)) { const n = near(); return this.syntaxError(sqlText, n.s, n.tok); }
    if ((m = /no such column: (.+)/.exec(msg))) { const col = m[1].replace(/^.*\./, ''); return this.fmt({ mysql: `Unknown column '${m[1]}' in '${this.clauseOf(tr, col)}'`, postgres: `ERROR:  column "${col}" does not exist\nLINE 1: ${sqlText.slice(0, 120)}\n        ^`, mssql: `Invalid column name '${col}'.`, oracle: `ORA-00904: "${col.toUpperCase()}": invalid identifier` }[d], 1054, '42S22'); }
    if ((m = /no such table: (.+)/.exec(msg))) { const tb = m[1].replace(/^.*\./, ''); return this.fmt({ mysql: `Table '${this.dbName}.${tb}' doesn't exist`, postgres: `ERROR:  relation "${tb}" does not exist\nLINE 1: ...`, mssql: `Invalid object name '${tb}'.`, oracle: 'ORA-00942: table or view does not exist' }[d], 1146, '42S02'); }
    if ((m = /no such function: (.+)/.exec(msg))) return this.fmt({ mysql: `FUNCTION ${this.dbName}.${m[1].toLowerCase()} does not exist`, postgres: `ERROR:  function ${m[1].toLowerCase()}(unknown) does not exist\nHINT:  No function matches the given name and argument types. You might need to add explicit type casts.`, mssql: `'${m[1]}' is not a recognized built-in function name.`, oracle: `ORA-00904: "${m[1].toUpperCase()}": invalid identifier` }[d], 1305, '42000');
    if ((m = /wrong number of arguments to function (\w+)/.exec(msg))) return this.fmt({ mysql: `Incorrect parameter count in the call to native function '${m[1]}'`, postgres: `ERROR:  function ${m[1]} does not exist`, mssql: `The ${m[1]} function requires different arguments.`, oracle: 'ORA-00909: invalid number of arguments' }[d], 1582, '42000');
    if (/SELECTs to the left and right of (UNION|INTERSECT|EXCEPT)/.test(msg) || /do not have the same number of result columns/.test(msg)) return this.fmt({ mysql: 'The used SELECT statements have a different number of columns', postgres: 'ERROR:  each UNION query must have the same number of columns\nLINE 1: ...', mssql: 'All queries combined using a UNION, INTERSECT or EXCEPT operator must have an equal number of expressions in their target lists.', oracle: 'ORA-01789: query block has incorrect number of result columns' }[d], 1222, '21000');
    if ((m = /(\d+)(?:st|nd|rd|th) (ORDER|GROUP) BY term out of range - should be between 1 and (\d+)/.exec(msg))) {
      const toks = tr?.toks || [], idx = toks.findIndex((x, i) => lc(x.text) === 'by' && lc(toks[i - 1]?.text) === m[2].toLowerCase()), n = toks.slice(idx + 1).find(x => /^\d+$/.test(x.text) && +x.text > +m[3])?.text || m[1];
      const ord = m[2] === 'ORDER';
      return this.fmt({ mysql: `Unknown column '${n}' in '${ord ? 'order clause' : 'group statement'}'`, postgres: `ERROR:  ${ord ? 'ORDER' : 'GROUP'} BY position ${n} is not in select list\nLINE 1: ...`, mssql: ord ? `The ORDER BY position number ${n} is out of range of the number of items in the select list.` : `The GROUP BY position number ${n} is out of range.`, oracle: ord ? 'ORA-01785: ORDER BY item must be the number of a SELECT-list expression' : 'ORA-00979: not a GROUP BY expression' }[d], 1054, '42S22');
    }
    if ((m = /UNIQUE constraint failed: (.+)/.exec(msg))) return this.fmt({ mysql: `Duplicate entry for key '${m[1].replace(/^.*\./, '')}'`, postgres: `ERROR:  duplicate key value violates unique constraint "${m[1].replace('.', '_')}_key"`, mssql: `Violation of UNIQUE KEY constraint. Cannot insert duplicate key in object 'dbo.${m[1].split('.')[0]}'.`, oracle: 'ORA-00001: unique constraint violated' }[d], 1062, '23000');
    if (/ambiguous column name: (.+)/.test(msg)) { const c = /ambiguous column name: (.+)/.exec(msg)[1]; return this.fmt({ mysql: `Column '${c}' in field list is ambiguous`, postgres: `ERROR:  column reference "${c}" is ambiguous`, mssql: `Ambiguous column name '${c}'.`, oracle: `ORA-00918: column ambiguously defined` }[d], 1052, '23000'); }
    if (/misuse of aggregate/.test(msg)) return this.fmt({ mysql: 'Invalid use of group function', postgres: 'ERROR:  aggregate functions are not allowed in WHERE', mssql: 'An aggregate may not appear in the WHERE clause unless it is in a subquery contained in a HAVING clause or a select list, and the column being aggregated is an outer reference.', oracle: 'ORA-00934: group function is not allowed here' }[d], 1111, 'HY000');
    if (/more than one row|subquery returned/.test(msg)) return this.fmt({ mysql: 'Subquery returns more than 1 row', postgres: 'ERROR:  more than one row returned by a subquery used as an expression', mssql: 'Subquery returned more than 1 value. This is not permitted when the subquery follows =, !=, <, <= , >, >= or when the subquery is used as an expression.', oracle: 'ORA-01427: single-row subquery returns more than one row' }[d], 1242, '21000');
    return { message: msg, raw: msg };
  }
  clauseOf(tr, col) {
    if (!tr) return 'where clause'; const toks = tr.toks.map(x => lc(x.text)); const ix = toks.lastIndexOf(lc(col));
    const kws = { where: 'where clause', having: 'having clause', by: 'order clause', select: 'field list', on: 'on clause', set: 'field list' }; let cl = 'field list', dd = 0;
    for (let i = ix; i >= 0; i--) { if (toks[i] === ')') dd++; if (toks[i] === '(') dd--; if (dd <= 0 && kws[toks[i]]) { cl = kws[toks[i]]; break; } }
    return cl;
  }
  fmt(message, code = 0, state = '') { return { message, raw: message, code, state }; }
  syntaxError(sqlText, s, tok) {
    const d = this.d, rest = sqlText.slice(s), end = tok == null;
    if (d === 'mysql') return this.fmt(`You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '${rest}' at line 1`, 1064, '42000');
    if (d === 'postgres') { const lineTxt = sqlText.replace(/\s+/g, ' '); return this.fmt(end ? `ERROR:  syntax error at end of input\nLINE 1: ${lineTxt}\n${' '.repeat(8 + lineTxt.length)}^` : `ERROR:  syntax error at or near "${tok}"\nLINE 1: ${lineTxt}\n${' '.repeat(8 + Math.min(s, lineTxt.length))}^`, 0, '42601'); }
    if (d === 'mssql') return this.fmt(end ? 'Incorrect syntax near the keyword or end of statement.' : `Incorrect syntax near '${tok}'.`, 102, '42000');
    if (d === 'oracle') { const open = (sqlText.match(/\(/g) || []).length, close = (sqlText.match(/\)/g) || []).length; return this.fmt(open > close ? 'ORA-00907: missing right parenthesis' : end ? 'ORA-00936: missing expression' : 'ORA-00933: SQL command not properly ended', 933, '42000'); }
    return this.fmt(`near "${tok}": syntax error`);
  }
  mapSqlError(e, sqlText) {
    const d = this.d;
    switch (e.kind) {
      case 'unterminated-string': {
        const s = e.at; const rest = sqlText.slice(s);
        return this.fmt({ mysql: `You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '${rest}' at line 1`, postgres: `ERROR:  unterminated quoted string at or near "${rest}"\nLINE 1: ${sqlText.replace(/\s+/g, ' ')}\n        ${' '.repeat(Math.min(s, 80))}^`, mssql: `Unclosed quotation mark after the character string '${rest.slice(1)}'.`, oracle: 'ORA-01756: quoted string not properly terminated', sqlite: 'unrecognized token' }[d], 1064, '42000');
      }
      case 'unterminated-qid': return this.fmt({ postgres: `ERROR:  unterminated quoted identifier at or near "${sqlText.slice(e.at)}"`, oracle: 'ORA-01740: missing double quote in identifier', mssql: `Unclosed quotation mark after the character string '${sqlText.slice(e.at + 1)}'.` }[d] || 'unterminated identifier');
      case 'unterminated-comment': return this.fmt({ mysql: `You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '${sqlText.slice(e.at)}' at line 1`, postgres: 'ERROR:  unterminated /* comment at or near "' + sqlText.slice(e.at) + '"', mssql: 'Unclosed comment.' + ' Incorrect syntax near \'' + sqlText.slice(e.at, e.at + 2) + "'.", oracle: 'ORA-01742: comment not terminated properly' }[d] || 'unterminated comment');
      case 'syntax': return this.syntaxError(sqlText, e.at, e.tok);
      case 'oracle-911': return this.fmt('ORA-00911: invalid character', 911);
      case 'oracle-923': return this.fmt('ORA-00923: FROM keyword not found where expected', 923);
      case 'oracle-933': return this.fmt('ORA-00933: SQL command not properly ended', 933);
      case 'pg-type': return this.fmt(e.msg + `\nLINE 1: ${sqlText.replace(/\s+/g, ' ').slice(0, 160)}`, 0, '42804');
      case 'raw': return this.fmt(e.msg);
      case 'no-table': return this.fmt({ mysql: `Table '${this.dbName}.${e.name}' doesn't exist`, postgres: `ERROR:  relation "${e.name}" does not exist`, mssql: `Invalid object name '${e.name}'.`, oracle: 'ORA-00942: table or view does not exist' }[d], 1146);
      case 'no-function': return this.fmt({ mysql: `FUNCTION ${this.dbName}.${e.name} does not exist`, postgres: `ERROR:  function ${e.name}() does not exist`, mssql: `'${e.name}' is not a recognized built-in function name.`, oracle: `ORA-00904: "${e.name.toUpperCase()}": invalid identifier` }[d], 1305);
      case 'empty': return this.fmt({ mysql: 'Query was empty', postgres: 'ERROR:  empty query', mssql: 'Incorrect syntax near \'\'.', oracle: 'ORA-00900: invalid SQL statement' }[d]);
      default: return this.fmt(e.message);
    }
  }
}

/* SHA-1 mínimo (para SHA1() de MySQL) */
function sha1(str) {
  const b = utf8(str), l = b.length, pad = new Uint8Array(((l + 8) >> 6 << 6) + 64); pad.set(b); pad[l] = 0x80;
  const dv = new DataView(pad.buffer); dv.setUint32(pad.length - 4, l * 8, false); dv.setUint32(pad.length - 8, Math.floor(l / 536870912), false);
  let [h0, h1, h2, h3, h4] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const rol = (x, n) => (x << n) | (x >>> (32 - n));
  for (let o = 0; o < pad.length; o += 64) {
    const w = new Int32Array(80); for (let i = 0; i < 16; i++) w[i] = dv.getInt32(o + i * 4, false);
    for (let i = 16; i < 80; i++) w[i] = rol(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let [a, b2, c, d, e] = [h0, h1, h2, h3, h4];
    for (let i = 0; i < 80; i++) { const [f, k] = i < 20 ? [(b2 & c) | (~b2 & d), 0x5a827999] : i < 40 ? [b2 ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b2 & c) | (b2 & d) | (c & d), 0x8f1bbcdc] : [b2 ^ c ^ d, 0xca62c1d6]; const t = (rol(a, 5) + f + e + k + w[i]) | 0; e = d; d = c; c = rol(b2, 30); b2 = a; a = t; }
    h0 = (h0 + a) | 0; h1 = (h1 + b2) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  return [h0, h1, h2, h3, h4].map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
