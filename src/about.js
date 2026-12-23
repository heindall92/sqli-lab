/* ---------- Acerca de ----------
   La misma página que el resto de proyectos del autor (Megalodon, WSTG Auditor, Rosetta, Blue-Jr, RiskManager-Jr):
   versión, autor y sus enlaces, el código, el ecosistema con «Abrir» (si hay web publicada) y «Código», privacidad,
   licencias y aviso. Los enlaces son <a> normales a otra pestaña: la app no hace ninguna petición, y la CSP no lo
   impide porque navegar no es conectar. La versión (APP_VERSION) la pone scripts/build.mjs desde package.json.
   Aquí no se llama a tx() al cargar: todo lo que depende del idioma va dentro de funciones. */
const GH_ME = "https://github.com/heindall92", GH = GH_ME + "/", GHP = "https://heindall92.github.io/", SQLI_REPO = GH + "sqli-lab";
/* Con SQLI_PUBLIC a true aparecen «Ver el código en GitHub», «Código» y «Abrir una incidencia». Si el repositorio
   volviera a ser privado, ponlo a false: esos enlaces darían 404 a cualquier visitante. */
const SQLI_PUBLIC = true;
const AUTHOR = {
  name: "Yoandy Ramírez Delgado", initials: "YR",
  role: "Junior Pentester · eJPTv2 · AI Governance (ISO 42001) · SysAdmin",
  links: [
    lnk("briefcase", "LinkedIn", "https://www.linkedin.com/in/yoandyrd92/"),
    lnk("code", "GitHub", GH_ME),
    lnk("globe", ["Portafolio", "Portfolio"], "https://yoandyramirez.com"),
    lnk("box", "Hack The Box", "https://profile.hackthebox.com/profile/019c5812-b4ca-7315-b12f-14db6d2b42fa"),
  ],
};
function lnk(icon, name, href) { return { icon, name, href }; }
/* eco(id, nombre, icono, web publicada o null, repositorio público o null, [ES, EN]) · webs comprobadas el 04-12-2026 */
function eco(id, name, icon, app, repo, desc) { return { id, name, icon, app, repo, desc }; }
const ECO_PENTEST = [
  eco("sqlilab", "SQLi Lab", "database", null, SQLI_PUBLIC ? SQLI_REPO : null, ["Laboratorio de inyección SQL por sesiones: UNION, errores, ciegas, fuera de banda, filtros, DML y defensa en cinco motores, con flags de usuario y root.", "Session-based SQL injection lab: UNION, error-based, blind, out-of-band, filters, DML and defence across five engines, with user and root flags."]),
  eco("xsslab", "XSS Lab", "bug", null, null, ["Laboratorio de Cross-Site Scripting por sesiones: contextos, DOM, filtros, CSP, defensas y auditoría WSTG.", "Session-based Cross-Site Scripting lab: contexts, DOM, filters, CSP, defences and WSTG audits."]),
  eco("zaplab", "ZAP Lab", "radar", "https://zap-lab-heindall92.vercel.app/", GH + "zap-lab", ["Aprende a auditar con ZAP en 12 sesiones WSTG y un lab Docker aislado.", "Learn to audit with ZAP in 12 WSTG sessions and an isolated Docker lab."]),
  eco("wstg", "WSTG Auditor", "shield-check", "https://wstg-auditor.vercel.app/", null, ["Auditorías web guiadas por OWASP WSTG en un único HTML: checklist, hallazgos con riesgo y CVSS e informe. Lo que exportas de ZAP entra como propuestas sobre sus pruebas.", "OWASP WSTG-guided web audits in a single HTML file: checklist, findings with risk and CVSS and a report. What you export from ZAP comes in as proposals on its tests."]),
  eco("curl", "curl-lab", "terminal", "https://curl-lab-heindall92.vercel.app/", GH + "curl-lab", ["Pentesting web con curl: OWASP Top 10 y metodología WSTG con retos y flags, sin conexión.", "Web pentesting with curl: OWASP Top 10 and the WSTG methodology with challenges and flags, offline."]),
  eco("darkspear", "Dark Spear", "swords", null, GH + "dark_spear", ["Pentest autorizado por fases PTES con aprobación humana en cada paso peligroso y una consola que lleva lo encontrado a un informe.", "Authorised pentest in PTES phases with human approval at every dangerous step and a console that turns findings into a report."]),
];
const ECO_LABS = [
  eco("megalodon", "Megalodon", "fish", GHP + "megalodon/", GH + "megalodon", ["Laboratorio de Wireshark sin conexión: capturas de un pentest, filtros validados al instante y retos guiados del saludo TCP a los ataques web.", "Offline Wireshark lab: captures of a pentest, filters validated as you type and guided challenges from the TCP handshake to web attacks."]),
  eco("bluejr", "Blue-Jr", "siren", GHP + "Blue-Jr/", GH + "Blue-Jr", ["Una semana de turnos de nivel 1 en un SOC: 40 alertas que clasificar, investigar y escalar.", "A week of level-1 SOC shifts: 40 alerts to triage, investigate and escalate."]),
  eco("riskjr", "RiskManager-Jr", "scale", "https://riskmanager-jr.vercel.app/", GH + "RiskManager-Jr", ["Aprende a auditar asistentes de IA y el SaaS que los rodea: planificas, pruebas, guardas evidencias, redactas hallazgos y emites el informe.", "Learn to audit AI assistants and the SaaS around them: plan, test, keep evidence, write findings and issue the report."]),
  eco("whitefox", "WhiteFox", "target", GHP + "WhiteFox/", GH + "WhiteFox", ["Laboratorio de Nessus Essentials Plus: una red de 9 equipos, manual, recorridos guiados y 32 ejercicios.", "Nessus Essentials Plus lab: a 9-host network, a manual, guided tours and 32 exercises."]),
  eco("atlas", "Atlas GRC", "map", GHP + "atlas-grc/", GH + "atlas-grc", ["GRC desde cero con ISO/IEC 27001:2022 en una empresa ficticia, Albatrel, con simulacro de examen.", "GRC from scratch with ISO/IEC 27001:2022 at a fictitious company, Albatrel, with a mock exam."]),
  eco("astrolabio", "Astrolabio", "compass", GHP + "astrolabio/", GH + "astrolabio", ["Prepara entrevistas con el método STAR: cuenta tu historia y gana la entrevista.", "Interview prep with the STAR method: tell your story and win the interview."]),
];
const ECO_GRC = [
  eco("argos", "ARGOS", "crosshair", GHP + "argos-grc/", GH + "argos-grc", ["Laboratorio de práctica GRC: rutas, máquinas con flags y simulacros cronometrados de ENS, ISO/IEC 27001 y continuidad.", "GRC practice lab: ENS, ISO/IEC 27001 and continuity paths, machines with flags and timed mock exams."]),
  eco("rosetta", "Rosetta", "layers", GHP + "rosetta_multinorma/", GH + "rosetta_multinorma", ["Mapa multinorma: ENS, ISO/IEC 27001, NIS2, ISO/IEC 42001, DORA, RGPD y más en controles unificados.", "Multi-framework map: ENS, ISO/IEC 27001, NIS2, ISO/IEC 42001, DORA, the GDPR and more in unified controls."]),
  eco("ens", "ENS Compliance Studio", "shield", GHP + "grc_ens_compliance_studio/app/dist/ens-compliance-studio.html", GH + "grc_ens_compliance_studio", ["Categorización del sistema, análisis de riesgos MAGERIT, Declaración de Aplicabilidad y preauditoría del ENS.", "System categorisation, MAGERIT risk analysis, Statement of Applicability and ENS pre-audit."]),
  eco("kairos", "KAIROS", "activity", GHP + "kairos/", GH + "kairos", ["Continuidad de negocio: BIA, BCP y DRP con la ruta crítica de recuperación de cada función.", "Business continuity: BIA, BCP and DRP with the critical recovery path of every function."]),
  eco("ctem", "CTEM-Nexus", "network", GHP + "ctem-nexus/", GH + "ctem-nexus", ["Gestión de la exposición: prioriza hallazgos de escáneres y pentest y dibuja las rutas de ataque hacia los activos críticos.", "Exposure management: prioritises scanner and pentest findings and draws the attack paths to critical assets."]),
  eco("adaudit", "ENS AD Auditor", "lock", GHP + "ens_ad-auditor/", GH + "ens_ad-auditor", ["Audita el Directorio Activo frente a las medidas de control de acceso del ENS (op.acc).", "Audits Active Directory against the ENS access control measures (op.acc)."]),
  eco("mcpshield", "MCP-Shield", "shield-half", GHP + "mcp-shield/", GH + "mcp-shield", ["Audita las configuraciones MCP de los asistentes de IA: cadena de suministro, secretos, ficheros y tool poisoning.", "Audits the MCP configurations of AI assistants: supply chain, secrets, files and tool poisoning."]),
  eco("norvik", "Norvik", "landmark", null, GH + "Norvik_Gobernanza", ["Gobernanza de escritorio: roles, responsables y políticas que unen al resto de herramientas.", "Desktop governance: roles, owners and policies that tie the other tools together."]),
];
const ECO_ALL = [...ECO_PENTEST, ...ECO_LABS, ...ECO_GRC];
const EXT = 'target="_blank" rel="noopener noreferrer"';

function ecoCard(x) {
  const here = x.id === "sqlilab";
  return `<li class="eco${here ? " here" : ""}"${here ? ' aria-current="page"' : ""} data-eco="${x.id}"><div class="eco-h"><span class="eco-ic" aria-hidden="true">${ic(x.icon)}</span><h3>${esc(x.name)}</h3>${here ? `<span class="eco-here">${ic("map-pin", "sm")}${tx("Estás aquí", "You are here")}</span>` : ""}</div>
    <p>${esc(tx(x.desc[0], x.desc[1]))}</p>
    ${(x.app && !here) || x.repo ? `<div class="eco-a">` : ""}${x.app && !here ? `<a class="btn sm" href="${x.app}" ${EXT}>${ic("external-link", "sm")}${tx("Abrir", "Open")}<span class="sr"> ${esc(x.name)}</span>${NEWTAB()}</a>` : ""}${x.repo ? `<a class="btn ghost sm" href="${x.repo}" ${EXT}>${ic("code", "sm")}${tx("Código", "Code")}<span class="sr"> ${tx("de", "of")} ${esc(x.name)}</span>${NEWTAB()}</a>` : ""}${(x.app && !here) || x.repo ? "</div>" : ""}</li>`;
}
const ecoSec = (id, title, sub, list) => `<section class="about-sec" aria-labelledby="${id}"><div class="about-sh"><h2 id="${id}">${title}</h2><p class="muted">${sub}</p></div><ul class="eco-grid">${list.map(ecoCard).join("")}</ul></section>`;

function viewAbout() {
  const n = SESSIONS.length;
  return `<div class="about">
  <header class="ph about-ph"><div class="grow"><span class="eyebrow">${ic("info", "sm")} ${tx("Acerca de", "About")}</span><h1>SQLi Lab <span class="ver mono">v${esc(APP_VERSION)}</span></h1>
    <p class="lead">${tx(`Laboratorio práctico de inyección SQL para el eWPT: ${n} sesiones, ${AUDITS.length} auditorías y ${ALL_CH.length} retos con flag de usuario y de root. Los sitios son simulados y el motor SQL corre en tu navegador sobre datos ficticios; no hay red ni datos reales.`, `Hands-on SQL injection lab for the eWPT: ${n} sessions, ${AUDITS.length} audits and ${ALL_CH.length} challenges with a user flag and a root flag. The sites are simulated and the SQL engine runs in your browser over fictional data; there is no network and no real data.`)}</p>
    ${SQLI_PUBLIC ? `<div class="ph-a"><a class="btn" href="${SQLI_REPO}" ${EXT}>${ic("code", "sm")}${tx("Ver el código en GitHub", "View the code on GitHub")}${NEWTAB()}</a></div>` : ""}</header>
  <section class="card au-card" aria-labelledby="au-t">
    <span class="au-av" aria-hidden="true">${AUTHOR.initials}</span>
    <div class="au-txt"><span class="eyebrow">${tx("Autor", "Author")}</span><h2 id="au-t">${AUTHOR.name}</h2><p class="muted">${tx("Diseño y desarrollo de SQLi Lab", "Design and development of SQLi Lab")} · ${AUTHOR.role}</p>
      <ul class="au-links">${AUTHOR.links.map(l => `<li><a class="btn sm" href="${l.href}" ${EXT}>${ic(l.icon, "sm")}${esc(Array.isArray(l.name) ? tx(l.name[0], l.name[1]) : l.name)}${NEWTAB()}</a></li>`).join("")}</ul></div>
  </section>
  ${ecoSec("eco-p", tx("Pentesting y auditoría web", "Pentesting and web auditing"), tx("Se complementan: aquí entiendes la inyección SQL, con ZAP Lab lo buscas con un escáner, con curl-lab lo pruebas a mano desde la terminal y WSTG Auditor lo convierte en la auditoría y el informe.", "They complement each other: here you understand SQL injection, ZAP Lab has you find it with a scanner, curl-lab has you test it by hand from the terminal and WSTG Auditor turns it into the audit and the report."), ECO_PENTEST)}
  ${ecoSec("eco-l", tx("Laboratorios", "Labs"), tx("Práctica guiada, en el navegador y sin instalar nada.", "Guided practice, in the browser, with nothing to install."), ECO_LABS)}
  ${ecoSec("eco-g", tx("Herramientas GRC y de seguridad", "GRC and security tools"), tx("El resto del ecosistema: gobierno, riesgo, cumplimiento y exposición.", "The rest of the ecosystem: governance, risk, compliance and exposure."), ECO_GRC)}
  <div class="about-3">
    <section class="card" aria-labelledby="ab-priv"><h2 id="ab-priv">${ic("lock", "sm")}${tx("Privacidad", "Privacy")}</h2><p>${tx("Sin servidor, sin analítica y sin cookies. Tu progreso, tu perfil, tus notas, tu plan y tus ajustes viven solo en el almacenamiento de este navegador, y la copia que exportas no sale de tu equipo si tú no la mueves. La política de seguridad de la página bloquea cualquier conexión: los enlaces de esta página solo abren otra pestaña.", "No server, no analytics and no cookies. Your progress, profile, notes, plan and settings live only in this browser's storage, and the backup you export never leaves your device unless you move it. The page's security policy blocks every connection: the links on this page only open another tab.")}</p></section>
    <section class="card" aria-labelledby="ab-lic"><h2 id="ab-lic">${ic("book-open", "sm")}${tx("Licencias", "Licences")}</h2><ul class="ab-list">
      <li>${tx("Código, contenido y diseño de SQLi Lab: © Yoandy Ramírez Delgado, todos los derechos reservados.", "SQLi Lab code, content and design: © Yoandy Ramírez Delgado, all rights reserved.")}</li>
      <li>${tx("Iconos", "Icons")} <a href="https://lucide.dev/" ${EXT}>Lucide${NEWTAB()}</a> (ISC) · ${tx("tipografía", "typeface")} Geist (OFL-1.1).</li>
      <li>${tx("Interruptor de tema, buscador, pestañas y calendario adaptados de", "Theme switch, search, tabs and calendar adapted from")} <a href="https://github.com/shadcn-labs/Pin-UI" ${EXT}>Pin UI${NEWTAB()}</a> (MIT, © Rachit Thakur).</li>
      <li>${tx("El navegador, el proxy, el Repeater, el Intruder, el Collaborator, el Decoder, la terminal, el escáner y el sqlmap del lab son simulaciones propias. Los nombres conocidos solo indican a qué herramienta equivale cada panel: no incluyen su código ni sus logos.", "The lab's browser, proxy, Repeater, Intruder, Collaborator, Decoder, terminal, scanner and sqlmap are original simulations. Familiar names only show which tool each panel stands for: they include none of its code or logos.")}</li>
      <li>${tx("Pruebas con", "Tests with")} Playwright (Apache-2.0). ${tx("Detalle de terceros en", "Third-party details in")} <code>THIRD-PARTY-NOTICES.md</code>.</li></ul></section>
    <section class="card" aria-labelledby="ab-dis"><h2 id="ab-dis">${ic("info", "sm")}${tx("Aviso", "Notice")}</h2><p>${tx("SQLi Lab es un proyecto independiente y educativo. No está afiliado, patrocinado ni respaldado por la OWASP Foundation, PortSwigger ni INE Security; eWPT es una marca de INE. Todas las webs son ficticias y simuladas en tu navegador. Practica solo en tus laboratorios o con permiso por escrito.", "SQLi Lab is an independent, educational project. It is not affiliated with, sponsored or endorsed by the OWASP Foundation, PortSwigger or INE Security; eWPT is an INE mark. All sites are fictitious and simulated in your browser. Only practise on your own labs or with written permission.")}</p></section>
  </div>
  <section class="card about-help" aria-labelledby="ab-help"><div class="grow"><h2 id="ab-help">${tx("¿Sigues con dudas?", "Still have questions?")}</h2><p class="muted">${SQLI_PUBLIC ? tx(`Busca cualquier sesión, paso o recurso con el buscador (${isMac ? "⌘" : "Ctrl"} K) o abre una incidencia: errores, enlaces caídos y propuestas de sesiones.`, `Search any session, step or resource with the search (${isMac ? "⌘" : "Ctrl"} K) or open an issue: bugs, broken links and session ideas.`) : tx(`Busca cualquier sesión, paso o recurso con el buscador (${isMac ? "⌘" : "Ctrl"} K).`, `Search any session, step or resource with the search (${isMac ? "⌘" : "Ctrl"} K).`)}</p></div>
    <div class="row"><button type="button" class="btn ghost sm" data-act="search">${ic("search", "sm")}${tx("Buscar", "Search")}</button>${SQLI_PUBLIC ? `<a class="btn primary sm" href="${SQLI_REPO}/issues" ${EXT}>${ic("bug", "sm")}${tx("Abrir una incidencia", "Open an issue")}${NEWTAB()}</a>` : ""}</div></section>
  <p class="small faint about-foot">SQLi Lab v${esc(APP_VERSION)} · ${AUTHOR.name}</p>
</div>`;
}
