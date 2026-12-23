# Avisos de terceros

SQLi Lab es obra de Yoandy Ramírez Delgado y no tiene licencia abierta: ver [`LICENSE`](LICENSE). Estos componentes de terceros conservan su propia licencia.

## Incluidos en la aplicación

### Lucide (iconos)

- Versión 1.87.0, https://lucide.dev. Sus trazos SVG van copiados en `vendor/lucide/` y en línea en `dist/index.html`, sin modificarlos.
- Licencia ISC: ver [`vendor/lucide/LICENSE`](vendor/lucide/LICENSE).

### Geist y Geist Mono (tipografías)

- `@fontsource-variable/geist` y `geist-mono` 5.3.0, incrustadas en `dist/index.html`. SIL Open Font License 1.1: ver [`vendor/fonts/LICENSE-OFL.txt`](vendor/fonts/LICENSE-OFL.txt).

### Pin UI (componentes)

- Theme Switch, Dynamic Drop Zone, Liquid Tabs, Calendar Card y Search Card, de Rachit Thakur (MIT), https://www.pinui.xyz/. Reescritos en CSS y JavaScript sin dependencias en `src/pin.css`, `src/core.js` y `src/app.js`.

### sql.js y SQLite (motor SQL)

- sql.js 1.17.0 (MIT), https://github.com/sql-js/sql.js: SQLite compilado a WebAssembly, incrustado en base64 en `dist/index.html`. Licencia: ver [`vendor/sql.js/LICENSE`](vendor/sql.js/LICENSE). SQLite es de dominio público.

### Ilustraciones de la araña (héroe y logo)

- Imágenes aportadas por el autor del proyecto, en `src/assets/`. La cabecera del README, `docs/assets/cabecera.webp`, también.

## Solo para compilar y para el desarrollo (no van dentro de la aplicación)

- **esbuild** (MIT), https://esbuild.github.io: empaqueta el motor.
- **axe-core** (MPL-2.0), https://github.com/dequelabs/axe-core: prueba de accesibilidad. Solo en desarrollo, no va en el HTML.
- **emilkowalski/skills** (MIT, © Emil Kowalski), https://github.com/emilkowalski/skills: 18 skills de diseño y animación copiadas en `.claude/skills/` (solo Markdown; revisadas antes de copiarlas: sin código ejecutable ni instrucciones ajenas). Licencia en `.claude/skills/LICENSE-emilkowalski-skills`.

## Solo en el README

- **Simple Icons** (CC0), https://simpleicons.org: logotipos de `docs/assets/stack/`. Las marcas pertenecen a sus titulares.

## Solo para las pruebas

- **Playwright** 1.65.2 (Apache-2.0), https://playwright.dev
- **lucide-static** (ISC), de donde la compilación toma los trazos de los iconos.

- **mysql2** (MIT), **pg** (MIT), **mssql** (MIT) y **oracledb** (Apache-2.0 o UPL-1.0): solo en `scripts/validacion/`, para el contraste con motores reales.

## Marcos citados

- OWASP Web Security Testing Guide (CC BY-SA 4.0) y OWASP Cheat Sheet Series (CC BY-SA 4.0): solo códigos de prueba, nombres traducidos y enlaces.
