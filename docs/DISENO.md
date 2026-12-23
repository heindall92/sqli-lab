# Diseño de la interfaz de SQLi Lab

Documento de decisiones de diseño. La interfaz está en español e inglés. La base es el fork de `xss-lab` con la estructura de `megalodon` (perfil, colores de acento, interruptores, buscador, atajos), mejorada con las heurísticas de usabilidad de Nielsen.

## 1. Pantallas

| Ruta | Qué es |
|---|---|
| `#/` Resumen | Héroe con la araña (cambia con el tema), progreso, siguiente sesión, calendario de estudio y cobertura WSTG. |
| `#/sesiones` | Catálogo de las nueve sesiones, con filtros en Liquid Tabs. |
| `#/s/<sesión>` | Teoría, lista de retos con las banderas U y R, checklist WSTG (Task Card), recursos y notas. |
| `#/s/<sesión>/c/<reto>` | **Espacio de trabajo del reto**: herramientas, informe, flags, pistas, «por qué y cómo se corrige», notas. |
| `#/entreno`, `#/entreno/<id>` | Nueve niveles de ejercicios cortos con asistente. No dan XP. En el móvil ocupa el tercer hueco de la barra inferior. |
| `#/glosario` | Términos en una o dos frases, con enlace a donde se practican. |
| `#/auditoria`, `#/a/<id>` | Mini-auditorías de caja negra con Task Card y plan en el calendario. |
| `#/herramientas` | Qué hace cada herramienta simulada y cómo se usan juntas. |
| `#/chuleta` | 111 cargas por motor en Liquid Tabs, con filtro, copia y ejecución sobre tablas de ejemplo. |
| `#/recursos`, `#/wstg`, `#/perfil`, `#/ajustes`, `#/acerca` | Referencias, mapa WSTG, perfil local, tema/acento/copia, créditos. |

## 2. Herramientas simuladas (contenedores de UI)

Todas comparten el mismo sitio y el mismo historial dentro de un reto (un `Site` por reto y variante). Son simulaciones propias: los nombres conocidos solo indican la equivalencia y no se incluye código ni logos de herramientas reales.

- **Navegador**: barra de dirección, enlaces y formularios que funcionan contra el motor, y «Mostrar campos ocultos».
- **Proxy**: *Intercept* (cola con editor de la petición; Reenviar, Descartar, Al Repeater; el contador aparece en la pestaña) e *Historial HTTP* (filtro, detalle de petición y respuesta).
- **Repeater**: pestañas, editor de petición en bruto, **Enviar** (Ctrl/⌘+Enter), respuesta en *Pretty*, *Raw* y *Render*, búsqueda con recuento, estado/longitud/tiempo y **Δ respecto a la respuesta anterior**. Carga de peticiones desde archivo con la Dynamic Drop Zone.
- **Intruder**: posiciones `§`, modos francotirador y bomba, listas incluidas, números, caracteres o lista propia, tabla ordenable y resaltado de lo que se sale del grupo mayoritario. Máximo de 5000 peticiones por ataque.
- **Collaborator**: bandeja de consultas DNS. Solo aparece en los retos fuera de banda, para no dar pistas falsas en los demás.
- **Decoder**: URL, hexadecimal, Base64, `CHR()`, `CHAR()` y MD5, encadenables.
- **Terminal**: `ayuda`, `curl` (`-i`, `-X`, `-H`, `-b`, `-d`), `sqlmap`, `diccionario`, `md5`, `hex`, `historial`, `objetivo`, `limpiar`; flecha arriba y Ctrl+L.
- **Escáner**: mapa del sitio (rutas y parámetros vistos), rastreo que solo sigue enlaces propios y **alertas pasivas** calculadas con lo ya visitado (errores de base de datos visibles, versión en `Server`, atributos de cookie, cabeceras ausentes, respuestas lentas). No lanza ninguna prueba.
- **Checklist WSTG**: la Task Card de la sesión, con progreso y plan.

**Conexión con el motor**: solo por su API pública (`SQLI.Site`, `serve`, `parseRequest`, `buildRaw`, `fixLength`, `flagOf`, `SESSIONS`, `AUDITS`). El contenido de los retos vive en `src/engine/content/`.

## 3. Heurísticas de Nielsen aplicadas

| Heurística | Cómo se aplica |
|---|---|
| 1. Visibilidad del estado | Barra «Objetivo» con el host y el nº de peticiones; «Enviando…» con `aria-busy`; estado, longitud y tiempo en cada respuesta; contador de peticiones retenidas en la pestaña Proxy y aviso en el Navegador cuando la intercepción está activa; progreso de pasos y de flags. |
| 2. Lenguaje del usuario | Español o inglés claros, sin jerga de interfaz; los términos de la profesión (Intercept, Repeater, WSTG) se mantienen y se explican en la ayuda de cada panel. |
| 3. Control y libertad | **Restaurar** la petición inicial, **Reiniciar sitio** (con confirmación), descartar en el Proxy, desactivar la intercepción, Esc cierra modales, exportar/importar progreso. |
| 4. Consistencia | Misma anatomía en todas las herramientas (barra, contenido, línea de ayuda); componentes de la familia de labs (tema, buscador, pestañas, calendario). |
| 5. Prevención de errores | Confirmación antes de vaciar el historial, host y URL externos bloqueados con aviso, archivos validados (tipo y tamaño), `Content-Length` recalculado automáticamente. |
| 6. Reconocer antes que recordar | Cada panel lleva su línea de ayuda; las pistas se piden por niveles; el buscador (Ctrl/⌘+K) encuentra retos, herramientas, recursos y acciones; «ayuda» en la terminal. |
| 7. Flexibilidad y eficiencia | Atajos: Ctrl/⌘+K, Ctrl/⌘+Enter, Shift+T, `?`, ↑/↓ en la terminal; ratón y teclado equivalentes. |
| 8. Diseño estético y minimalista | Una herramienta a la vez; el sitio simulado se pinta como papel claro para distinguirlo de la interfaz; sin decoración que compita con el contenido. |
| 9. Ayudar con los errores | Una petición mal formada devuelve «Línea de petición no válida. Formato: MÉTODO /ruta HTTP/1.1» y un 400; los fallos del informe dicen cuántos aciertos hay y qué falta; los errores de la terminal usan el formato de la shell. |
| 10. Ayuda y documentación | Ventana de ayuda (`?`), página de herramientas, «por qué ocurre y cómo se corrige» al resolver, recursos enlazados. |

## 4. Componentes de Pin UI

Presentes y usados: **Theme Switch** (gota, lluvia o fundido; cambia también el héroe), **Search Card** (Ctrl/⌘+K), **Liquid Tabs** (filtros y barra de herramientas), **Task Card** (checklist de sesión y auditoría), **Calendar Card** (plan de estudio), **Dynamic Drop Zone** (importar progreso y cargar una petición al Repeater). **progress-image**: no se usa; no aporta nada a una app cuyo progreso ya se ve en anillos, medidores y Task Cards (decisión a criterio, como permite el estándar del proyecto).

Código de terceros: los componentes ya estaban reescritos en CSS/JS sin dependencias en `xss-lab`; en este trabajo no se ha descargado código nuevo de pinui.xyz. Las skills de `emilkowalski/skills` se descargaron de su repositorio, se revisaron (solo Markdown y un icono, sin instrucciones ajenas) y están en `.claude/skills/`.

## 5. Skills de Emil Kowalski

Instaladas las 18 del estándar del proyecto. Aplicadas: **apple-design** (respuesta al pulsar: `:active` con escala en pestañas, interruptor y chips; interruptor con la «gota» que se estira al pulsar; respeto de `prefers-reduced-motion`; origen espacial coherente en el buscador), **emil-design-eng** y **animation-performance** (solo `transform` y `opacity`; lo que se repite con teclado no se anima).

## 6. Accesibilidad y responsive

- Contraste comprobado en ambos temas con las variables de la base (`--ink`, `--ok`, `--warn`, `--bad` con sus fondos suaves); el estado nunca depende solo del color (etiquetas y iconos).
- Semántica: `role="switch"` en la intercepción, `role="tab"` en el Repeater, `aria-live` en los estados, `aria-selected` en el historial, foco visible, enlace «Saltar al contenido». La prueba automática comprueba que ningún botón o enlace se quede sin nombre.
- Móvil (390 px): barra inferior, rejillas de una columna, pestañas de herramientas con desplazamiento horizontal, sin desbordamiento de página (probado).

## 7. Seguridad de la interfaz

CSP con hashes (sin `unsafe-inline` ni `unsafe-eval`), `connect-src 'none'`, `form-action 'none'`. El HTML del sitio simulado pasa por una lista blanca antes de pintarse (`sanitizeInto`) y los enlaces externos se bloquean. Detalle en `SECURITY.md`.
