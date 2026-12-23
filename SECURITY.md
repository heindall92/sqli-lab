# Seguridad

## Cómo informar

Si encuentras un problema de seguridad en SQLi Lab, avisa en privado con [Report a vulnerability](https://github.com/heindall92/sqli-lab/security/advisories/new), indicando los pasos para reproducirlo. Respondo en un plazo de 7 días. No abras una incidencia pública hasta que esté corregido.

## Cómo está aislado el laboratorio

- **Todo es ficticio y local.** Los sitios, las bases de datos y los datos solo existen en la memoria de tu navegador. El motor SQL (SQLite compilado a WebAssembly) ejecuta las consultas contra datos inventados. No hay servidor, cuenta ni objetivo real.
- **Sin red.** La CSP de la página es `default-src 'none'` con `connect-src 'none'`, `form-action 'none'` y `base-uri 'none'`. Los scripts y el estilo solo se admiten por su hash SHA-256 (más `'wasm-unsafe-eval'` para WebAssembly); no hay `unsafe-inline` ni `unsafe-eval`. Nada de lo que escribas puede salir del equipo.
- **Las herramientas son simulaciones.** Ninguna abre sockets: todas llaman a funciones del motor en memoria. En la Terminal, `curl` y el sqlmap simulado solo alcanzan el host ficticio del reto y rechazan cualquier otro. No son una versión de sqlmap ni sirven contra un sistema real.
- **El HTML de los sitios simulados no se confía.** Antes de pintarlo, `sanitizeInto` lo reconstruye con una lista blanca de etiquetas y atributos (sin `script`, `iframe`, `svg`, imágenes, manejadores `on*` ni URL `javascript:`/`data:`), y las pruebas lo comprueban. Los enlaces y formularios externos se bloquean.
- **Importación hostil por defecto.** Solo JSON de SQLi Lab de 2 MB como máximo; `cleanState` reconstruye el estado con los retos, fechas y notas válidos. La Dynamic Drop Zone del Repeater solo admite texto de hasta 64 KB y lo valida como petición HTTP.

## Uso responsable

Las técnicas que se practican aquí sirven para auditar con permiso. Probarlas contra sistemas de terceros sin autorización por escrito es delito.
