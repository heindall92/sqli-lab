/* SQLi Lab · accesibilidad: axe-core en cada vista, con tema claro y oscuro, en escritorio y en móvil. Uso: npm run build && npm run test:a11y */
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js'), U = new URL('../dist/index.html', import.meta.url).href;
const exe = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const VIEWS = ['', 'sesiones', 's/s02', 's/s01/c/s01-comportamiento', 'entreno', 'entreno/n4-07', 'entreno/n9-01', 'auditoria', 'a/a01', 'herramientas', 'chuleta', 'glosario', 'recursos', 'wstg', 'ajustes', 'acerca', 'perfil'];
const TOOLS = ['browser', 'proxy', 'repeater', 'intruder', 'collab', 'decoder', 'terminal', 'scanner', 'checklist'];
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] }), visto = {};
let n = 0;
await Promise.all([['dark', 1360], ['light', 1360], ['dark', 390], ['light', 390]].map(async ([theme, width]) => {
  /* bypassCSP: la política de la página impide, con razón, inyectar axe-core */
  const c = await b.newContext({ viewport: { width, height: 860 }, colorScheme: theme, reducedMotion: 'reduce', locale: 'es-ES', bypassCSP: true }), p = await c.newPage();
  const mirar = async donde => { n++; const r = await p.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] })); for (const v of r.violations) for (const x of v.nodes) (visto[`${v.id} | ${x.target.join(' ')}`] ||= []).push(`${theme}-${width}-${donde}${v.id === 'color-contrast' ? ' ' + x.any[0]?.data?.contrastRatio : ''}`); };
  await p.goto(U); await p.waitForSelector('.modal'); await p.addScriptTag({ path: AXE }); await p.waitForTimeout(300); await mirar('bienvenida');
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  for (const v of VIEWS) {
    await p.evaluate(h => { location.hash = '#/' + h; }, v); await p.waitForTimeout(200);
    if (v === 'entreno/n4-07') { await p.fill('#drill-in', "x' UNION SELECT clave,1 FROM usuarios--"); await p.press('#drill-in', 'Enter'); await p.waitForTimeout(150); }
    if (v === 'entreno/n9-01') { await p.fill('#drill-in', 'SELECT nombre, precio FROM productos WHERE 1=1 OR id = ?'); await p.press('#drill-in', 'Enter'); await p.click('[data-act="drill-hint"]'); }
    if (v.includes('/c/')) for (const t of TOOLS) { if (!(await p.$(`.ltabs [data-v="${t}"]`))) continue; await p.click(`.ltabs [data-v="${t}"]`); await p.waitForTimeout(120); await mirar('herramienta ' + t); }
    else await mirar(v || 'inicio');
  }
  await c.close();
}));
await b.close();
const ks = Object.keys(visto); for (const k of ks) console.log(k, ' << ', visto[k].slice(0, 3).join(', '));
console.log(ks.length ? `${ks.length} violaciones` : `axe-core: 0 violaciones en ${n} pantallas`);
process.exit(ks.length ? 1 : 0);
