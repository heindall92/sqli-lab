/* SQLi Lab · piezas comunes de los sitios simulados: datos ficticios, tabla de resultados y filtros de «nivel root». */
import { esc, md5, flagOf } from './util.js';

export const CATS = ['herramientas', 'jardín', 'cocina', 'oficina', 'electrónica'];
const PRODUCTS = [
  [1, 'Taladro inalámbrico X200', 89.9, 'herramientas', 1, 'Taladro de 18 V con dos baterías.'],
  [2, 'Set de destornilladores', 19.5, 'herramientas', 1, '24 puntas intercambiables.'],
  [3, 'Cortacésped eléctrico', 199, 'jardín', 1, 'Motor de 1600 W, ancho de corte 38 cm.'],
  [4, 'Manguera extensible 15 m', 24.9, 'jardín', 1, 'No se retuerce, conexión universal.'],
  [5, 'Sartén de hierro fundido', 34, 'cocina', 1, 'Apta para inducción y horno.'],
  [6, 'Cuchillo de chef 20 cm', 49, 'cocina', 1, 'Acero inoxidable forjado.'],
  [7, 'Silla ergonómica Plus', 249, 'oficina', 1, 'Soporte lumbar regulable.'],
  [8, 'Lámpara de escritorio LED', 29.9, 'oficina', 1, 'Tres temperaturas de color.'],
  [9, 'Altavoz Bluetooth Mini', 39, 'electrónica', 1, 'Resistente al agua IPX7.'],
  [10, 'Auriculares con cancelación', 129, 'electrónica', 1, '30 horas de batería.'],
];
const USERS = [
  [1, 'carlos', 'Verano2024', 'cliente', 'carlos@correo.lab'],
  [2, 'lucia', 'gatitos77', 'cliente', 'lucia@correo.lab'],
  [3, 'marta', 'Mart4_2020', 'soporte', 'marta@tienda.lab'],
];

/* BD de la tienda. flagIn decide dónde vive el secreto del reto. */
export function shopDb({ flag, flagIn = 'product', adminPass = 'Sup3rS3cret!', hash = false, secretName = 'api_key', extra = [], extraSchemas = [], opts, fs, user } = {}) {
  const h = p => (hash ? md5(p) : p);
  const products = PRODUCTS.map(r => r.slice());
  if (flagIn === 'product') products.push([99, flag, 0, 'interno', 0, 'Producto interno, no publicado.']);
  const users = USERS.map(u => [u[0], u[1], h(u[2]), u[3], u[4], '—']);
  users.push([4, 'admin', h(adminPass), 'admin', 'admin@tienda.lab', flagIn === 'admin' ? flag : '—']);
  const tables = [
    { name: 'products', cols: 'id INTEGER PRIMARY KEY, name TEXT, price REAL, category TEXT, released INTEGER, description TEXT', rows: products },
    { name: 'users', cols: 'id INTEGER PRIMARY KEY, username TEXT, password TEXT, role TEXT, email TEXT, api_key TEXT', rows: users },
  ];
  if (flagIn === 'secrets') tables.push({ name: 'secrets', cols: 'id INTEGER PRIMARY KEY, label TEXT, value TEXT', rows: [[1, 'cupon_interno', 'BLACKFRIDAY-2024'], [2, 'flag', flag]] });
  return { tables: [...tables, ...extra], extra: extraSchemas, opts, fs, user };
}

export const money = n => Number(n).toFixed(2).replace('.', ',') + ' €';
export const productCards = rows => rows.map(r => `<article class="card"><h3><a href="/producto?id=${esc(r[0])}">${esc(r[1])}</a></h3><p class="price">${money(r[2])}</p></article>`).join('');
export const notFound = what => `<h1>${esc(what)} no encontrado</h1><p>Prueba con otra búsqueda.</p>`;

/* Filtros de «nivel root»: el servidor «limpia» la entrada con listas negras, como hacen muchos WAF caseros. Todas son evadibles. */
export const filters = {
  comments: s => s.replace(/--|#|\/\*/g, ''),                                   // quita comentarios (una pasada)
  spaces: s => s.replace(/ /g, ''),                                             // quita espacios
  spaceCheck: s => /[ \t]/.test(s),                                             // bloquea espacios
  keywords: s => s.replace(/union|select/gi, ''),                               // quita UNION y SELECT (una pasada)
  keywordsCase: s => s.replace(/union|select|sleep/g, ''),                      // solo en minúsculas
  quotes: s => s.replace(/'/g, ''),                                             // quita comillas simples
  quoteCheck: s => /['"]/.test(s),
  blockWords: (s, words) => words.some(w => new RegExp(`\\b${w}\\b`, 'i').test(s)),
};

export const waf403 = (c, why) => ({ status: 403, body: c.page('Acceso denegado', `<h1>403 Forbidden</h1><p class="err">Tu petición ha sido bloqueada por el cortafuegos de aplicaciones (WAF).</p><p class="muted">Referencia: ${why || 'WAF-942100'}</p>`) });

export { esc, md5, flagOf };
