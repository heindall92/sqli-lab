/* SQLi Lab · va en el <head>: aplica tema, acento e idioma guardados antes de pintar, para que no haya un destello
   oscuro al abrir en claro. La app los vuelve a validar al arrancar (core.js). */
(function () {
  var s = {}, r = document.documentElement;
  try { s = JSON.parse(localStorage.getItem("sqlilab:settings") || "{}") || {}; } catch (e) { s = {}; }
  var th = s.theme === "light" || s.theme === "dark" ? s.theme : matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  r.dataset.theme = th;
  if (/^[a-z]+$/.test(s.accent || "")) r.dataset.accent = s.accent;
  if (s.lang === "en" || s.lang === "es") r.lang = s.lang;
  document.querySelector('meta[name="theme-color"]').content = th === "dark" ? "#08090b" : "#f2f4f7";
})();
