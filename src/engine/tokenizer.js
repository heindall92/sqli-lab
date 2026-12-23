/* SQLi Lab · analizador léxico por dialecto.
   Reproduce las reglas de comentarios y comillas que de verdad distinguen a los motores:
   MySQL exige espacio tras «--», admite «#» y comentarios ejecutables, trata "..." como cadena y «||» como OR; el resto no. */

export class SqlError extends Error {
  constructor(message, o = {}) { super(message); this.name = 'SqlError'; this.code = 0; this.state = ''; this.kind = 'generic'; this.at = -1; Object.assign(this, o); }
}

const WS = /\s/;
const isWordStart = c => /[A-Za-z_À-￿]/.test(c);
const isWordChar = c => /[A-Za-z0-9_$#@À-￿]/.test(c);

/* Devuelve [{k, v, s, e, val?}] con k ∈ ws|cmt|str|qid|num|hex|word|var|op|punc|bad.
   s/e son posiciones en el texto original (para los mensajes «near '...'»). */
export function tokenize(sql, d, depth = 0) {
  const out = [], n = sql.length; let i = 0;
  const push = (k, s, e, extra) => out.push({ k, v: sql.slice(s, e), s, e, ...extra });
  while (i < n) {
    const c = sql[i], s = i;
    if (WS.test(c)) { while (i < n && WS.test(sql[i])) i++; push('ws', s, i); continue; }
    if (c === '/' && sql[i + 1] === '*') {
      const exec = d === 'mysql' && sql[i + 2] === '!' && depth === 0;
      const end = sql.indexOf('*/', i + 2);
      if (end < 0) throw new SqlError('unterminated comment', { kind: 'unterminated-comment', at: s });
      if (exec) {                                           // /*!50000 UNION */ → el contenido se ejecuta
        let inner = sql.slice(i + 3, end).replace(/^\d{5}/, '');
        const sub = tokenize(inner, d, depth + 1).map(t => ({ ...t, s: i, e: end + 2 }));
        out.push({ k: 'ws', v: ' ', s, e: s, synthetic: true }, ...sub, { k: 'ws', v: ' ', s: end + 2, e: end + 2, synthetic: true });
      } else push('cmt', s, end + 2);
      i = end + 2; continue;
    }
    if (c === '-' && sql[i + 1] === '-' && (d !== 'mysql' || i + 2 >= n || /[\s\u0000-\u001f]/.test(sql[i + 2]))) {
      let e = i; while (e < n && sql[e] !== '\n') e++; push('cmt', s, e); i = e; continue;
    }
    if (c === '#' && d === 'mysql') { let e = i; while (e < n && sql[e] !== '\n') e++; push('cmt', s, e); i = e; continue; }
    if (c === "'" || (c === '"' && d === 'mysql')) {            // cadenas
      const q = c; let val = '', j = i + 1, closed = false;
      while (j < n) {
        const ch = sql[j];
        if (d === 'mysql' && ch === '\\' && j + 1 < n) { const nx = sql[j + 1]; val += ({ n: '\n', t: '\t', r: '\r', '0': '\0', b: '\b', Z: '\x1a' }[nx] ?? nx); j += 2; continue; }
        if (ch === q) { if (sql[j + 1] === q) { val += q; j += 2; continue; } closed = true; j++; break; }
        val += ch; j++;
      }
      if (!closed) throw new SqlError('unterminated string', { kind: 'unterminated-string', at: s });
      push('str', s, j, { val }); i = j; continue;
    }
    if (c === '"' || c === '`' || (c === '[' && d === 'mssql')) {   // identificadores entrecomillados
      const q = c === '[' ? ']' : c; let j = i + 1, val = '', closed = false;
      while (j < n) { if (sql[j] === q) { if (q !== ']' && sql[j + 1] === q) { val += q; j += 2; continue; } closed = true; j++; break; } val += sql[j]; j++; }
      if (!closed) throw new SqlError('unterminated identifier', { kind: c === '"' ? 'unterminated-qid' : 'unterminated-string', at: s });
      push('qid', s, j, { val }); i = j; continue;
    }
    if (c === '$' && d === 'postgres') {                          // $$ cadena $$ / $tag$ … $tag$
      const m = /^\$([A-Za-z_]*)\$/.exec(sql.slice(i));
      if (m) { const end = sql.indexOf(m[0], i + m[0].length); if (end < 0) throw new SqlError('unterminated dollar', { kind: 'unterminated-string', at: s }); push('str', s, end + m[0].length, { val: sql.slice(i + m[0].length, end) }); i = end + m[0].length; continue; }
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(sql[i + 1] || ''))) {
      if (c === '0' && /[xX]/.test(sql[i + 1] || '') && /[0-9a-fA-F]/.test(sql[i + 2] || '')) { let j = i + 2; while (j < n && /[0-9a-fA-F]/.test(sql[j])) j++; if (!isWordChar(sql[j] || ' ')) { push('hex', s, j); i = j; continue; } }
      let j = i; while (j < n && /[0-9]/.test(sql[j])) j++;
      if (sql[j] === '.' && /[0-9]/.test(sql[j + 1] || '')) { j++; while (j < n && /[0-9]/.test(sql[j])) j++; }
      if (/[eE]/.test(sql[j] || '') && /[0-9+-]/.test(sql[j + 1] || '')) { let k = j + 1; if (/[+-]/.test(sql[k])) k++; if (/[0-9]/.test(sql[k] || '')) { while (k < n && /[0-9]/.test(sql[k])) k++; j = k; } }
      if (isWordStart(sql[j] || ' ') && d === 'mysql') {            // 1abc → identificador/valor sin sentido: se deja como palabra
        while (j < n && isWordChar(sql[j])) j++; push('word', s, j); i = j; continue;
      }
      push('num', s, j); i = j; continue;
    }
    if (c === '@') {                                                // @@var, @var
      let j = i + 1; if (sql[j] === '@') j++; while (j < n && /[A-Za-z0-9_$.]/.test(sql[j])) j++; push('var', s, j); i = j; continue;
    }
    if (isWordStart(c)) {
      let j = i; while (j < n && isWordChar(sql[j])) j++;
      // N'..' (MSSQL) y E'..' (PG): prefijos de cadena
      if ((sql[j] === "'") && ((d === 'mssql' && /^[nN]$/.test(sql.slice(i, j))) || (d === 'postgres' && /^[eE]$/.test(sql.slice(i, j))) || (d === 'mysql' && /^[nN]$/.test(sql.slice(i, j))))) { i = j; continue; }
      push('word', s, j); i = j; continue;
    }
    const two = sql.slice(i, i + 2);
    if (['||', '<>', '!=', '<=', '>=', '&&', '<<', '>>', ':='].includes(two) || (two === '::' && d === 'postgres')) { push('op', s, i + 2); i += 2; continue; }
    if ('(),;.*+-/%=<>!~&|^?:'.includes(c)) { push(c === '(' || c === ')' || c === ',' || c === ';' || c === '.' ? 'punc' : 'op', s, i + 1); i++; continue; }
    push('bad', s, i + 1); i++;
  }
  return out;
}

export const sig = toks => toks.filter(t => t.k !== 'ws' && t.k !== 'cmt');
