/* SQLi Lab · punto de entrada del motor (se empaqueta como global SQLI en el navegador y se importa tal cual en las pruebas). */
import { Site, serve, parseRequest, buildRaw, fixLength } from './http.js';
import { SESSION_01 } from './content/s01-deteccion.js';
import { SESSION_02 } from './content/s02-union.js';
import { SESSION_03 } from './content/s03-errores.js';
import { SESSION_04 } from './content/s04-ciegas.js';
import { SESSION_05 } from './content/s05-oob.js';
import { SESSION_06 } from './content/s06-automatizacion.js';
import { SESSION_07 } from './content/s07-filtros.js';
import { SESSION_08 } from './content/s08-dml.js';
import { SESSION_09 } from './content/s09-defensa.js';
import { AUDIT_01 } from './content/a01-auditoria.js';
import { AUDIT_02 } from './content/a02-clinica.js';
import { bilingue, EN_S01, EN_A01, EN_NOTAS } from './content/en.js';
import { flagOf, FLAG_RE, urlEncode, urlDecode, md5, esc, L, b64, unb64 } from './util.js';

export const SESSIONS = [SESSION_01, SESSION_02, SESSION_03, SESSION_04, SESSION_05, SESSION_06, SESSION_07, SESSION_08, SESSION_09];
export const AUDITS = [AUDIT_01, AUDIT_02];

bilingue(SESSION_01, EN_S01); bilingue(AUDIT_01, EN_A01);
for (const c of [...SESSIONS, ...AUDITS].flatMap(x => x.ch)) if (EN_NOTAS[c.id]) bilingue(c, EN_NOTAS[c.id]);

/* Los retos que se resuelven solo con la flag también admiten pegarla a mano (por ejemplo, si salió troceada en un error). */
for (const c of [...SESSIONS, ...AUDITS].flatMap(x => x.ch)) c.report ??= {
  type: 'flag', label: L('Pega aquí la flag si la has reconstruido por partes', 'Paste the flag here if you rebuilt it piece by piece'), ph: `FLAG{${c.id.replace(/-/g, '_')}_…}`,
  check: (a, k) => (String(a ?? '').trim().toLowerCase() === flagOf(c.id, k).toLowerCase() ? { ok: true, msg: L('Flag correcta.', 'Correct flag.') } : { ok: false, msg: L('Esa no es la flag de esta variante.', 'That is not the flag for this variant.') }),
};
export { CHULETA, CH_GRUPOS, CH_TABLAS, chSql, chOk } from './chuleta.js';
export { sqlmap, shellSplit, TAMPERS } from './auto.js';
export { Backend, DIALECTS, dialectName } from './backend.js';
export { Site, serve, parseRequest, buildRaw, fixLength, flagOf, FLAG_RE, urlEncode, urlDecode, md5, esc, b64, unb64 };
export { DRILLS, DRILL_LIST, FILTROS, DR_ALT } from './drills.js';
export { juzgar, asistente, codigo, preparar, cumple, enlazar, revisarPeticion } from './entreno.js';
