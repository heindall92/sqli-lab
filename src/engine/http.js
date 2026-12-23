/* SQLi Lab · capa HTTP simulada: petición en texto plano (como en Burp), servidor de cada reto y respuesta con tiempo.
   Todo ocurre en memoria: no hay sockets, no hay red. */
import { urlDecode, esc, FLAG_RE, rng, fnv, flagOf } from './util.js';
import { Backend } from './backend.js';

export const CRLF = '\r\n';

/* ---------- petición ---------- */
export function parseRequest(raw) {
  const text = String(raw).replace(/\r\n/g, '\n');
  const cut = text.indexOf('\n\n'), head = cut < 0 ? text : text.slice(0, cut), body = cut < 0 ? '' : text.slice(cut + 2);
  const lines = head.split('\n'), rl = /^([A-Za-z]+)\s+(\S+)(?:\s+(HTTP\/[\d.]+))?\s*$/.exec(lines[0] || '');
  if (!rl) return { error: 'Línea de petición no válida. Formato: MÉTODO /ruta?param=valor HTTP/1.1' };
  const headers = []; for (const l of lines.slice(1)) { const m = /^([^:\s]+):\s*(.*)$/.exec(l); if (m) headers.push([m[1], m[2]]); }
  const h = n => (headers.find(x => x[0].toLowerCase() === n) || [])[1];
  let target = rl[2]; const hash = target.indexOf('#'); if (hash >= 0) target = target.slice(0, hash);   // el fragmento nunca llega al servidor
  const q = target.indexOf('?'), path = urlDecodePath(q < 0 ? target : target.slice(0, q)), qs = q < 0 ? '' : target.slice(q + 1);
  const cookies = {}; for (const c of String(h('cookie') || '').split(/;\s*/)) { const i = c.indexOf('='); if (i > 0) cookies[c.slice(0, i).trim()] = c.slice(i + 1); }
  const req = { method: rl[1].toUpperCase(), target: rl[2], path, qs, version: rl[3] || 'HTTP/1.1', headers, host: h('host') || '', cookies, body, get: parseForm(qs), ct: String(h('content-type') || '').toLowerCase() };
  req.post = /x-www-form-urlencoded/.test(req.ct) || (!req.ct && req.method === 'POST' && body && !/^\s*[{[<]/.test(body)) ? parseForm(body.trim()) : {};
  if (/json/.test(req.ct)) { try { req.json = JSON.parse(body); } catch { req.jsonError = true; } }
  req.header = n => h(String(n).toLowerCase());
  return req;
}
const urlDecodePath = p => urlDecode(p, false);
export function parseForm(s) {
  const o = {}; for (const part of String(s).split('&')) { if (!part) continue; const i = part.indexOf('='), k = urlDecode(i < 0 ? part : part.slice(0, i)), v = i < 0 ? '' : urlDecode(part.slice(i + 1)); if (!(k in o)) o[k] = v; } return o;
}
export function buildRaw({ method = 'GET', url, host, headers = [], body = '' }) {
  const hs = headers.slice();
  const has = n => hs.some(x => x[0].toLowerCase() === n);
  if (!has('host')) hs.unshift(['Host', host]);
  if (!has('user-agent')) hs.push(['User-Agent', 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0']);
  if (!has('accept')) hs.push(['Accept', 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8']);
  if (body && !has('content-length')) hs.push(['Content-Length', String(new TextEncoder().encode(body).length)]);
  return `${method} ${url} HTTP/1.1\n${hs.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${body}`;
}
export const fixLength = raw => { const r = parseRequest(raw); if (r.error || !r.body) return raw; const n = new TextEncoder().encode(r.body).length; return /^content-length:/im.test(raw) ? raw.replace(/^(content-length:\s*)\d+/im, `$1${n}`) : raw; };

/* ---------- sitio ---------- */
const STATUS = { 200: 'OK', 302: 'Found', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 500: 'Internal Server Error', 504: 'Gateway Time-out' };
const ERR_PREFIX = {
  mysql: m => `<br /><b>Fatal error</b>:  Uncaught mysqli_sql_exception: ${esc(m)} in /var/www/html/app.php:14\nStack trace:\n#0 /var/www/html/app.php(14): mysqli-&gt;query()\n#1 {main}\n  thrown in <b>/var/www/html/app.php</b> on line <b>14</b><br />`,
  postgres: m => `<br /><b>Warning</b>:  pg_query(): Query failed: ${esc(m)} in <b>/var/www/html/app.php</b> on line <b>14</b><br />`,
  mssql: m => `<h2>Server Error in '/' Application.</h2><pre>System.Data.SqlClient.SqlException (0x80131904): ${esc(m)}\n   at System.Data.SqlClient.SqlConnection.OnError(SqlException exception, Boolean breakConnection)\n   at App.Data.Query(String sql) in C:\\inetpub\\wwwroot\\App_Code\\Data.cs:line 31</pre>`,
  oracle: m => `<br /><b>Warning</b>:  oci_execute(): ${esc(m)} in <b>/var/www/html/app.php</b> on line <b>14</b><br />`,
  sqlite: m => `<br /><b>Warning</b>:  SQLite3::query(): ${esc(m)} in <b>/var/www/html/app.php</b> on line <b>14</b><br />`,
};
export const SITE_CSS = '';  // el CSS del sitio simulado vive en la hoja de estilos del lab (.site)

export class Site {
  constructor(SQL, def, { level = 'u', id }) {
    this.SQL = SQL; this.def = def; this.level = level; this.id = id; this.host = def.host; this.rand = rng(def.host + level);
    this.F = flagOf(id, level === 'r' ? 'r' : 'u');
    const dbSpec = typeof def.db === 'function' ? def.db(this.F, level) : def.db;
    this.backend = new Backend(SQL, { dialect: def.dbms, dbName: def.dbName || 'appdb', ...dbSpec, opts: { ...(dbSpec.opts || {}), ...(def.opts || {}) } });
    this.sqlLog = []; this.state = {};
    def.setup && def.setup(this);
  }
  reset() { this.backend.reset(); this.sqlLog = []; this.state = {}; this.def.setup && this.def.setup(this); }
  /* Ejecuta una petición ya parseada. Devuelve {status, headers, body, ms, sql[]} */
  handle(req) {
    const t0 = this.backend.delay; this.sqlLog = [];
    const ctx = this.makeCtx(req);
    let res;
    try {
      if (req.error) res = { status: 400, body: page(this.def.title || this.host, '<h1>400 Bad Request</h1>') };
      else if (req.host && this.host && req.host.split(':')[0] !== this.host) res = { status: 404, body: page('404', `<h1>404</h1><p>Host desconocido: ${esc(req.host)}</p>`) };
      else {
        const route = (this.def.pages || {})[req.path] || (this.def.pages || {})[req.path.replace(/\/+$/, '') || '/'];
        const out = route ? route(ctx) : null;
        res = out == null ? { status: 404, body: page('404', `<h1>404 Not Found</h1><p>${esc(req.path)}</p>`) } : out;
      }
    } catch (e) { res = { status: 500, body: page('500', `<h1>500</h1><pre>${esc(String(e.message || e))}</pre>`) }; }
    if (typeof res === 'string') res = { status: 200, body: res };
    const delay = this.backend.delay - t0, jitter = Math.round(this.rand() * 14);
    let ms = 22 + jitter + Math.round(delay), status = res.status || 200;
    if (ms > 30000) { ms = 30000; status = 504; res = { status: 504, body: page('504', '<h1>504 Gateway Time-out</h1><p>El servidor upstream no respondió a tiempo.</p>') }; }
    const headers = [['HTTP', ''], ['Server', this.def.server || 'Apache/2.4.58 (Ubuntu)'], ['Content-Type', (res.headers && res.headers['Content-Type']) || 'text/html; charset=UTF-8'], ...(ctx.setCookies.map(c => ['Set-Cookie', c])), ...Object.entries(res.headers || {}).filter(([k]) => k !== 'Content-Type')];
    const body = res.body ?? '';
    const found = [...String(body).matchAll(FLAG_RE)].map(m => m[0]);
    return { status, statusText: STATUS[status] || '', headers: headers.slice(1), body, ms, sql: this.sqlLog.slice(), oob: ctx.oob, flags: found, backendDelay: delay };
  }
  makeCtx(req) {
    const site = this, level = this.level, be = this.backend, d = this.def.dbms;
    const ctx = {
      req, level, site, setCookies: [], oob: [], esc, page: (title, inner) => page(site.def.title || site.host, inner, title, site.def),
      get: n => (n in req.get ? req.get[n] : undefined), post: n => (n in req.post ? req.post[n] : undefined),
      param: n => (n in req.get ? req.get[n] : n in req.post ? req.post[n] : undefined),
      cookie: n => req.cookies[n], header: n => req.header(n), jsonBody: () => req.json,
      setCookie: (k, v, extra = 'Path=/; HttpOnly') => ctx.setCookies.push(`${k}=${v}; ${extra}`),
      flag: k => site.def.flags?.[k],
      /* Consulta vulnerable (la cadena ya viene construida por la página). typeHint ayuda a los motores estrictos. */
      q(sql, o = {}) { site.sqlLog.push(sql); const r = be.run(sql, o); ctx.oob.push(...r.oob); return r; },
      /* Consulta segura: valores escapados con la regla de cada motor (equivale a una sentencia preparada) */
      lit: v => (typeof v === 'number' && Number.isFinite(v) ? String(v) : "'" + String(v ?? '').replace(d === 'mysql' ? /[\\']/g : /'/g, m => (m === '\\' ? '\\\\' : d === 'mysql' ? "\\'" : "''")) + "'"),
      safe(tpl, params = [], o = {}) { let i = 0; const sql = tpl.replace(/\?/g, () => ctx.lit(params[i++])); return ctx.q(sql, o); },
      table: (cols, rows, cls = 'tbl') => `<table class="${cls}"><thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
      /* Error SQL tal y como lo mostraría una aplicación con display_errors activo */
      dbError: r => (site.def.hideErrors ? '<p class="err">Ha ocurrido un error interno. Inténtalo de nuevo.</p>' : `<div class="phperr">${ERR_PREFIX[d](r.error.message)}</div>`),
      redirect: (to, extra) => ({ status: 302, headers: { Location: to, ...(extra || {}) }, body: '' }),
      json: (o, status = 200) => ({ status, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }),
    };
    return ctx;
  }
}

/* Plantilla común de las páginas simuladas. Solo HTML estructural: el visor del lab lo sanea antes de pintarlo. */
export function page(siteName, inner, title, def = {}) {
  const nav = (def.nav || []).map(([h, t]) => `<a href="${esc(h)}">${esc(t)}</a>`).join('');
  return `<!doctype html><html><head><title>${esc(title ? title + ' · ' + siteName : siteName)}</title></head><body><header class="sbar"><b class="brand">${esc(siteName)}</b><nav>${nav}</nav></header><main>${inner}</main><footer>© ${esc(siteName)} · entorno de práctica ficticio</footer></body></html>`;
}

/* ---------- servir texto en bruto y formatear la respuesta ---------- */
export function serve(site, raw) {
  const req = parseRequest(raw);
  const r = site.handle(req);
  const head = `HTTP/1.1 ${r.status} ${r.statusText}\n${[...r.headers, ['Content-Length', String(new TextEncoder().encode(r.body).length)], ['Connection', 'close']].map(([k, v]) => `${k}: ${v}`).join('\n')}`;
  return { ...r, req, raw: `${head}\n\n${r.body}`, head, len: new TextEncoder().encode(r.body).length };
}
