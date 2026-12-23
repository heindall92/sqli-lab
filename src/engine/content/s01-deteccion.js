/* Sesión 1 · Detección: cómo se encuentra una inyección SQL en un sitio web (reconocimiento, comportamiento, código, falsos positivos). */
import { esc, L } from '../util.js';
import { shopDb, money } from '../kit.js';

const lower = s => String(s ?? '').trim().toLowerCase();

/* ------------------------------------------------------------------ 1.1 superficie ------------------------------------------------------------------ */
const VEC_ALL = {
  main: ['get cat', 'get page', 'get q', 'post username', 'post password', 'post email', 'post message', 'get sku'],
  hidden: ['post csrf_token', 'post redirect', 'cookie lang', 'header user-agent', 'header referer'],
};
const surface = {
  id: 's01-superficie', t: 'Inventario de la superficie de ataque', kind: 'recon', ctx: 'html', tool: 'browser', wstg: 'INPV-05', lvl: 1,
  brief: 'Antes de inyectar nada hay que saber dónde puede entrar un dato. Recorre el sitio y apunta cada vector: parámetros de la URL, campos de formulario (también los ocultos), cookies y cabeceras que la página usa.',
  goal: { u: 'Lista al menos 6 de los 8 vectores visibles (GET, POST y JSON) en formato «MÉTODO nombre», uno por línea.', r: 'Lista los 5 vectores ocultos (campo oculto, cookie y cabeceras que el servidor refleja) y al menos 8 en total, sin inventar ninguno.' },
  hints: ['Mira el código fuente de cada página: los <input type="hidden"> también viajan al servidor y también se pueden manipular.', 'Las cookies y cabeceras no se ven en el formulario. La página /visitas muestra datos que vienen de cabeceras de tu navegador: pruébala.', 'Formato: GET q, POST username, COOKIE lang, HEADER user-agent. Un vector inventado resta.'],
  why: 'Una inyección solo es posible donde un dato controlado por el usuario llega a una consulta. El inventario de entradas es el primer paso de la WSTG-INPV-05: parámetros GET/POST, JSON, campos ocultos, cookies y cabeceras (User-Agent, Referer, X-Forwarded-For) que la aplicación registra o consulta en la base de datos.',
  fix: 'Trata cada entrada como no confiable, sin importar de dónde venga: parametriza todas las consultas, también las de los registros de visitas, las preferencias en cookies y las cabeceras.',
  code: { u: '// Páginas del sitio\n/catalogo?cat=..&page=..   (GET)\n/buscar?q=..              (GET)\n/login                    (POST username, password)\n/contacto                 (POST email, message)\n/api/stock?sku=..         (GET → JSON)', r: '// Lo que no se ve en el formulario\n<input type="hidden" name="csrf_token">\n<input type="hidden" name="redirect">\nCookie: lang=es\nUser-Agent / Referer  →  /visitas', s: '' },
  ref: { u: 'GET cat\nGET page\nGET q\nPOST username\nPOST password\nPOST email\nPOST message\nGET sku', r: 'POST csrf_token\nPOST redirect\nCOOKIE lang\nHEADER user-agent\nHEADER referer\n(+ los visibles)' },
  site: {
    host: 'libros.lab', dbms: 'mysql', title: 'Librería Atlas', nav: [['/', 'Inicio'], ['/catalogo?cat=novela&page=1', 'Catálogo'], ['/buscar?q=', 'Buscar'], ['/login', 'Acceder'], ['/contacto', 'Contacto'], ['/visitas', 'Visitas']],
    db: () => shopDb({ flag: 'x', flagIn: 'none' }),
    pages: {
      '/': c => c.page('Inicio', `<h1>Librería Atlas</h1><p>Libros nuevos y de ocasión. Idioma: <b>${esc(c.cookie('lang') || 'es')}</b>.</p><ul><li><a href="/catalogo?cat=novela&page=1">Catálogo por categoría</a></li><li><a href="/api/stock?sku=LB-101">Consultar stock (API)</a></li></ul>`),
      '/catalogo': c => c.page('Catálogo', `<h1>Catálogo: ${esc(c.get('cat') || 'todo')}</h1><p>Página ${esc(c.get('page') || '1')} · 12 títulos</p><ul><li>El jardín de arena — 14,90 €</li><li>Mar de fondo — 12,50 €</li></ul>`),
      '/buscar': c => c.page('Buscar', `<h1>Buscar</h1><form method="GET" action="/buscar"><input name="q" value="${esc(c.get('q') || '')}"><button>Buscar</button></form>${c.get('q') ? '<p>0 resultados.</p>' : ''}`),
      '/login': c => c.req.method === 'POST' ? c.page('Acceder', '<h1>Credenciales no válidas</h1>') : c.page('Acceder', `<h1>Acceder</h1><form method="POST" action="/login"><input type="hidden" name="csrf_token" value="a91f03c7e2b8"><input type="hidden" name="redirect" value="/cuenta"><label>Usuario <input name="username"></label><label>Contraseña <input name="password" type="password"></label><button>Entrar</button></form>`),
      '/contacto': c => c.req.method === 'POST' ? c.page('Contacto', '<h1>Mensaje enviado</h1>') : c.page('Contacto', `<h1>Contacto</h1><form method="POST" action="/contacto"><input name="email" placeholder="tu correo"><textarea name="message"></textarea><button>Enviar</button></form>`),
      '/api/stock': c => c.json({ sku: c.get('sku') || 'LB-101', stock: 14, almacen: 'Madrid' }),
      '/visitas': c => c.page('Visitas', `<h1>Tu visita</h1><p>Navegador detectado: <code>${esc(c.header('user-agent') || '—')}</code></p><p>Llegaste desde: <code>${esc(c.header('referer') || 'directo')}</code></p><p>Idioma guardado en cookie: <code>${esc(c.cookie('lang') || 'es')}</code></p>`),
    },
  },
  start: { u: 'GET / HTTP/1.1', r: 'GET / HTTP/1.1' },
  report: {
    type: 'vectors', label: 'Tu inventario de vectores (uno por línea: MÉTODO nombre)', ph: 'GET q\nPOST username\nCOOKIE lang\nHEADER user-agent',
    check(answer, lvl) {
      const got = [...new Set(String(answer).split(/\n+/).map(l => lower(l).replace(/\s+/g, ' ')).filter(Boolean))];
      const all = [...VEC_ALL.main, ...VEC_ALL.hidden], valid = got.filter(x => all.includes(x)), bad = got.filter(x => !all.includes(x));
      const mainHit = VEC_ALL.main.filter(x => got.includes(x)).length, hidHit = VEC_ALL.hidden.filter(x => got.includes(x)).length;
      if (lvl === 'u') return mainHit >= 6 ? { ok: true, msg: L(`Inventario correcto: ${mainHit}/8 vectores visibles.`, `Correct inventory: ${mainHit}/8 visible vectors.`) } : { ok: false, msg: L(`Llevas ${mainHit}/8 vectores visibles. Necesitas 6.`, `You have ${mainHit}/8 visible vectors. You need 6.`) };
      if (hidHit === 5 && valid.length >= 8 && bad.length <= 1) return { ok: true, msg: L(`Inventario completo: ${hidHit}/5 ocultos y ${valid.length} válidos.`, `Full inventory: ${hidHit}/5 hidden and ${valid.length} valid.`) };
      return { ok: false, msg: L(`Ocultos: ${hidHit}/5 · válidos: ${valid.length} · inventados: ${bad.length}. Necesitas los 5 ocultos, 8 válidos y como mucho 1 inventado.`, `Hidden: ${hidHit}/5 · valid: ${valid.length} · invented: ${bad.length}. You need the 5 hidden ones, 8 valid and at most 1 invented.`) };
    },
  },
  solve: { u: h => h.report('GET cat\nGET page\nGET q\nPOST username\nPOST password\nPOST email'), r: h => h.report(VEC_ALL.main.concat(VEC_ALL.hidden).join('\n')) },
};

/* ------------------------------------------------------------------ 1.2 comportamiento ------------------------------------------------------------------ */
const OPT_TECH = [['no', 'No vulnerable'], ['error', 'SQLi basada en errores'], ['bool', 'SQLi booleana (ciega)'], ['time', 'SQLi por tiempo (ciega)'], ['union', 'SQLi con UNION']];
const bibDb = F => ({
  tables: [
    { name: 'authors', cols: 'id INTEGER PRIMARY KEY, name TEXT, country TEXT', rows: [[1, 'Ana Rivas', 'ES'], [2, 'Tomás Beltrán', 'MX'], [3, 'Clara Ortiz', 'AR']] },
    { name: 'books', cols: 'id INTEGER PRIMARY KEY, isbn TEXT, title TEXT, price REAL', rows: [[1, '978-84-376-0494-7', 'El jardín de arena', 14.9], [2, '978-84-204-8191-0', 'Mar de fondo', 12.5]] },
    { name: 'reviews', cols: 'id INTEGER PRIMARY KEY, book TEXT, stars INTEGER', rows: [[1, 'jardin', 5], [2, 'jardin', 4], [3, 'mar', 3]] },
    { name: 'secrets', cols: 'id INTEGER PRIMARY KEY, v TEXT', rows: [[1, F]] },
  ],
});
const behavior = {
  id: 's01-comportamiento', t: 'Detección por comportamiento', kind: 'detect', ctx: 'mysql', tool: 'burp', wstg: 'INPV-05', lvl: 1,
  brief: 'Cinco páginas de una biblioteca reciben datos tuyos. Solo algunas están rotas. Pruébalas con el Repeater: comilla y error, condición verdadera frente a falsa, y tiempo. Después entrega un informe con el veredicto de cada una.',
  goal: { u: 'Clasifica correctamente las 5 páginas: vulnerable (y con qué técnica) o no vulnerable.', r: 'Clasifica correctamente las 7 páginas, incluyendo una cookie y un cuerpo JSON.' },
  hints: ['Para cada parámetro, envía tres cosas: una comilla (¿error?), «AND 1=1» frente a «AND 1=2» (¿cambia la respuesta?) y un retardo (¿tarda?). Compara longitud y tiempo.', 'Si el servidor valida el formato (solo dígitos) o usa consultas preparadas, la comilla no rompe nada. Si una página siempre tarda lo mismo, el retardo no depende de tu entrada.', 'Las cookies y los cuerpos JSON también se prueban en el Repeater: edita la cabecera Cookie o el cuerpo y envía.'],
  why: 'Detectar una inyección es contrastar hipótesis con el comportamiento de la aplicación: el error de la base de datos, un cambio de contenido o de longitud entre una condición verdadera y una falsa, o un retardo controlado por ti. Ninguna señal por sí sola basta: hay que repetirla y variar la entrada.',
  fix: 'Parametriza toda consulta. Validar el tipo (solo dígitos) es un buen complemento, pero no sustituye a la parametrización.',
  code: { u: `// /autor?id=            numérico, sin comillas, errores ocultos\n$r = mysqli_query($db, "SELECT name, country FROM authors WHERE id = " . $_GET['id']);\n// /libro?isbn=          validado con regex ^[0-9-]{10,17}$\n// /buscar?q=            consulta preparada\n// /lento?x=             siempre +2,4 s (limitador de tasa)\n// /resenas?libro=       con comillas y errores visibles`, r: '// u + /preferencias (cookie tema, SLEEP)\n// + /api/precio (JSON {"sku":…}, booleana)', s: '' },
  ref: { u: '/autor?id=1 AND 1=1  vs  1 AND 1=2 → distinta longitud: booleana.\n/resenas?libro=x\' → error MySQL: error.\n/libro, /buscar y /lento: no vulnerables.', r: 'Cookie tema=claro\' AND SLEEP(3)-- - → tiempo.\nPOST /api/precio {"sku":"1 AND 1=2"} → booleana.' },
  site: {
    host: 'biblio.lab', dbms: 'mysql', title: 'Biblioteca Municipal', nav: [['/autor?id=1', 'Autor'], ['/libro?isbn=978-84-376-0494-7', 'Libro'], ['/buscar?q=jardin', 'Buscar'], ['/lento?x=1', 'Informe'], ['/resenas?libro=jardin', 'Reseñas']],
    hideErrors: false,
    db: F => bibDb(F),
    pages: {
      '/': c => c.page('Inicio', '<h1>Biblioteca Municipal</h1><p>Catálogo en línea.</p>'),
      '/autor': c => { const id = c.get('id') ?? '1'; const r = c.q(`SELECT name, country FROM authors WHERE id = ${id}`); if (!r.ok) return c.page('Autor', '<p class="err">No se pudo cargar la ficha.</p>'); return c.page('Autor', r.rows.length ? `<h1>${esc(r.rows[0][0])}</h1><p>País: ${esc(r.rows[0][1])}</p><p>Obras publicadas en nuestro catálogo.</p>` : '<h1>Autor no encontrado</h1>'); },
      '/libro': c => { const isbn = c.get('isbn') ?? ''; if (!/^[0-9-]{10,17}$/.test(isbn)) return c.page('Libro', '<h1>ISBN no válido</h1><p class="err">El ISBN solo puede contener dígitos y guiones.</p>'); const r = c.safe('SELECT title, price FROM books WHERE isbn = ?', [isbn]); return c.page('Libro', r.rows.length ? `<h1>${esc(r.rows[0][0])}</h1><p>${money(r.rows[0][1])}</p>` : '<h1>Libro no encontrado</h1>'); },
      '/buscar': c => { const q = c.get('q') ?? ''; const r = c.safe('SELECT title FROM books WHERE title LIKE ?', ['%' + q + '%']); return c.page('Buscar', `<h1>Resultados para «${esc(q)}»</h1>${r.rows.length ? '<ul>' + r.rows.map(x => `<li>${esc(x[0])}</li>`).join('') + '</ul>' : '<p>0 resultados.</p>'}`); },
      '/lento': c => { c.site.backend.delay += 2400; return c.page('Informe', `<h1>Informe generado</h1><p>Parámetro recibido: ${esc(c.get('x') || '')}</p><p class="muted">Este informe tarda siempre lo mismo: el servidor limita la tasa de peticiones.</p>`); },
      '/resenas': c => { const b = c.get('libro') ?? 'jardin'; const r = c.q(`SELECT stars FROM reviews WHERE book = '${b}'`); if (!r.ok) return c.page('Reseñas', c.dbError(r)); const avg = r.rows.length ? (r.rows.reduce((s, x) => s + x[0], 0) / r.rows.length).toFixed(1) : '—'; return c.page('Reseñas', `<h1>Reseñas</h1><p>Valoración media: ${avg} (${r.rows.length} votos)</p>`); },
    },
  },
  start: { u: 'GET /autor?id=1 HTTP/1.1', r: 'GET /autor?id=1 HTTP/1.1' },
  report: {
    type: 'rows', label: 'Informe de hallazgos', options: OPT_TECH,
    rows: { u: [['/autor?id=', 'Parámetro id de /autor'], ['/libro?isbn=', 'Parámetro isbn de /libro'], ['/buscar?q=', 'Parámetro q de /buscar'], ['/lento?x=', 'Parámetro x de /lento'], ['/resenas?libro=', 'Parámetro libro de /resenas']], r: [['/autor?id=', 'Parámetro id de /autor'], ['/libro?isbn=', 'Parámetro isbn de /libro'], ['/buscar?q=', 'Parámetro q de /buscar'], ['/lento?x=', 'Parámetro x de /lento'], ['/resenas?libro=', 'Parámetro libro de /resenas'], ['Cookie tema', 'Cookie «tema» de /preferencias'], ['JSON sku', 'Campo «sku» de POST /api/precio']] },
    truth: { u: ['bool', 'no', 'no', 'no', 'error'], r: ['bool', 'no', 'no', 'no', 'error', 'time', 'bool'] },
    check(ans, lvl) { const truth = this.truth[lvl]; const ok = truth.filter((t, i) => ans[i] === t).length; return ok === truth.length ? { ok: true, msg: L(`Informe perfecto: ${ok}/${truth.length}.`, `Perfect report: ${ok}/${truth.length}.`) } : { ok: false, msg: L(`${ok}/${truth.length} veredictos correctos. Revisa los que no hayas probado con comilla, condición booleana y retardo.`, `${ok}/${truth.length} verdicts right. Review the ones you have not tested with a quote, a boolean condition and a delay.`) }; },
  },
  solve: { u: h => h.report(['bool', 'no', 'no', 'no', 'error']), r: h => h.report(['bool', 'no', 'no', 'no', 'error', 'time', 'bool']) },
};
/* El nivel root añade /preferencias (cookie) y /api/precio (JSON) al mismo sitio */
{
  const base = behavior.site.pages;
  const prev = behavior.site.setup;
  behavior.site.pages = {
    ...base,
    '/preferencias': c => { const t = c.cookie('tema') ?? 'claro'; if (c.level === 'u') return c.page('Preferencias', `<h1>Preferencias</h1><p>Tema: ${esc(t)}</p>`); const r = c.q(`SELECT '${t}'`); return c.page('Preferencias', `<h1>Preferencias</h1><p>Tema aplicado.</p>`); },
    '/api/precio': c => { if (c.level === 'u') return c.json({ error: 'no disponible' }, 404); const sku = c.json_body?.() ?? c.req.json?.sku; const r = c.q(`SELECT price FROM books WHERE id = ${sku ?? 0}`); if (!r.ok) return c.json({ error: 'consulta fallida' }, 500); return c.json(r.rows.length ? { precio: r.rows[0][0] } : { precio: null }); },
  };
}

/* ------------------------------------------------------------------ 1.3 revisión de código ------------------------------------------------------------------ */
const SNIPS = {
  u: [
    { lang: 'PHP', code: '$id = $_GET[\'id\'];\n$q = "SELECT * FROM users WHERE id = " . $id;\n$res = $mysqli->query($q);', vuln: true, line: 2, why: 'La entrada se concatena en la consulta sin parametrizar.' },
    { lang: 'Python', code: 'name = request.args.get("name")\ncur.execute(\n    "SELECT * FROM users WHERE name = %s", (name,)\n)', vuln: false, why: 'Marcador %s con parámetros separados: el controlador los envía como datos.' },
    { lang: 'Node.js', code: 'const name = req.query.name;\ndb.query("SELECT * FROM items WHERE name = \'" + name + "\'", cb);', vuln: true, line: 2, why: 'Concatenación con comillas: un apóstrofo cierra la cadena.' },
    { lang: 'Java', code: 'PreparedStatement ps = conn.prepareStatement(\n    "SELECT * FROM users WHERE email = ?");\nps.setString(1, email);', vuln: false, why: 'Consulta preparada con enlace de parámetros.' },
    { lang: 'C#', code: 'string id = Request["id"];\nvar cmd = new SqlCommand("SELECT * FROM Orders WHERE Id = " + id, conn);\nvar rd = cmd.ExecuteReader();', vuln: true, line: 2, why: 'SqlCommand sin SqlParameter: concatenación directa.' },
    { lang: 'PHP (PDO)', code: '$stmt = $pdo->prepare("SELECT * FROM t WHERE id = :id");\n$stmt->execute([\'id\' => $_GET[\'id\']]);', vuln: false, why: 'Marcador con nombre y execute con valores: sentencia preparada real.' },
  ],
  r: [
    { lang: 'Python', code: 'sort = request.args.get("sort", "name")\nsql = f"SELECT * FROM products WHERE cat = %s ORDER BY {sort}"\ncur.execute(sql, (cat,))', vuln: true, line: 2, why: 'El valor va enlazado, pero ORDER BY se construye con f-string: los identificadores no se pueden parametrizar y hay que usar una lista blanca.' },
    { lang: 'Java', code: 'String sql = "SELECT * FROM users WHERE name = \'" + name + "\'";\nPreparedStatement ps = conn.prepareStatement(sql);\nResultSet rs = ps.executeQuery();', vuln: true, line: 1, why: 'Usar PreparedStatement no sirve si la cadena ya viene concatenada: la inyección ocurre antes de preparar.' },
    { lang: 'Node.js', code: 'const id = mysql.escape(req.query.id);\ndb.query("SELECT * FROM items WHERE id = " + id, cb);', vuln: false, why: 'mysql.escape cita y escapa el valor (queda entre comillas): no hay salida del literal. Aun así es preferible un marcador ?.' },
    { lang: 'PHP', code: '$id = intval($_GET[\'id\']);\n$q = "SELECT * FROM users WHERE id = " . $id;\n$res = $mysqli->query($q);', vuln: false, why: 'intval garantiza un entero: no hay forma de colar sintaxis SQL.' },
    { lang: 'Django', code: 'users = User.objects.raw(\n    "SELECT * FROM auth_user WHERE username = \'%s\'" % username\n)', vuln: true, line: 2, why: 'raw() con formato de cadena de Python (%): concatenación disfrazada. Debe ser raw(sql, [username]).' },
    { lang: 'PHP (segundo orden)', code: '// el usuario se registró con una consulta preparada…\n$u = $_SESSION[\'username\'];            // se lee de la BD\n$db->query("UPDATE users SET pass=\'$new\' WHERE username=\'$u\'");', vuln: true, line: 3, why: 'Segundo orden: el nombre almacenado (admin\'-- -) se concatena al actualizar la contraseña. Los datos de la BD tampoco son de confianza.' },
  ],
};
const codeRev = {
  id: 's01-codigo', t: 'Revisión de código: ¿dónde está la inyección?', kind: 'review', ctx: 'code', tool: 'code', wstg: 'INPV-05', lvl: 2,
  brief: 'En una auditoría con acceso al código la detección es más rápida y más fiable. Revisa seis fragmentos de backend: dime cuáles son vulnerables y señala la línea culpable.',
  goal: { u: 'Clasifica los 6 fragmentos y marca la línea vulnerable en cada uno que lo sea.', r: 'Seis fragmentos más sutiles: ORDER BY dinámico, PreparedStatement mal usado, escape de librería, cast a entero y segundo orden.' },
  hints: ['Busca dónde el dato del usuario se une a la cadena SQL antes de llegar al motor: «+», f-strings, «.», «%» o interpolación.', 'Una consulta parametrizada separa la sentencia de los valores. Los nombres de columna y el ORDER BY no admiten marcadores.', 'Convertir a entero o escapar con la función correcta del conector puede ser suficiente. Prepara la sentencia antes de unir cualquier dato, no después.'],
  why: 'La revisión de código es la forma más rápida de confirmar una inyección: cualquier ruta del dato desde la petición hasta la cadena SQL sin parametrizar es un hallazgo. Los falsos negativos vienen de fiarse del nombre de la API (PreparedStatement, raw, escape) en vez de leer cómo se construye la consulta.',
  fix: 'Parametriza siempre. Para identificadores (columnas, ORDER BY), usa una lista blanca. No concatenes ni siquiera datos que salen de tu propia base de datos.',
  code: { u: '', r: '', s: '' }, ref: { u: 'Vulnerables: 1, 3 y 5.', r: 'Vulnerables: 1 (ORDER BY), 2 (concatena antes de preparar), 5 (raw con %) y 6 (segundo orden).' },
  site: null, start: { u: '', r: '' },
  report: {
    type: 'code', label: L('Veredicto y línea culpable de cada fragmento', 'Verdict and faulty line for each snippet'), snippets: SNIPS,
    check(ans, lvl) { const sn = SNIPS[lvl]; let ok = 0; const bad = []; sn.forEach((s, i) => { const a = ans[i] || {}; if (a.vuln === s.vuln && (!s.vuln || a.line === s.line)) ok++; else bad.push(i + 1); }); return ok === sn.length ? { ok: true, msg: L('Revisión perfecta: 6/6.', 'Perfect review: 6/6.') } : { ok: false, msg: L(`${ok}/6 correctos. Revisa los fragmentos ${bad.join(', ')}.`, `${ok}/6 right. Review snippets ${bad.join(', ')}.`) }; },
  },
  solve: { u: h => h.report(SNIPS.u.map(s => ({ vuln: s.vuln, line: s.line }))), r: h => h.report(SNIPS.r.map(s => ({ vuln: s.vuln, line: s.line }))) },
};

/* ------------------------------------------------------------------ 1.4 falsos positivos ------------------------------------------------------------------ */
const FP_OPTS = [['val', 'No vulnerable: validación de tipo'], ['prep', 'No vulnerable: consulta parametrizada'], ['int', 'No vulnerable: conversión a entero'], ['waf', 'No vulnerable: retardo del WAF (no ejecuta SQL)'], ['eco', 'No vulnerable: solo eco del valor'], ['err', 'Vulnerable: error de SQL visible'], ['bool', 'Vulnerable: booleana']];
const soporteDb = F => ({ tables: [{ name: 'tickets', cols: 'id INTEGER PRIMARY KEY, title TEXT, status TEXT', rows: [[1, 'No arranca la impresora', 'abierto'], [2, 'VPN lenta', 'cerrado'], [3, 'Alta de correo', 'abierto']] }, { name: 'secrets', cols: 'v TEXT', rows: [[F]] }] });
const falsos = {
  id: 's01-falsos-positivos', t: 'Falsos positivos: parece vulnerable y no lo es', kind: 'detect', ctx: 'mysql', tool: 'burp', wstg: 'INPV-05', lvl: 2,
  brief: 'Un buen informe tiene pocos falsos positivos. Seis páginas de un portal de soporte dan señales sospechosas: errores, retardos, diferencias de longitud. Solo una está de verdad rota. Diferéncialas y justifica cada veredicto.',
  goal: { u: 'Acierta el veredicto (vulnerable o no) en las 6 páginas.', r: 'Acierta el veredicto y también el motivo exacto en las 6 páginas.' },
  hints: ['Pregúntate: ¿la señal depende de que mi entrada llegue a una consulta SQL? Un error de validación, un eco o un retardo constante no lo prueban.', 'Prueba «1 AND 1=2» frente a «1»: si la respuesta es idéntica al valor original, el servidor está convirtiendo a entero. Prueba «SLEEP(0)» frente a «SLEEP(5)»: si tardan igual, el retardo no es de la base de datos.', 'Una diferencia de longitud causada por tu propio texto reflejado no es una diferencia de contenido: compara el contenido, no solo la longitud.'],
  why: 'Una señal aislada no es una prueba. Un 500 puede ser una validación; un retardo puede venir de un WAF o de un limitador de tasa; una diferencia de longitud puede ser el eco de tu entrada. Una inyección está confirmada cuando controlas el resultado: la misma condición verdadera/falsa o el mismo retardo parametrizado cambian la respuesta de forma repetible.',
  fix: 'En una auditoría, confirma siempre con dos pruebas independientes (por ejemplo, booleana y tiempo) antes de reportar, y documenta la evidencia con petición y respuesta.',
  code: { u: '/ticket?id=      valida ^\\d+$ y responde 400 si no\n/buscar?q=       consulta preparada (LIKE ?)\n/estado?id=      $id = (int)$_GET[\'id\']\n/informe?id=     el WAF retrasa 5 s si ve «sleep»\n/producto?id=    concatenado, errores visibles\n/descarga?file=  refleja el nombre y no consulta nada', r: '// Mismas páginas, mismos motivos exactos', s: '' },
  ref: { u: 'Solo /producto?id= es vulnerable (error visible).', r: 'ticket=val, buscar=prep, estado=int, informe=waf, producto=err, descarga=eco.' },
  site: {
    host: 'soporte.lab', dbms: 'mysql', title: 'Portal de Soporte', nav: [['/ticket?id=1', 'Ticket'], ['/buscar?q=vpn', 'Buscar'], ['/estado?id=1', 'Estado'], ['/informe?id=1', 'Informe'], ['/producto?id=1', 'Producto'], ['/descarga?file=manual.pdf', 'Descarga']],
    db: F => soporteDb(F),
    pages: {
      '/': c => c.page('Inicio', '<h1>Portal de Soporte</h1>'),
      '/ticket': c => { const id = c.get('id') ?? '1'; if (!/^\d+$/.test(id)) return { status: 400, body: c.page('Error', '<h1>400</h1><p class="err">El ID debe ser numérico.</p>') }; const r = c.safe('SELECT title, status FROM tickets WHERE id = ?', [+id]); return c.page('Ticket', r.rows.length ? `<h1>${esc(r.rows[0][0])}</h1><p>Estado: ${esc(r.rows[0][1])}</p>` : '<h1>Ticket no encontrado</h1>'); },
      '/buscar': c => { const q = c.get('q') ?? ''; const r = c.safe('SELECT title FROM tickets WHERE title LIKE ?', ['%' + q + '%']); return c.page('Buscar', `<h1>Resultados</h1>${r.rows.length ? '<ul>' + r.rows.map(x => `<li>${esc(x[0])}</li>`).join('') + '</ul>' : '<p>Sin resultados.</p>'}`); },
      '/estado': c => { const id = parseInt(c.get('id') ?? '1', 10) || 0; const r = c.q(`SELECT title, status FROM tickets WHERE id = ${id}`); return c.page('Estado', r.rows.length ? `<h1>${esc(r.rows[0][0])}</h1><p>${esc(r.rows[0][1])}</p>` : '<h1>Sin datos</h1>'); },
      '/informe': c => { const id = c.get('id') ?? '1'; if (/sleep|waitfor|benchmark|pg_sleep/i.test(id)) c.site.backend.delay += 5000; return c.page('Informe', `<h1>Informe del ticket ${esc(String(parseInt(id, 10) || 0))}</h1><p>Generado correctamente.</p>`); },
      '/producto': c => { const id = c.get('id') ?? '1'; const r = c.q(`SELECT title, status FROM tickets WHERE id = ${id}`); if (!r.ok) return c.page('Producto', c.dbError(r)); return c.page('Producto', r.rows.length ? `<h1>${esc(r.rows[0][0])}</h1>` : '<h1>No encontrado</h1>'); },
      '/descarga': c => c.page('Descarga', `<h1>Descarga</h1><p>Archivo solicitado: <code>${esc(c.get('file') || 'manual.pdf')}</code></p><p>El archivo no está disponible temporalmente.</p>`),
    },
  },
  start: { u: 'GET /ticket?id=1 HTTP/1.1', r: 'GET /ticket?id=1 HTTP/1.1' },
  report: {
    type: 'rows', label: 'Veredicto por página', options: FP_OPTS,
    rows: { u: [['/ticket?id=', 'Parámetro id de /ticket'], ['/buscar?q=', 'Parámetro q de /buscar'], ['/estado?id=', 'Parámetro id de /estado'], ['/informe?id=', 'Parámetro id de /informe'], ['/producto?id=', 'Parámetro id de /producto'], ['/descarga?file=', 'Parámetro file de /descarga']] },
    truth: { u: ['val', 'prep', 'int', 'waf', 'err', 'eco'], r: ['val', 'prep', 'int', 'waf', 'err', 'eco'] },
    check(ans, lvl) {
      const t = this.truth[lvl], vuln = x => x === 'err' || x === 'bool';
      if (lvl === 'u') { const ok = t.filter((x, i) => vuln(x) === vuln(ans[i]) && ans[i]).length; return ok === 6 ? { ok: true, msg: L('Seis de seis: solo /producto es vulnerable.', 'Six out of six: only /producto is vulnerable.') } : { ok: false, msg: L(`${ok}/6 veredictos. Recuerda: solo una página está de verdad rota.`, `${ok}/6 verdicts. Remember: only one page is really broken.`) }; }
      const ok = t.filter((x, i) => ans[i] === x).length; return ok === 6 ? { ok: true, msg: L('Seis de seis con el motivo exacto.', 'Six out of six with the exact reason.') } : { ok: false, msg: L(`${ok}/6 con el motivo exacto.`, `${ok}/6 with the exact reason.`) };
    },
  },
  solve: { u: h => h.report(['val', 'prep', 'int', 'waf', 'err', 'eco']), r: h => h.report(['val', 'prep', 'int', 'waf', 'err', 'eco']) },
};

export const SESSION_01 = {
  id: 's01', icon: 'radar', mins: 55,
  title: 'Detección: encontrar la inyección', goal: 'Aprende a localizar una SQLi como en una auditoría: mapa de entradas, pruebas de comportamiento, revisión de código y descarte de falsos positivos.',
  theory: [
    'Una inyección SQL aparece cuando un dato que controla el usuario se concatena en una consulta. El HTML por sí solo casi nunca lo demuestra: se detecta por el comportamiento de la aplicación o leyendo el código.',
    'Reconocimiento: inventaría cada entrada (GET, POST, JSON, campos ocultos, cookies y cabeceras como User-Agent o Referer). Después prueba cada una con tres señales: una comilla (¿error?), una condición verdadera frente a una falsa (AND 1=1 / AND 1=2: ¿cambia el contenido?) y un retardo controlado (¿tarda?).',
    'Cuidado con los falsos positivos: una validación de tipo, una consulta preparada, un WAF que retrasa, una conversión a entero o el eco de tu propio texto pueden imitar una inyección. Confirma con dos pruebas independientes y deja la evidencia (petición y respuesta) en el informe.',
  ],
  wstg: ['INPV-05'], res: ['wstg-sqli', 'ps-sqli', 'owasp-sqli-cheat'],
  steps: ['Inventariar entradas: GET, POST, JSON, ocultos, cookies, cabeceras', 'Probar una comilla simple y doble en cada entrada y anotar errores', 'Comparar una condición verdadera con una falsa (longitud y contenido)', 'Probar un retardo controlado y compararlo con un retardo de cero', 'Identificar el motor (mensajes de error, funciones, comentarios)', 'Descartar falsos positivos con una segunda prueba independiente', 'Revisar el código fuente si está disponible (concatenaciones, ORDER BY, segundo orden)', 'Documentar la evidencia: petición, respuesta y riesgo'],
  ch: [surface, behavior, falsos, codeRev],
};
