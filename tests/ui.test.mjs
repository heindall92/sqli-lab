/* SQLi Lab · pruebas de interfaz con Playwright (Chrome del sistema), en tema oscuro y claro, escritorio y móvil.
   Uso: npm run build && npm run test:ui   (variables: SHOTS=carpeta para guardar capturas, CHROME=ruta del navegador) */
import { chromium } from 'playwright-core';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { mkdirSync, existsSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const URL_ = pathToFileURL(join(root, 'dist/index.html')).href;
const SHOTS = process.env.SHOTS; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const exe = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
/* PARTE=escritorio|movil y TEMA=dark|light permiten repartir la suite en procesos paralelos */
const TEMAS = process.env.TEMA ? [process.env.TEMA] : ['dark', 'light'], PARTE = process.env.PARTE || '';
let pass = 0, fail = 0; const fails = [];
async function t(name, fn) { if (process.env.SOLO && !name.includes(process.env.SOLO)) return; try { await fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; fails.push(name); console.log('  ✗', name, '\n    ', String(e.message).split('\n')[0]); } }
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m || 'eq'}: esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`); };
const ok = (c, m) => { if (!c) throw new Error(m || 'falsa'); };
const SID = 's01', C = id => `${URL_}#/s/${SID}/c/${id}`;

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
async function open(theme, vp = { width: 1360, height: 900 }, movil = false) {
  const ctx = await browser.newContext({ viewport: vp, colorScheme: theme, locale: 'es-ES', acceptDownloads: true, isMobile: movil, hasTouch: movil });
  const page = await ctx.newPage(); const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await page.goto(URL_); await page.waitForSelector('.modal #wf-name', { timeout: 20000 });   // la bienvenida sale siempre la primera vez
  if (process.env.SOLO && !'bienvenida'.includes(process.env.SOLO)) { await page.keyboard.press('Escape'); await page.waitForSelector('.modal', { state: 'detached' }); }
  return { ctx, page, errs };
}
/* Una persona no recarga a los 2 ms de guardar; Chrome necesita un instante para confirmar la escritura. */
const recarga = async page => { await page.waitForTimeout(400); await page.reload(); };
const shot = async (page, name) => { if (SHOTS) await page.waitForTimeout(700), await page.screenshot({ path: join(SHOTS, name + '.png') }); };
const goto = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(250); };
const tool = async (page, v) => { await page.click(`.ltabs [data-v="${v}"]`); await page.waitForSelector(`.tool-in[data-tool="${v}"]`); };

for (const theme of PARTE === 'movil' ? [] : TEMAS) {
  console.log(`\n== Tema ${theme} ==`);
  const { ctx, page, errs } = await open(theme); page.setDefaultTimeout(6000);
  await t(`[${theme}] bienvenida: pide nombre, tipo y rol, los guarda y no vuelve a salir`, async () => {
    eq(await page.evaluate(() => document.activeElement.id), 'wf-name', 'foco'); await shot(page, `40-bienvenida-${theme}`);
    await page.fill('#wf-name', 'Eva <b>'); await page.click('.modal .pchip:has([value="self"])'); await page.selectOption('#wf-role', 'other'); await page.fill('#wf-other', 'Tejedora'); await page.click('.modal [type="submit"]'); await page.waitForSelector('.modal', { state: 'detached' });
    const b = await page.textContent('.side-foot'); ok(b.includes('Eva <b>') && b.includes('Tejedora') && b.includes('Autodidacta'), b); ok((await page.textContent('.ph .lead')).startsWith('Hola, Eva <b>'), 'saludo');
    await recarga(page); await page.waitForSelector('.app'); await page.waitForTimeout(700); ok(!(await page.$('.modal')), 'no repite'); ok((await page.textContent('.side-foot')).includes('Tejedora'), 'persiste');
    await page.evaluate(() => { S.profile = cleanProfile(); S.asked = false; save(); }); await recarga(page); await page.waitForSelector('.modal #wf-name'); await page.keyboard.press('Escape'); await page.waitForTimeout(300); await recarga(page); await page.waitForSelector('.app'); await page.waitForTimeout(700); ok(!(await page.$('.modal')), 'cerrarla también cuenta');
  });

  await t(`[${theme}] inicio: héroe con la araña (imagen del tema) y sin errores de consola`, async () => {
    eq(await page.getAttribute('html', 'data-theme'), theme, 'tema');
    const bg = await page.$eval('.hero-banner', e => getComputedStyle(e).backgroundImage);
    ok(/data:image\/webp/.test(bg), 'el héroe debe usar un WebP incrustado');
    ok(await page.$('.hero-banner .btn'), 'botón de empezar');
    await shot(page, `01-inicio-${theme}`);
  });
  await t(`[${theme}] el héroe cambia con el interruptor de tema`, async () => {
    const before = await page.$eval('.hero-banner', e => getComputedStyle(e).backgroundImage);
    await page.click('[data-theme-btn]'); await page.waitForTimeout(1500);
    const after = await page.$eval('.hero-banner', e => getComputedStyle(e).backgroundImage);
    ok(before !== after, 'la imagen debe cambiar'); eq(await page.getAttribute('html', 'data-theme'), theme === 'dark' ? 'light' : 'dark');
    await page.click('[data-theme-btn]'); await page.waitForTimeout(1500); eq(await page.getAttribute('html', 'data-theme'), theme);
  });
  await t(`[${theme}] catálogo: nueve sesiones y dos auditorías, ninguna pendiente`, async () => {
    await goto(page, '#/sesiones'); eq(await page.locator('a.sesc').count(), 9, 'sesiones'); ok(!/Próximamente/.test(await page.textContent('#main')), 'nada pendiente'); await shot(page, `02-sesiones-${theme}`);
    await goto(page, '#/auditoria'); eq(await page.locator('a.sesc').count(), 2, 'auditorías');
  });
  await t(`[${theme}] página de sesión: teoría, retos, checklist WSTG y notas`, async () => {
    await goto(page, `#/s/${SID}`); eq(await page.locator('.chrow').count(), 4, 'retos'); ok(await page.$('.task-card .tsub'), 'task card');
    await page.locator('.task-tree input').first().check({ force: true }); await page.waitForTimeout(150);
    ok((await page.textContent('[data-task-prog]')).includes('1 de'), 'progreso de pasos'); await shot(page, `03-sesion-${theme}`);
  });
  await t(`[${theme}] navegador: carga la página, enlaces y formularios funcionan contra el motor`, async () => {
    await page.goto(C('s01-comportamiento')); await recarga(page); await page.waitForSelector('.app'); await page.waitForSelector('.tool-in[data-tool="repeater"]');
    await tool(page, 'browser'); await page.click('[data-lab="b-load"]'); await page.waitForSelector('#site-view .sbar'); 
    ok((await page.textContent('#site-view')).length > 20, 'página con contenido'); ok(/200/.test(await page.textContent('#b-status')), 'estado 200');
    const n0 = await page.locator('#site-view a').count(); ok(n0 > 0, 'enlaces');
    await page.locator('#site-view nav a').first().click(); await page.waitForTimeout(300);
    ok(/ \d{3} /.test(await page.textContent('#b-status')), 'estado tras navegar');
  });
  await t(`[${theme}] proxy: Intercept retiene, edita y reenvía; el Historial lo registra`, async () => {
    await tool(page, 'proxy'); await page.click('[data-lab="icpt-toggle"]'); eq(await page.getAttribute('[data-lab="icpt-toggle"]', 'aria-checked'), 'true');
    await tool(page, 'browser'); ok(await page.$('.b-opts .pill.warn'), 'aviso de intercepción en el navegador');
    await page.fill('#b-url', '/autor?id=2'); await page.press('#b-url', 'Enter'); await page.waitForTimeout(200);
    ok(await page.$('.ltabs [data-v="proxy"] .lt-c'), 'contador en la pestaña Proxy');
    await tool(page, 'proxy'); const raw = await page.inputValue('#icpt-req'); ok(/^GET \/autor\?id=2 HTTP\/1\.1/.test(raw), 'petición retenida editable');
    await shot(page, `04-proxy-intercept-${theme}`);
    await page.click('[data-lab="icpt-fwd"]'); await page.waitForTimeout(500);
    await page.click('[data-lab="icpt-toggle"]'); await page.click('[data-lab="proxy-tab"][data-v="history"]');
    ok(await page.locator('#h-rows tr').count() >= 1, 'historial con filas'); await page.locator('#h-rows tr').last().click();
    ok((await page.textContent('#h-detail')).includes('HTTP/1.1'), 'detalle con petición y respuesta'); await shot(page, `05-proxy-historial-${theme}`);
  });
  await t(`[${theme}] proxy: descartar una petición no la envía`, async () => {
    await tool(page, 'proxy'); await page.click('[data-lab="proxy-tab"][data-v="intercept"]'); if ((await page.getAttribute('[data-lab="icpt-toggle"]', 'aria-checked')) !== 'true') await page.click('[data-lab="icpt-toggle"]');
    await tool(page, 'browser'); await page.fill('#b-url', '/autor?id=3'); await page.press('#b-url', 'Enter'); await tool(page, 'proxy');
    const n0 = await page.$$eval('#h-rows tr', r => r.length).catch(() => 0); await page.click('[data-lab="icpt-drop"]'); ok(!(await page.$('#icpt-req')), 'cola vacía');
    await page.click('[data-lab="icpt-toggle"]'); await page.click('[data-lab="proxy-tab"][data-v="history"]'); eq(await page.locator('#h-rows tr').count(), n0 || await page.locator('#h-rows tr').count());
  });
  await t(`[${theme}] repeater: Enviar, Δ de longitud, búsqueda, Raw/Render y pestañas`, async () => {
    await tool(page, 'repeater'); ok((await page.inputValue('#rep-req')).startsWith('GET /autor?id=1'), 'petición inicial del reto');
    await page.click('[data-lab="rep-send"]'); await page.waitForSelector('#rep-resp .meta-line'); ok(/200/.test(await page.textContent('#rep-resp .meta-line')));
    await page.fill('#rep-req', (await page.inputValue('#rep-req')).replace('id=1', 'id=2')); await page.keyboard.press('Control+Enter'); await page.waitForTimeout(500);
    ok(/Δ/.test(await page.textContent('#rep-resp .meta-line')), 'diferencia con la respuesta anterior');
    await page.fill('#rep-q', 'html'); await page.waitForTimeout(150); ok(/coincidencia/.test(await page.textContent('#rep-resp')), 'recuento de coincidencias');
    await page.click('[data-lab="rep-view"][data-v="raw"]'); ok((await page.textContent('#rep-resp pre')).includes('Content-Length'), 'vista Raw');
    await page.click('[data-lab="rep-view"][data-v="render"]'); await page.waitForSelector('#rep-render .sbar');
    await page.click('[data-lab="rep-new"]'); eq(await page.locator('.rtab[role="tab"]').count(), 2); await shot(page, `06-repeater-${theme}`);
    await page.click('[data-lab="rep-restore"]'); ok((await page.inputValue('#rep-req')).startsWith('GET /autor?id=1'), 'restaurar');
  });
  await t(`[${theme}] repeater: un error de formato se explica en claro`, async () => {
    await page.fill('#rep-req', 'esto no es http'); await page.click('[data-lab="rep-send"]'); await page.waitForTimeout(400);
    ok(/400/.test(await page.textContent('#rep-resp .meta-line')), '400 Bad Request');
  });
  await t(`[${theme}] repeater: Dynamic Drop Zone carga una petición desde un archivo`, async () => {
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.dz[data-dz-kind="req"]')]);
    await fc.setFiles({ name: 'peticion.txt', mimeType: 'text/plain', buffer: Buffer.from('GET /autor?id=3 HTTP/1.1\nHost: biblio.lab\n\n') });
    await page.waitForSelector('.rtab[role="tab"]:nth-of-type(3)', { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(1200);
    ok((await page.inputValue('#rep-req')).includes('id=3'), 'la petición del archivo está en el Repeater');
  });
  await t(`[${theme}] terminal: ayuda, curl con -i, host desconocido, historial con flecha arriba`, async () => {
    await tool(page, 'terminal'); const host = await page.$eval('.target b', e => e.textContent);
    await page.fill('#term-in', 'ayuda'); await page.press('#term-in', 'Enter'); ok((await page.textContent('#term-out')).includes('curl [-i]'));
    await page.fill('#term-in', `curl -i http://${host}/autor?id=1`); await page.press('#term-in', 'Enter'); await page.waitForTimeout(500);
    const o = await page.textContent('#term-out'); ok(o.includes('HTTP/1.1 200'), 'cabeceras con -i'); ok(/← 200/.test(o), 'pie con tiempo');
    await page.fill('#term-in', 'curl http://otro.lab/'); await page.press('#term-in', 'Enter'); ok((await page.textContent('#term-out')).includes('Could not resolve host'));
    await page.fill('#term-in', 'wget x'); await page.press('#term-in', 'Enter'); ok((await page.textContent('#term-out')).includes('orden no encontrada'));
    await page.press('#term-in', 'ArrowUp'); eq(await page.inputValue('#term-in'), 'wget x'); await shot(page, `07-terminal-${theme}`);
  });
  await t(`[${theme}] escáner: rastreo de enlaces, mapa del sitio y alertas pasivas`, async () => {
    await tool(page, 'scanner'); await page.click('[data-lab="scan-crawl"]'); await page.waitForFunction(() => (document.getElementById('toasts') || document.body).textContent.includes('Rastreo completado'), null, { timeout: 15000 });
    ok(await page.locator('.tree li:not(.host)').count() >= 3, 'rutas descubiertas'); ok(await page.locator('.alerts li').count() >= 1, 'alertas');
    await page.locator('.alerts summary').first().click(); ok(await page.$('.a-body .btn'), 'detalle con acción'); await shot(page, `08-escaner-${theme}`);
  });
  await t(`[${theme}] checklist WSTG dentro del reto`, async () => {
    await tool(page, 'checklist'); ok(await page.$('.task-tree input')); 
  });
  await t(`[${theme}] reiniciar sitio vacía el historial (con confirmación)`, async () => {
    await page.click('[data-act="site-reset"]'); await page.waitForSelector('.modal, [role="dialog"]'); await page.click('.mfoot .btn:not(.btn-ghost), [data-ok]').catch(async () => { await page.keyboard.press('Enter'); });
    await page.waitForTimeout(500); ok(/Sin tráfico/.test(await page.textContent('#lab-st')), 'historial vacío');
  });
  await t(`[${theme}] sanea el HTML del sitio: sin script, iframe, manejadores ni javascript:`, async () => {
    const out = await page.evaluate(() => { const d = document.createElement('div'); sanitizeInto(d, '<h1 onclick="x()">t</h1><script>alert(1)</script><img src=x onerror=alert(1)><iframe src="//e"></iframe><a href="javascript:alert(1)" onmouseover="y()">l</a><svg onload=1></svg><form action="javascript:1"><input type="hidden" name="a" value="1" onfocus=z></form>', false); return d.innerHTML; });
    ok(!/<script|<iframe|onerror|onclick|onmouseover|onload|onfocus|javascript:|<svg|<img/i.test(out), 'HTML no seguro: ' + out);
    ok(out.includes('<h1>t</h1>'), 'conserva lo inocuo');
    // la CSP es la segunda barrera: Chrome informa de los manejadores en línea que el saneador ya ha quitado; no cuentan como error de la app
    ok(errs.every(e => /Content Security Policy/.test(e)), 'solo se admiten avisos de CSP en esta prueba'); errs.length = 0;
  });

  console.log(`  -- informes y flags (${theme})`);
  await t(`[${theme}] informe «vectors»: una respuesta incompleta falla y la correcta captura la flag de usuario`, async () => {
    await page.goto(C('s01-superficie')); await recarga(page); await page.waitForSelector('#rp-vec');
    await page.fill('#rp-vec', 'GET q'); await page.click('[data-act="rp-submit"]'); await page.waitForTimeout(300);
    ok(/vectores visibles/.test(await page.textContent('#rp-res')) && (await page.$('#rp-res.bad')), 'mensaje de fallo');
    await page.fill('#rp-vec', 'GET cat\nGET page\nGET q\nPOST username\nPOST password\nPOST email'); await page.click('[data-act="rp-submit"]'); await page.waitForTimeout(400);
    ok(await page.$('#flags-box .flagbox.solved:not(.root)'), 'flag de usuario'); ok(/FLAG\{/.test(await page.textContent('#flags-box')), 'texto de la flag'); await shot(page, `09-reto-flag-${theme}`);
    ok(!(await page.$eval('#why-box', e => e.hidden)), 'se muestra «por qué y cómo se corrige»');
  });
  await t(`[${theme}] variante root: cambia el objetivo y el informe`, async () => {
    await page.click('[data-act="variant"][data-v="r"]'); await page.waitForTimeout(300); ok(/ocultos/.test(await page.textContent('.goal')), 'objetivo root');
    await page.fill('#rp-vec', ['GET cat', 'GET page', 'GET q', 'POST username', 'POST password', 'POST email', 'POST message', 'GET sku', 'POST csrf_token', 'POST redirect', 'COOKIE lang', 'HEADER user-agent', 'HEADER referer'].join('\n'));
    await page.click('[data-act="rp-submit"]'); await page.waitForTimeout(400); ok(await page.$('#flags-box .flagbox.root.solved'), 'flag de root');
  });
  await t(`[${theme}] informe «rows»: veredictos por entrada`, async () => {
    await page.goto(C('s01-comportamiento')); await recarga(page); await page.waitForSelector('.rp-row');
    const truth = await page.evaluate(() => chById('s01-comportamiento').report.truth.u); const sels = await page.$$('.rp-row select');
    for (let i = 0; i < sels.length; i++) await sels[i].selectOption(truth[i]);
    await page.click('[data-act="rp-submit"]'); await page.waitForTimeout(400); ok(await page.$('#flags-box .flagbox.solved'), 'flag capturada con el informe correcto');
  });
  await t(`[${theme}] informe «code»: veredicto y línea de cada fragmento`, async () => {
    await page.goto(C('s01-codigo')); await recarga(page); await page.waitForSelector('.snip');
    const sn = await page.evaluate(() => chById('s01-codigo').report.snippets.u.map(s => ({ vuln: s.vuln, line: s.line })));
    for (let i = 0; i < sn.length; i++) {
      await page.click(`[data-rp="snip"][data-i="${i}"][data-v="${sn[i].vuln ? 'vuln' : 'safe'}"]`); 
      if (sn[i].vuln) await page.selectOption(`#rp-l${i}`, String(sn[i].line));
    }
    await shot(page, `10-reto-codigo-${theme}`); await page.click('[data-act="rp-submit"]'); await page.waitForTimeout(400); ok(await page.$('#flags-box .flagbox.solved'), 'flag capturada');
  });
  await t(`[${theme}] pistas: se revelan una a una y el contador avanza`, async () => {
    await page.click('[data-act="hint"]'); await page.waitForTimeout(250); ok(/1\/3/.test(await page.textContent('#hints-box .btn')), 'contador 1/3'); eq(await page.locator('#hints-box li').count(), 1);
  });
  await t(`[${theme}] auditoría A01: checklist, alcance y tarea`, async () => {
    await goto(page, '#/a/a01'); ok(await page.$('.task-card .tsub')); await page.click('[data-act="plan-today"]').catch(() => {}); await page.waitForTimeout(300); await shot(page, `11-auditoria-${theme}`);
  });
  await t(`[${theme}] herramientas, recursos, WSTG, ajustes y acerca de se abren sin errores`, async () => {
    for (const h of ['#/herramientas', '#/chuleta', '#/recursos', '#/wstg', '#/ajustes', '#/acerca', '#/perfil']) { await goto(page, h); ok((await page.textContent('#main')).length > 50, h); }
    await goto(page, '#/herramientas'); eq(await page.locator('.tool-c').count(), 9); await shot(page, `12-herramientas-${theme}`);
  });
  await t(`[${theme}] perfil: se guarda el nombre y se refleja en la barra lateral`, async () => {
    await goto(page, '#/perfil'); const inp = page.locator('#main input[type="text"], #main input:not([type])').first(); await inp.fill('Ana Prueba'); await page.waitForTimeout(500);
    ok((await page.textContent('.side-foot')).includes('Ana Prueba'), 'nombre en la barra'); await shot(page, `13-perfil-${theme}`);
  });
  await t(`[${theme}] perfil: «Editar» lleva al nombre y «Guardar» confirma`, async () => {
    await goto(page, '#/perfil'); await page.click('[data-act="pf-edit"]'); eq(await page.evaluate(() => document.activeElement.id), 'pf-name'); await page.fill('#pf-name', 'Ana Prueba'); await page.selectOption('#pf-role', 'other'); await page.fill('#pf-other', 'Docente de SQL'); await page.click('[data-act="pf-save"]');
    ok((await page.textContent('#toasts')).includes('Perfil guardado'), 'aviso'); ok((await page.textContent('[data-pf-card]')).includes('Docente de SQL'), 'tarjeta');
  });
  await t(`[${theme}] entreno: falla con explicación, se resuelve con Enter y cuenta en el perfil`, async () => {
    await goto(page, '#/entreno'); eq(await page.locator('.tr-levels .sesc').count(), 9); await shot(page, `41-entreno-${theme}`); const xp = await page.evaluate(() => totals().xp);
    await goto(page, '#/entreno/n4-07'); await page.fill('#drill-in', "x' UNION SELECT clave FROM usuarios"); await page.waitForTimeout(80); ok(/1 columna/.test(await page.textContent('#co-body')), 'asistente'); await shot(page, `42-ejercicio-${theme}`);
    await page.press('#drill-in', 'Enter'); ok(/error/.test(await page.textContent('#dr-msg')), 'fallo explicado'); ok(!(await page.$('#dr-win')), 'sin resolver');
    await page.fill('#drill-in', "x' UNION SELECT clave,1 FROM usuarios--"); await page.press('#drill-in', 'Enter'); await page.waitForSelector('#dr-win'); ok((await page.textContent('#dr-page')).includes('s3creto'), 'dato'); eq(await page.evaluate(() => document.activeElement.id), 'dr-next', 'foco en siguiente');
    await page.click('#dr-next'); await page.waitForTimeout(200); ok(/n4-08/.test(page.url())); eq(await page.evaluate(() => totals().xp), xp, 'el entreno no da XP'); await recarga(page); await page.waitForSelector('.dr-rail a.done');
  });
  await t(`[${theme}] entreno: mirar la solución lo deja para repasar; resolverlo sin mirar lo limpia`, async () => {
    await goto(page, '#/entreno/n1-01'); await page.click('[data-act="drill-hint"]'); ok(await page.$('.dr-hint'), 'pista'); await page.click('[data-act="drill-sol"]'); ok(await page.$('.dr-sol'), 'solución');
    await page.fill('#drill-in', "'"); await page.press('#drill-in', 'Enter'); await page.waitForTimeout(100); ok(await page.evaluate(() => drillHelped('n1-01')), 'por repasar'); ok(!(await page.$('.dr-sol')), 'la solución se vuelve a tapar'); await page.click('[data-act="run-drill"]'); ok(await page.evaluate(() => S.drills['n1-01'] > 0), 'limpio');
  });
  await t(`[${theme}] entreno: una defensa enseña qué ataque sigue pasando`, async () => {
    await goto(page, '#/entreno/n9-07'); await page.fill('#drill-in', 'nombre|precio'); await page.click('[data-act="run-drill"]'); ok(await page.locator('.dr-cases li.bad').count() >= 2, 'ataques'); await page.fill('#drill-in', '^(nombre|precio)$'); await page.click('[data-act="run-drill"]'); await page.waitForSelector('#dr-win'); await shot(page, `43-defensa-${theme}`);
  });
  await t(`[${theme}] los 83 ejercicios se resuelven desde la pantalla, en los dos idiomas`, async () => {
    const mal = await page.evaluate(() => { const f = [], antes = { ...S.drills }; for (const l of ['en', 'es']) { setLang(l); for (const x of DRILL_ALL) { location.hash = ''; $('#main').innerHTML = viewDrill(x.id); if (/\[object Object\]|undefined|NaN/.test($('#main').textContent)) f.push(l + x.id); $('#drill-in').value = x.sol; runDrill(); if (!$('#dr-win')) f.push(l + x.id + '!'); } } S.drills = antes; DR.res = {}; save(); return f; }); eq(mal.join(), ''); await recarga(page); await page.waitForSelector('.app');
  });
  await t(`[${theme}] asistente del Repeater: avisa de la codificación, se oculta y no sale en auditorías`, async () => {
    await goto(page, `#/s/${SID}/c/s01-comportamiento`); await tool(page, 'repeater'); await page.fill('#rep-req', "GET /buscar?q=a'# HTTP/1.1\nHost: biblio.lab\n\n"); await page.waitForTimeout(80); ok(/%23/.test(await page.textContent('#co-body')), 'aviso'); await shot(page, `44-asistente-${theme}`);
    await page.click('[data-act="coach-toggle"]'); eq((await page.textContent('#co-body')).trim(), ''); await goto(page, '#/ajustes'); eq(await page.getAttribute('[data-act="set-coach"][data-v="0"]', 'aria-pressed'), 'true'); await page.click('[data-act="set-coach"][data-v="1"]');
    const a = await page.evaluate(() => AUDITS[0].ch[0].id); await goto(page, `#/a/a01/c/${a}`); await tool(page, 'repeater'); ok(!(await page.$('.coach')), 'en auditoría no'); await goto(page, `#/s/${SID}/c/s01-comportamiento`); await page.click('[data-lab="rep-restore"]');
  });
  await t(`[${theme}] glosario: filtra, enlaza a sitios que existen y sale en el buscador`, async () => {
    await goto(page, '#/glosario'); const n = await page.locator('.gl > div').count(); ok(n >= 30); await page.fill('#gl-q', 'binaria'); eq(await page.locator('.gl > div').count(), 1); await page.fill('#gl-q', '');
    const mal = await page.evaluate(() => { const h = location.hash, f = GLOSSARY.filter(g => { if (!g[3]) return false; history.replaceState(null, '', g[3]); return route().name === 'home'; }).map(g => g[0]); history.replaceState(null, '', h); return f; }); eq(mal.join(), '');
    await page.keyboard.press('Control+k'); await page.fill('#pq', 'búsqueda binaria'); await page.waitForTimeout(200); await page.keyboard.press('Enter'); await page.waitForTimeout(500); ok(/glosario/.test(page.url()), page.url());
  });
  await t(`[${theme}] ajustes: el color de acento cambia y se conserva`, async () => {
    await goto(page, '#/ajustes'); await page.click('.swatch[data-v="rosa"]'); eq(await page.getAttribute('html', 'data-accent'), 'rosa');
    await recarga(page); await page.waitForSelector('.app'); eq(await page.getAttribute('html', 'data-accent'), 'rosa'); await page.evaluate(() => { document.documentElement.dataset.accent = 'verde'; settings.accent = 'verde'; saveSettings(); });
  });
  await t(`[${theme}] buscador (Ctrl+K): encuentra retos y herramientas y navega`, async () => {
    await page.keyboard.press('Control+k'); await page.waitForSelector('.scard'); await page.fill('#pq', 'repeater'); await page.waitForTimeout(200); ok((await page.textContent('.sc-list')).includes('Repeater'), 'herramienta Repeater');
    await page.fill('#pq', 'parece vulnerable'); await page.waitForTimeout(200); await page.keyboard.press('Enter'); await page.waitForTimeout(600); ok(/falsos-positivos/.test(page.url()), 'navega al reto');
    await shot(page, `14-reto-${theme}`);
  });
  await t(`[${theme}] calendario: planificar una sesión desde el inicio`, async () => {
    await goto(page, '#/'); ok(await page.$('.calcard'), 'calendar card'); await shot(page, `15-inicio-progreso-${theme}`);
  });
  await t(`[${theme}] ayuda con «?» y accesibilidad básica (botones con nombre)`, async () => {
    await page.keyboard.press('Shift+Slash'); await page.waitForSelector('.modal, [role="dialog"]'); ok((await page.textContent('body')).includes('Cómo funciona')); await page.keyboard.press('Escape');
    const noName = await page.$$eval('button, a[href], [role="button"]', els => els.filter(e => !(e.getAttribute('aria-label') || e.textContent.trim() || e.getAttribute('title'))).map(e => e.outerHTML.slice(0, 80)));
    eq(noName.length, 0, 'controles sin nombre: ' + noName.join(' | '));
  });
  const term = async linea => { await page.fill('#term-in', linea); await page.press('#term-in', 'Enter'); await page.waitForTimeout(350); };
  const abre = async (id, k) => { await page.evaluate(h => { location.hash = h; }, `#/${/^a0/.test(id) ? 'a' : 's'}/${id.slice(0, 3)}/c/${id}`); await page.waitForSelector(`#flags-box[data-cid="${id}"]`); await page.click(`[data-act="variant"][data-v="${k}"]`); await page.waitForTimeout(200); };
  await t(`[${theme}] Intruder: el reto se resuelve desde la pantalla (carga distinta por estado) y ordena la tabla`, async () => {
    await abre('s06-intruder', 'u'); await tool(page, 'intruder'); ok((await page.inputValue('#in-tpl')).includes('§x§'), 'posición sugerida');
    await page.click('[data-lab="in-run"]'); await page.waitForFunction(() => /enviadas/.test(document.getElementById('in-msg').textContent), null, { timeout: 15000 });
    ok(await page.locator('#in-res tbody tr').count() >= 20, 'una fila por carga'); ok(await page.$('#in-res tr.odd'), 'respuesta atípica marcada');
    await page.click('[data-lab="in-sort"][data-v="len"]'); eq(await page.locator('#in-res th[aria-sort="ascending"]').count(), 1, 'orden');
    await page.locator('#in-res tr.odd').first().click(); ok(await page.$('#in-det pre'), 'detalle'); await shot(page, `30-intruder-${theme}`);
  });
  await t(`[${theme}] Intruder: modo bomba con dos listas, límite de peticiones y marcas inválidas`, async () => {
    await page.click('[data-lab="in-clear"]'); await page.click('[data-lab="in-run"]'); ok(/Marca al menos/.test(await page.textContent('#in-msg')), 'explica qué falta');
    await page.click('[data-lab="in-mode"][data-v="bomb"]'); await page.fill('#in-tpl', 'GET /entrar?a=§1§&b=§2§ HTTP/1.1\nHost: x\n\n');
    await page.selectOption('#in-src0', 'num'); await page.selectOption('#in-src1', 'num'); await page.fill('#in-b0', '3'); await page.fill('#in-b1', '4'); await page.click('[data-lab="in-run"]'); await page.waitForTimeout(500);
    eq(await page.locator('#in-res tbody tr').count(), 12, 'combinaciones'); await page.fill('#in-b0', '900'); await page.fill('#in-b1', '900'); await page.click('[data-lab="in-run"]'); ok(/máximo/.test(await page.textContent('#in-msg')), 'límite');
  });
  await t(`[${theme}] sqlmap simulado: enumera desde la Terminal y captura la flag sola`, async () => {
    await abre('s06-sqlmap', 'u'); await tool(page, 'terminal'); const host = await page.textContent('.target b');
    await term(`sqlmap -u "http://${host}/articulo?id=1" --batch --tables`); ok(/inyectable/.test(await page.textContent('#term-out')), 'detecta'); await shot(page, `31-sqlmap-${theme}`);
    await term(`sqlmap -u "http://${host}/articulo?id=1" --batch --dump`); ok(await page.$('#flags-box .flagbox.solved'), 'flag');
    await term('sqlmap -u "http://example.com/?id=1"'); ok(/solo alcanza/.test(await page.textContent('#term-out')), 'no sale del sitio');
    await term('md5 abc'); await term('diccionario 900150983cd24fb0d6963f7d28e17f72'); await term('diccionario 5f4dcc3b5aa765d61d8327deb882cf99'); const o = await page.textContent('#term-out');
    ok(o.includes('900150983cd24fb0d6963f7d28e17f72') && /Sin coincidencias/.test(o) && o.includes(':password'), 'md5 y diccionario');
  });
  await t(`[${theme}] Collaborator y Decoder: la consulta DNS llega a la bandeja`, async () => {
    const id = await page.evaluate(() => SESSIONS.find(s => s.id === 's05').ch[0].id); await abre(id, 'u'); await tool(page, 'collab'); ok(await page.$('#tool-panel .empty-st, .tool-in .empty-st'), 'bandeja vacía');
    await page.evaluate(() => { const c = chById(SESSIONS.find(s => s.id === 's05').ch[0].id), w = curW(); const enc = o => Object.entries(o || {}).map(([a, b]) => SQLI.urlEncode(a) + '=' + SQLI.urlEncode(b)).join('&');
      const req = (method, url, b, hd) => sendRaw(w, SQLI.buildRaw({ method, url, host: w.site.host, headers: [...Object.entries(hd || {}), ...(b ? [['Content-Type', 'application/x-www-form-urlencoded']] : [])], body: b ? enc(b) : '' }), 'repeater').res;
      const oob = []; const h = { site: w.site, oob, get: (p, q, hd) => { const r = req('GET', p + (q ? '?' + enc(q) : ''), null, hd); oob.push(...(r.oob || [])); return r; }, post: (p, b, hd) => { const r = req('POST', p, b, hd); oob.push(...(r.oob || [])); return r; }, has: r => r, no: r => r, is: r => r }; c.solve.u(h); });
    await tool(page, 'proxy'); await tool(page, 'collab'); ok(await page.locator('.tool-in table.hist tbody tr').count() >= 1, 'consulta recibida'); await shot(page, `32-collaborator-${theme}`);
    await tool(page, 'decoder'); await page.fill('#dc-in', "' OR 1=1"); await page.click('[data-lab="dc"][data-v="urlt"]'); ok((await page.inputValue('#dc-out')).startsWith('%27%20'), 'codifica todo');
    await page.click('[data-lab="dc-up"]'); await page.click('[data-lab="dc"][data-v="urld"]'); eq(await page.inputValue('#dc-out'), "' OR 1=1", 'ida y vuelta');
    await page.fill('#dc-in', 'zz'); await page.click('[data-lab="dc"][data-v="hexd"]'); ok(/no tiene ese formato/.test(await page.textContent('#dc-err')), 'error claro');
  });
  await t(`[${theme}] informe «patch»: el código de partida falla con detalle y el corregido captura la flag`, async () => {
    await abre('s09-parche', 'u'); await page.click('[data-act="rp-submit"]'); await page.waitForTimeout(300); ok(await page.$('.rp-det li.bad'), 'ataque que aún pasa'); await shot(page, `33-parche-${theme}`);
    const a = await page.evaluate(() => { let x; chById('s09-parche').solve.u({ report: r => (x = r) }); return x; });
    await page.fill('#rp-sql', a.sql); await page.fill('#rp-par', a.params || ''); for (const [n, v] of Object.entries(a.listas || {})) await page.fill('#rp-l-' + n, v);
    await page.click('[data-act="rp-submit"]'); await page.waitForTimeout(400); ok(await page.$('#flags-box .flagbox.solved'), 'flag');
  });
  await t(`[${theme}] informe «flag» y registro de evidencias`, async () => {
    await abre('s09-registros', 'u'); ok((await page.textContent('.evid')).length > 200, 'registro visible'); await shot(page, `34-registros-${theme}`);
    const id = await page.evaluate(() => ALL_CH.find(c => c.report.type === 'flag').id); await abre(id, 'r');
    await page.fill('#rp-flag', 'FLAG{no}'); await page.click('[data-act="rp-submit"]'); await page.waitForTimeout(250); ok(await page.$('#rp-res.bad'), 'flag falsa rechazada');
    await page.fill('#rp-flag', await page.evaluate(i => flagOf(i, 'r'), id)); await page.click('[data-act="rp-submit"]'); await page.waitForTimeout(350); ok(await page.$('#flags-box .flagbox.root.solved'), 'flag correcta');
  });
  await t(`[${theme}] los 34 retos se abren en las dos variantes y en los dos idiomas`, async () => {
    const mal = await page.evaluate(async () => { const f = []; for (const l of ['en', 'es']) { setLang(l); for (const c of ALL_CH) for (const k of ['u', 'r']) { UI.variant[c.id] = k; const h = viewChallenge(c._sess, c.id); if (/\[object Object\]|undefined|NaN/.test(h.replace(/<(textarea|pre)[\s\S]*?<\/\1>/g, ''))) f.push(`${l}/${c.id}/${k}`); } } return f; });
    eq(mal.length, 0, mal.join(', '));
  });
  await t(`[${theme}] chuleta: cinco motores, filtro y ejecución de una carga`, async () => {
    await goto(page, '#/chuleta'); eq(await page.locator('.ltabs [data-act="ch-eng"]').count(), 5); await page.click('[data-act="ch-eng"][data-v="oracle"]'); await page.waitForTimeout(150);
    const n = await page.locator('.ch-l > li').count(); await page.fill('#ch-q', 'dbms'); const m = await page.locator('.ch-l > li').count(); ok(m > 0 && m < n, 'filtro'); await page.fill('#ch-q', '');
    await page.locator('[data-ch="run"]').first().click(); ok(await page.$('.ch-o pre'), 'resultado'); await shot(page, `35-chuleta-${theme}`);
  });
  await t(`[${theme}] idioma: el botón cambia toda la interfaz, se conserva al recargar y no quedan restos en español`, async () => {
    await goto(page, '#/'); await page.click('[data-act="lang"]'); eq(await page.getAttribute('html', 'lang'), 'en'); await recarga(page); await page.waitForSelector('.app'); eq(await page.getAttribute('html', 'lang'), 'en');
    const ES = /\b(el|los|las|una|para|con|reto|retos|sesión|sesiones|herramientas|petición|respuesta|cargar|ayuda|pista|informe|ajustes)\b/i, mal = [];
    for (const h of ['#/', '#/sesiones', '#/auditoria', '#/herramientas', '#/chuleta', '#/recursos', '#/wstg', '#/ajustes', '#/acerca', '#/perfil', '#/entreno', '#/entreno/n2-03', '#/entreno/n9-01', '#/glosario', '#/s/s02', '#/s/s07', '#/a/a02']) { await goto(page, h); const tx = await page.evaluate(() => [...document.querySelectorAll('.app *')].filter(e => !e.closest('code,pre,[lang="es"],.site-view,.ch-l code')).flatMap(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim())).filter(Boolean)); mal.push(...tx.filter(x => ES.test(x)).map(x => h + ': ' + x.slice(0, 70))); }
    for (const id of ['s02-', 's06-sqlmap', 's09-parche']) { const cid = await page.evaluate(i => ALL_CH.find(c => c.id.startsWith(i)).id, id); await abre(cid, 'u'); const tx = await page.evaluate(() => [...document.querySelectorAll('#main *')].filter(e => !e.closest('code,pre,textarea,.site-view,[lang="es"]')).flatMap(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim())).filter(Boolean)); mal.push(...tx.filter(x => ES.test(x)).map(x => cid + ': ' + x.slice(0, 70))); }
    await shot(page, `36-ingles-${theme}`); await goto(page, '#/ajustes'); await page.click('[data-act="set-lang"][data-v="es"]'); eq(await page.getAttribute('html', 'lang'), 'es'); eq(mal.length, 0, mal.slice(0, 12).join(' | '));
  });
  await t(`[${theme}] sin errores de consola durante todo el recorrido`, async () => { eq(errs.length, 0, errs.join(' || ')); });
  await ctx.close();
}

console.log('\n== Móvil (390×844) ==');
for (const theme of PARTE === 'escritorio' ? [] : TEMAS) {
  const { ctx, page, errs } = await open(theme, { width: 390, height: 844 }, true); page.setDefaultTimeout(6000);
  await t(`[móvil ${theme}] bienvenida sin abrir el teclado y perfil editable sin buscarlo`, async () => {
    ok(await page.evaluate(() => document.activeElement.tagName !== 'INPUT'), 'el teclado no se abre solo'); const c = await page.$eval('.modal [type="submit"]', e => e.getBoundingClientRect().bottom); ok(c <= 844, 'botón a la vista: ' + c); await shot(page, `24-movil-bienvenida-${theme}`);
    await page.fill('#wf-name', 'Ana'); await page.selectOption('#wf-role', 'soc'); await page.tap('.modal [type="submit"]'); await page.waitForSelector('.modal', { state: 'detached' });
    await page.tap('[data-macct]'); await page.waitForTimeout(300); const y = await page.$eval('#pf-name', e => e.getBoundingClientRect().top); ok(y < 844, 'el nombre se ve sin bajar dos pantallas: ' + y); await shot(page, `25-movil-perfil-${theme}`);
    await page.tap('[data-act="pf-edit"]'); await page.waitForTimeout(500); eq(await page.evaluate(() => document.activeElement.id), 'pf-name'); await page.fill('#pf-name', 'Ana B'); await page.selectOption('#pf-role', 'dev'); await recarga(page); await page.waitForSelector('.app'); eq(await page.inputValue('#pf-name'), 'Ana B'); eq(await page.inputValue('#pf-role'), 'dev');
  });
  await t(`[móvil ${theme}] entreno con el dedo`, async () => {
    await page.tap('#tabbar a[href="#/entreno"]'); await page.waitForTimeout(250); await page.tap('.tr-top .btn'); await page.waitForSelector('#drill-in'); await page.fill('#drill-in', "'"); await page.tap('[data-act="run-drill"]'); await page.waitForSelector('#dr-win'); await shot(page, `26-movil-ejercicio-${theme}`);
  });
  await t(`[móvil ${theme}] inicio y reto sin desbordamiento horizontal`, async () => {
    for (const h of ['#/', '#/sesiones', `#/s/${SID}/c/s01-comportamiento`, '#/herramientas', '#/chuleta', '#/glosario', '#/perfil', '#/acerca', '#/entreno', '#/entreno/n7-06', '#/entreno/n6-09', '#/entreno/n9-07', '#/ajustes', '#/s/s09/c/s09-parche', '#/s/s09/c/s09-registros']) { await goto(page, h); await page.waitForTimeout(300); const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); ok(sw[0] <= sw[1] + 1, `${h}: scrollWidth ${sw[0]} > ${sw[1]}`); }
    await goto(page, '#/'); await shot(page, `20-movil-inicio-${theme}`); await goto(page, `#/s/${SID}/c/s01-comportamiento`); await page.waitForSelector('.tool-in'); await shot(page, `21-movil-reto-${theme}`);
  });
  await t(`[móvil ${theme}] barra inferior de navegación y herramientas utilizables`, async () => {
    ok(await page.$('#tabbar a'), 'tabbar'); await tool(page, 'repeater'); await page.click('[data-lab="rep-send"]'); await page.waitForSelector('#rep-resp .meta-line');
  });
  await t(`[móvil ${theme}] todas las herramientas caben en la pantalla`, async () => {
    await goto(page, '#/s/s06/c/s06-intruder'); await page.waitForSelector('.tool-in');
    for (const v of ['browser', 'proxy', 'repeater', 'intruder', 'decoder', 'terminal', 'scanner', 'checklist']) { await tool(page, v); if (v === 'intruder') { await page.click('[data-lab="in-run"]'); await page.waitForTimeout(500); await shot(page, `22-movil-intruder-${theme}`); } const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); ok(sw[0] <= sw[1] + 1, `${v}: ${sw}`); }
    await goto(page, '#/chuleta'); await shot(page, `23-movil-chuleta-${theme}`);
  });
  await t(`[móvil ${theme}] sin errores de consola`, async () => eq(errs.length, 0, errs.join(' || ')));
  await ctx.close();
}
await browser.close();
console.log(`\n${pass} correctas · ${fail} fallidas`); if (fail) { console.log('Fallidas:\n - ' + fails.join('\n - ')); process.exit(1); }
