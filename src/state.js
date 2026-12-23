/* SQLi Lab · progreso. Modelo de estado: flags resueltas (usuario/root), XP, pistas reveladas, notas, plan y actividad.
   Todo vive en localStorage de este navegador; nada sale a la red.  */
"use strict";
let S, saveOk = true;
const POINTS = { u: 10, r: 20 };
/* Perfil local (como en Megalodon y el resto de tools del ecosistema): nombre, tipo, rol y color del avatar. */
const PROFILE_KINDS = ["student", "pro", "teacher", "self", "switch"];
const PROFILE_ROLES = ["pentester", "bugbounty", "appsec", "dev", "soc", "auditor", "sysadmin", "student", "other"];
const PROFILE_COLORS = ["azul", "turquesa", "verde", "naranja", "coral", "violeta"];
const PROFILE_MAX = { name: 60, roleOther: 40 };
const cleanText = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
function cleanProfile(o) {
  o = o && typeof o === "object" ? o : {};
  const role = PROFILE_ROLES.includes(o.role) ? o.role : "";
  const color = o.color === "ambar" ? "naranja" : o.color;
  const name = cleanText(o.name, PROFILE_MAX.name);
  return { name, kind: PROFILE_KINDS.includes(o.kind) ? o.kind : "", role, roleOther: role === "other" ? cleanText(o.roleOther, PROFILE_MAX.roleOther) : "", color: PROFILE_COLORS.includes(color) ? color : "azul" };
}
const emptyState = () => ({ v: 1, flags: {}, hints: {}, notes: {}, plan: {}, steps: {}, log: [], drills: {}, asked: false, profile: cleanProfile(), updated: 0 });

/* Todos los retos: los de las sesiones guiadas y los de Auditoría, en un único índice. */
const ALL_CH = [];
const CH_BY = new Map();
function indexChallenges() {
  ALL_CH.length = 0; CH_BY.clear();
  for (const s of SESSIONS) for (const c of (s.ch || [])) { c._sess = s.id; c._audit = false; ALL_CH.push(c); CH_BY.set(c.id, c); }
  for (const a of AUDITS) for (const c of (a.ch || [])) { c._sess = a.id; c._audit = true; ALL_CH.push(c); CH_BY.set(c.id, c); }
}
const chById = id => CH_BY.get(id);
const chPts = c => ({ u: 5 + 5 * (c.lvl || 1), r: 10 + 10 * (c.lvl || 1) });   // nivel 1: 10/20 · 2: 15/30 · 3: 20/40

function cleanState(raw) {
  const s = emptyState(); if (!raw || typeof raw !== "object") return s;
  const cid = new Set(ALL_CH.map(c => c.id)), sid = new Set([...SESSIONS, ...AUDITS].map(x => x.id));
  if (raw.flags && typeof raw.flags === "object") for (const [id, f] of Object.entries(raw.flags)) {
    if (!cid.has(id) || !f || typeof f !== "object") continue;
    const o = {}; if (Number.isFinite(f.u)) o.u = f.u; if (Number.isFinite(f.r)) o.r = f.r;
    if (o.u || o.r) s.flags[id] = o;
  }
  if (raw.hints && typeof raw.hints === "object") for (const [id, n] of Object.entries(raw.hints)) if (cid.has(id) && Number.isInteger(n) && n > 0) s.hints[id] = Math.min(n, 9);
  // Las notas son de retos Y de sesiones/auditorías (data-note="s05"): antes se descartaban las de sesión al recargar.
  if (raw.notes && typeof raw.notes === "object") for (const [id, n] of Object.entries(raw.notes)) if ((cid.has(id) || sid.has(id)) && typeof n === "string" && n) s.notes[id] = n.slice(0, 20000);
  // Pasos de metodología marcados en las auditorías (Task Card): { a01: [0, 2] }
  if (raw.steps && typeof raw.steps === "object") for (const [id, l] of Object.entries(raw.steps)) {
    const a = AUDITS.find(x => x.id === id) || SESSIONS.find(x => x.id === id); if (!a || !Array.isArray(l)) continue;
    const ok = [...new Set(l.filter(i => Number.isInteger(i) && i >= 0 && i < (a.steps || []).length))].sort((x, y) => x - y);
    if (ok.length) s.steps[id] = ok;
  }
  if (raw.plan && typeof raw.plan === "object") for (const [d, l] of Object.entries(raw.plan)) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && Array.isArray(l)) { const ok = [...new Set(l.filter(i => sid.has(i)))]; if (ok.length) s.plan[d] = ok; }
  // Ejercicios del entreno resueltos: { "n1-01": 1766480000000 } (en negativo si se miró la solución)
  if (raw.drills && typeof raw.drills === "object") for (const [id, n] of Object.entries(raw.drills)) if (DRILL_BY.has(id) && Number.isFinite(n) && n) s.drills[id] = n;
  s.asked = raw.asked === true;
  s.profile = cleanProfile(raw.profile);
  if (Array.isArray(raw.log)) s.log = raw.log.filter(e => e && cid.has(e.id) && Number.isFinite(e.t) && (e.k === "u" || e.k === "r")).slice(-500).map(e => ({ t: e.t, id: e.id, k: e.k }));
  s.updated = Number.isFinite(raw.updated) ? raw.updated : 0;
  return s;
}
function save() { S.updated = Date.now(); saveOk = store.set(DKEY, S); setSave(); }

/* Flags */
const flagsOf = id => S.flags[id] || {};
const hasFlag = (id, k) => !!flagsOf(id)[k];
const isSolved = id => { const f = flagsOf(id); return !!f.u && !!f.r; };
function awardFlag(id, k) {
  const f = S.flags[id] || (S.flags[id] = {});
  if (f[k]) return false;
  f[k] = Date.now(); S.log.push({ t: f[k], id, k }); if (S.log.length > 500) S.log = S.log.slice(-500);
  save(); return true;
}
function setProfile(k, v) { S.profile = cleanProfile({ ...S.profile, [k]: v }); save(); return S.profile; }
function clearProfile() { S.profile = cleanProfile(); save(); }
/* Pasos de la metodología de una auditoría (Task Card) */
const stepsDone = id => S.steps[id] || [];
function toggleStep(id, i, on) {
  const l = new Set(stepsDone(id)); if (on) l.add(i); else l.delete(i);
  if (l.size) S.steps[id] = [...l].sort((a, b) => a - b); else delete S.steps[id];
  save();
}
const hintsSeen = id => S.hints[id] || 0;
function revealHint(id) { const c = chById(id); const max = (c.hints || []).length; const n = Math.min(hintsSeen(id) + 1, max); S.hints[id] = n; save(); return n; }

/* XP y nivel */
function xpOf(state = S) { let xp = 0; for (const c of ALL_CH) { const f = (state.flags || {})[c.id]; if (!f) continue; const p = chPts(c); if (f.u) xp += p.u; if (f.r) xp += p.r; } return xp; }
const XP_MAX = () => ALL_CH.reduce((a, c) => { const p = chPts(c); return a + p.u + p.r; }, 0);
/* Escalera: Aprendiz → Maestro de la inyección (se muestra como en Megalodon). */
const LADDER = [   // umbral = fracción de la XP total, así la escalera sigue valiendo si se añaden retos
  ["novato", L("Curioso", "Curious"), 0], ["aprendiz", L("Aprendiz", "Apprentice"), 0.06],
  ["reflejado", L("Observador", "Observer"), 0.18], ["dom", L("Rastreador", "Tracker"), 0.34],
  ["bypass", L("Auditor", "Auditor"), 0.52], ["csp", L("Tejedor de consultas", "Query weaver"), 0.72],
  ["maestro", L("Maestro de la inyección", "Injection master"), 0.95],
];
function levelOf(xp) {
  const max = XP_MAX() || 1, at = j => Math.round(LADDER[j][2] * max);
  let i = 0; for (let j = 0; j < LADDER.length; j++) if (xp >= at(j)) i = j;
  const cur = LADDER[i], next = LADDER[i + 1] || null;
  const base = at(i), top = next ? at(i + 1) : base;
  return { i, key: cur[0], name: cur[1], next, base, top, toNext: next ? top - xp : 0, pct: next ? (xp - base) / (top - base) : 1 };
}

/* Estado de una sesión (o auditoría): flags resueltas de sus retos. */
function sStat(x) {
  const ch = x.ch || []; let d = 0, n = 0;
  for (const c of ch) { n += 2; const f = flagsOf(c.id); if (f.u) d++; if (f.r) d++; }
  return { d, n, pct: n ? d / n : 0, st: d === 0 ? "todo" : d >= n ? "done" : "doing", solved: ch.filter(c => isSolved(c.id)).length, total: ch.length };
}
const sNum = x => (x._audit ? "A" : "S") + pad2((x._audit ? AUDITS : SESSIONS).indexOf(x) + 1);
const nextSession = () => SESSIONS.find(x => sStat(x).st === "doing") || SESSIONS.find(x => sStat(x).st !== "done") || null;
function totals() {
  let d = 0, n = 0, done = 0, doing = 0, mins = 0, minsDone = 0;
  for (const x of SESSIONS) { const s = sStat(x); d += s.d; n += s.n; mins += x.mins || 0; if (s.st === "done") { done++; minsDone += x.mins || 0; } if (s.st === "doing") doing++; }
  const days = new Set([...S.log.map(e => e.t), ...Object.values(S.drills).map(Math.abs)].map(t => ymd(new Date(t)))).size;
  const flags = ALL_CH.reduce((a, c) => { const f = flagsOf(c.id); return a + (f.u ? 1 : 0) + (f.r ? 1 : 0); }, 0);
  return { d, n, done, doing, mins, minsDone, days, pct: n ? d / n : 0, flags, flagsMax: ALL_CH.length * 2, xp: xpOf(), xpMax: XP_MAX(), lvl: levelOf(xpOf()) };
}
