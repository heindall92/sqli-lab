/* Cliente de pruebas: resuelve los retos hablando con el sitio simulado como lo haría una persona (cookies y redirecciones incluidas). */
import * as E from '../../src/engine/index.js';

export function atacante(SQL, c, k) {
  const site = c.site ? new E.Site(SQL, c.site, { level: k, id: c.id }) : null;
  const jar = {}, sql = [], oob = []; let informe = null, peticiones = 0;
  const enc = o => Object.entries(o || {}).map(([a, b]) => `${E.urlEncode(a)}=${E.urlEncode(b)}`).join('&');
  const enviar = raw => { peticiones++; const r = E.serve(site, E.fixLength(raw)); sql.push(...r.sql); oob.push(...(r.oob || [])); for (const [n, v] of r.headers) if (/^set-cookie$/i.test(n)) { const m = /^([^=;\s]+)=([^;]*)/.exec(v); jar[m[1]] = m[2]; } return r; };
  const req = (method, url, headers = {}, body = '') => {
    const h = { ...headers }; if (Object.keys(jar).length && !Object.keys(h).some(x => /^cookie$/i.test(x))) h.Cookie = Object.entries(jar).map(x => x.join('=')).join('; ');
    if (body && !Object.keys(h).some(x => /^content-type$/i.test(x))) h['Content-Type'] = 'application/x-www-form-urlencoded';
    const r = enviar(E.buildRaw({ method, url, host: site.host, headers: Object.entries(h), body }));
    const loc = r.status === 302 && r.headers.find(x => x[0] === 'Location')?.[1]; return loc ? req('GET', loc) : r;
  };
  const h = {
    site, jar, sql, oob, enviar,
    get: (p, q, hd) => req('GET', p + (q ? '?' + enc(q) : ''), hd), post: (p, b, hd) => req('POST', p, hd, enc(b)),
    has(r, t) { if (!String(r.body ?? r).includes(t)) throw new Error(`${c.id}/${k}: la respuesta no contiene «${t}»`); return r; },
    no(r) { if (String(r.body ?? r).includes(E.flagOf(c.id, k))) throw new Error(`${c.id}/${k}: la flag no debería salir aquí`); return r; },
    is(r, s) { if (r.status !== s) throw new Error(`${c.id}/${k}: esperaba ${s} y llegó ${r.status}`); return r; },
    report(a) { return (informe = c.report.check(a, k, { SQL })); },
    sqlmap(linea) { const s = E.sqlmap(linea, { host: site.host, send: enviar, cookies: jar }); return s.lines.map(l => l.t).join('\n'); },
    get informe() { return informe; }, get peticiones() { return peticiones; },
  };
  return h;
}
export function resolver(SQL, c, k) {
  const h = atacante(SQL, c, k), out = c.solve[k](h), flag = E.flagOf(c.id, k);
  const texto = String(out?.body ?? out ?? '');
  return { ok: !!(h.informe?.ok) || texto.includes(flag), h, out: texto, informe: h.informe };
}
