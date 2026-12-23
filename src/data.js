/* SQLi Lab · datos de la interfaz. El contenido de los retos (sesiones y auditorías) NO está aquí: lo aporta el motor (SQLI.SESSIONS, SQLI.AUDITS).
   Aquí solo viven recursos, mapa WSTG y la descripción de las herramientas simuladas. */
"use strict";
const L = (es, en) => ({ es, en });

const RES = {
  "wstg-sqli": { k: "wstg", s: "wstg.owasp.org", u: "https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/07-Input_Validation_Testing/05-Testing_for_SQL_Injection/", t: L("OWASP WSTG · INPV-05 Pruebas de inyección SQL", "OWASP WSTG · INPV-05 Testing for SQL Injection") },
  "ps-sqli": { k: "course", s: "portswigger.net", u: "https://portswigger.net/web-security/sql-injection", t: "PortSwigger Web Security Academy · SQL injection" },
  "owasp-sqli-cheat": { k: "doc", s: "cheatsheetseries.owasp.org", u: "https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html", t: L("OWASP · chuleta de prevención de inyección SQL", "OWASP · SQL Injection Prevention Cheat Sheet") },
  "owasp-param": { k: "doc", s: "cheatsheetseries.owasp.org", u: "https://cheatsheetseries.owasp.org/cheatsheets/Query_Parameterization_Cheat_Sheet.html", t: L("OWASP · parametrización de consultas", "OWASP · Query Parameterization Cheat Sheet") },
  "owasp-sqli": { k: "doc", s: "owasp.org", u: "https://owasp.org/www-community/attacks/SQL_Injection", t: L("OWASP · qué es la inyección SQL", "OWASP · what SQL injection is") },
  ewpt: { k: "course", s: "ine.com", u: "https://ine.com/security/certifications/ewpt-certification", t: L("Certificación eWPT de INE", "INE eWPT certification") },
  "ps-union": { k: "course", s: "portswigger.net", u: "https://portswigger.net/web-security/sql-injection/union-attacks", t: L("PortSwigger · ataques UNION", "PortSwigger · UNION attacks") },
  "ps-blind": { k: "course", s: "portswigger.net", u: "https://portswigger.net/web-security/sql-injection/blind", t: L("PortSwigger · inyección ciega", "PortSwigger · blind SQL injection") },
  "ps-cheat": { k: "doc", s: "portswigger.net", u: "https://portswigger.net/web-security/sql-injection/cheat-sheet", t: L("PortSwigger · chuleta de inyección SQL por motor", "PortSwigger · SQL injection cheat sheet by engine") },
  "sqlmap-wiki": { k: "tool", s: "github.com", u: "https://github.com/sqlmapproject/sqlmap/wiki/Usage", t: L("sqlmap · manual de uso oficial", "sqlmap · official usage manual") },
  "owasp-bypass": { k: "doc", s: "owasp.org", u: "https://owasp.org/www-community/attacks/SQL_Injection_Bypassing_WAF", t: L("OWASP · cómo se esquiva un WAF en inyección SQL", "OWASP · SQL Injection Bypassing WAF") },
};
const RES_CORE = ["wstg-sqli", "ps-sqli", "ps-cheat", "owasp-sqli-cheat", "owasp-param"];

const WSTG_BASE = "https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/";
const WSTG_T = {
  "INPV-05": { n: L("Pruebas de inyección SQL", "Testing for SQL Injection"), u: WSTG_BASE + "07-Input_Validation_Testing/05-Testing_for_SQL_Injection/" },
  "ERRH-01": { n: L("Gestión de errores inadecuada", "Testing for Improper Error Handling"), u: WSTG_BASE + "08-Testing_for_Error_Handling/01-Testing_For_Improper_Error_Handling" },
};
const WSTG_CATS = [["ERRH", L("Gestión de errores", "Error handling")], ["INPV", L("Validación de entrada", "Input validation")]];
const GOAL = { u: L("Variante de usuario: sitio sin protección especial.", "User variant: site without special protection."), r: L("Variante de root: el sitio incorpora filtros o rutas menos obvias.", "Root variant: the site has filters or less obvious paths.") };

/* Herramientas simuladas del laboratorio: implementación propia, sin logos ni código de herramientas reales. */
const TOOLS = [
  { id: "browser", icon: "globe", name: L("Navegador", "Browser"), desc: L("Visor del sitio simulado con barra de dirección, formularios y modo «mostrar campos ocultos».", "Viewer for the simulated site with an address bar, forms and a “show hidden fields” mode.") },
  { id: "proxy", icon: "waypoints", name: L("Proxy", "Proxy"), desc: L("Intercepta lo que envía el navegador y guarda todo en el Historial HTTP: reenviar, descartar o mandar al Repeater y al Intruder.", "Intercepts what the browser sends and keeps everything in the HTTP history: forward, drop or send to Repeater and Intruder.") },
  { id: "repeater", icon: "rotate-ccw", name: L("Repeater", "Repeater"), desc: L("Editor de petición en bruto y visor de respuesta (Pretty, Raw y Render) con tiempo y diferencia de longitud.", "Raw request editor and response viewer (Pretty, Raw and Render) with time and length difference.") },
  { id: "intruder", icon: "target", name: L("Intruder", "Intruder"), desc: L("Marca posiciones con § y lanza listas, números o caracteres. Ordena por estado, longitud o tiempo para encontrar la respuesta distinta.", "Mark positions with § and fire lists, numbers or characters. Sort by status, length or time to find the response that differs.") },
  { id: "collab", icon: "satellite-dish", name: L("Collaborator", "Collaborator"), desc: L("Bandeja de consultas DNS para los retos fuera de banda: aquí ves lo que la base de datos ha pedido y a qué nombre.", "DNS lookup inbox for the out-of-band challenges: here you see what the database asked for and by what name.") },
  { id: "decoder", icon: "binary", name: L("Decoder", "Decoder"), desc: L("Convierte entre URL, hexadecimal, Base64, CHR() y MD5, y encadena operaciones para codificar dos veces.", "Converts between URL, hex, Base64, CHR() and MD5, and chains operations to encode twice.") },
  { id: "terminal", icon: "terminal", name: L("Terminal", "Terminal"), desc: L("Consola con curl, sqlmap simulado, md5, hex y un diccionario de contraseñas para hablar con el sitio desde la línea de órdenes.", "Console with curl, a simulated sqlmap, md5, hex and a password dictionary to talk to the site from the command line.") },
  { id: "scanner", icon: "radar", name: L("Escáner", "Scanner"), desc: L("Árbol del sitio y alertas pasivas calculadas a partir de lo que has visitado, con rastreo de enlaces propios.", "Site tree and passive alerts computed from what you have visited, with crawling of the site's own links.") },
  { id: "checklist", icon: "list-checks", name: L("Checklist WSTG", "WSTG checklist"), desc: L("Los pasos de la metodología de la sesión, con progreso y plan en el calendario.", "The session's method steps, with progress and a calendar plan.") },
];

const SESSIONS = SQLI.SESSIONS;
const AUDITS = SQLI.AUDITS;
