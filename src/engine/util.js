/* SQLi Lab · utilidades del motor (sin DOM): hashes, codificación URL, flags deterministas. */

/* MD5 (RFC 1321) en JS puro: los «MySQL» del lab necesitan MD5() síncrono y la API Web Crypto es asíncrona. */
export function md5(str) {
  const bytes = utf8(str);
  const K = new Int32Array(64), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
  const n = bytes.length, padLen = (((n + 8) >> 6) + 1) << 6, buf = new Uint8Array(padLen);
  buf.set(bytes); buf[n] = 0x80;
  const dv = new DataView(buf.buffer); dv.setUint32(padLen - 8, (n << 3) >>> 0, true); dv.setUint32(padLen - 4, Math.floor(n / 536870912), true);
  let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
  for (let off = 0; off < padLen; off += 64) {
    const M = new Int32Array(16); for (let i = 0; i < 16; i++) M[i] = dv.getInt32(off + i * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; } else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) & 15; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) & 15; } else { F = C ^ (B | ~D); g = (7 * i) & 15; }
      F = (F + A + K[i] + M[g]) | 0; A = D; D = C; C = B;
      const s = S[(i >> 4) * 4 + (i & 3)]; B = (B + ((F << s) | (F >>> (32 - s)))) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  }
  const out = new DataView(new ArrayBuffer(16)); [a0, b0, c0, d0].forEach((v, i) => out.setInt32(i * 4, v, true));
  return [...new Uint8Array(out.buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export function utf8(s) { return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(String(s)) : Uint8Array.from(unescape(encodeURIComponent(String(s))), c => c.charCodeAt(0)); }

/* Codificación URL tolerante, como un servidor web: %XX inválido se deja tal cual; «+» es espacio solo en query/form. */
export function urlDecode(s, plus = true) {
  const t = plus ? String(s).replace(/\+/g, ' ') : String(s);
  try { return decodeURIComponent(t); } catch { return t.replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); }
}
export const urlEncode = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
export const b64 = s => (typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s).toString('base64'));
export const unb64 = s => (typeof atob === 'function' ? decodeURIComponent(escape(atob(s))) : Buffer.from(s, 'base64').toString());

/* Texto bilingüe: la interfaz elige con T(). */
export const L = (es, en) => ({ es, en });
/* Secreto corto y determinista (contraseñas y PIN que se extraen a ciegas). */
export const secretOf = (id, k, n = 6) => { let s = ''; for (let i = 0; s.length < n; i++) s += parseInt(fnv(`secreto:${id}:${k}:${i}`), 16).toString(36); return s.slice(0, n); };

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Flags deterministas por reto y variante (usuario / root): FLAG{id_user_xxxxxxxx}. */
export const fnv = s => { let h = 0x811c9dc5; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16).padStart(8, '0'); };
export const flagOf = (id, k) => `FLAG{${id.replace(/-/g, '_')}_${k === 'u' ? 'user' : 'root'}_${fnv('sqlilab:' + id + ':' + k)}}`;
export const FLAG_RE = /FLAG\{[a-z0-9_]+_(?:user|root)_[0-9a-f]{8}\}/gi;

/* Pseudoaleatorio determinista (mulberry32) para datos de ejemplo y latencias estables. */
export function rng(seed) { let a = typeof seed === 'string' ? parseInt(fnv(seed), 16) : seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
