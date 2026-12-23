# Cambios

## 1.1.1 · publicación en GitHub (23-12-2026)

### Añadido
- Web en https://heindall92.github.io/sqli-lab/, que se publica sola cuando la CI de `main` pasa.
- «Acerca de» enlaza el código y las incidencias del repositorio.
- Cabecera ilustrada en el README.
- README: descarga directa, licencia y autor. `CONTRIBUTING.md`, que la licencia citaba y no existía.

### Corregido
- La licencia y los avisos de terceros no nombraban todos los componentes: faltaban sql.js, Geist, esbuild, las skills de `.claude/` y Simple Icons. Se añade el texto de la licencia de sql.js.

### Privacidad
- Se quitan el correo y la ciudad del autor de la app y de la documentación. El contacto pasa a las incidencias y a los avisos privados de GitHub.

## 1.1.0 · perfil, entreno y asistente (23-12-2026)

### Añadido
- Bienvenida: la primera vez pide nombre, tipo de perfil, rol y color. Se puede saltar y no vuelve a salir.
- Entreno: 83 ejercicios cortos en nueve niveles y cinco motores, con pista, solución y explicación.
- Asistente en vivo en el Entreno y en el Repeater. Se apaga en Ajustes.
- Glosario de 36 términos, también en el buscador.
- CI de GitHub Actions y cabeceras para Vercel, preparadas para cuando haya repositorio.
- Prueba de accesibilidad con axe-core.

### Corregido
- Perfil: en el móvil el formulario quedaba dos pantallas por debajo de la tarjeta y nada indicaba que se pudiera editar. Ahora va justo detrás, con botones «Editar perfil» y «Guardar».
- Los botones principales se veían grises, iguales que los secundarios.
- Destello del tema oscuro al abrir en claro.
- Si el navegador aún no ha confirmado lo guardado al recargar, la app vuelve a leer antes de dar el perfil por vacío.
- En inglés, dos botones del Navegador seguían en español.
- Accesibilidad: orden de títulos, nombre del botón de idioma y pestañas del Repeater.

### Pruebas
- 21 del motor y del Entreno, 102 de interfaz y 100 pantallas con axe-core.
- Las soluciones del Entreno, contrastadas con MySQL, PostgreSQL, SQL Server y Oracle reales: 80 de 80.

## 1.0.0 · laboratorio completo (22-12-2026)

### Contenido
- Sesiones 2 a 9: UNION, errores, ciegas, fuera de banda, automatización, filtros, DML y segundo orden, y defensa. Con la sesión 1 y las dos auditorías suman 34 retos y 68 flags.
- Auditoría A02, Clínica Norte: de la primera prueba a la clave del panel de gerencia.
- Chuleta por motor con 111 cargas que se pueden ejecutar.
- Todo el contenido, en español e inglés.

### Herramientas
- Intruder (francotirador y bomba), Collaborator, Decoder y, en la Terminal, sqlmap simulado, `md5`, `hex` y `diccionario`.
- La flag se captura sola en cuanto aparece en una respuesta, en sqlmap o en el Decoder.
- Informes nuevos: corrector de consultas, registro de acceso y flag escrita a mano.

### Interfaz
- Interruptor ES/EN en la barra y en Ajustes.
- Héroe y logo con la araña. Sustituyen a la avispa.
- Verde como acento por defecto en todas partes; los textos decían azul.

### Corregido
- Al capturar la flag de usuario, las herramientas dejaban de responder hasta recargar: la variante cambiaba a root por debajo.
- Editar una petición en el móvil desbordaba el panel.
- Los avisos en inglés hablaban de XSS Lab.
- La página de recursos decía que los enlaces estaban comprobados y no lo estaban.
- Una carga de acceso (`'like'%`) funcionaba en el lab y no en MySQL real.

### Retirado
- `src/cheat.js` y `src/engine.js`, restos de XSS Lab que no se compilaban.
- `HANDOFF.md`: todo lo que dejaba pendiente está hecho.

### Pruebas
- Contraste con MySQL, PostgreSQL, SQL Server y Oracle reales (`docs/VALIDACION-PAYLOADS.md`).
- 12 pruebas del motor y 82 de interfaz.

## 0.1.0 · interfaz completa (11-12-2026)

- Interfaz completa en español, tema claro y oscuro, escritorio y móvil, sobre el motor SQLite WASM existente.
- Héroe provisional con una avispa (WebP claro y oscuro, con variantes pequeñas para pantallas estrechas).
- Catálogo de sesiones con la sesión 1 y ocho sesiones previstas bloqueadas.
- Espacio de trabajo de reto con Navegador, Proxy (Intercept e Historial), Repeater, Terminal, Escáner pasivo y Checklist WSTG.
- Informes `vectors`, `rows` y `code` con captura de flags de usuario y de root.
- Perfil, acentos (verde por defecto), buscador Ctrl/⌘+K, calendario de estudio, importación y exportación de progreso.
- Compilación a un único HTML con CSP por hashes (`npm run build`).
- 62 pruebas de interfaz con Playwright (oscuro, claro y móvil) y 6 del contrato del motor.
- Skills de emilkowalski copiadas en `.claude/skills/`.
- Motor: la clave `json` duplicada en el contexto de página se renombra a `jsonBody` (lectura del cuerpo JSON); `json(obj)` sigue siendo el constructor de respuesta.
