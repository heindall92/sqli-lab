<p align="center"><img src="docs/assets/cabecera.webp" alt="SQLi Lab, laboratorio de inyección SQL y seguridad web. Explota vulnerabilidades, gana acceso. Una araña mecánica con luz azul y verde." width="100%"/></p>

<p align="center">
  <b>Laboratorio para aprender inyección SQL y preparar el eWPT: 83 ejercicios de un minuto para coger soltura, 34 retos con flag de usuario y de root sobre cinco motores, un asistente que dice qué falta y qué estorba mientras escribes, y la corrección de cada fallo. Un único HTML, sin servidor y sin red.</b>
</p>

<p align="center">
  <a href="https://heindall92.github.io/sqli-lab/"><img alt="Abrir SQLi Lab" src="https://img.shields.io/badge/ABRIR-heindall92.github.io%2Fsqli--lab-2E8B57?style=for-the-badge"/></a>
</p>

<p align="center">
  <a href="https://github.com/heindall92/sqli-lab/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/heindall92/sqli-lab/actions/workflows/ci.yml/badge.svg"/></a>
  <img alt="Versión 1.1.1" src="https://img.shields.io/badge/versi%C3%B3n-1.1.1-2E8B57?style=flat"/>
  <a href="LICENSE"><img alt="Licencia propietaria" src="https://img.shields.io/badge/LICENCIA-propietaria-B42318?style=flat"/></a>
  <img alt="OWASP WSTG v4.2" src="https://img.shields.io/badge/OWASP-WSTG%20v4.2-000000?style=flat&logo=owasp&logoColor=white"/>
  <img alt="Preparación eWPT" src="https://img.shields.io/badge/prep-eWPT-7B4FD1?style=flat"/>
  <img alt="Interfaz ES/EN" src="https://img.shields.io/badge/UI-ES%20%2F%20EN-2E8B57?style=flat"/>
</p>

<p align="center">
  <img src="docs/capturas/01-inicio-dark.webp" alt="Resumen de SQLi Lab en tema oscuro" width="880"/>
</p>

> [!IMPORTANT]
> Los sitios vulnerables son ficticios y viven en la memoria de tu navegador. Lo que se practica aquí solo debe usarse en sistemas propios o con autorización por escrito.

<div align="center">

## `$ cat sqli-lab.yaml`

<table>
  <thead>
    <tr>
      <th colspan="2" align="left"><code>sqli-lab:~$ cat sqli-lab.yaml</code></th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td width="50%" valign="top"><code>├─ ⚑ practica:</code><br><br>
        <img src="docs/assets/stack/entreno.svg" height="48" alt="Entreno">
        <img src="docs/assets/stack/sesiones.svg" height="48" alt="Sesiones">
        <img src="docs/assets/stack/usuario.svg" height="48" alt="Flag de usuario">
        <img src="docs/assets/stack/root.svg" height="48" alt="Flag de root">
        <img src="docs/assets/stack/auditoria.svg" height="48" alt="Auditorías">
        <img src="docs/assets/stack/chuleta.svg" height="48" alt="Chuleta"><br>
        <sub><code>83 ejercicios en 9 niveles · 9 sesiones · 34 retos · 68 flags · 2 auditorías · 111 cargas</code></sub>
      </td>
      <td width="50%" valign="top"><code>├─ ◎ ayuda:</code><br><br>
        <img src="docs/assets/stack/asistente.svg" height="48" alt="Asistente en vivo">
        <img src="docs/assets/stack/contextos.svg" height="48" alt="Contextos">
        <img src="docs/assets/stack/defensas.svg" height="48" alt="Defensas"><br>
        <sub><code>asistente en el Entreno y en el Repeater · 3 pistas por reto · glosario de 36 términos · la corrección de cada fallo</code></sub>
      </td>
    </tr>
    <tr>
      <td width="50%" valign="top"><code>├─ ✦ aplicacion:</code><br><br>
        <img src="docs/assets/stack/javascript.svg" height="48" alt="JavaScript">
        <img src="docs/assets/stack/html.svg" height="48" alt="HTML">
        <img src="docs/assets/stack/css.svg" height="48" alt="CSS">
        <img src="docs/assets/stack/lucide.svg" height="48" alt="Lucide">
        <img src="docs/assets/stack/movil.svg" height="48" alt="Móvil"><br>
        <sub><code>JavaScript sin framework · SQLite en WebAssembly · Lucide · Geist · ES/EN · claro y oscuro · móvil</code></sub>
      </td>
      <td width="50%" valign="top"><code>├─ ⛁ motores:</code><br><br>
        <img src="docs/assets/stack/nodejs.svg" height="48" alt="Node.js">
        <img src="docs/assets/stack/git.svg" height="48" alt="Git">
        <img src="docs/assets/stack/githubactions.svg" height="48" alt="GitHub Actions"><br>
        <sub><code>MySQL · PostgreSQL · SQL Server · Oracle · SQLite · compilación con esbuild</code></sub>
      </td>
    </tr>
    <tr>
      <td width="50%" valign="top"><code>├─ ◉ pruebas:</code><br><br>
        <img src="docs/assets/stack/pruebas.svg" height="48" alt="node:test">
        <img src="docs/assets/stack/e2e.svg" height="48" alt="Playwright"><br>
        <sub><code>node:test · Playwright · axe-core · contraste con cuatro motores reales</code></sub>
      </td>
      <td width="50%" valign="top"><code>╰─ ⌁ seguridad:</code><br><br>
        <img src="docs/assets/stack/csp.svg" height="48" alt="CSP">
        <img src="docs/assets/stack/sin-red.svg" height="48" alt="Sin red"><br>
        <sub><code>CSP con hashes · connect-src 'none' · sin servidor · datos ficticios · localStorage</code></sub>
      </td>
    </tr>
  </tbody>
  <tfoot>
    <tr>
      <td colspan="2"><code>version: 1.1.1&nbsp;&nbsp;·&nbsp;&nbsp;WSTG: INPV-05&nbsp;&nbsp;·&nbsp;&nbsp;licencia: propietaria</code></td>
    </tr>
  </tfoot>
</table>

</div>

## Índice

- [Empezar](#empezar)
- [Qué se aprende](#qué-se-aprende)
- [Entreno](#entreno)
- [El asistente](#el-asistente)
- [Cómo funciona](#cómo-funciona)
- [Calidad](#calidad)
- [Límites](#límites)
- [Estructura](#estructura)
- [Licencia](#licencia)
- [Autor](#autor)

## Empezar

| Quiero… | Hago |
|---|---|
| Usarlo ya | [Abrir SQLi Lab](https://heindall92.github.io/sqli-lab/) en el navegador, también en el móvil |
| Usarlo sin conexión | [Descargar el HTML](https://github.com/heindall92/sqli-lab/raw/main/dist/index.html) (guardar el enlace si se abre como texto) y abrirlo en el navegador. No hay que instalar nada |
| Traer el código | `git clone https://github.com/heindall92/sqli-lab.git` |
| Compilarlo | `npm install && npm run build` |
| Probar el motor | `npm test` |
| Probar la accesibilidad | `npm run test:a11y` |
| Probar la interfaz | `npm run test:ui` (Chrome del sistema) |
| Repartir la prueba de interfaz | `PARTE=escritorio TEMA=dark npm run test:ui` (`PARTE=movil`, `TEMA=light`, `SOLO="texto"`) |
| Contrastar con motores reales | `docs/VALIDACION-PAYLOADS.md` y `npm run validar` (Docker) |

El lab empieza a cero para cada persona: sin perfil, sin puntos y sin retos resueltos. El progreso, el perfil y las notas viven en el almacenamiento de tu navegador. La primera vez la app pide nombre, tipo de perfil y rol; se cambian cuando quieras en Perfil. Ajustes permite exportarlos e importarlos.

## Qué se aprende

| Sesión | Retos | De qué va |
|---|---|---|
| S01 Detección | 4 | Mapa de entradas, comportamiento, revisión de código y falsos positivos |
| S02 UNION | 5 | Columnas, tipos, catálogos de cada motor y volcado |
| S03 Errores | 3 | El mensaje de error como canal de datos |
| S04 Ciegas | 3 | Booleana, por error condicional y por tiempo |
| S05 Fuera de banda | 3 | Exfiltración por DNS y límites de una etiqueta |
| S06 Automatización | 4 | Intruder, sqlmap, tampers y triaje de resultados |
| S07 Filtros y WAF | 3 | Listas negras, espacios y capas que decodifican dos veces |
| S08 INSERT, UPDATE y segundo orden | 3 | Inyección fuera del SELECT y con efecto retardado |
| S09 Defensa | 4 | Corregir la consulta, revisar arreglos, privilegios y registros |
| A01 y A02 | 2 | Caja negra: Intranet Orión y Clínica Norte, de extremo a extremo |

Cada reto tiene dos variantes. La de root endurece el sitio, y la solución de usuario no sirve tal cual. Al resolverlo se muestra por qué ocurre, cómo se corrige y la prueba de la WSTG que lo cubre.

```mermaid
mindmap
  root((SQLi Lab))
    Entrenar
      83 ejercicios
      Asistente
    Encontrar
      S01 Detección
      S06 Triaje
    Extraer
      S02 UNION
      S03 Errores
      S04 Ciegas
      S05 DNS
    Insistir
      S06 Automatización
      S07 Filtros
      S08 DML y segundo orden
    Defender
      S09 Corregir
      S09 Registros
    Demostrar
      A01 Intranet Orión
      A02 Clínica Norte
```

## Entreno

Ejercicios de un minuto. Cada uno practica un solo gesto: ves la consulta, escribes tú la carga y el motor la ejecuta de verdad.

| Nivel | Ejercicios | Qué practicas |
|---|---|---|
| N1 Detectar | 9 | Comilla, condición cierta y falsa, partir una palabra |
| N2 Cerrar y comentar | 10 | Paréntesis, LIKE, comillas dobles, comentarios por motor y codificación en la URL |
| N3 Lógica y acceso | 8 | OR, entrar sin clave, elegir a quién suplantar |
| N4 UNION | 9 | Contar columnas, tipos, FROM dual, concatenar |
| N5 Catálogo | 9 | Tablas y columnas en los cinco motores |
| N6 Errores | 9 | extractvalue, CAST, CONVERT y error condicional |
| N7 A ciegas | 10 | Longitud, carácter a carácter, ORDER BY y tiempo |
| N8 Filtros | 10 | Espacios, palabras, comillas, comas y doble decodificación |
| N9 Arreglarlo | 9 | Parámetros en cada motor, listas blancas y permisos |

- No da XP ni flags: sirve para llegar suelto a los retos.
- La solución se enseña, pero hay que teclearla, y el ejercicio queda «por repasar» hasta que lo resuelvas sin mirar.
- No cuela escribir el dato a mano. En las ciegas, el juez repite la consulta con otros datos para comprobar que la pregunta depende de ellos.

| Ejercicio con asistente | Una defensa |
|---|---|
| ![Ejercicio](docs/capturas/42-ejercicio-dark.webp) | ![Defensa](docs/capturas/43-defensa-light.webp) |

## El asistente

En el Entreno enseña la consulta con tu entrada dentro y repasa dónde cae, qué hizo el filtro, si has salido de la cadena, qué queda detrás, si algo no es de ese motor y si el UNION encaja. En el Repeater de los retos mira cómo viaja la petición: `#`, `&`, `+` y espacios sin codificar, comentarios y paréntesis. No ejecuta nada ni da la solución, no sale en auditorías ni en defensas, y se puede apagar.

## Cómo funciona

```mermaid
flowchart LR
  T[Herramientas del lab] -->|petición HTTP en texto| H[http.js<br>sitio simulado]
  H -->|consulta concatenada| B[backend.js<br>dialecto del motor]
  B -->|SQL traducido| S[(SQLite en WebAssembly)]
  S --> B -->|filas, error, retardo o DNS| H -->|respuesta| T
```

La consulta se ejecuta de verdad en SQLite. Antes, una capa la traduce y reproduce lo que haría cada motor: comentarios, tipos, catálogos, mensajes de error, retardos y llamadas DNS. No hay una lista de respuestas correctas: cualquier carga válida funciona, aunque no sea la de la solución. Los detalles y los límites están en [`docs/EMULACION.md`](docs/EMULACION.md).

| Intruder | sqlmap simulado |
|---|---|
| ![Intruder](docs/capturas/30-intruder-dark.webp) | ![sqlmap](docs/capturas/31-sqlmap-dark.webp) |

| Corregir la consulta | Chuleta por motor |
|---|---|
| ![Defensa](docs/capturas/33-parche-light.webp) | ![Chuleta](docs/capturas/35-chuleta-light.webp) |

## Calidad

| Comprobación | Resultado |
|---|---|
| Soluciones de referencia que capturan la flag | 68 de 68 variantes |
| Soluciones de usuario que valen para root en los retos de explotación | 0 |
| Chuleta frente a MySQL 8.0, PostgreSQL 16, SQL Server 2019 y Oracle 23 reales | 98 de 98 |
| Consultas de las soluciones frente a esos motores | 298 de 298 |
| Soluciones del Entreno frente a esos motores | 80 de 80 |
| Pruebas del motor y del Entreno (`npm test`) | 21 de 21 |
| Pruebas de interfaz, escritorio y móvil, claro y oscuro | 102 de 102 |
| Accesibilidad con axe-core, 100 pantallas | 0 fallos |

El contraste con motores reales corrigió una carga que el lab habría enseñado mal. Las tres cargas fuera de banda de la chuleta no se han podido contrastar: dependen del sistema operativo y de la salida de red.

## Límites

- Es una emulación pensada para enseñar. Una consulta muy exótica puede comportarse distinto en un motor real.
- Los nombres Repeater, Intruder, Collaborator y sqlmap indican a qué equivale cada panel. Son simulaciones propias, con menos opciones que las herramientas reales.
- El asistente lee la consulta, no la ejecuta: orienta, pero quien decide es el motor.
- El contenido de los sitios ficticios está siempre en español, también con la interfaz en inglés.
- Lo que se practica aquí solo debe usarse en sistemas propios o con autorización por escrito.

## Estructura

```
src/engine/          motor sin DOM: tokenizer, backend, http, auto (sqlmap), chuleta, drills y entreno, y content/ con los retos
src/                 interfaz: early, data, core, state, glossary, profile, about, lab, tools, train, app y estilos
scripts/build.mjs    un único HTML con CSP por hashes
scripts/validacion/  contraste con motores reales
tests/               motor y entreno (node:test), interfaz y accesibilidad (Playwright y axe-core)
docs/                DISENO, EMULACION, VALIDACION-PAYLOADS y capturas
```

Para añadir una sesión, expórtala desde `src/engine/index.js`: catálogo, herramientas e informes se dibujan a partir del contrato de los retos.

## Licencia

Software propietario. © 2026 Yoandy Ramírez Delgado. Todos los derechos reservados. Condiciones completas en [`LICENSE`](LICENSE).

| Puedes | Necesitas permiso por escrito |
|---|---|
| Usar el lab gratis para aprender, sin fines comerciales | Copiar, redistribuir o modificar el código o el contenido |
| Consultar el código en este repositorio | Usarlo en formación de pago o venderlo |

Los componentes de terceros conservan su licencia: [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md). OWASP, INE, eWPT y los nombres de herramientas y motores son marcas de sus titulares; este proyecto no está afiliado a ninguno de ellos.

## Autor

<table>
<tr>
<td align="center" width="100%" valign="top">
<img src="https://avatars.githubusercontent.com/u/238087465?v=4" alt="Yoandy Ramírez Delgado" width="110"/><br/>
<b>Yoandy Ramírez Delgado</b><br/>
<sub><b>Diseño y desarrollo de SQLi Lab</b></sub><br/>
<sub>Junior Pentester · eJPTv2 · preparando eWPT</sub><br/><br/>
<a href="https://www.linkedin.com/in/yoandyrd92/"><img alt="LinkedIn" src="https://img.shields.io/badge/LinkedIn-0A66C2?style=flat&logo=linkedin&logoColor=white"/></a>
<a href="https://github.com/heindall92"><img alt="GitHub" src="https://img.shields.io/badge/GitHub-181717?style=flat&logo=github&logoColor=white"/></a>
<a href="https://yoandyramirez.com"><img alt="Portafolio" src="https://img.shields.io/badge/Portafolio-3D74F5?style=flat&logo=googlechrome&logoColor=white"/></a>
<a href="https://profile.hackthebox.com/profile/019c5812-b4ca-7315-b12f-14db6d2b42fa"><img alt="HackTheBox" src="https://img.shields.io/badge/HackTheBox-9FEF00?style=flat&logo=hackthebox&logoColor=black"/></a>
</td>
</tr>
</table>

Errores y enlaces caídos: abre una [incidencia](https://github.com/heindall92/sqli-lab/issues). Fallos de seguridad: [`SECURITY.md`](SECURITY.md). No se aceptan pull requests: [`CONTRIBUTING.md`](CONTRIBUTING.md).
