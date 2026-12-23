/* SQLi Lab · compilación. Genera dist/index.html: un único HTML que funciona con doble clic (file://), sin red y con una CSP estricta.
   Pasos: empaqueta el motor (esbuild → global SQLI), incrusta sql.js (SQLite en WebAssembly) en base64, concatena la interfaz,
   incrusta iconos, tipografías y héroes como data: URI y calcula los hashes SHA-256 de los scripts y el estilo para la CSP. */
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), src = join(root, 'src'), P = (...a) => join(root, ...a);
const pkg = JSON.parse(readFileSync(P('package.json'), 'utf8'));
const b64 = f => readFileSync(f).toString('base64');
const uri = (f, mime) => `data:${mime};base64,${b64(f)}`;
const sha = s => 'sha256-' + createHash('sha256').update(s, 'utf8').digest('base64');

/* 1. motor */
const eng = await build({ entryPoints: [join(src, 'engine/index.js')], bundle: true, format: 'iife', globalName: 'SQLI', minify: true, write: false, target: 'es2020', legalComments: 'none' });
const engineJs = eng.outputFiles[0].text;

/* 2. sql.js (sql-wasm.js + .wasm en base64) */
const sqlDist = P('node_modules/sql.js/dist');
const sqlJs = readFileSync(join(sqlDist, 'sql-wasm.js'), 'utf8').replace(/\/\/# sourceMappingURL=.*$/gm, '');
const wasm = b64(join(sqlDist, 'sql-wasm.wasm'));
const lib = `${sqlJs}\n;${engineJs}\n;var WASM_B64="${wasm}";function initEngine(){var s=atob(WASM_B64),b=new Uint8Array(s.length);for(var i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return initSqlJs({wasmBinary:b});}`;

/* 3. iconos (Lucide, ISC): se extrae solo el interior de cada SVG */
const iconDir = P('node_modules/lucide-static/icons');
const names = new Set(readdirSync(P('vendor/lucide')).filter(f => f.endsWith('.svg')).map(f => f.slice(0, -4)));
['plus'].forEach(n => names.add(n));
const ICONS = {};
for (const n of [...names].sort()) {
  const t = readFileSync(join(iconDir, n + '.svg'), 'utf8');
  ICONS[n] = t.slice(t.indexOf('>', t.indexOf('<svg')) + 1, t.lastIndexOf('</svg>')).replace(/<metadata>[\s\S]*?<\/metadata>/g, '').replace(/\s+/g, ' ').trim();
}
const uiFiles = ['data.js', 'core.js', 'state.js', 'glossary.js', 'profile.js', 'about.js', 'lab.js', 'tools.js', 'train.js', 'app.js'];
const allUi = uiFiles.map(f => readFileSync(join(src, f), 'utf8')).join('\n');
const used = new Set([...allUi.matchAll(/\bic\("([a-z0-9-]+)"/g)].map(m => m[1]));
for (const f of [...readdirSync(join(src, 'engine/content')).map(n => 'engine/content/' + n), 'engine/chuleta.js', 'engine/drills.js']) for (const m of readFileSync(join(src, f), 'utf8').matchAll(/icon: '([a-z0-9-]+)'/g)) used.add(m[1]);
for (const m of allUi.matchAll(/icon: "([a-z0-9-]+)"/g)) used.add(m[1]);
for (const m of allUi.matchAll(/(?:toast|toolTab)\([^;]*?, "([a-z0-9-]+)"\)/g)) used.add(m[1]);
const missing = [...used].filter(n => !ICONS[n]); if (missing.length) { console.error('Iconos que faltan:', missing.join(', ')); process.exit(1); }

/* 4. interfaz */
const logo = uri(join(src, 'assets/logo.webp'), 'image/webp');
let ui = `"use strict";\n${allUi.replace(/^"use strict";\n/gm, '')}`;
ui = `const ICONS = ${JSON.stringify(ICONS)};\nconst APP_VERSION = ${JSON.stringify(pkg.version)};\n` + ui.replace(/__LOGO__/g, logo);

/* 5. estilo */
let css = readFileSync(join(src, 'style.css'), 'utf8') + '\n' + readFileSync(join(src, 'pin.css'), 'utf8') + '\n' + readFileSync(join(src, 'lab.css'), 'utf8');
const font = n => uri(join(P('vendor/fonts'), n), 'font/woff2');
css = css.replace(/__FONT_GEIST_EXT__/g, font('geist-latin-ext-wght-normal.woff2')).replace(/__FONT_GEIST__/g, font('geist-latin-wght-normal.woff2')).replace(/__FONT_MONO__/g, font('geist-mono-latin-wght-normal.woff2'))
  .replace(/__HERO_WEBP__/g, uri(join(src, 'assets/hero-dark.webp'), 'image/webp')).replace(/__HERO_LIGHT_WEBP__/g, uri(join(src, 'assets/hero-light.webp'), 'image/webp'))
  .replace(/__HERO_SM__/g, uri(join(src, 'assets/hero-dark-sm.webp'), 'image/webp')).replace(/__HERO_LIGHT_SM__/g, uri(join(src, 'assets/hero-light-sm.webp'), 'image/webp'));
css = css.replace(/\/\* __HERO_LIGHT_INK__ \*\//, '');
if (/__[A-Z_]{4,}__/.test(css + ui)) { console.error('Quedan marcadores sin sustituir:', (css + ui).match(/__[A-Z_]{4,}__/g)); process.exit(1); }

/* 6. HTML + CSP */
const csp = c => `default-src 'none'; script-src 'sha256-${c.e}' 'sha256-${c.l}' 'sha256-${c.u}' 'wasm-unsafe-eval'; style-src 'sha256-${c.s}'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'`;
const early = readFileSync(join(src, 'early.js'), 'utf8').trim();   // va en el <head>: tema y acento antes de pintar
const hashes = { e: sha(early).slice(7), l: sha(lib).slice(7), u: sha(ui).slice(7), s: sha(css).slice(7) };
let html = readFileSync(join(src, 'index.html'), 'utf8');
const fav = uri(join(src, 'assets/logo.webp'), 'image/webp');
html = html.replace('{{CSP}}', csp(hashes)).replace('{{FAVICON}}', fav).replace('{{EARLY}}', () => early).replace('{{STYLE}}', () => css).replace('{{SCRIPT}}', () => lib + '</script><script>' + ui);
mkdirSync(P('dist'), { recursive: true }); writeFileSync(P('dist/index.html'), html);
console.log(`dist/index.html · ${(html.length / 1024).toFixed(0)} KB · v${pkg.version} · ${Object.keys(ICONS).length} iconos`);
