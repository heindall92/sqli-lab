/* SQLi Lab · entreno: el juez de los ejercicios y el asistente «qué falta, qué estorba».
   El juez monta la consulta, la ejecuta en el motor del lab y mira el resultado. El asistente solo lee: descompone la consulta con el
   mismo analizador léxico del motor y no ejecuta nada, así que puede equivocarse; quien decide es el juez. */
import { L, urlDecode } from './util.js';
import { tokenize, sig } from './tokenizer.js';
import { Backend, dialectName } from './backend.js';
import { CH_TABLAS } from './chuleta.js';
import { FILTROS, DR_ALT } from './drills.js';

const HUECO = '{{}}';
const fill = (q, v) => q.replace(HUECO, () => v);
const TIPOS = { nombre: 'text', precio: 'int', login: 'text', clave: 'text' };
const colsDe = q => q.slice(7, q.search(/\sfrom\s/i)).split(',').map(s => s.trim());

/* Lo que le pasa a tu entrada antes de llegar a la consulta: { P, bloqueado, cortado } */
export function preparar(x, entrada) {
  let P = String(entrada), cortado = '';
  if (x.url) { const i = P.search(/[#&]/); if (i >= 0) { cortado = P.slice(i); P = P.slice(0, i); } P = urlDecode(P); }
  if (x.fil) { const f = FILTROS[x.fil][0](P); if (f == null) return { P, bloqueado: true, cortado }; return { P: f, antes: P, cortado }; }
  return { P, antes: P, cortado };
}
/* Código que se enseña en el ejercicio */
export function codigo(x) {
  if (x.fix) return x.code;
  const pre = x.url ? '// GET /buscar?q=   lo que escribes va aquí, sin codificar\n' : '';
  return `${pre}${x.fil ? FILTROS[x.fil][1] + '\n' : ''}${x.q.replace(HUECO, () => '$dato')}`;
}

const lanzar = (SQL, x, tablas, sql) => {
  const b = new Backend(SQL, { dialect: x.m, tables: tablas, opts: { networkAcl: true } });
  const r = b.run(sql, { typeHint: colsDe(x.q).map(c => TIPOS[c] || 'text') }); b.db.close(); return r;
};
const txt = v => (v == null ? 'NULL' : String(v));
/* ¿Se cumple la condición sobre este resultado? */
export function cumple(e, r) {
  if (e.bad) return !r.ok;
  if (e.err) return !r.ok && r.error.message.includes(e.err);
  if (!r.ok) return false;
  if (e.ms) return r.delayMs >= e.ms;
  if (e.v) return r.rows.some(f => f.some(c => txt(c).includes(e.v)));
  if (e.top) return !!r.rows[0] && r.rows[0].some(c => txt(c) === e.top);
  if (e.re) return !!r.rows[0] && r.rows[0].some(c => e.re.test(txt(c)));
  if (e.is) return r.rows.length === 1 && txt(r.rows[0][0]) === e.is;
  if (e.min) return r.rows.length >= e.min;
  return r.rows.length === e.n;
}
const aMano = (x, P) => { const v = x.e.v || x.e.top || (x.e.err || '').replace(/^[~"']|["']$/g, ''); return !x.lit && !x.e.lit && !x.e.bad && v && !/[ :]~?$/.test(v) && P.toLowerCase().includes(v.toLowerCase()); };

/* Ejecuta un ejercicio de ataque → { ok, sql, r, msg } */
export function juzgar(SQL, x, entrada) {
  if (x.fix) return juzgarFix(SQL, x, entrada);
  const p = preparar(x, entrada);
  if (p.bloqueado) return { ok: false, blocked: true, sql: '', r: null, msg: L('El filtro ha bloqueado la petición: no ha llegado al motor.', 'The filter blocked the request: it never reached the engine.') };
  const sql = fill(x.q, p.P), r = lanzar(SQL, x, CH_TABLAS, sql);
  const out = (ok, es, en) => ({ ok, sql, r, msg: L(es, en) });
  if (!cumple(x.e, r)) return out(false, r.ok ? 'La consulta se ejecuta, pero el resultado no es el que se pide.' : 'El motor devuelve un error.', r.ok ? 'The query runs, but the result is not the one requested.' : 'The engine returns an error.');
  if (aMano(x, p.P)) return out(false, 'Has escrito el dato tú. Tiene que salir de la base de datos.', 'You typed the value yourself. It has to come from the database.');
  if (x.has && !x.has.test(String(entrada))) return out(false, 'El resultado cuadra, pero no por el camino que pide el enunciado. Vuelve a leerlo.', 'The result matches, but not by the route the exercise asks for. Read it again.');
  if (x.e.alt && cumple(x.e, lanzar(SQL, x, DR_ALT, sql))) return out(false, 'Con otros datos en la tabla la respuesta sería la misma: tu condición no pregunta por el dato.', 'With other data in the table the answer would be the same: your condition does not ask about the data.');
  return out(true, 'Resuelto.', 'Solved.');
}

/* ---------- ejercicios de defensa ---------- */
const HUECOS = { mysql: /\?/g, sqlite: /\?/g, postgres: /\$(\d+)/g, mssql: /@\w+/g, oracle: /:\w+/g };
const cita = (m, v) => (/^\d+$/.test(v) ? v : `'${(m === 'mysql' ? v.replace(/\\/g, '\\\\') : v).replace(/'/g, "''")}'`);
/* Sustituye los huecos como haría el conector: solo fuera de las cadenas y siempre como dato. */
export function enlazar(m, sql, vals) {
  let n = 0;
  const poner = t => t.replace(HUECOS[m], (h, k) => { const v = vals[m === 'postgres' ? +k - 1 : n]; n++; return v === undefined ? h : cita(m, String(v)); });
  const out = sql.split(/('(?:[^']|'')*')/).map((t, i) => (i % 2 ? t : poner(t))).join('');
  return { sql: out, n, enCadena: (sql.match(/'(?:[^']|'')*'/g) || []).some(c => c.match(HUECOS[m])) };
}
function juzgarFix(SQL, x, entrada) {
  const s = String(entrada).trim().replace(/;$/, ''), log = [], no = (es, en) => ({ ok: false, log, msg: L(es, en) });
  if (x.fix === 're') {
    const cuerpo = s.replace(/^\/(.*)\/[a-z]*$/, '$1'); let re;
    if (cuerpo.length > 120) return no('Demasiado larga para lo que se pide.', 'Too long for what is asked.');
    try { re = new RegExp(cuerpo); } catch { return no('Esa expresión regular no es válida.', 'That regular expression is not valid.'); }
    for (const [lista, debe] of [[x.si, true], [x.no, false]]) for (const v of lista) { const pasa = re.test(v); log.push({ v, pasa, bien: pasa === debe, debe }); }
    if (log.some(l => l.debe && !l.bien)) return no('Rechaza valores normales.', 'It rejects normal values.');
    if (log.some(l => !l.bien)) return no('Deja pasar algo que no debe.', 'It lets through something it should not.');
    return { ok: true, log, msg: L('Resuelto.', 'Solved.') };
  }
  if (x.fix === 'grant') {
    const t = s.replace(/[`"]/g, '').replace(/\s+/g, ' ');
    if (!/^grant /i.test(t)) return no('Empieza por GRANT.', 'Start with GRANT.');
    if (/\ball\b/i.test(t) || /\*/.test(t)) return no('Sigue siendo demasiado: ni ALL ni asteriscos.', 'Still too much: no ALL and no asterisks.');
    if (/insert|update|delete|drop|create|alter|file|execute|grant option/i.test(t)) return no('El catálogo no escribe: sobra algún permiso.', 'The catalogue does not write: some privilege is not needed.');
    if (/usuarios/i.test(t)) return no('El catálogo no necesita leer usuarios.', 'The catalogue does not need to read usuarios.');
    return /^grant select(?: ?\((?:id|nombre|precio)(?:, ?(?:id|nombre|precio))*\))? on (?:table )?(?:\w+\.)?productos to '?webapp'?(?:@'?[\w.%]+'?)?$/i.test(t) ? { ok: true, log, msg: L('Resuelto.', 'Solved.') } : no('La forma es: GRANT permiso ON tabla TO usuario.', 'The form is: GRANT privilege ON table TO user.');
  }
  if (/\$(?!\d)\w+|\$\{|["'`]\s*[.+]\s*\$?\w/.test(s)) return no('Sigues pegando el dato dentro del texto de la consulta.', 'You are still pasting the value into the query text.');
  const esperado = x.casos[0][0].length;
  for (const [vals, filas] of x.casos) {
    const b = enlazar(x.m, s, vals);
    if (b.n < esperado) return no(b.enCadena ? 'El hueco está entre comillas, así que es texto y no un parámetro.' : 'Falta el hueco donde irá el dato.', b.enCadena ? 'The slot is inside quotes, so it is text and not a parameter.' : 'The slot where the value goes is missing.');
    if (b.n > esperado) return no('Hay más huecos que datos.', 'There are more slots than values.');
    const bk = new Backend(SQL, { dialect: x.m, tables: CH_TABLAS }), r = bk.run(b.sql); bk.db.close();
    const n = r.ok ? r.rows.length : -1; log.push({ v: vals.join('  ·  '), n, bien: n === filas, debe: filas > 0, err: r.ok ? '' : r.error.message });
  }
  const mal = log.find(l => !l.bien);
  if (!mal) return { ok: true, log, msg: L('Resuelto.', 'Solved.') };
  return mal.n < 0 ? no('El motor no entiende la consulta: mira el error.', 'The engine does not understand the query: check the error.') : mal.debe ? no('Con datos normales no devuelve lo que debe.', 'With normal data it does not return what it should.') : no('Un ataque todavía devuelve filas.', 'An attack still returns rows.');
}

/* ---------- asistente ---------- */
/* Analiza sin fallar: si algo queda sin cerrar, el resto es un único trozo «open». */
function leer(sql, d) {
  try { return tokenize(sql, d); } catch (e) { const at = e.at >= 0 ? e.at : 0; return [...tokenize(sql.slice(0, at), d), { k: 'open', v: sql.slice(at), s: at, e: sql.length, cmt: e.kind === 'unterminated-comment' }]; }
}
const pal = t => t.v.toLowerCase();
/* Palabras propias de cada motor. Si aparece una en otro, estorba. */
const PROPIAS = [
  [/^(sleep|benchmark|extractvalue|updatexml|group_concat|database|if)$/, { mysql: 1, sqlite: /^group_concat$/ }],
  [/^(pg_sleep|string_agg|current_database)$/, { postgres: 1, mssql: /^string_agg$/ }], [/^(waitfor|sysobjects|db_name|top|xp_\w+)$/, { mssql: 1 }],
  [/^(dual|user_tables|all_tables|all_tab_columns|to_char|rownum)$/, { oracle: 1, mysql: /^dual$/, postgres: /^to_char$/ }], [/^sqlite_\w+$/, { sqlite: 1 }],
  [/^limit$/, { mysql: 1, postgres: 1, sqlite: 1 }], [/^(concat)$/, { mysql: 1, postgres: 1, mssql: 1, oracle: 1 }], [/^information_schema$/, { mysql: 1, postgres: 1, mssql: 1 }],
  [/^substring$/, { mysql: 1, postgres: 1, mssql: 1, sqlite: 1 }], [/^substr$/, { mysql: 1, postgres: 1, oracle: 1, sqlite: 1 }], [/^length$/, { mysql: 1, postgres: 1, oracle: 1, sqlite: 1 }], [/^len$/, { mssql: 1 }],
];
const ajena = (w, d) => PROPIAS.some(([re, m]) => re.test(w) && !(m[d] === 1 || (m[d] && m[d].test(w))));
const enNivel0 = toks => { const o = []; let d = 0; for (const t of toks) { if (t.v === '(') d++; o.push([t, d]); if (t.v === ')') d--; } return o; };
/* Trozos de cada SELECT añadido con UNION: [[tokens de la 1.ª columna], …] o null si aún no hay columnas */
function unionCols(toks) {
  const s = toks.filter(t => t.k !== 'ws' && t.k !== 'cmt'), i = s.findIndex(t => pal(t) === 'union'); if (i < 0) return undefined;
  let j = i + 1; if (s[j] && /^(all|distinct)$/.test(pal(s[j]))) j++; while (s[j]?.v === '(') j++;
  if (!s[j] || pal(s[j]) !== 'select') return null;
  const cols = [[]]; let d = 0, from = false;
  for (const t of s.slice(j + 1)) {
    if (t.v === '(') d++; if (t.v === ')') { if (!d) break; d--; }
    if (!d && /^(from|union|order|limit)$/.test(pal(t))) { from = pal(t) === 'from'; break; }
    if (!d && t.v === ';') break;
    if (!d && t.v === ',') cols.push([]); else cols.at(-1).push(t);
  }
  return { cols, from };
}
const ST = (st, es, en) => ({ st, t: L(es, en) });

export function asistente(x, entrada) {
  if (x.fix || x.sinCo) return null;
  const d = x.m, motor = dialectName(d), p = preparar(x, entrada), P = p.P, i = x.q.indexOf(HUECO), pre = x.q.slice(0, i), post = x.q.slice(i + HUECO.length), a = i, b = i + P.length, sql = pre + P + post;
  const antes = leer(pre, d), abierta = antes.at(-1)?.k === 'open' ? antes.at(-1) : null, q = abierta ? pre[abierta.s] : '', hondo = antes.reduce((n, t) => n + (t.v === '(') - (t.v === ')'), 0);
  const quiereUnion = /union/i.test(x.sol), orden = ['ctx', ...(x.fil || x.url ? ['fil'] : []), 'out', 'tail', 'eng', ...(quiereUnion ? ['uni'] : []), 'goal'], s = {};
  const dentro = L(q === '"' ? 'comillas dobles' : 'comillas simples', q === '"' ? 'double quotes' : 'single quotes');
  const par = hondo ? L(hondo === 1 ? ' y un paréntesis abierto' : ` y ${hondo} paréntesis abiertos`, hondo === 1 ? ' and one open parenthesis' : ` and ${hondo} open parentheses`) : L('', '');
  s.ctx = q ? ST('ctx', `Un texto entre ${dentro.es}${par.es}`, `A string in ${dentro.en}${par.en}`) : /order by $/i.test(pre) ? ST('ctx', 'Detrás de ORDER BY: aquí va una expresión', 'After ORDER BY: an expression goes here') : ST('ctx', `Un número, sin comillas${par.es}`, `A number, without quotes${par.en}`);
  const view = { pre, mid: P, post }, luego = (es, en) => ST('wait', es, en);
  const fin = () => { const falla = orden.map(k => [k, s[k]]).filter(([, v]) => v.st === 'miss' || v.st === 'extra')[0], ready = !falla && !!P && !orden.some(k => s[k].st === 'wait'); return { view, steps: s, order: orden, ready, next: falla?.[0] || '', sum: !P ? L('Escribe y verás dónde cae cada carácter.', 'Type and you will see where each character lands.') : ready ? L('Parece completo: lánzalo.', 'Looks complete: fire it.') : falla ? falla[1].t : L('Vas bien, aún falta algo.', 'Going well, something is still missing.') }; };
  if (!P && !p.cortado) {
    for (const k of orden) if (k !== 'ctx') s[k] = luego({ fil: 'Mira qué hace el filtro', out: q ? 'Cierra la cadena' : 'No hay comilla que cerrar', tail: 'Qué hacer con lo que queda detrás', eng: `Palabras propias de ${motor}`, uni: 'Columnas y tipos', goal: 'Lo que pide el enunciado' }[k], { fil: 'Look at what the filter does', out: q ? 'Close the string' : 'There is no quote to close', tail: 'What to do with what comes after', eng: `Words specific to ${motor}`, uni: 'Columns and types', goal: 'What the exercise asks for' }[k]);
    return fin();
  }
  /* filtro */
  if (s && orden.includes('fil')) s.fil = p.bloqueado ? ST('extra', 'El filtro bloquea lo que has escrito', 'The filter blocks what you typed')
    : p.cortado ? ST('extra', `El servidor no recibe «${p.cortado[0]}» ni lo que sigue`, `The server does not receive “${p.cortado[0]}” or what follows`)
    : x.fil && p.P !== p.antes ? (x.fil === 'waf' ? ST('ok', 'Pasa el filtro y se decodifica después', 'It passes the filter and is decoded afterwards') : ST('info', 'El filtro ha cambiado tu texto: mira arriba cómo queda', 'The filter changed your text: see above how it ends up'))
    : ST('ok', 'Llega entero a la consulta', 'It reaches the query intact');
  if (p.bloqueado) { for (const k of orden) s[k] ??= luego('Primero hay que pasar el filtro', 'You have to get past the filter first'); return fin(); }
  /* salir de la cadena */
  const toks = leer(sql, d), cad = abierta && toks.find(t => t.s === abierta.s), fuera = !q || (cad && cad.e <= b && cad.k !== 'open');
  const suelta = toks.find(t => t.k === 'open' && t.s >= a), mios = toks.filter(t => t.s >= a && t.s < b && t !== cad), vivos = toks.filter(t => t.k !== 'cmt' && t.k !== 'ws');
  if (!fuera) s.out = ST('miss', `Sigues dentro del texto: falta una ${q === '"' ? 'comilla doble' : 'comilla simple'} que lo cierre`, `You are still inside the string: a ${q === '"' ? 'double' : 'single'} quote is needed to close it`);
  else if (!q && [0, 1].some(k => (!k || mios[0]?.k === 'num') && /^(str|open)$/.test(mios[k]?.k) && !mios[k].cmt)) s.out = ST('extra', 'Aquí no hay comilla que cerrar: la primera sobra', 'There is no quote to close here: the first one is not needed');
  else s.out = q ? ST('ok', 'Has cerrado el texto', 'You closed the string') : ST('ok', 'Escribes SQL directamente', 'You are writing SQL directly');
  /* lo que queda detrás */
  const nivel = vivos.reduce((n, t) => n + (t.v === '(') - (t.v === ')'), 0), mudo = !post || toks.some(t => t.k === 'cmt' && t.s < b && t.e >= sql.length), guion = d === 'mysql' && mios.some((t, k) => (t.v === '-' && mios[k + 1]?.v === '-' && mios[k + 1].s === t.e) || (t.v === '--' && /\S/.test(sql[t.e] || ' ')));
  const raro = mios.find(t => t.k === 'bad');
  if (!fuera) s.tail = luego('Primero sal del texto', 'Get out of the string first');
  else if (guion) s.tail = ST('miss', 'En MySQL, -- necesita un espacio detrás para comentar', 'In MySQL -- needs a space after it to be a comment');
  else if (raro && raro.v === '#') s.tail = ST('extra', `La almohadilla no comenta en ${motor}`, `The hash is not a comment in ${motor}`);
  else if (suelta?.cmt) s.tail = ST('miss', 'Has abierto un comentario y no lo cierras', 'You opened a comment and did not close it');
  else if (suelta) s.tail = q ? ST('miss', 'La comilla del final queda suelta: coméntala o aprovéchala', 'The final quote is left over: comment it out or make use of it') : ST('miss', 'Has abierto una comilla y no la cierras', 'You opened a quote and did not close it');
  else if (nivel > 0) s.tail = ST('miss', nivel === 1 ? 'Falta cerrar un paréntesis' : `Falta cerrar ${nivel} paréntesis`, nivel === 1 ? 'One parenthesis needs closing' : `${nivel} parentheses need closing`);
  else if (nivel < 0) s.tail = ST('extra', nivel === -1 ? 'Sobra un paréntesis de cierre' : `Sobran ${-nivel} paréntesis de cierre`, nivel === -1 ? 'One closing parenthesis too many' : `${-nivel} closing parentheses too many`);
  else if (!mudo && post.length > 2 && /--|#/.test(x.sol)) s.tail = ST('miss', 'El resto de la consulta sigue activo: calla lo que no te conviene', 'The rest of the query is still active: silence what does not suit you');
  else s.tail = mudo ? ST('ok', post ? 'El resto queda comentado' : 'Detrás no hay nada más', post ? 'The rest is commented out' : 'There is nothing after it') : ST('info', 'El resto sigue contando: comprueba que encaja', 'The rest still counts: check that it fits');
  /* motor */
  const mal = mios.find(t => t.k === 'word' && ajena(pal(t), d)), ultimo = sig(mios).at(-1);
  if (!fuera) s.eng = luego('Primero sal del texto', 'Get out of the string first');
  else if (mal) s.eng = ST('extra', `${motor} no conoce «${mal.v}»: busca su equivalente`, `${motor} does not know “${mal.v}”: find its equivalent`);
  else if (d === 'mysql' && mios.some(t => t.v === '||') && /concat|:/.test(x.sol)) s.eng = ST('extra', 'En MySQL || es OR, no concatena', 'In MySQL || is OR, it does not concatenate');
  else if (d !== 'mssql' && q && mios.some(t => t.v === '+') && /\|\|/.test(x.sol)) s.eng = ST('extra', `En ${motor} el + suma, no concatena`, `In ${motor} + adds numbers, it does not concatenate`);
  else s.eng = ST('ok', `Nada ajeno a ${motor}`, `Nothing foreign to ${motor}`);
  /* UNION */
  if (quiereUnion) {
    const u = unionCols(mios), pide = colsDe(x.q), n = u?.cols?.length, estrella = u?.cols?.some(c => c.some(t => t.v === '*') && c.length === 1), estricto = d === 'postgres' || d === 'mssql' || d === 'oracle';
    const malo = u && estricto ? u.cols.findIndex((c, k) => c.length === 1 && ((c[0].k === 'str' && TIPOS[pide[k]] === 'int') || (c[0].k === 'num' && TIPOS[pide[k]] === 'text'))) : -1;
    if (!fuera) s.uni = luego('Primero sal del texto', 'Get out of the string first');
    else if (u === undefined) s.uni = ST('miss', 'Aún no hay UNION', 'There is no UNION yet');
    else if (u === null) s.uni = ST('miss', 'A UNION le falta su SELECT', 'UNION is missing its SELECT');
    else if (u.cols.some(c => !c.length)) s.uni = ST('miss', 'Hay una columna vacía en tu SELECT', 'There is an empty column in your SELECT');
    else if (!estrella && n !== pide.length) s.uni = ST(n < pide.length ? 'miss' : 'extra', `Pides ${n} ${n === 1 ? 'columna' : 'columnas'} y la consulta original tiene ${pide.length}`, `You select ${n} ${n === 1 ? 'column' : 'columns'} and the original query has ${pide.length}`);
    else if (malo >= 0) s.uni = ST('extra', `La columna ${malo + 1} no es de ese tipo en ${motor}`, `Column ${malo + 1} is not of that type in ${motor}`);
    else if (d === 'oracle' && !u.from) s.uni = ST('miss', 'En Oracle cada SELECT lleva su FROM', 'In Oracle every SELECT has its FROM');
    else if (estrella) s.uni = ST('info', 'Con * depende de cuántas columnas tenga lo que lees', 'With * it depends on how many columns the thing you read has');
    else s.uni = ST('ok', 'Las columnas encajan', 'The columns fit');
  }
  /* objetivo */
  const con = re => mios.some(t => re.test(t.v)), T = P.toLowerCase(), e = x.e;
  if (!fuera) s.goal = luego('Primero sal del texto', 'Get out of the string first');
  else if (!sig(mios).length && !mudo) s.goal = ST('miss', 'Aún no has escrito nada de SQL', 'You have not written any SQL yet');
  else if (ultimo && (/^(and|or|union|select|from|where|by|all|like)$/i.test(ultimo.v) || (ultimo.k === 'op' && ultimo.v !== '*')) && mudo) s.goal = ST('miss', `Falta algo detrás de «${ultimo.v}»`, `Something is missing after “${ultimo.v}”`);
  else if (e.ms && !con(/^(sleep|pg_sleep|waitfor|benchmark)$/i)) s.goal = ST('miss', 'Falta algo que haga esperar al motor', 'Something that makes the engine wait is missing');
  else if (e.err && !con(/^(extractvalue|updatexml|cast|convert|select)$/i)) s.goal = ST('miss', 'Falta la conversión imposible que enseñe el dato', 'The impossible conversion that shows the data is missing');
  else if (e.alt && !con(/^select$/i)) s.goal = ST('miss', 'Falta la subconsulta que pregunta por el dato', 'The subquery that asks about the data is missing');
  else if (con(/^case$/i) && !con(/^end$/i)) s.goal = ST('miss', 'CASE termina siempre en END', 'CASE always finishes with END');
  else if (e.alt && !con(/^(case|if)$/i) && !enNivel0(mios).some(([t, n]) => !n && (/^[=<>]/.test(t.v) || /^(like|between|in)$/i.test(t.v)))) s.goal = ST('miss', 'Falta comparar la subconsulta con algo', 'The subquery has to be compared with something');
  else if (/usuarios/i.test(x.sol) && /\b(from|clave)\b/i.test(x.sol) && !/usuarios|7573756172696f73/i.test(T) && !/\btable_name\b/.test(T)) s.goal = ST('miss', 'Falta decir de qué tabla sale el dato', 'You have not said which table the data comes from');
  else if (/\b(and|or)\b|\|\|/i.test(x.sol) && !quiereUnion && !/\b(and|or|case|union)\b|\|\||&&|;/i.test(P)) s.goal = ST('miss', 'Aún no has añadido ninguna condición', 'You have not added a condition yet');
  else if (aMano(x, P)) s.goal = ST('extra', 'Has escrito el dato tú: tiene que salir de la base de datos', 'You typed the value yourself: it has to come from the database');
  else if (x.has && !x.has.test(entrada)) s.goal = ST('miss', 'Falta el recurso que pide el enunciado', 'The technique the exercise asks for is missing');
  else s.goal = ST('ok', 'Está lo que pide el enunciado', 'What the exercise asks for is there');
  return fin();
}

/* Asistente del Repeater: mira la petición, no la consulta (que en un reto no se ve). Devuelve [{ st, t }] */
const SQLISH = /['"]|\b(and|or|union|select|order\s+by|sleep|waitfor|having)\b|--|#|\/\*|\|\|/i;
export function revisarPeticion(raw) {
  const text = String(raw).replace(/\r\n/g, '\n'), corte = text.indexOf('\n\n'), cab = (corte < 0 ? text : text.slice(0, corte)).split('\n'), cuerpo = corte < 0 ? '' : text.slice(corte + 2).trim(), out = [];
  const add = (st, es, en) => out.push(ST(st, es, en)), l = cab[0] || '', m = /^[A-Za-z]+\s+(.*?)(?:\s+HTTP\/[\d.]+)?\s*$/.exec(l), url = m ? m[1] : '';
  if (!m) { add('extra', 'La primera línea debe ser: MÉTODO /ruta HTTP/1.1', 'The first line must be: METHOD /path HTTP/1.1'); return out; }
  if (/\s/.test(url)) add('extra', 'Hay espacios en la URL: escríbelos como %20 o +', 'There are spaces in the URL: write them as %20 or +');
  if (url.includes('#')) add('extra', 'Todo lo que sigue a # se pierde: escríbelo como %23', 'Everything after # is lost: write it as %23');
  const json = cab.some(h => /^content-type:.*json/i.test(h)), partes = [];
  const forma = (s, donde) => s.split('&').forEach(t => { const k = t.indexOf('='); partes.push({ donde, k: k < 0 ? t : t.slice(0, k), v: k < 0 ? '' : t.slice(k + 1), sin: k < 0 }); });
  const qs = url.split('#')[0].split('?').slice(1).join('?'); if (qs) forma(qs, 'url'); if (cuerpo && !json && !/^[[{<]/.test(cuerpo)) forma(cuerpo, 'body');
  for (const h of cab.slice(1)) { const c = /^cookie:\s*(.*)$/i.exec(h); if (c) for (const t of c[1].split(/;\s*/)) { const k = t.indexOf('='); if (k > 0) partes.push({ donde: 'cookie', k: t.slice(0, k), v: t.slice(k + 1) }); } }
  if (partes.some((t, i) => t.donde !== 'cookie' && t.sin && i > 0 && (t.k === '' || SQLISH.test(urlDecode(t.k))))) add('extra', 'Un & sin codificar parte el parámetro en dos: escríbelo como %26', 'An unencoded & splits the parameter in two: write it as %26');
  let algo = false;
  for (const t of partes) {
    const v = t.donde === 'cookie' ? t.v : urlDecode(t.v); if (!SQLISH.test(v)) continue; algo = true;
    const N = `«${t.k}»: `, E = `“${t.k}”: `;
    if (t.donde !== 'cookie' && /['")]\+['"(]/.test(t.v)) add('extra', `${N}el + llega como espacio. Para concatenar en SQL Server usa %2B`, `${E}the + arrives as a space. To concatenate in SQL Server use %2B`);
    if (/%27|%23|%20/i.test(v)) add('info', `${N}tras decodificar sigue habiendo %XX. Solo sirve si la aplicación decodifica dos veces`, `${E}after decoding there is still %XX. It only works if the application decodes twice`);
    const sinCmt = v.replace(/(--|#)[\s\S]*$/, ''), comentado = sinCmt !== v, com = (sinCmt.match(/'/g) || []).length;
    if (/--$/.test(v)) add('info', `${N}termina en --. En MySQL necesita un espacio detrás: usa --+- o --%20-`, `${E}it ends in --. MySQL needs a space after it: use --+- or --%20-`);
    if (com % 2 === 0 && com > 0 && !comentado) add('info', `${N}número par de comillas. Si el dato va entre comillas, sobrará la del final`, `${E}even number of quotes. If the value sits between quotes, the final one will be left over`);
    const ab = (sinCmt.replace(/'[^']*'/g, '').match(/\(/g) || []).length, ce = (sinCmt.replace(/'[^']*'/g, '').match(/\)/g) || []).length;
    if (ab > ce) add('miss', `${N}${ab - ce === 1 ? 'falta un paréntesis de cierre' : `faltan ${ab - ce} paréntesis de cierre`}`, `${E}${ab - ce === 1 ? 'one closing parenthesis is missing' : `${ab - ce} closing parentheses are missing`}`);
    if (/\bunion\b(?![\s\S]*\bselect\b)/i.test(v.replace(/\/\*[\s\S]*?\*\//g, ' '))) add('miss', `${N}hay UNION, pero falta su SELECT`, `${E}there is a UNION, but its SELECT is missing`);
  }
  if (!algo && !out.length) add('wait', 'La petición está bien formada. Cambia un parámetro y miraré lo que escribas', 'The request is well formed. Change a parameter and I will check what you type');
  else if (algo && !out.length) add('ok', 'Bien codificada: el servidor recibirá justo lo que has escrito', 'Properly encoded: the server will receive exactly what you typed');
  return out;
}
