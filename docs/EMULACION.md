# Cómo se emulan los motores y dónde están los límites

El lab ejecuta cada consulta en SQLite (WebAssembly). Delante hay una capa, `src/engine/backend.js`, que hace que SQLite se comporte como el motor del reto.

## Qué se reproduce

| Aspecto | MySQL | PostgreSQL | SQL Server | Oracle |
|---|---|---|---|---|
| Comentarios | `-- ` con espacio, `#`, `/* */` | `--`, `/* */` | `--`, `/* */` | `--`, `/* */` |
| Concatenar | `CONCAT()`; `\|\|` es OR | `\|\|` | `+` | `\|\|` |
| Tipos en UNION | permisivo | estricto | estricto | estricto |
| Catálogo | `information_schema` | `information_schema`, `pg_catalog` | `information_schema`, `sys` | `all_tables`, `all_tab_columns` |
| Dato en el error | `EXTRACTVALUE`, `UPDATEXML` | `CAST` | `CONVERT`, `CAST` | `CTXSYS.DRITHSX.SN`, `UTL_INADDR` |
| Retardo | `SLEEP` | `pg_sleep` | `WAITFOR DELAY` | `DBMS_PIPE.RECEIVE_MESSAGE` |
| Fuera de banda | no se practica | no se practica | `xp_dirtree` | `UTL_INADDR`, `UTL_HTTP` |

SQLite se usa tal cual, con sus propios catálogos y errores.

## Decisiones que conviene conocer

- **El tiempo es virtual.** Un `SLEEP(5)` no espera cinco segundos: la respuesta los declara. Así una extracción por tiempo termina en un momento y el Intruder puede ordenar por tiempo. A partir de 30 s el sitio devuelve 504.
- **La red es ficticia.** Una consulta DNS solo se anota en el Collaborator del lab. Se aplican los límites reales: 63 caracteres por etiqueta y 253 por nombre.
- **Las flags son deterministas** para cada reto y variante. No protegen nada: quien abra el código las puede calcular.
- **El sqlmap simulado** envía peticiones de verdad al sitio en memoria y decide por las respuestas. No conoce la solución. Por eso falla sin tamper cuando un filtro lo bloquea.

## Límites conocidos

- Se cubren las funciones y la sintaxis que hacen falta para los retos y la chuleta, no el lenguaje completo de cada motor.
- Los mensajes de error siguen el formato de cada motor, pero no todos los casos están recogidos.
- No hay procedimientos, usuarios con permisos reales, transacciones concurrentes ni acceso a ficheros. Lo que depende de privilegios se simula reto a reto.
- El sqlmap simulado acepta un subconjunto de opciones (`sqlmap -h`) y las que no conoce las rechaza.

## Cómo se comprueba

`scripts/validacion/validar.mjs` lanza la chuleta y las consultas de las soluciones contra motores reales y compara filas, errores y retardos. El resultado está en [`VALIDACION-PAYLOADS.md`](VALIDACION-PAYLOADS.md).
