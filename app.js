{
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const DAY = 864e5, day = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime(); };
const pct = x => Math.round(x * 100) + ' %', unos = m => m < 60 ? `unos ${m} min` : `${m < 120 ? 'alrededor de' : 'unas'} ${Math.floor(m / 60)} h${m % 60 ? ` y ${m % 60} min` : ''}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* Qué lleva cada modo. Aquí se ajustan cantidades y tiempos. */
const NAMES = { grammar: 'Grammar', listening: 'Listening', writing: 'Writing', speaking: 'Speaking' };
const STEPS_BACK = [0, 3, 7, 21], SAVED = 'paquinglish-sesion', HALF = 'paquinglish-examenes';
const PLAN = {
  cinco: { grammar: { choice: 1, gap: 1, 'fix|transform|translate': 1 }, listening: { dictation: 1 }, vocab: { vocab: 2, scene: 1 }, writing: { order: 1 }, speaking: { repeat: 1 } },
  vocab: { vocab: { vocab: 8, scene: 2 } }, // si un tema no tiene escenas, van 10 palabras
  bloque: { grammar: { choice: 3, gap: 3, fix: 1, 'transform|translate': 1 }, listening: { audios: 1, dictation: 1 }, writing: { order: 2, 'transform|translate': 2, mini: 1 }, speaking: { repeat: 4, talk: 1 } },
  ronda: { grammar: { choice: 2, gap: 2, fix: 1, 'transform|translate': 1 }, writing: { order: 1, combine: 1 } }
};
const MODE = { cinco: '5 minutos', bloque: '', fijos: 'Ejercicios del tema', ronda: 'Ronda al azar', exam: 'Examen', vocab: 'Vocabulario', clase: 'Repaso de mi clase', oir: 'Listening', lectura: 'Reading', fallos: 'Mis fallos', lazos: 'Conectores', verbos: 'Verbos' };
const INFO = { grammar: '8 preguntas mezcladas', listening: 'Audios con preguntas y dictado', writing: 'Ordenar, unir frases y un texto breve', speaking: '4 frases y una respuesta de un minuto' };

let TOPICS = [], EXAMS = [], EX = null, LOG = null, VOC = [], EARS = [], PLACES = [], byId = {}, view = 'inicio', S = null, tick, recState = null, msg = '', picked = [];
const recs = new Map(); // grabaciones: solo en memoria, se borran al cerrar
const part = id => EX.parts.find(p => p.id === id);
const st = () => Store.state;

/* ---------- elegir ejercicios al azar ---------- */
// Al azar solo salen los temas que ya llevas (con los ejercicios fijos hechos). Si aún no hay ninguno, los de B1 y B2
const from = (ts, k) => ts.flatMap(t => t[k] || (k === 'talk' || k === 'mini' || k === 'audios' ? [] : null) || t.grammar.filter(q => k.split('|').includes(q.type)));
function bank(k, topic, lv) {
  // Con nivel (los 5 minutos y las rondas de una sola cosa), solo cosas de ese nivel. Las palabras de Mi libreta no tienen nivel y entran siempre
  if (lv) {
    const V = VOC.filter(t => t.level === lv);
    if (k === 'scene') return V.flatMap(t => t.scenes || []);
    if (k === 'vocab') return [...V.flatMap(t => t.items), ...(lv === flevel() ? Libreta.items() : [])];
    if (k === 'audios') return EARS.filter(x => x.level === lv);
    return [...from(TOPICS.filter(t => t.level === lv), k), ...(k === 'talk' || k === 'mini' ? V.flatMap(t => t[k + 's'] || []) : []), ...(k === 'dictation' ? EARS.filter(x => x.level === lv && !(x.lines && x.topic)).flatMap(x => x.dictation || []) : [])];
  }
  if (k === 'scene') return (topic ? (topic.items ? [topic] : VOC.filter(t => t.level === topic.level)) : VOC.filter(t => t.level === vlevel())).flatMap(t => t.scenes || []);
  if (k === 'vocab') {
    // Una ronda puede ser de un tema o de un nivel. Lo demás, de todo tu nivel y de los temas que ya has tocado
    if (topic) return topic.items || [...VOC.filter(t => t.level === topic.level).flatMap(t => t.items), ...Libreta.items()];
    return [...VOC.filter(t => t.level === vlevel() || t.items.some(x => st().mem[x.id])).flatMap(t => t.items), ...Libreta.items()];
  }
  if (topic) return from([topic], k);
  // Audios, preguntas para hablar y textos cortos: también los de Listening y los de los temas de vocabulario
  const upTo = LEVELS.slice(0, LEVELS.indexOf(reach()) + 1), voc = VOC.filter(t => upTo.includes(t.level));
  if (k === 'audios') return EARS.filter(x => upTo.includes(x.level));
  return [...from(TOPICS.filter(t => upTo.includes(t.level) || studied(t)), k), ...(k === 'dictation' ? EARS.filter(x => upTo.includes(x.level)).flatMap(x => x.lines && x.topic ? [] : x.dictation || []) : []), ...(k === 'talk' || k === 'mini' ? voc.flatMap(t => t[k + 's'] || []) : [])];
}
const studied = t => st().fixed[t.id] !== undefined;
// Hasta qué nivel salen cosas al azar: el más alto en el que ya has hecho algún tema, y como poco B2
const reach = () => TOPICS.some(t => t.level === 'C1' && studied(t)) ? 'C1' : 'B2';
/* Memoria del vocabulario: cada palabra guarda su caja (0 a 5) y el día en que toca repasarla, en un solo número.
   Al acertar sube de caja y tarda más en volver; al fallar baja a la primera. */
const BOX_DAYS = [1, 1, 3, 7, 21, 60], today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / DAY);
const box = id => st().mem[id] ? Math.floor(st().mem[id] / 1e6) : -1, wordDue = id => id in st().mem && st().mem[id] % 1e6 <= today();
const remember = (id, ok) => { const b = ok ? (box(id) < 0 || wordDue(id) ? Math.min(5, Math.max(0, box(id)) + 1) : box(id)) : 0; st().mem[id] = b * 1e6 + today() + BOX_DAYS[b]; };
// Cómo se pregunta una palabra según lo que ya la conoces: qué significa, elegirla, usarla, escribirla y, por último, en otra frase
function way(x) {
  const b = box(x.id);
  if (b < 0 && !st().used[x.id]) return 'mean';
  return b <= 1 ? 'pick' : b === 2 ? (x.say ? 'say' : 'type') : x.again && (b > 3 || Math.random() < .5) ? 'again' : 'type';
}
// Tres significados que no son, de palabras parecidas del mismo nivel
function meanings(x) {
  const t = VOC.find(t => t.id === x.theme), other = VOC.filter(o => o.level === t.level).flatMap(o => o.items).filter(y => y.es !== x.es);
  if (x.type === 'linker') return [x.es, ...new Set(shuffle(Conectores.items().filter(y => y.group !== x.group && y.es !== x.es)).map(y => y.es))].slice(0, 4);
  const same = other.filter(y => y.type === x.type && y.theme !== x.theme), from = same.length > 8 ? same : other;
  return [x.es, ...new Set(shuffle(from).map(y => y.es))].slice(0, 4);
}
const vopts = (s, x) => s.v === 'mean' ? s.m : s.v === 'say' ? x.say.opts : x.opts, vsent = (s, x) => s.v === 'again' ? x.again : x;
const hint = a => Check.expand(a)[0].split(' ').map(w => w[0] + '…').join(' ');
const learnt = items => items.filter(x => box(x.id) >= 3).length, wordsDue = items => items.filter(x => wordDue(x.id)).length;
// El nivel de los 5 minutos: el que elijas en el inicio y, si no has elegido, el del test o el último que hayas mirado
const flevel = () => { const s = st(), l = [s.cinco?.lv, s.nivel?.level === 'A2' ? 'B1' : s.nivel?.level, s.vlevel, s.level].find(x => LEVELS.includes(x)); return l || 'B2'; };
const fnext = () => LEVELS[LEVELS.indexOf(flevel()) + 1], UPPER = 2; // cuántas preguntas del nivel siguiente salen si se pide
const vlevel = () => LEVELS.includes(st().vlevel) ? st().vlevel : 'B2';
// Primero las que tocan, luego nuevas; así una ronda nunca es todo palabras que no has visto si hay repaso pendiente
function pickWords(items, n) {
  const due = shuffle(items.filter(x => wordDue(x.id))).slice(0, Math.ceil(n * .7)), rest = shuffle(items.filter(x => !due.includes(x))).sort((a, b) => box(a.id) - box(b.id));
  return shuffle([...due, ...rest.slice(0, n - due.length)]).map(x => x.id);
}
// Cuándo vuelve un fallo: ya mismo en Mis fallos y, al acertarlo, a los 3, 7 y 21 días
const isDue = id => { const r = st().review[id]; return !!(byId[id] && r?.due && r.due <= Date.now()); };
const dueIds = () => Object.keys(st().review).filter(isDue);
// De qué nivel es cada ejercicio. Lo que has escrito tú (la libreta, lo corregido en clase) no tiene, y va con tu nivel
let levels = null;
function levelOf(id) {
  if (!levels) {
    levels = {}; const put = (l, x) => { if (x) levels[x.id] ??= l; };
    for (const t of VOC) for (const x of [...t.items, ...(t.scenes || []), ...(t.talks || []), ...(t.minis || [])]) put(t.level, x);
    for (const e of EXAMS) for (const p of e.parts) for (const x of p.items) put(e.level, x);
    for (const x of EARS) { put(x.level, x); for (const d of x.dictation || []) put(x.level, d); }
  }
  // Lo del chat, del nivel del mensaje, aunque el fallo sea de un tema de otro
  const chat = /^ch-(b1|b2|c1)-/.exec(id); if (chat) return chat[1].toUpperCase();
  const x = byId[id], base = id.replace(/-(\d+|r)$/, '');
  return x?.topic?.level || x?.level || levels[id] || byId[base]?.level || levels[base] || null;
}
// Mis fallos va por niveles: sale el tuyo, y se puede mirar otro sin cambiarlo. Al volver al inicio, otra vez el tuyo
let reviewLv = null;
const rlevel = () => reviewLv || flevel(), inLevel = (id, lv) => (levelOf(id) || flevel()) === lv, dueOf = lv => dueIds().filter(id => inLevel(id, lv));
// En las rondas al azar, no el mismo rato. Y si ya ha vuelto a salir y se quedó sin contestar (v), descansa 3 días: si no, saldría en todas
const comesBack = id => { const r = st().review[id]; return isDue(id) && Date.now() - r.at > DAY / 2 && !(Date.now() - r.v < 3 * DAY); };
// Primero los fallos que tocan (como mucho la mitad), luego los menos usados. No se repite hasta agotar el banco.
// La mitad sale de los temas que ya has hecho, mientras les quede algo sin salir, y el resto de todo tu nivel
function draw(k, n, topic, lv) {
  if (!n) return [];
  const all = bank(k, topic, lv); if (k === 'vocab') return pickWords(all, n);
  if (topic) return pickFrom(all, n);
  const low = Math.min(...all.map(turns)), mine = all.filter(x => x.topic && studied(x.topic) && turns(x) <= low), a = pickFrom(mine, Math.ceil(n / 2));
  return shuffle([...a, ...pickFrom(all.filter(x => !a.includes(x.id)), n - a.length)]);
}
// Cuántas veces ha salido. Lo último que ha salido cuenta como una más, para que no vuelva al empezar otra vuelta
const RECENT = 200, turns = x => (st().used[x.id] || 0) + (recent.has(x.id) ? 1 : 0);
let recent = new Set();
function pickFrom(items, n) {
  const all = shuffle(items), due = all.filter(x => comesBack(x.id)).slice(0, Math.floor(n / 2 + Math.random())); // si solo se pide uno, la mitad de las veces
  const rest = all.filter(x => !due.includes(x)).sort((a, b) => turns(a) - turns(b));
  return shuffle([...due, ...rest.slice(0, n - due.length)]).map(x => x.id);
}
// Se apunta en cuanto lo ves, aunque dejes la práctica a medias
function touch(id) {
  if (isDue(id)) st().review[id].v = Date.now();
  st().used[id] = (st().used[id] || 0) + 1; recent.delete(id); recent.add(id);
  if (recent.size > RECENT) recent.delete(recent.values().next().value); st().recent = [...recent];
}
const LONG = ['mini', 'email', 'talk'];
// Que no salgan dos seguidos del mismo tipo, si se puede. Lo largo, al final
function vary(steps) {
  const left = steps.filter(s => !LONG.includes(s.k)), out = [], t = s => s && s.k + (s.v || '');
  while (left.length) {
    const n = {}; left.forEach(s => n[t(s)] = (n[t(s)] || 0) + 1);
    const can = left.filter(s => t(s) !== t(out.at(-1))), s = (can.length ? can : left).reduce((a, b) => n[t(b)] > n[t(a)] ? b : a);
    out.push(left.splice(left.indexOf(s), 1)[0]);
  }
  return [...out, ...steps.filter(s => LONG.includes(s.k))];
}
function start(mode, blocks, topic) {
  const steps = [], add = (b, id) => {
    // Un fallo de gramática vuelve en las rondas con otra frase del mismo tema. En Mis fallos, con la misma
    let back; if (mode !== 'fallos' && mode !== 'fijos' && byId[id].topic?.grammar?.includes(byId[id]) && comesBack(id)) { const o = pickFrom(byId[id].topic.grammar.filter(y => y.id !== id && !comesBack(y.id) && !steps.some(s => s.id === y.id)), 1)[0]; if (o) { back = id; id = o; } }
    if (steps.some(s => s.id === id)) return;
    const x = byId[id], s = { b, id, k: x.kind, back };
    if (x.kind === 'choice') s.p = shuffle(x.opts.map((_, i) => i));
    if (x.kind === 'vocab') { s.v = way(x); s.typed = s.v === 'type' || s.v === 'again'; s.p = shuffle([0, 1, 2, 3]); if (s.v === 'mean') s.m = meanings(x); if (s.v === 'say') s.p = shuffle(x.say.opts.map((_, i) => i)); }
    if (x.kind === 'cloze' && x.gaps[0].opts) s.p = x.gaps.map(g => shuffle(g.opts.map((_, i) => i)));
    if (x.kind === 'audios' || x.kind === 'lectura') s.p = x.qs.map(q => q.opts && shuffle(q.opts.map((_, i) => i)));
    if (x.kind === 'order') do s.p = shuffle(x.words.map((_, i) => i)); while (s.p.every((v, i) => v === i));
    steps.push(s);
  };
  const plan = mode === 'cinco' ? Progreso.lean(PLAN.cinco) : PLAN[mode];
  if (mode === 'exam') for (const p of EX.parts.filter(p => blocks.includes(p.id))) {
    const ids = topic ? examSet(p, topic) : pickFrom(p.items, p.draw);
    if (Exam.is(p.items[0].kind)) steps.push(...Exam.steps(p, ids, steps).map(s => ({ ...s, b: p.id, k: byId[s.id].kind }))); else ids.forEach(id => add(p.id, id));
  }
  else if (mode === 'fallos') shuffle(dueOf(rlevel())).slice(0, 10).forEach(id => add('fallos', id));
  else if (mode === 'lectura') add('reading', topic.id);
  else if (mode === 'oir') [topic, ...(topic.dictation || [])].forEach(x => add('listening', x.id));
  else if (['clase', 'lazos', 'verbos'].includes(mode)) topic.ids.forEach(id => add(mode === 'clase' ? 'grammar' : 'vocab', id));
  else if (mode === 'fijos') topic.fixed.forEach(id => add('grammar', id));
  else if (mode === 'cinco') {
    const slots = blocks.flatMap(b => Object.entries(plan[b] || {}).flatMap(([k, n]) => Array(n).fill(b + ':' + k))), up = st().cinco?.up && fnext() ? shuffle(slots.map((_, i) => i)).slice(0, UPPER) : [];
    for (const s of new Set(slots)) { const b = s.slice(0, s.indexOf(':')), k = s.slice(b.length + 1), all = slots.filter(x => x === s).length, hi = up.filter(i => slots[i] === s).length; for (const id of [...draw(k, all - hi, null, flevel()), ...draw(k, hi, null, fnext())]) add(b, id); }
  }
  else for (const b of blocks) for (const [k, n] of Object.entries(plan[b])) for (const id of draw(k, n, topic, mode === 'bloque' && !topic ? (SKILL[b] ? slevel() : flevel()) : undefined)) add(b, id);
  if (mode === 'vocab') { const ids = pickWords(topic.items || bank('vocab', topic), 10).filter(id => !steps.some(s => s.id === id)); while (steps.length < 10 && ids.length) add('vocab', ids.pop()); steps.splice(0, steps.length, ...shuffle(steps)); }
  if (mode === 'ronda') for (const x of pickFrom(topic.grammar.filter(q => !steps.some(s => s.id === q.id)), 8 - steps.length)) add('grammar', x);
  if (['cinco', 'bloque', 'ronda', 'vocab'].includes(mode)) steps.splice(0, steps.length, ...vary(steps));
  S = { id: uid(), mode, exam: EX.id, set: mode === 'exam' && topic ? EX.level + '-' + topic : undefined, blocks, topic: TOPICS.includes(topic) ? topic.id : undefined, lazo: mode === 'lazos' ? topic.id : undefined, verbo: mode === 'verbos' ? topic.id : undefined, words: mode === 'vocab' && topic ? topic.id || topic.level : undefined, steps, i: 0, ans: {}, pick: {}, self: {}, over: {}, plays: {}, shown: false, intro: mode === 'exam', left: mode === 'exam' ? part(blocks[0]).min * 60 : 0, at: Date.now() };
  S.uso = Uso.start(Uso.of(S), mode === 'exam' ? EX.level : mode === 'cinco' || S.words === 'pv' ? flevel() : levelOf(steps[0]?.id || ''), S.set || (['fijos', 'ronda', 'oir', 'lectura'].includes(mode) || VOC.some(t => t === topic && t.id !== 'pv') ? topic?.id : ''), steps.length);
  packsFor(); msg = ''; Sound.stop(); go('practica');
}
function split(x) {
  // Cada hueco es también un ejercicio suelto, con su frase y la anterior, para poder repasarlo en Mis fallos
  x.gaps?.forEach((g, n) => {
    const parts = x.text.replace(/\[\[(\d)\]\]/g, (_, d) => d - 1 === n ? '___' : x.gaps[d - 1].a[0]).split(/(?<=[.?!]['’]?)\s+/), i = parts.findIndex(p => p.includes('___'));
    byId[x.id + '-' + n] = { id: x.id + '-' + n, kind: g.opts ? 'choice' : 'gap', q: parts.slice(Math.max(0, i - 1), i + 1).join(' ') + (g.key ? ` (${g.key})` : ''), opts: g.opts, a: g.opts ? 0 : g.a, why: g.why };
  });
}
const packsFor = () => new Set(S.steps.map(s => byId[s.id]).filter(x => x.lines || x.text || x.clips || x.kind === 'talk').map(x => x.pack).filter(Boolean)).forEach(Sound.load);
// Un examen completo a medias se guarda aparte, para que no se pierda al hacer otra cosa
const halves = () => Store.local.get(HALF) || {}, half = (k, s) => Store.local.set(HALF, { ...halves(), [k]: s || undefined });
const keep = () => { const s = S && !S.done ? { ...S, saved: Date.now() } : null; Store.local.set(SAVED, s); if (S?.set) half(S.set, s); };
const take = s => { S = s; EX = EXAMS.find(e => e.id === s.exam) || EX; delete S.nomic; packsFor(); };
// Los exámenes completos son siempre los mismos: el 1 lleva la primera tanda de textos de cada parte, el 2 la segunda, y así
const SETS = 6;
function examSet(p, n) {
  const by = {}; for (const x of p.items) { const m = x.id.match(/^.*?([a-z])\d+$/); (by[m ? m[1] : ''] ??= []).push(x.id); }
  const g = Object.values(by); if (g.length === SETS) return g[n - 1].slice(0, p.draw);
  return p.items.slice(-SETS * p.draw).slice((n - 1) * p.draw, n * p.draw).map(x => x.id);
}

/* ---------- puntuar ---------- */
// 0..1, o null si falta que la persona se valore
function score(i) {
  const s = S.steps[i], x = byId[s.id], a = S.ans[i];
  if (S.over[i]) return 1;
  switch (s.k) {
    case 'vocab': return (s.typed ? Check.gap(a, vsent(s, x).a, vsent(s, x).q) : a === 0) ? 1 : 0;
    case 'choice': return a === x.a ? 1 : 0;
    case 'gap': case 'fix': case 'transform': case 'translate': case 'combine': return Check.gap(a, x.a, x.q, x.stem) ? 1 : 0;
    case 'order': return Check.matches((a || []).map(w => x.words[w]).join(' '), x.a) ? 1 : 0;
    case 'cloze': return x.gaps.filter((g, n) => gapOk(g, a?.[n])).length / x.gaps.length;
    case 'kwt': return kwt(x, a);
    case 'preguntas': return Exam.hits(x, a) / x.qs.length;
    case 'escrito': case 'hablado': return null;
    case 'audios': case 'lectura': return x.qs.filter((q, n) => heard(q, a?.[n])).length / x.qs.length;
    case 'dictation': return Check.diff(x.text, a).score;
    case 'repeat': case 'talk': return S.self[i] ?? null;
    default: return !String(a || '').trim() ? 0 : S.self[i] ? S.self[i].filter(Boolean).length / checklist(x).length : null;
  }
}
const heard = (q, v) => q.opts ? v === q.a : Check.gap(v, q.a, q.q);
// En los ejercicios vale repetir la palabra de al lado del hueco, pero se recuerda que no hacía falta. En el examen, no
const SOBRA = '<p class="soft">En el hueco solo iba esto. Lo demás ya estaba escrito, así que te la doy por buena.</p>';
const sobra = (s, x, a) => (s.k === 'gap' || (s.k === 'vocab' && s.typed)) && Check.repeats(a, vsent(s, x).a, vsent(s, x).q) ? SOBRA : '';
const gapOk = (g, v) => Check.matches(v, g.a);
// Como en el examen: 2 puntos la frase entera, 1 si solo una de las dos mitades está bien
function kwt(x, a) {
  if (Check.matches(a, x.a)) return 1;
  const n = Check.norm(a || ''), w = n.split(' ');
  if (!w.includes(x.key.toLowerCase()) || w.length > (x.words?.[1] || 5)) return 0;
  const has = (list, f) => list.flatMap(Check.expand).map(Check.norm).some(h => f(' ' + n + ' ', ' ' + h + ' '));
  return has(x.half[0], (t, h) => t.startsWith(h)) || has(x.half[1], (t, h) => t.endsWith(h)) ? .5 : 0;
}
// Puntos sacados y posibles de una parte, de varias o de todo. Writing y Speaking no suman
const points = b => S.steps.reduce(([g, m], s, i) => { if (b && !b.includes(s.b)) return [g, m]; const x = byId[s.id], p = s.k === 'kwt' ? 2 : s.k === 'preguntas' ? x.qs.length * x.marks : Exam.is(s.k) ? 0 : x.gaps.length; return [g + Math.round(score(i) * p), m + p]; }, [0, 0]);
const checklist = x => [...(x.points || []), ...x.topic.checklist];
const isSelf = k => ['repeat', 'talk', 'mini', 'email'].includes(k);
const mean = v => v.length ? v.reduce((a, c) => a + c, 0) / v.length : null;
const blockScore = b => mean(S.steps.map((s, i) => !b || s.b === b ? score(i) : null).filter(x => x !== null));
const total = () => S.mode === 'exam' ? (points()[1] ? points()[0] / points()[1] : null) : blockScore();
// Las partes de Use of English. En B2 y C1 son cuatro, y juntas cuentan para los logros
const use = () => EX.parts.filter(p => !Exam.is(p.items[0].kind)).map(p => p.id);
const first = () => use().length === 4 ? use() : EX.parts.filter(p => p.paper === EX.parts[0].paper).map(p => p.id);
/* ---------- logros ---------- */
const count = (k, by = 1) => st().n[k] = (st().n[k] || 0) + by;
// Un tema está completo con los ejercicios fijos hechos y 15 al azar, se acierten o no: los fallos vuelven en Mis fallos
const RANDOM_GOAL = 15, randoms = id => Math.max(st().random[id] || 0, (st().rounds[id] || 0) * 8); // rounds: rondas de versiones anteriores
const complete = t => st().fixed[t.id] !== undefined && randoms(t.id) >= RANDOM_GOAL;
const mastered = l => TOPICS.filter(t => (!l || t.level === l) && complete(t)).length;
// Mejor racha de días seguidos
const dayKey = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const runs = o => { const t = Object.keys(o).map(k => { const [y, m, d] = k.split('-'); return Math.round(Date.UTC(y, m - 1, d) / DAY); }).sort((a, b) => a - b); let best = 0, n = 0; t.forEach((d, i) => { n = d === t[i - 1] + 1 ? n + 1 : 1; best = Math.max(best, n); }); return { best, n }; };
const streak = () => runs(st().days).best;
// Días seguidos entrando, para «Yo»: los que se ha abierto la app y, de antes de contarlo, los de práctica. El último siempre es hoy
function racha() {
  const all = { ...st().days, ...st().entra }, { best, n } = runs(all), now = new Date();
  const week = [6, 5, 4, 3, 2, 1, 0].map(i => new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)).map(d => [all[dayKey(d)], 'DLMXJVS'[d.getDay()]]);
  return `<section class="racha"><b>${n}</b><p><strong>${n === 1 ? 'día seguido entrando' : 'días seguidos entrando'}</strong><small>${n === 1 ? 'Vuelve mañana y ya son dos.' : n === best ? 'Es tu mejor racha.' : `Tu mejor racha: ${best} días.`}</small></p><div aria-hidden="true">${week.map(([on, l]) => `<i class="${on ? 'on' : ''}">${l}</i>`).join('')}</div></section>`;
}
const stat = k => ({ racha: streak, fijo: () => Math.round(Math.max(0, ...Object.values(st().fixed)) * 100), dias: () => Object.keys(st().days).length, vocab: () => Object.keys(st().voc).length, temas: () => mastered(), temasB1: () => mastered('B1'), temasB2: () => mastered('B2'), temasC1: () => mastered('C1') }[k] || (() => st().n[k] || 0))();
const rank = () => LOG.categories[Math.min(st().cat, LOG.categories.length - 1)];
function award() {
  const r = Logros.check(); if (!S) return r;
  if (r.won.length) S.won = [...(S.won || []), ...r.won.map(a => a.name)];
  if (r.up) S.up = true;
  return r;
}
function saveMarks() {
  if (S.mode === 'fijos') st().fixed[S.topic] = Math.max(st().fixed[S.topic] || 0, blockScore()); else
  if (S.mode === 'bloque') { const v = blockScore(); if (v !== null) st().last[S.blocks[0]] = v; }
  award(); Store.save();
}
function schedule(id, right) {
  Profe.log(id, right);
  const R = st().review, r = R[id], at = Date.now();
  if (!right) R[id] = { step: 0, due: at, at };
  else if (isDue(id)) { if (!r.step) count('corregidos'); const n = r.step + 1; R[id] = { step: n, due: n < STEPS_BACK.length ? day(at + STEPS_BACK[n] * DAY) - DAY / 2 : null, at }; }
}
// Para el ranking de la semana: qué se ha acertado y cuántos puntos vale. Reconocer 1, escribir u ordenar 2, la frase entera 3. Lo que lleva varias preguntas cuenta una a una
const VALE = { gap: 2, order: 2, fix: 3, transform: 3, translate: 3, combine: 3, kwt: 3, dictation: 3 }, vale = (x, q) => q ? x.ui ? x.ui === 'type' ? 2 : 1 : q.opts ? 1 : 2 : VALE[x.kind] || 1;
function tantos(s, a, v) {
  const x = byId[s.id], n = f => (q, i) => [s.id + '#' + i, f(q, i) ? vale(x, q) : 0, s.k === 'audios' || !!x.clips];
  if (s.k === 'cloze') return x.gaps.map(n((g, i) => gapOk(g, a?.[i]))); if (s.k === 'audios' || s.k === 'lectura') return x.qs.map(n((q, i) => heard(q, a?.[i])));
  if (s.k === 'preguntas') return x.qs.map(n((q, i) => Exam.right(x, i, a?.[i]))); return v === null ? [] : [[s.id, v >= .99 ? s.typed ? 2 : vale(x) : 0, s.k === 'dictation']];
}
// Lo apuntado antes de haber puntos: de un ejercicio, qué claves del ranking le tocan y cuánto valen. Nada de lo que valora uno mismo ni de lo escrito libre
function valen(id) {
  const x = byId[id], m = id.match(/^(.*)-(\d+)$/), g = m && byId[m[1]]?.gaps?.[m[2] - 1]; if (g) return [[m[1] + '#' + (m[2] - 1), vale(byId[m[1]], g)]];
  if (!x || x.own || ['repeat', 'talk', 'mini', 'email', 'escrito', 'hablado', 'cloze', 'preguntas'].includes(x.kind)) return [];
  return x.qs ? x.qs.map((q, i) => [id + '#' + i, vale(x, q)]) : [[id, x.kind === 'vocab' && st().voc[id] ? 2 : vale(x)]];
}
function finish() {
  clearInterval(tick); Exam.stop(); Sound.stop(); Sound.stopRecording();
  S.done = true; S.shown = false; keep();
  S.steps.forEach((s, i) => {
    const v = score(i);
    if (!s.u) touch(s.id);
    if (s.back && v !== null) schedule(s.back, v >= .99);
    if (s.k === 'cloze') byId[s.id].gaps.forEach((g, n) => schedule(s.id + '-' + n, gapOk(g, S.ans[i]?.[n])));
    else if (s.k === 'preguntas') { if (byId[s.id + '-r']) schedule(s.id + '-r', v === 1); }
    else if (v !== null && s.k !== 'mini' && s.k !== 'email') schedule(s.id, v >= .99);
  });
  const d = new Date(); st().days[`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`] = 1;
  S.steps.forEach((s, i) => { const v = score(i); if (v !== null && !isSelf(s.k)) Logros.hit(v >= .99); });
  S.steps.forEach((s, i) => { if (!isSelf(s.k) && !S.over[i]) tantos(s, S.ans[i], score(i)).forEach(t => Liga.hit(...t)); });
  if (S.mode === 'cinco') { count('cinco'); Logros.five(S.steps.flatMap((s, i) => isSelf(s.k) || score(i) === null ? [] : [score(i)])); }
  if (S.mode === 'lectura') st().leidas[S.steps[0].id] = Math.max(st().leidas[S.steps[0].id] || 0, score(0));
  if (S.mode === 'oir') st().ears[S.steps[0].id] = Math.max(st().ears[S.steps[0].id] || 0, score(0));
  Clase.did(S); Uso.end(S.uso);
  S.steps.forEach((s, i) => { const x = byId[s.id], t = s.k === 'escrito' ? Exam.task(x, S, i) : ['mini', 'email'].includes(s.k) && x; if (t && Clase.keepText(s.k === 'escrito' ? 'Examen, ' + Exam.KIND[t.type].toLowerCase() : x.title || 'Redacción corta', t.q, String(S.ans[i] || '').trim())) S.kept = true; });
  if (S.mode === 'bloque' && S.blocks[0] === 'grammar' && blockScore() === 1) count('perfectas');
  if (S.set) { const [g, m] = points(); st().exams[S.set] = { at: Date.now(), g, m }; }
  if (S.mode === 'exam' && use().length === 4 && use().every(b => S.blocks.includes(b))) { const [g, m] = points(use()); count('examenes'); st().n.examen = Math.max(st().n.examen || 0, Math.round(g / m * 100)); }
  S.steps.forEach((s, i) => {
    if (s.k === 'vocab' || byId[s.id].own) remember(s.id, score(i) === 1);
    if (s.k === 'vocab' && s.typed && score(i) === 1) st().voc[s.id] = 1;
    if (s.k === 'cloze' ? S.ans[i] : S.ans[i] ?? S.self[i] ?? S.recs?.[i] ?? null) count('ejercicios');
    if (S.mode !== 'fallos' && (String(S.ans[i] ?? '').trim() || S.self[i] !== undefined || S.recs?.[i])) Progreso.answer(byId[s.id], score(i));
    if (s.k === 'audios' && score(i) === 1) count('audios');
    if (S.mode === 'ronda' && (S.ans[i] ?? '') !== '') st().random[S.topic] = randoms(S.topic) + 1;
    if (s.k === 'dictation' && score(i) === 1) count('dictados');
    if ((s.k === 'mini' || s.k === 'escrito') && Check.wordCount(S.ans[i]) >= 25) count('textos');
  });
  saveMarks(); render(true);
}

/* ---------- moverse por la sesión ---------- */
const step = () => S.steps[S.i];
function next() {
  Exam.stop(); Sound.stop(); Sound.stopRecording(); msg = '';
  if (S.i + 1 >= S.steps.length) return finish();
  const b = step().b; S.i++; S.shown = false;
  if (S.mode === 'exam' && step().b !== b) S.intro = true;
  render(true);
}
// Guarda lo escrito cada medio segundo. No hay reloj en ningún sitio, tampoco en los exámenes: solo se dice el tiempo que suele llevar
function autosave() {
  clearInterval(tick); if (!S || S.done || S.intro || view !== 'practica') return;
  if (!step().u) { step().u = 1; touch(step().id); Store.save(); keep(); }
  Uso.at(S.uso, S.i + 1, S.steps.length); tick = setInterval(keep, 500);
}

/* ---------- la gracia ---------- */
// Frases de aquí. Se pueden cambiar o añadir sin tocar nada más
const SAY = {
  ok: ['¡Perita!', '¡Ole tú!', '¡Qué arte!', 'Más fino que un boquerón.', 'Ni en Gibraltar lo dicen mejor.', 'De categoría.', 'Esa, de memoria.', 'Vas como una moto.'],
  half: ['Casi, casi.', 'Por un pelo.', 'Ahí le has dado, pero a medias.'],
  no: ['Vaya tela.', 'Al liquindoi con esta.', 'Se te ha ido al rebalaje.', 'Eso ha sido el terral.', 'Casi, illo.', 'Esta te la guardo en Mis fallos.'],
  end: [[.95, 'Hoy pides tú en inglés.'], [.8, 'Esto va perita.'], [.6, 'Bien. Un par de vueltas más y es tuyo.'], [.4, 'A medias. Échale un ojo a la teoría.'], [0, 'Día de terral. Mañana refresca.']]
};
const pickSay = (k, seed) => { let h = 7; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return SAY[k][h % SAY[k].length]; };
// Los cafés de Málaga, en su orden: desde qué nota, nombre, parte de café y cuánto se llena el vaso
const CAFES = [[.95, 'Solo', 1, 1, 'Café y nada más'], [.9, 'Largo', .9, 1, 'Una gota de leche'], [.75, 'Semilargo', .8, 1, 'Mucho café, poca leche'], [.6, 'Solo corto', 1, .6, 'Sin leche y a medio llenar'], [.5, 'Mitad', .5, 1, 'Mitad y mitad'], [.4, 'Entrecorto', .4, 1, 'Un poco más de leche que de café'], [.3, 'Corto', .3, 1, 'Manda la leche'], [.2, 'Sombra', .2, 1, 'Leche con un poco de café'], [.01, 'Nube', .1, 1, 'Leche manchada'], [0, 'No me lo ponga', 0, 0, 'El vaso, vacío']];
const cup = v => CAFES.find(c => v >= c[0]), cafe = v => cup(v)[1], glass = v => Art.glass(cup(v)[2], cup(v)[3]);
const glassBtn = v => `<button class="vaso" data-a="go" data-v="cafes" aria-label="${cafe(v)}. Ver la carta de cafés">${glass(v)}</button>`;
function cafes() {
  const n = c => TOPICS.filter(t => cup(level(t)) === c).length;
  return `${head('Carta de cafés', 'En Málaga no se pide un café con leche. Se pide uno de estos.', 'gramatica', 'Gramática')}<div class="in"><ol class="carta">${CAFES.map(c => `<li>${Art.glass(c[2], c[3])}<b>${c[1]}</b><span>${c[4]}</span>${n(c) ? `<small>${n(c)} ${n(c) === 1 ? 'tema tuyo' : 'temas tuyos'}</small>` : ''}</li>`).join('')}</ol>
<section class="rule"><h2>De dónde sale</h2><p>José Prado Crespo, del Café Central, puso nombre en la posguerra a lo que más le pedía la gente. El Central cerró en enero de 2022, pero los nombres siguen vivos.</p><p>En la app, un tema empieza con el vaso vacío y se llena de café con cada ejercicio. Cuando terminas los del tema y 15 al azar, te sale el solo.</p></section></div>`;
}
// Un tema: la mitad son los ejercicios fijos y la otra mitad, los 15 al azar. El solo solo sale con el tema completo
const level = t => complete(t) ? 1 : Math.min(.94, (st().fixed[t.id] === undefined ? 0 : .5) + Math.min(1, randoms(t.id) / RANDOM_GOAL) / 2);
const goal = t => { const d = st().fixed[t.id] !== undefined, n = Math.min(RANDOM_GOAL, randoms(t.id)); return complete(t) ? '<b>Tema completo. Te has ganado el solo.</b>' : `Para completar el tema: ${d ? '' : `los ${t.fixed.length} del tema y `}${n < RANDOM_GOAL ? `${RANDOM_GOAL - n} al azar` : ''}.`.replace(' y .', '.'); };
const talk = (html, cls = '') => `<div class="talk ${cls}">${Art.rank(st().cat)}<div class="bubble">${html}</div></div>`;
const SPK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l6 5V4L8 9z" fill="currentColor"/><path d="M17 8.5q3 3.5 0 7M19.6 6q5 6 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

/* ---------- pantallas ---------- */
const back = (to, t) => { if (to === 'inicio') { to = tabOf(); t = tabName(to); } return `<button class="back" data-a="go" data-v="${to}">${t}</button>`; }; // «inicio» quiere decir su pestaña
// Títulos como los rótulos de las calles: inicial roja y más grande, menos en las palabras cortas. Un título que empieza por <span> se queda con la letra normal
const CORTAS = new Set('a al de del el la las los lo y e o u en con por para tu tus su sus mi mis un una and or the of to in for'.split(' '));
const letras = (h, n = 0) => h.split(/(\s+)/).map(w => !w.trim() || (n++ && CORTAS.has(w.toLowerCase().replace(/[.,:;!?]+$/, ''))) ? w : w.replace(/^((?:&#?\w+;|[^\p{L}&])*)(\p{L})/u, '$1<i>$2</i>')).join('');
// <small>título</small>: rótulo con la letra más pequeña. lang="en" se conserva
const rotulo = h => { if (h.startsWith('<span>')) return `<h1>${h}</h1>`; const m = h.match(/^<(small|span lang="en")>(.*)<\/\w+>$/), t = m ? m[2] : h;
  return `<h1 class="placa${m || TOPICS.some(t => t.id === view) ? ' chica' : ''}"${m?.[1].endsWith('"en"') ? ' lang="en"' : ''} aria-label="${t.replace(/"/g, '&quot;')}">${letras(t)}</h1>`; };
const head = (h, p = '', to = 'inicio', t = 'Inicio', art = '') => `<header class="top ${art ? 'art' : ''}"><div class="in ${art ? 'withart' : 'stack'}">${back(to, t)}<div class="stack">${rotulo(h)}${p ? `<p>${p}</p>` : ''}</div>${art}</div></header>`;
const ARROW = '<svg class="arr" viewBox="0 0 12 20" aria-hidden="true"><path d="M2 2l8 8-8 8"/></svg>';
const paso = (k, v, lv) => Escenas.paseo(k, v || 0, v >= 1 ? `${lv} completo` : v > 0 ? `Llevas el ${Math.max(1, Math.floor(v * 100))} % de ${lv}` : `Aquí empieza ${lv}`);
// El fondo de cada botón del inicio, con el detalle que cambia según lo que llevas
const some = (v, n) => v > 0 ? Math.max(1, Math.floor(v * n + 1e-9)) : 0;
const DECO = { gramatica: ['gramatica', () => 1 + some(Progreso.share('grammar', vlevel()), 5)], vocabulario: ['vocabulario', () => 1 + some(Progreso.share('vocab', vlevel()), 3)], fallos: ['fallos', () => Math.min(5, dueOf(flevel()).length)], examen: ['examen', () => Object.keys(st().exams).length], listening: ['oir'], clase: ['clase'], progreso: ['progreso', () => ['grammar', 'vocab', 'reading', 'listening', 'writing', 'speaking'].map(k => Progreso.share(k, vlevel()))] };
const tile = (a, v, t, d, m = v, cls = '') => `<button class="tile t-${m} ${cls}" data-a="${a}" data-v="${v}"><span><b>${t}</b><small>${d}</small></span>${DECO[m] ? Escenas.fondo(DECO[m][0], DECO[m][1]?.()) : Art.motif(m)}</button>`;
const row = (a, v, t, d, go = '') => `<button class="row" data-a="${a}" data-v="${v}"><span><b>${t}</b><span class="soft">${d}</span></span>${go ? `<span class="go">${go}</span>` : ARROW}</button>`;
// Qué nivel sale en los 5 minutos. Recogido, para no llenar el inicio
let fiveOpen = false;
function fiveLevel() {
  const lv = flevel(), nx = fnext(), up = nx && st().cinco?.up;
  return `<details class="fivelv" data-five="1" ${fiveOpen ? 'open' : ''}><summary>Preguntas de ${lv}${up ? ` y alguna de ${nx}` : ''}</summary><div class="stack"><div class="seg three" role="group" aria-label="Nivel de los 5 minutos">${LEVELS.map(l => `<button data-a="flevel" data-v="${l}" aria-pressed="${l === lv}">${l}</button>`).join('')}</div>
${nx ? `<button class="fiveup" role="switch" aria-checked="${!!up}" data-a="fup"><span>Mezclar alguna de ${nx}</span><i aria-hidden="true"></i></button>` : ''}</div></details>`;
}
/* Reading: lecturas por nivel. Un texto y sus preguntas, con el texto a un toque. READS sale de content/lecturas.json */
let READS = [];
const RTYPES = { note: 'Nota', article: 'Artículo', chat: 'Chat', review: 'Reseña', story: 'Cuento', leaflet: 'Folleto', blog: 'Blog', advice: 'Consultorio', biography: 'Biografía', email: 'Correo', forum: 'Foro', guide: 'Guía', interview: 'Entrevista', essay: 'Ensayo', column: 'Columna', profile: 'Perfil', letters: 'Cartas al director' };
const rdlevel = () => LEVELS.includes(st().rdlevel) ? st().rdlevel : flevel();
function lecturas() {
  const lv = rdlevel(), of = l => READS.filter(x => x.level === l), ts = of(lv);
  return `${head('Reading', 'Lees un texto corto y contestas. El texto lo tienes siempre a mano.')}<div class="in">${paso('reading', ts.filter(x => x.id in st().leidas).length / ts.length, lv)}
<div class="seg gap" role="group" aria-label="Nivel">${LEVELS.map(l => `<button data-a="rdlevel" data-v="${l}" aria-pressed="${l === lv}"><b>${l}</b><small>${of(l).length} textos</small></button>`).join('')}</div>
<button class="btn" data-a="leeazar">Uno al azar de ${lv}</button>
<div class="rows">${ts.map(x => { const v = st().leidas[x.id]; return `<button class="row theme" data-a="lee1" data-v="${x.id}"><span><b lang="en">${esc(x.title)}</b><span class="soft">${RTYPES[x.type] || 'Texto'}, ${x.words} palabras${v === undefined ? '' : `. <b class="due">${v === 1 ? 'Todo bien' : pct(v)}</b>`}</span></span>${ARROW}</button>`; }).join('')}</div></div>`;
}
// El texto. Con marks, subrayado de dónde sale cada respuesta. Quién habla en un chat o un foro, y las cabeceras de un correo, en negrita
const readText = (x, marks) => x.text.map(t => Exam.proof(t, marks ? x.qs.map((q, n) => [q, n]) : [])).join('').replace(['chat', 'forum', 'interview'].includes(x.type) ? /<p>(<mark>)?([^:<]{1,24}:) /g : /<p>(<mark>)?((?:Subject|To|From):) /g, (_, m, n) => `<p>${m || ''}<b>${n}</b> `);
const rtabs = () => S.lt?.[S.i] || 0;
let readTop = {};
function reading(x, s, a, sh) {
  const t = rtabs(), tab = (n, name) => `<button data-a="rtab" data-v="${n}" aria-pressed="${n === t}">${name}</button>`;
  return `<p class="soft">${esc(x.intro)}</p><div class="tabs">${tab(0, 'Texto')}${tab(1, 'Preguntas')}</div><div class="read lee" data-tab="${t}"><div class="text" lang="en">${readText(x, sh)}<button class="btn ira" data-a="rtab" data-v="1" lang="es">${sh ? 'Ver las respuestas' : 'Ir a las preguntas'}</button></div><div class="stack side lnum">${x.qs.map((q, n) => audioQ(q, n, s, a, sh)).join('')}</div></div>`;
}
// Las palabras del texto, para la libreta
const plainTerm = t => flat(t).replace(/^to /, '').trim(), inBook = t => (st().libreta || []).some(w => !w.del && plainTerm(w.term) === plainTerm(t));
// Al fallar una palabra de vocabulario: guardarla en Mi libreta. Las tuyas (own) ya están
const keepWord = (term, es, ex) => { if (inBook(term)) return; const at = Date.now(), id = 'lib-' + uid(); (st().libreta ??= []).push({ id, at, t: at, term, es, ex }); st().mem[id] = today(); };
const keepBtn = x => !x?.term || !x.q || x.own ? '' : inBook(x.term) ? '<p class="soft" role="status">Está en Mi libreta.</p>' : `<button class="link" data-a="fkeep" data-v="${x.id}">Guardar en Mi libreta</button>`;
const readWords = x => `<section class="lpal"><h3>Palabras del texto</h3><dl>${x.vocab.map(([en, es]) => `<div><dt lang="en">${esc(en)}</dt><dd>${esc(es)}</dd></div>`).join('')}</dl>${x.vocab.every(w => inBook(w[0])) ? '<p class="soft" role="status">Están en Mi libreta.</p>' : `<button class="link" data-a="leekeep" data-v="${x.id}">Guardar en Mi libreta</button>`}</section>`;
/* ---------- las cuatro pestañas ----------
   Cada pantalla de dentro pertenece a una: es la que se marca en la barra y a la que vuelve su botón de atrás. «inicio» es Hoy. */
const TABS = [['inicio', 'Hoy', '<path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 9.500h1.500a2.500 2.500 0 0 1 0 5H17M8.500 2.500v2.500M13 2.500v2.500"/>'], ['aprender', 'Aprender', '<path d="M12 6.500C10 4.800 7 4.300 3 4.500V18c4-.2 7 .3 9 2 2-1.700 5-2.200 9-2V4.500c-4-.2-7 .3-9 2zM12 6.500V20"/>'], ['entrenar', 'Practicar', '<path d="M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>'], ['yo', 'Yo', '<circle cx="12" cy="8" r="4"/><path d="M4 20.500c.8-4 4-6 8-6s7.200 2 8 6"/>']];
const TABSEC = { gramatica: 'aprender', vocabulario: 'aprender', clase: 'aprender', bloques: 'entrenar', reading: 'entrenar', listening: 'entrenar', writing: 'entrenar', speaking: 'entrenar', examen: 'entrenar', fallos: 'entrenar', logros: 'yo', progreso: 'yo' };
const tabs = () => [...TABS, ...Panel.tab()]; // la quinta, solo en la cuenta del panel
const tabOf = () => tabs().some(t => t[0] === view) ? view : ['logros', 'cuenta', 'instalar'].includes(view) ? 'yo' : TABSEC[document.documentElement.dataset.sec] || 'inicio';
const tabName = k => TABS.find(t => t[0] === k)[1];
const tabBar = () => { const on = tabOf(); return `<nav class="barra" aria-label="Pestañas"><div>${tabs().map(([k, t, d]) => `<button data-a="go" data-v="${k}" ${k === on ? `aria-current="${k === view ? 'page' : 'true'}"` : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg><span>${t}</span></button>`).join('')}</div></nav>`; };
// Durante un ejercicio no hay barra, para no salirse sin querer
const busy = () => (view === 'practica' && !S?.done) || view === 'visita' || !!$('.bar, [data-a=nans]');
const tabHead = (h, p) => `<header class="top"><div class="in stack">${rotulo(h)}<p>${p}</p></div></header>`;
const skillTile = (a, v, t, d, f, sec, wide = '') => `<button class="tile ${wide}" data-a="${a}" data-v="${v}" style="background:var(--c-${sec})"><span><b>${t}</b><small>${d}</small></span>${Escenas.fondo(f)}</button>`;
function inicio() {
  const saved = Store.local.get(SAVED);
  return `<header class="top home"><div class="in"><div class="brand">${Account.on && !Account.user ? '<button data-a="go" data-v="cuenta">Entrar</button>' : ''}</div></div></header><div class="bahia" style="${Art.reloj()}">${Art.bay()}${Art.nieve()}</div>${Art.titulo()}<div class="in hoy">
<button class="five" data-a="cinco"><span><b>5 minutos</b><small>Lo que dura un café. Un poco de todo.</small></span>${Escenas.fondo('cinco')}</button>
${fiveLevel()}
${saved ? `<section class="resume sigue"><div><h3>Dejaste algo a medias</h3><button class="link" data-a="discard">Descartar</button></div><button class="btn" data-a="resume">Continuar</button></section>` : ''}
${Panel.reply()}
${Novedades.card()}
${Liga.card()}
${Retos.card()}
${Chat.card()}
${Encuesta.gift()}
${Clase.summary()}
${Encuesta.card()}
${Instalar.card()}</div>`;
}
function aprender() {
  const small = (v, t, d, en = '') => `<button class="peq" data-a="go" data-v="${v}"><b ${en}>${t}</b><small>${d}</small></button>`, mine = Libreta.items().length;
  return `${tabHead('Aprender', 'La teoría, las palabras y lo de tu clase.')}<div class="in"><div class="tiles">${tile('go', 'gramatica', 'Gramática', `${TOPICS.length} temas con teoría y ejercicios`, 'gramatica', 'wide')}${tile('go', 'vocabulario', 'Vocabulario', 'Por situaciones y al azar', 'vocabulario', 'wide')}
${small('phrasal', 'Phrasal verbs', `${Phrasal.count()} por niveles`, 'lang="en"')}${small('conectores', 'Conectores', `${Conectores.count()} para unir ideas`)}${small('irregulares', 'Verbos irregulares', `${Irregulares.count()} con sus formas`)}${small('libreta', 'Mi libreta', mine ? `${mine} ${mine === 1 ? 'palabra tuya' : 'palabras tuyas'}` : 'Tus palabras')}
${tile('go', 'clase', 'Mi clase', 'Lo que ves con tu profesor', 'clase', 'wide')}</div></div>`;
}
function entrenar() {
  const due = dueOf(flevel()).length, read = !!READS.length; // Reading sale solo cuando están sus textos
  return `${tabHead('Practicar', 'A usar lo que sabes.')}<div class="in"><div class="tiles">${PLACES.length ? `<button class="tile t-bloques wide calle" data-a="go" data-v="bloques"><span><b>Sal a la calle</b><small>Un guiri, un lío y tú. Nunca es el mismo</small></span>${Escenas.fondo('calle')}</button>` : tile('go', 'bloques', 'Hoy solo una cosa', 'Poner la oreja, soltar la lengua, escribir o afinar la gramática', 'bloques', 'wide')}
${read ? skillTile('go', 'lecturas', 'Reading', 'Textos cortos', 'leer', 'reading') : ''}${EARS.length ? skillTile('go', 'oir', 'Listening', 'Audios por niveles', 'oir', 'listening', read ? '' : 'wide') : ''}${skillTile('go', 'writing', 'Writing', 'Frases y mensajes', 'escribir', 'writing')}${skillTile('go', 'speaking', 'Speaking', 'Repite y contesta', 'hablar', 'speaking')}
${tile('go', 'examen', 'Exámenes', 'Tipo Cambridge')}${tile('go', 'fallos', 'Mis fallos', due ? `${due} para repasar` : 'Nada pendiente')}</div></div>`;
}
function yo() {
  const line = (v, face, t, d) => `<button class="chrow" data-a="go" data-v="${v}">${face}<span><b>${t}</b><small>${d}</small></span>${ARROW}</button>`, n = Object.keys(st().got).length;
  return `${tabHead('Yo', 'Lo que llevas y con quién te picas.')}<div class="in"><button class="talk quien" data-a="go" data-v="logros">${Art.rank(st().cat)}<span class="bubble"><b>${esc(rank().name)}</b><span>${esc(rank().line)}</span></span></button>
${racha()}
${Recordar.card()}
<div class="tiles">${tile('go', 'progreso', 'Tu progreso', Progreso.hint(), 'progreso', 'wide')}</div>
${line('logros', Art.rank(3), 'Logros', `${n} de ${LOG.awards.length}`)}${Account.on ? line('ranking', Art.rank(LOG.categories.length - 1), 'Ranking', 'La semana, la racha y los logros') : ''}${VIEWS.amigos && Account.on && Account.user ? line('amigos', Art.rank(1), 'Mis amigos', 'Tu código, y cómo van') : ''}${Account.on ? line('cuenta', '<img src="icono/192.png" alt="" width="44" height="44">', Account.user ? 'Tu cuenta' : 'Entrar o crear cuenta', Account.user ? esc(Account.user) : 'Para no perder lo que llevas') : ''}${Account.on ? line('sugerir', Panel.icon, 'Sugerencias', 'Dinos qué cambiarías') : ''}</div>`;
}
/* Writing y Speaking: eliges nivel y sale una ronda de lo tuyo */
const SKILL = { writing: ['Writing', 'Ordenas frases, dices lo mismo de otra manera y escribes un mensaje corto.', 'Ronda de Writing', 'La app corrige las frases. Lo que escribes tú lo comparas con un modelo, y se guarda en Mi clase para tu profesor.'], speaking: ['Speaking', 'Escuchas, repites en voz alta y contestas a una pregunta.', 'Ronda de Speaking', 'Te grabas y te comparas con el modelo. Lo que grabas no sale de tu móvil y se borra al cerrar la app.'] };
const slevel = () => LEVELS.includes(st().slevel) ? st().slevel : flevel();
function skill(k) {
  const [t, p, go, how] = SKILL[k], lv = slevel(), last = st().last[k];
  return `${head(t, p)}<div class="in stack gap"><div class="seg three" role="group" aria-label="Nivel">${LEVELS.map(l => `<button data-a="slevel" data-v="${l}" aria-pressed="${l === lv}">${l}</button>`).join('')}</div><button class="btn" data-a="bloque" data-v="${k}">${go} de ${lv}</button>${last === undefined ? '' : `<p>La última vez: <b>${pct(last)}</b></p>`}<p class="soft">${how}</p></div>`;
}
const LEVELS = ['B1', 'B2', 'C1'];
/* Listening: audios por nivel. Cada uno lleva sus preguntas y dos dictados sacados de él */
const TYPES = { conversation: 'Conversación', call: 'Llamada', voicemail: 'Mensaje de voz', announcement: 'Aviso', talk: 'Charla' };
const elevel = () => LEVELS.includes(st().elevel) ? st().elevel : LEVELS.includes(st().level) ? st().level : 'B2';
function oir() {
  const lv = elevel(), of = l => EARS.filter(x => x.level === l), secs = x => x.secs < 60 ? `${x.secs} segundos` : `${Math.floor(x.secs / 60)} min${x.secs % 60 ? ` ${x.secs % 60} s` : ''}`;
  return `${head('Listening', 'Escuchas, contestas y escribes dos frases al dictado.', 'inicio', 'Inicio', Art.motif('listening'))}<div class="in">${paso('listening', of(lv).filter(x => x.id in st().ears).length / of(lv).length, lv)}
<div class="seg gap" role="group" aria-label="Nivel">${LEVELS.map(l => `<button data-a="elevel" data-v="${l}" aria-pressed="${l === lv}"><b>${l}</b><small>${of(l).length} audios</small></button>`).join('')}</div>
<button class="btn" data-a="oirazar">Uno al azar de ${lv}</button>
<div class="rows">${of(lv).map(x => { const v = st().ears[x.id]; return `<button class="row theme" data-a="oir1" data-v="${x.id}"><span><b lang="en">${esc(x.title)}</b><span class="soft">${TYPES[x.type]}, ${secs(x)}${v === undefined ? '' : `. <b class="due">${v === 1 ? 'Todo bien' : pct(v)}</b>`}</span></span>${ARROW}</button>`; }).join('')}</div></div>`;
}
function gramatica() {
  const lv = LEVELS.includes(st().level) ? st().level : 'B2', ts = TOPICS.filter(t => t.level === lv), of = l => TOPICS.filter(t => t.level === l).length;
  return `${head('Gramática', 'Cada tema se sirve como el café en Málaga: de nube a solo, según lo que sepas.', 'inicio', 'Inicio', Art.motif('gramatica'))}<div class="in">${paso('gramatica', Progreso.share('grammar', lv), lv)}<div class="seg gap" role="group" aria-label="Nivel">${LEVELS.map(l => `<button data-a="level" data-v="${l}" aria-pressed="${l === lv}"><b>${l}</b><small>${of(l) ? of(l) + (of(l) === 1 ? ' tema' : ' temas') : 'Pronto'}</small></button>`).join('')}</div><div class="pair"><button class="btn alt" data-a="go" data-v="cafes">Carta de cafés</button>${Clase.link()}</div>
${ts.length ? `<div class="rows">${ts.map(t => { const v = level(t); return `<button class="row topic" data-a="go" data-v="${t.id}">${glass(v)}<span><b lang="en">${esc(t.title)}</b><span class="soft">${esc(t.intro)}</span>${v ? `<span class="cup">${cafe(v)}${v === 1 ? ', completo' : ''}</span>` : ''}</span>${ARROW}</button>`; }).join('')}</div>` : '<p class="gap">Los temas de este nivel están en camino.</p>'}</div>`;
}
const sayBtn = (t, pack = '') => `<button class="spk" data-a="say" data-v="${esc(t)}" data-n="${pack}" aria-label="Escuchar: ${esc(t)}">${SPK}</button>`;
function tema(T) {
  Sound.load(T.id);
  const f = st().fixed[T.id], done = f !== undefined;
  return `${head(esc(T.title), esc(T.intro), 'gramatica', 'Gramática', glassBtn(level(T)))}<div class="in">
${T.theory.map(r => `<section class="rule"><h2>${esc(r.title)}</h2><p>${esc(r.use)}</p>
${r.cond ? `<div class="map"><span>Pasado</span><span>Ahora</span><p class="c ${r.cond.when}">${esc(r.cond.text)}</p><p class="r ${r.res.when}">${esc(r.res.text)}</p></div>` : ''}
<p class="form">${esc(r.form)}</p>${r.real ? `<p class="soft">En realidad: ${esc(r.real)}</p>` : ''}
<ul class="say">${[...(r.cond ? [r.cond.text + ' ' + r.res.text] : []), ...r.more].map(t => `<li><span lang="en">${esc(t)}</span>${sayBtn(t)}</li>`).join('')}</ul></section>`).join('')}
<section class="rule"><h2>Al liquindoi</h2><p class="soft">Los errores que más hacemos los que hablamos español.</p><div>${T.mistakes.map(m => `<div class="err"><s lang="en">${esc(m.bad)}</s><b lang="en">${esc(m.good)}</b><span class="soft">${esc(m.why)}</span></div>`).join('')}</div></section>
${T.sound ? `<section class="rule"><h2>Cómo suena</h2><p>${esc(T.sound)}</p></section>` : ''}</div>
<section class="exam"><div class="in stack"><h2>Ejercicios</h2><p>${done ? `Los ${T.fixed.length} del tema: <b>${pct(f)}</b>. Ahora puedes hacer rondas al azar, todas las que quieras.` : `Primero ${T.fixed.length} fijos, de menos a más. Después, rondas al azar.`} Sin límite de tiempo.</p>
<div><span class="track"><i style="width:${Math.min(100, randoms(T.id) / RANDOM_GOAL * 100)}%"></i></span><p class="soft">Al azar: ${Math.min(RANDOM_GOAL, randoms(T.id))} de ${RANDOM_GOAL}. ${goal(T)}</p></div>
<button class="btn ${done ? 'alt' : ''}" data-a="fijos" data-v="${T.id}">${done ? 'Repetir los del tema' : 'Hacer los del tema'}</button><button class="btn ${done ? '' : 'alt'}" data-a="ronda" data-v="${T.id}">Ronda al azar</button></div></section>${note()}`;
}
/* Lista de temas, siempre en el mismo orden. Al buscar, salen los de todos los niveles */
let themeQ = '';
const themeRow = (t, lv) => { const n = learnt(t.items), d = wordsDue(t.items); return `<button class="row theme" data-a="go" data-v="${t.id}"><span><b>${esc(t.title)}</b><span class="soft">${lv ? t.level + '. ' : ''}${esc(t.desc)}</span><span class="track"><i style="width:${n / t.items.length * 100}%"></i></span><span class="soft">${n} de ${t.items.length} aprendidas${d ? `, <b class="due">${d} para hoy</b>` : ''}</span></span>${ARROW}</button>`; };
function themeList() {
  const q = flat(themeQ.trim()), rows = (ts, lv) => `<div class="rows">${ts.map(t => themeRow(t, lv)).join('')}</div>`;
  if (q) {
    const ts = VOC.filter(t => !t.pv && flat(t.title + ' ' + t.desc).includes(q)), n = VOC.flatMap(t => t.items).filter(x => flat(x.term + ' ' + x.es).includes(q)).length;
    return `<p class="soft" role="status">${ts.length ? `${ts.length} ${ts.length === 1 ? 'tema' : 'temas'} en todos los niveles` : 'Ningún tema se llama así.'}</p>${rows(ts, true)}${n ? `<button class="btn alt" data-a="findword">${n === 1 ? 'Ver la palabra que coincide' : `Ver las ${n} palabras que coinciden`}</button>` : ''}`;
  }
  return rows(VOC.filter(t => !t.pv && t.level === vlevel()));
}
function vocabulario() {
  const lv = vlevel(), of = l => VOC.filter(t => !t.pv && t.level === l), sum = ts => ts.reduce((n, t) => n + t.items.length, 0), ts = of(lv), all = ts.flatMap(t => t.items), due = wordsDue([...all, ...Libreta.items()]), mine = Libreta.items().length;
  return `${head('Vocabulario', 'Palabras por situaciones, para usarlas.', 'inicio', 'Inicio', Art.motif('vocabulario'))}<div class="in">${paso('vocabulario', Progreso.share('vocab', lv), lv)}
<div class="seg gap" role="group" aria-label="Nivel">${LEVELS.map(l => `<button data-a="vlevel" data-v="${l}" aria-pressed="${l === lv}"><b>${l}</b><small>${sum(of(l)) ? sum(of(l)).toLocaleString('es-ES') + ' palabras' : 'Pronto'}</small></button>`).join('')}</div>
${all.length ? `<button class="btn" data-a="words" data-v="${lv}">${due ? `Repasar y aprender, ${due} ${due === 1 ? 'pendiente' : 'pendientes'}` : `10 al azar de ${lv}`}</button><div class="two look"><button class="btn alt" data-a="prac" data-v="${lv}">Practicar</button><button class="btn alt" data-a="look">Ver palabras</button></div>
<div class="rows gap"><button class="row theme" data-a="go" data-v="libreta"><span><b>Mi libreta</b><span class="soft">${mine ? `${mine} ${mine === 1 ? 'palabra tuya' : 'palabras tuyas'}` : 'Apunta tus palabras y lo que significan'}</span></span>${ARROW}</button>
<button class="row theme" data-a="go" data-v="phrasal"><span><b lang="en">Phrasal verbs</b><span class="soft">${Phrasal.count()}, por partícula, por verbo y al azar</span></span>${ARROW}</button>
<button class="row theme" data-a="go" data-v="conectores"><span><b>Conectores</b><span class="soft">${Conectores.count()}, para unir ideas, por lo que quieres decir</span></span>${ARROW}</button>
<button class="row theme" data-a="go" data-v="irregulares"><span><b>Verbos irregulares</b><span class="soft">${Irregulares.count()}, con sus tres formas y lo que significan</span></span>${ARROW}</button></div>
<label class="field gap"><span>Buscar una situación</span><input type="search" id="tq" data-i="tq" value="${esc(themeQ)}" placeholder="Hotel, médico, una palabra…" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
<div id="themes">${themeList()}</div>` : '<p class="gap">Las palabras de este nivel están en camino.</p>'}</div>`;
}
/* Ver palabras: para repasar mirando, sin ejercicios */
const F = { q: '', state: 'todas', theme: '', hide: false, n: 40, open: new Set() };
const STATES = { todas: 'Todas', nuevas: 'Nuevas', empezadas: 'Empezadas', aprendidas: 'Aprendidas', falladas: 'Falladas', guardadas: 'Con estrella' };
const starred = id => (st().stars[id] || 0) > 0;
const inState = { todas: () => true, nuevas: x => box(x.id) < 0, empezadas: x => box(x.id) === 1 || box(x.id) === 2, aprendidas: x => box(x.id) >= 3, falladas: x => box(x.id) === 0, guardadas: x => starred(x.id) };
const flat = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function found() {
  const q = flat(F.q.trim()), ts = VOC.filter(t => q ? true : t.level === vlevel() && (!F.theme || t.id === F.theme));
  const all = ts.flatMap(t => t.items).filter(x => inState[F.state](x) && (!q || flat(x.term + ' ' + x.es + ' ' + x.a.join(' ')).includes(q)));
  return q ? all.sort((a, b) => flat(b.term).startsWith(q) - flat(a.term).startsWith(q)) : all;
}
function wordList() {
  const all = found();
  return `<p class="soft" role="status">${all.length.toLocaleString('es-ES')} ${all.length === 1 ? 'palabra' : 'palabras'}${F.q.trim() ? ' en todos los niveles' : ''}</p>${all.slice(0, F.n).map(x => { const cover = F.hide && !F.open.has(x.id), on = starred(x.id); return `<article class="card"><div><h3 lang="en">${esc(x.term)}</h3>${cover ? `<button class="cover" data-a="reveal" data-v="${x.id}">Ver el español</button>` : `<p>${esc(x.es)}</p>`}</div><button class="star" data-a="star" data-v="${x.id}" aria-pressed="${on}" aria-label="${on ? 'Quitar la estrella a' : 'Guardar'} ${esc(x.term)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg></button><div class="ex"><p class="soft" lang="en">${esc(x.q).replace('___', `<b>${esc(x.a[0])}</b>`)}</p>${sayBtn(full(x), x.pack)}</div>${x.why && !cover ? `<p class="soft tip">${esc(x.why)}</p>` : ''}</article>`; }).join('')}${all.length > F.n ? `<button class="btn alt" data-a="more">Ver más</button>` : ''}${all.length ? '' : `<p>${F.state === 'todas' ? 'No encuentro ninguna.' : `Aquí no hay ninguna todavía.`}</p>`}`;
}
function ver() {
  const lv = vlevel(), ts = VOC.filter(t => !t.pv && t.level === lv); if (F.theme && !ts.some(t => t.id === F.theme)) F.theme = '';
  const pick = (id, label, list, v) => `<label class="field"><span>${label}</span><select id="${id}" data-c="ver">${list.map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  return `${head('Ver palabras', 'Para repasar mirando, sin ejercicios.', 'vocabulario', 'Vocabulario')}<div class="in stack gap">
<label class="field"><span>Buscar</span><input type="search" id="vq" data-i="vq" value="${esc(F.q)}" placeholder="En inglés o en español" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
<div class="two">${pick('vlv', 'Nivel', LEVELS.filter(l => VOC.some(t => t.level === l)).map(l => [l, l]), lv)}${pick('vst', 'Mostrar', Object.entries(STATES), F.state)}</div>
${pick('vth', 'Tema', [['', 'Todos los temas'], ...ts.map(t => [t.id, t.title])], F.theme)}
<label class="switch"><input type="checkbox" id="vhide" data-c="ver" ${F.hide ? 'checked' : ''}><span>Tapar el español y destaparlo al tocar</span></label>
<div id="words" class="cards">${wordList()}</div></div>${note()}`;
}
const relist = () => { $('#words').innerHTML = wordList(); };
const BOXES = ['Fallada', 'Empezada', 'Te suena', 'Aprendida', 'Aprendida', 'De memoria'];
function palabras(t) {
  Sound.load(t.pack); const due = wordsDue(t.items), n = learnt(t.items);
  return `${head(`<small>${esc(t.title)}</small>`, `${n} de ${t.items.length} aprendidas. Una palabra cuenta como aprendida cuando la aciertas tres días distintos.`, 'vocabulario', 'Vocabulario')}<div class="in"><div class="act"><button class="btn" data-a="words" data-v="${t.id}">${due ? `Repasar ${due > 7 ? 'y aprender' : due + ' y aprender'}` : '10 al azar'}</button><div class="two"><button class="btn alt" data-a="prac" data-v="${t.id}">Practicar</button><button class="btn alt" data-a="look" data-v="${t.id}">Ver palabras</button></div></div>
<section class="rule"><div>${t.items.map(x => `<details><summary><span class="word"><b lang="en">${esc(x.term)}</b><span class="soft">${esc(x.es)}</span></span>${box(x.id) >= 0 ? `<small class="box b${box(x.id)}">${BOXES[box(x.id)]}</small>` : ''}</summary><div class="stack"><div class="ex"><p lang="en">${esc(x.q).replace('___', `<b>${esc(x.a[0])}</b>`)}</p>${sayBtn(full(x), t.pack)}</div>${x.with?.length ? `<p class="soft">Se usa con: <span lang="en">${esc([].concat(x.with).join(', '))}</span></p>` : ''}${x.why ? `<p class="soft">${esc(x.why)}</p>` : ''}${x.oops ? `<p class="soft">Ojo: <s lang="en">${esc(x.oops.bad)}</s> <b lang="en">${esc(x.oops.good)}</b>. ${esc(x.oops.why)}</p>` : ''}</div></details>`).join('')}</div></section>
${t.talk?.length ? `<section class="rule"><h2>Ahora tú</h2><p class="soft">Contesta en voz alta o por escrito con palabras del tema.</p><div>${t.talk.map(k => `<details><summary lang="en">${esc(k.q)}</summary><div class="ex"><p class="model" lang="en">${esc(k.model)}</p>${sayBtn(k.model, t.pack)}</div></details>`).join('')}</div></section>` : ''}</div>${note()}`;
}
const full = x => x.q.replace('___', x.a[0]);
// «¿Qué significa aquí?»: se marca el término entero, no solo lo que iría en el hueco («get used to», no «driving»; «as far as I know», no solo «far»)
const SUELTAS = /^(a|an|the|to|be|of|in|on|at|for|with|it|is|and|or|as|i|you|do|not|no|my|your|his|her|by|from|that|so)$/, COMODIN = /^(sb|sth|someone|something|somebody|one's|oneself|etc)$/;
const raiz = w => w.replace(/[’']/g, "'").replace(/(ies|ied|ying|ing|ed|es|'s|s|d|e|y)$/, ''), afin = (a, b) => a === b || (raiz(a).length > 1 && raiz(a) === raiz(b));
function subraya(x) {
  const [pre, post] = x.q.split('___'), gap = x.a[0], cut = s => s.match(/[A-Za-z’']+|[^A-Za-z’']+/g) || [], L = [...cut(pre).map(t => [t, 0]), ...cut(gap).map(t => [t, 1]), ...cut(post || '').map(t => [t, 0])];
  const W = L.map(([t, g], i) => ({ i, g, w: /[A-Za-z]/.test(t) ? t.toLowerCase().replace(/’/g, "'") : '' })).filter(o => o.w), on = new Set();
  let T = (x.term.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/’/g, "'").match(/[a-z']+/g) || []).filter(w => !COMODIN.test(w));
  const first = W.findIndex(o => o.g), last = W.length - 1 - [...W].reverse().findIndex(o => o.g), far = k => k < first ? first - k : k > last ? k - last : 0;
  let own = 0; for (const o of W) if (o.g) { const n = T.findIndex(t => afin(t, o.w)); if (n >= 0) { T.splice(n, 1); own++; } }
  const all = T.length, take = (t, ok) => { const c = W.map((o, k) => ({ o, k })).filter(({ o, k }) => !o.g && !on.has(k) && afin(t, o.w) && far(k) <= 6 && ok(k)).sort((a, b) => far(a.k) - far(b.k))[0]; if (!c) return false; on.add(c.k); return true; };
  T = T.filter(t => SUELTAS.test(t) || !take(t, () => true));
  // Las palabras sueltas (to, a, of…) solo si van pegadas a algo ya marcado
  for (let more = true; more;) { more = false; for (const t of [...T]) if (take(t, k => [k - 1, k + 1].some(n => on.has(n) || (W[n]?.g && (own || !all))) )) { T.splice(T.indexOf(t), 1); more = true; } }
  if (/\b(your|one's)\b/.test(x.term)) W.forEach((o, k) => { if (!on.has(k) && /^(my|your|his|her|our|their|one's)$/.test(o.w) && [k - 1, k + 1].every(n => on.has(n) || (W[n]?.g && own))) on.add(k); }); // make up your mind: «make up my mind»
  if (own || T.length || !all) W.forEach((o, k) => { if (o.g) on.add(k); }); // si el término está entero fuera del hueco, el hueco no se marca
  const m = new Set([...on].map(k => W[k].i)); for (let i = 1; i < L.length - 1; i++) if (!m.has(i) && m.has(i - 1) && m.has(i + 1) && /^[\s&-]+$/.test(L[i][0])) m.add(i);
  let h = ''; L.forEach(([t], i) => { h += (m.has(i) && !m.has(i - 1) ? '<mark>' : '') + esc(t) + (m.has(i) && !m.has(i + 1) ? '</mark>' : ''); }); return h;
}
function fallos() {
  const lv = rlevel(), now = dueOf(lv), later = Object.entries(st().review).filter(([id, r]) => byId[id] && r.due > Date.now() && inLevel(id, lv)).sort((a, b) => a[1].due - b[1].due), days = r => { const n = Math.max(1, Math.round((day(r.due) - day(Date.now())) / DAY)); return n === 1 ? 'mañana' : `en ${n} días`; };
  const item = id => { const x = byId[id], q = x.q && !x.title ? x.q : x.title || x.text || Check.expand(x.a[0])[0], ans = x.kind === 'choice' ? x.opts[x.a] : x.a && x.kind !== 'order' ? solution(x) : ''; return `<details><summary>${esc(q)}</summary><div class="stack"><p>${ans ? `Correcta: <b lang="en">${esc(ans)}</b>` : esc(TITLES[x.kind])}</p>${x.why ? `<p class="soft">${esc(x.why)}</p>` : ''}</div></details>`; };
  return `${head('Mis fallos', 'Todo lo que fallas viene aquí. Al acertarlo vuelve a los 3, 7 y 21 días, y luego desaparece.', 'inicio', 'Inicio', Art.motif('fallos'))}<div class="in">
<div class="seg gap" role="group" aria-label="Nivel">${LEVELS.map(l => { const n = dueOf(l).length; return `<button data-a="falevel" data-v="${l}" aria-pressed="${l === lv}"><b>${l}</b><small>${n ? n + ' ahora' : 'Nada ahora'}</small></button>`; }).join('')}</div>
${now.length ? `<div class="act"><button class="btn" data-a="fallos">Repasar ${now.length > 10 ? '10 de ' + now.length : now.length}</button></div><section class="gap"><h2>Para repasar ahora</h2>${now.map(item).join('')}</section>` : `<div class="vacio">${Escenas.bit('sombrilla')}<p>${later.length ? 'Ahora mismo no te toca repasar nada. A la playa.' : `No tienes fallos de ${lv} guardados.`}</p></div>`}
${later.length ? `<section class="gap"><h2>Vuelven más adelante</h2>${later.map(([id, r]) => `<p class="later"><span>${esc(String(byId[id].q || byId[id].title || byId[id].text || Check.expand(byId[id].a[0])[0]))}</span><b>${days(r)}</b></p>`).join('')}</section>` : ''}</div>`;
}
const wonBox = () => S.won || S.up ? `<div class="won">${(S.won || []).map(w => `<p>Logro conseguido: <b>${esc(w)}</b></p>`).join('')}${S.up ? `<p>Subes a <b>${esc(rank().name)}</b></p>` : ''}</div>` : '';
const note = () => msg ? `<p class="toast" role="status">${esc(msg)}</p>` : '';
// Practicar una sola cosa, sin lío: sale debajo del mapa
const SKILLS = { listening: ['Poner la oreja', 'Audios por niveles'], speaking: ['Soltar la lengua', 'Repetir y contestar en voz alta'], writing: ['Escribir un mensaje', 'Ordenar, traducir y redactar'], grammar: ['Afinar la gramática', 'Preguntas al azar'] };
const skills = () => Object.entries(SKILLS).map(([b, [t, d]]) => row(b === 'listening' ? 'go' : 'bloque', b === 'listening' ? 'oir' : b, t, d + (st().last[b] === undefined ? '' : `. Última: ${pct(st().last[b])}`))).join('');
// Las preguntas del reto final de un lío: gramática y vocabulario a tu nivel, de lo que menos te ha salido
function quiz(n) {
  const lv = LEVELS.includes(st().level) ? st().level : 'B2', g = TOPICS.filter(t => t.level === lv).flatMap(t => t.grammar).filter(x => x.type === 'choice'), w = VOC.filter(t => t.level === lv).flatMap(t => t.items);
  const ids = [...pickFrom(g, Math.ceil(n / 2)), ...pickWords(w, Math.floor(n / 2))];
  return shuffle(ids).map(id => { const x = byId[id], voc = x.kind === 'vocab', right = voc ? 0 : x.a, order = [right, ...x.opts.map((_, i) => i).filter(i => i !== right)];
    return { id, from: voc ? x.es : 'Gramática: ' + x.topic.title, html: esc(x.q).replace('___', '<u>&emsp;&emsp;</u>'), opts: order.map(i => x.opts[i]), perm: shuffle(order.map((_, i) => i)), why: x.why || x.es || '' }; });
}
// En B2 y C1, Reading and Use of English es una sola prueba. Aquí se enseña en dos: las partes de gramática y las de leer
const BOTH = 'Reading and Use of English', paper = p => p.paper !== BOTH ? p.paper : use().includes(p.id) ? 'Use of English' : 'Reading';
// Partes agrupadas como en el examen. Se puede hacer entero, un bloque o una sola parte
function completos(time) {
  const h = halves(), day = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', ...(new Date(t).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
  return `<section class="stack"><h2>Exámenes completos</h2><p class="soft">Cada uno lleva ${time}, pero no hay reloj. Puedes salir y seguir otro día.</p><div class="sets">${Array.from({ length: SETS }, (_, i) => {
    const k = `${EX.level}-${i + 1}`, r = st().exams[k], s = h[k]?.steps.every(p => byId[p.id]) ? h[k] : null;
    const was = r ? `el ${day(r.at)}: <b class="mark">${pct(r.g / r.m)}</b> (${r.g} de ${r.m})` : '', txt = s ? `A medias, vas por la parte ${s.blocks.indexOf(s.steps[s.i].b) + 1} de ${s.blocks.length}.${was ? ` Hecho antes, ${was}` : ''}` : was ? `Hecho ${was}` : 'Sin hacer';
    return `<div>${row(s ? 'xgo' : 'xfull', i + 1, `Examen ${i + 1}`, txt, s ? 'Seguir' : r ? 'Repetir' : 'Empezar')}${s ? `<button class="link" data-a="xfull" data-v="${i + 1}">Empezar de cero el examen ${i + 1}</button>` : ''}</div>`; }).join('')}</div></section>`;
}
function examen() {
  const papers = [...new Set(EX.parts.map(paper))], mins = ps => ps.reduce((a, p) => a + p.min, 0), long = unos, cap = t => t[0].toUpperCase() + t.slice(1);
  const chosen = EX.parts.filter(p => picked.includes(p.id));
  return `${head(esc(EX.title), 'Sin reloj y sin pistas. La corrección sale al final.', 'inicio', 'Inicio', Art.motif('examen'))}<div class="in stack gap">
${paso('examen', Object.keys(st().exams).filter(k => k.startsWith(EX.level)).length / SETS, EX.level)}
${EXAMS.length > 1 ? `<div class="seg" role="group" aria-label="Nivel">${LEVELS.map(l => { const e = EXAMS.find(e => e.level === l); return `<button data-a="xlevel" data-v="${l}" aria-pressed="${e === EX}" ${e ? '' : 'disabled'}><b>${l}</b><small>${e ? esc(e.title.replace(/^[ABC]\d /, '')) : 'Pronto'}</small></button>`; }).join('')}</div>` : ''}
${completos(long(mins(EX.parts)))}
<section class="stack gap"><h2>Al azar o por partes</h2><p class="soft">Con textos mezclados de los seis. Elige qué quieres hacer.</p>
<div class="quick"><button class="opt" data-a="xset" data-v="use" aria-pressed="${picked.length === first().length && first().every(p => picked.includes(p))}">${use().length === 4 ? 'Use of English' : 'Reading'}</button><button class="opt" data-a="xset" data-v="all" aria-pressed="${picked.length === EX.parts.length}">Todo</button><button class="opt" data-a="xset" data-v="none" aria-pressed="${!picked.length}">Nada</button></div>
${EX.parts.some(p => p.paper === BOTH) ? `<p class="soft">En el examen de verdad, Use of English y Reading van juntos en una sola prueba, ${long(mins(EX.parts.filter(p => p.paper === BOTH)))}.</p>` : ''}
${papers.map(n => { const ps = EX.parts.filter(p => paper(p) === n), some = ps.filter(p => picked.includes(p.id)).length; return `<details class="paper" data-p="${esc(n)}" ${papersOpen.has(n) ? 'open' : ''}><summary><b>${esc(n)}</b><span class="soft">${cap(long(mins(ps)))}. ${some ? `${some} de ${ps.length} partes` : 'Sin elegir'}</span></summary><div class="pick">${ps.map(p => `<label><input type="checkbox" id="p-${p.id}" data-c="pick" value="${p.id}" ${picked.includes(p.id) ? 'checked' : ''}><span><b>${p.title}: ${esc(p.name)}</b><br><span class="soft">Unos ${p.min} min. ${esc(p.desc)}</span></span></label>`).join('')}</div></details>`; }).join('')}
<button class="btn" data-a="exam" ${chosen.length ? '' : 'disabled'}>${chosen.length ? `Empezar, ${long(mins(chosen))}` : 'Elige al menos una parte'}</button></section>
<p class="soft">Sigue el formato del examen, pero los textos son propios: no es material oficial. Los tiempos y la nota son orientativos. <a href="${esc(EX.official)}" target="_blank" rel="noopener" class="out">Muestras oficiales gratuitas en la web de Cambridge</a></p></div>`;
}
const papersOpen = new Set(['Use of English', 'Reading']);

/* ---------- ejercicios ---------- */
const WAYS = { mean: '¿Qué significa aquí?', say: '¿Qué dirías?', type: 'Escribe lo que falta', again: 'La misma, en otra frase' };
const TITLES = { vocab: 'Completa la frase', kwt: 'Di lo mismo con la palabra dada', choice: 'Elige la opción correcta', gap: 'Completa el hueco', fix: 'Corrige la frase', transform: 'Di lo mismo de otra forma', translate: 'Traduce al inglés', order: 'Ordena la frase', combine: 'Une las dos ideas con un condicional', audios: 'Escucha y responde', lectura: 'Lee y responde', dictation: 'Escribe lo que oyes', mini: 'Escribe unas líneas', email: 'Escribe tu texto', repeat: 'Escucha, grábate y compara', talk: 'Habla durante un minuto' };
const opts = (list, perm, sel, right, n = '') => `<div class="opts">${perm.map(o => `<button class="opt ${right !== null ? (o === right ? 'good' : o === sel ? 'bad' : '') : ''}" data-a="opt" data-v="${o}" data-n="${n}" aria-pressed="${o === sel}" ${right !== null ? 'disabled' : ''}>${esc(list[o])}</button>`).join('')}</div>`;
const solution = x => Check.expand(x.a[0])[0];

function listenBtns() {
  return `<div class="two"><button class="btn" data-a="play" data-v="1">Escuchar</button><button class="btn alt" data-a="hush">Parar</button><button class="btn alt" data-a="play" data-v="0.75">Más despacio</button><button class="btn alt" data-a="play" data-v="1.2">Más rápido</button></div>`;
}
// Las preguntas de un audio: de elegir o de escribir lo que falta
const audioQ = (q, n, s, a, sh) => `<div class="stack"><p class="q" style="font-size:18px" lang="en">${esc(q.q).replace('___', '<u>&emsp;&emsp;</u>')}</p>${q.opts ? opts(q.opts, s.p[n], a?.[n], sh ? q.a : null, n) : `<input type="text" id="gap-${n}" data-i="gap" data-n="${n}" value="${esc(a?.[n])}" aria-label="Lo que falta" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" ${sh ? 'disabled' : ''}>${sh && !heard(q, a?.[n]) ? `<p class="said"><ins lang="en">${esc(Check.expand(q.a[0])[0])}</ins></p>` : ''}`}${sh && q.why ? `<p class="soft">${esc(q.why)}</p>` : ''}</div>`;
function recorder(i, talk) { // talk: hablar libremente, en vez de repetir una frase
  const on = recState?.i === i;
  if (!Sound.canRecord || S.nomic) return `<p class="soft">Aquí no hay acceso al micrófono. Dilo en voz alta igualmente y valórate.</p>`;
  return on ? `<p class="live">Grabando</p><button class="btn warn" data-a="recstop">Parar</button>`
    : `<button class="btn ${S.recs?.[i] ? 'alt' : ''}" data-a="rec">${S.recs?.[i] ? 'Grabar otra vez' : 'Grabarme'}</button>${S.recs?.[i] ? `<div class="${talk ? 'stack' : 'two'}"><button class="btn alt" data-a="mine" data-v="${i}">Mi grabación</button>${talk ? '' : `<button class="btn alt" data-a="both" data-v="${i}">Las dos seguidas</button>`}</div>` : ''}`;
}
const rate = (i, talk) => { const o = talk ? [[0, 'Me he trabado'], [.5, 'Regular'], [1, 'Bien']] : [[0, 'Todavía no'], [1, 'Sí']]; return `<div class="stack"><p><b>${talk ? '¿Cómo te ha salido?' : 'Compárate con el audio. ¿Te ha salido parecida?'}</b></p><div class="rate" style="grid-template-columns:repeat(${o.length},1fr)">${o.map(([v, t]) => `<button class="opt" data-a="rate" data-n="${i}" data-v="${v}" aria-pressed="${S.self[i] === v}">${t}</button>`).join('')}</div>${talk ? '' : '<p class="soft">Si todavía no, vuelve en Mis fallos.</p>'}</div>`; };
function freeReview(i, x) {
  const r = Check.review(S.ans[i]), self = S.self[i] || [];
  return `${r.words ? `<div class="fb ${r.warnings.length ? '' : 'ok'}">${r.warnings.length ? `<strong>Revisa esto</strong>${r.warnings.map(w => `<p>«${esc(w.found)}»: ${esc(w.msg)}</p>`).join('')}` : `<strong>No veo errores típicos de este tema</strong>`}<p>Solo busco unos pocos fallos frecuentes. Lo demás, mejor en clase.</p></div>
<div class="checks"><b>Márcalo si lo cumples</b>${checklist(x).map((c, n) => `<label><input type="checkbox" id="k-${i}-${n}" data-c="self" data-n="${i}" value="${n}" ${self[n] ? 'checked' : ''}><span>${esc(c)}</span></label>`).join('')}</div>` : ''}<h3>Texto modelo</h3><p class="model" lang="en">${esc(x.model)}</p>`;
}
const transcript = x => `<details><summary>Ver transcripción</summary><div class="stack" lang="en">${x.lines.map(l => Exam.proof(l[1], x.qs.map((q, n) => [q, n]))).join('')}</div></details>`;
const sayWhole = x => x.s ? `<div class="ex"><p lang="en">${x.gaps ? '<span lang="es">Escucha el texto entero</span>' : esc(x.s)}</p>${sayBtn(x.s, x.pack)}</div>` : '';
const canOverride = k => ['gap', 'fix', 'transform', 'translate', 'combine'].includes(k);
function feedback(i, brief) {
  const s = S.steps[i], x = byId[s.id], v = score(i), a = S.ans[i], mas = brief || S.over[i] || isSelf(s.k) ? '' : Liga.mas(tantos(s, a, v));
  if (s.k === 'lectura') return `<div class="fb ${v === 1 ? 'ok' : ''}"><strong>${x.qs.filter((q, n) => heard(q, a?.[n])).length} de ${x.qs.length} bien${mas}</strong><p>En el texto tienes marcado de dónde sale cada respuesta.</p></div>${readWords(x)}`;
  if (s.k === 'audios') return `<div class="fb ${v === 1 ? 'ok' : ''}"><strong>${x.qs.filter((q, n) => heard(q, a?.[n])).length} de ${x.qs.length} bien${mas}</strong></div>${transcript(x)}`;
  if (s.k === 'dictation') { const d = Check.diff(x.text, a); return `<div class="fb ${d.score === 1 ? 'ok' : ''}"><strong>${d.score === 1 ? 'Perfecto' : pct(d.score) + ' de las palabras'}${mas}</strong><p class="said" lang="en">${d.words.map(w => w.ok ? esc(w.w) : `<span class="miss">${esc(w.w)}</span>`).join(' ')}</p>${d.score < 1 ? '<p>Subrayado, lo que faltaba o era distinto.</p>' : ''}</div>`; }
  if (s.k === 'cloze') return (mas && `<p>${mas}</p>`) + corrected(x, a || []) + sayWhole(x);
  const said = brief ? '' : ' ' + pickSay(v === 1 ? 'ok' : v ? 'half' : 'no', S.id + s.id);
  const box = h => brief ? `<div class="fb ${v === 1 ? 'ok' : ''}">${h}</div>` : `<div class="talk">${Art.rank(st().cat)}<div class="bubble fb ${v === 1 ? 'ok' : ''}">${h}</div></div>`;
  return `${box(`<strong>${v === 1 ? 'Bien.' : v ? 'Tienes bien una mitad.' : 'No es esa.'}${said}${mas}</strong>${s.k === 'choice' || s.v === 'mean' || s.v === 'say' ? '' : `<p class="said" lang="en">${esc(s.v === 'again' ? Check.expand(x.again.a[0])[0] : solution(x))}</p>`}${sobra(s, x, a)}<p>${x.term ? `<b lang="en">${esc(x.term)}</b>: ${esc(x.es)}` : esc(x.why)}</p>${x.term && x.why ? `<p>${esc(x.why)}</p>` : ''}${x.theme ? `<div class="ex"><p lang="en">${esc(full(vsent(s, x)))}</p>${sayBtn(full(vsent(s, x)), x.pack)}</div>` : ''}${x.own1 ? sayWhole(x) : ''}${x.oops && !v ? `<p class="soft">Ojo: <s lang="en">${esc(x.oops.bad)}</s> <b lang="en">${esc(x.oops.good)}</b>. ${esc(x.oops.why)}</p>` : ''}`)}${!v && canOverride(s.k) && String(a || '').trim() ? `<button class="link" data-a="over" data-n="${i}">Mi respuesta también es correcta</button>` : ''}${!v && s.k === 'vocab' ? keepBtn(x) : ''}`;
}
const paras = (x, gap) => x.text.split('\n\n').map(p => `<p>${esc(p).replace(/\[\[(\d)\]\]/g, (_, n) => gap(n - 1))}</p>`).join('');
function cloze(i, x, s) {
  const a = S.ans[i] || [];
  return `<div class="cloze" lang="en">${paras(x, n => { const g = x.gaps[n], at = `id="gap-${n}" data-i="gap" data-n="${n}" aria-label="Hueco ${n + 1}${g.key ? ', ' + g.key : ''}"`; return `<span class="gapbox"><b>${n + 1}</b>${g.opts ? `<select ${at} ${S.shown ? 'disabled' : ''}><option value=""></option>${s.p[n].map(o => `<option ${a[n] === g.opts[o] ? 'selected' : ''}>${esc(g.opts[o])}</option>`).join('')}</select>` : `<input type="text" ${at} value="${esc(a[n])}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="next">`}${g.key ? `<small>${esc(g.key)}</small>` : ''}</span>`; })}</div>`;
}
function body(i) {
  const s = S.steps[i], x = byId[s.id], a = S.ans[i], sh = S.shown, dis = sh ? 'disabled' : '';
  if (Exam.is(s.k)) return Exam.body(i, S);
  const field = (ph = '') => `<input type="text" id="ans" data-i="ans" value="${esc(a)}" placeholder="${ph}" aria-label="Tu respuesta" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" ${dis}>`;
  const area = ph => `<textarea id="ans" data-i="ans" lang="en" aria-label="Tu respuesta" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="${ph}" ${dis}>${esc(a)}</textarea>`;
  switch (s.k) {
    case 'vocab': {
      const w = vsent(s, x), blank = esc(w.q).replace('___', '<u>&emsp;&emsp;</u>');
      if (x.type === 'phrasal' && x.sep && s.v === 'mean') return `<h2 lang="en">${esc(x.term)}</h2><p class="q" lang="en">${esc(full(x))}</p>${opts(s.m, s.p.filter(n => n < s.m.length), a, sh ? 0 : null)}`;
      if (s.v === 'mean') return `<p class="q" lang="en">${subraya(x)}</p>${opts(s.m, s.p.filter(n => n < s.m.length), a, sh ? 0 : null)}`;
      if (s.v === 'say') return `<p class="q">${esc(x.say.q)}</p>${opts(x.say.opts, s.p, a, sh ? 0 : null)}`;
      return `<p class="q" lang="en">${blank}</p>${s.typed ? `<p>${esc(x.es)} <span class="soft">Empieza así: <span lang="en">${esc(hint(w.a[0]))}</span></span></p>${field()}` : opts(x.opts, s.p, a, sh ? 0 : null)}`;
    }
    case 'choice': if (x.scene) return `<div class="chat">${x.lines.map(([who, t]) => `<p class="bubble" lang="en"><small>${esc(who)}</small>${esc(t)}</p>`).join('')}</div><button class="btn alt" data-a="play" data-v="1">Escuchar</button>${opts(x.opts, s.p, a, sh ? x.a : null)}`;
      return `${x.informal ? `<p class="soft">Hablando dirías:</p><p class="q" lang="en">${esc(x.informal).replace(esc(x.word), m => `<mark>${m}</mark>`)}</p><p class="soft">Y por escrito:</p>` : ''}<p class="q" lang="en">${esc(x.q).replace('___', '<u>&emsp;&emsp;</u>')}</p>${opts(x.opts, s.p, a, sh ? x.a : null)}`;
    case 'gap': return `<p class="q" lang="en">${esc(x.q).replace('___', '<u>&emsp;&emsp;</u>')}</p><p class="soft">${Check.ask(x.q)}</p>${field()}`;
    case 'cloze': return cloze(i, x, s);
    case 'kwt': return `<p class="q" lang="en">${esc(x.q)}</p><p class="key" lang="en">${x.key}</p><p class="q" lang="en">${esc(x.s2).replace('___', '<u>&emsp;&emsp;&emsp;</u>')}</p><p class="soft">Escribe solo el hueco, de ${(x.words || [2, 5]).join(' a ')} palabras. Las contracciones cuentan como dos.</p>${field()}`;
    case 'fix': return `<p class="q" lang="en">${esc(x.q)}</p>${area('Escribe la frase corregida')}<button class="link" data-a="copyq" ${dis}>Partir de la frase original</button>`;
    case 'transform': case 'combine': return `<p class="q" lang="en">${esc(x.q)}</p>${x.stem ? `<p class="soft">Empieza por: <b lang="en">${esc(x.stem)}</b></p>` : ''}${area((x.stem || 'If') + '…')}`;
    case 'translate': return `<p class="q">${esc(x.q)}</p>${area('')}`;
    case 'order': { const u = a || []; return `<div class="chips out" data-frase aria-label="Tu frase">${u.length ? '' : '<span class="soft pista">Toca las palabras o arrástralas a su sitio</span>'}${u.map((w, n) => `<button class="chip" data-a="unword" data-v="${n}" data-w="${w}" ${dis}>${esc(x.words[w])}</button>`).join('')}<b class="end" aria-label="${x.a[0].endsWith('?') ? 'Es una pregunta' : 'Es una afirmación'}">${x.a[0].endsWith('?') ? '?' : '.'}</b></div><div class="chips" data-banco aria-label="Palabras">${s.p.filter(w => !u.includes(w)).map(w => `<button class="chip" data-a="word" data-v="${w}" data-w="${w}" ${dis}>${esc(x.words[w])}</button>`).join('')}</div>`; }
    case 'lectura': return reading(x, s, a, sh);
    case 'audios': return `${x.intro ? `<p>${esc(x.intro)}</p>` : ''}${listenBtns()}${x.qs.map((q, n) => audioQ(q, n, s, a, sh)).join('')}`;
    case 'dictation': return `${listenBtns()}${area('')}`;
    case 'mini': case 'email': return `<p class="q" style="font-size:19px" lang="en">${esc(x.q)}</p>${area('')}<p class="soft"><span id="wc">${Check.wordCount(a)}</span> palabras</p>${sh ? freeReview(i, x) : ''}`;
    case 'repeat': return `<p class="q" lang="en">${esc(x.text)}</p><p class="soft">${esc(x.tip)}</p><div class="two"><button class="btn" data-a="play" data-v="1">Escuchar</button><button class="btn alt" data-a="play" data-v="0.75">Más despacio</button></div>${recorder(i)}${rate(i)}`;
    case 'talk': return `<p class="q" lang="en">${esc(x.q)}</p><p class="soft">Con un minuto más o menos basta.</p>${recorder(i, true)}${`<details><summary>Ver respuesta modelo</summary><div class="stack"><p class="model" lang="en">${esc(x.model)}</p>${sayBtn(x.model)}</div></details>`}${rate(i, true)}`;
  }
}
// Lo que se manda con «Esto está mal»: el ejercicio, lo que has contestado y lo que la app da por bueno
const given = (s, x, a) => s.k === 'choice' || (s.k === 'vocab' && !s.typed) ? (s.v ? vopts(s, x) : x.opts)[a] : s.k === 'order' ? (a || []).map(w => x.words[w]).join(' ') : Array.isArray(a) ? a.map((v, n) => `${n + 1}: ${x.qs?.[n]?.opts?.[v] ?? v ?? ''}`).join(' / ') : typeof a === 'object' && a ? JSON.stringify(a) : a;
const wrongBtn = i => { const s = S.steps[i], x = byId[s.id]; return Avisos.btn(s.id, () => { const w = s.k === 'vocab' ? vsent(s, x) : x, q = s.v === 'say' ? x.say.q : w.q || x.title || x.text || ''; return { q: `${WAYS[s.v] || TITLES[s.k] || ''}: ${q}`.replace(/^: /, ''), a: given(s, x, S.ans[i]), ok: s.v === 'mean' ? x.es : s.k === 'choice' ? x.opts[x.a] : Array.isArray(w.a) && typeof w.a[0] === 'string' ? Check.expand(w.a[0])[0] : '' }; }); };
function sesion() {
  if (S.done) return resultado();
  const s = step(), only = S.steps.filter(x => S.mode !== 'exam' || x.b === s.b), n = only.indexOf(s) + 1, exam = S.mode === 'exam';
  const bar = `<header class="bar"><div class="in"><button data-a="leave">Salir</button><b>${exam ? paper(part(s.b)) + ', ' + part(s.b).title.toLowerCase() : MODE[S.mode] || NAMES[s.b]}${only.length > 1 ? ` ${n}/${only.length}` : ''}</b>${exam ? `<span class="time">${unos(part(s.b).min)}</span>` : ''}</div><div class="sea ${S.mode === 'cinco' ? 'mesa' : ''}" aria-hidden="true"><i style="--from:${Math.max(0, n - 2) / only.length};--to:${(n - 1) / only.length}">${S.mode === 'cinco' ? Escenas.vaso(1 - (n - 1) / only.length) : Art.boat()}</i></div></header>`;
  if (S.intro) { const p = part(s.b); return `<header class="top"><div class="in stack"><p class="soft">${esc(paper(p))}</p><h1>${p.title}: ${esc(p.name)}</h1><p class="big">Unos ${p.min} min</p><p>Es solo para que te hagas una idea. No hay reloj: tarda lo que necesites.</p><p>${esc(p.desc)}${p.marks ? ' Lo que dejes en blanco cuenta como fallo.' : ' No da puntos: al final tienes un modelo y una lista para revisarte.'}</p></div></header><div class="in act"><button class="btn" data-a="begin">Empezar</button><button class="link" data-a="leave">Salir</button></div>`; }
  const free = s.k === 'mini' || s.k === 'email', check = !exam && !S.shown && !['repeat', 'talk'].includes(s.k), lastOne = S.i + 1 >= S.steps.length;
  return `${bar}<div class="in stack ${s.k === 'lectura' || (s.k === 'preguntas' && !byId[s.id].clips) ? 'ancho' : ''}" style="padding-top:22px"><h2>${['audios', 'cloze', 'lectura'].includes(s.k) ? esc(byId[s.id].title) : Exam.is(s.k) ? esc(Exam.heading(s, byId[s.id])) : byId[s.id].scene ? '¿Qué contestas?' : byId[s.id].own1 || WAYS[s.v] || TITLES[s.k]}</h2>${body(S.i)}
${S.shown && !free ? feedback(S.i) : ''}${msg ? `<p role="status"><b>${esc(msg)}</b></p>` : ''}
<div class="act"><button class="btn" id="main" data-a="${check ? 'check' : 'next'}">${check ? (free ? 'Revisar' : 'Comprobar') : lastOne ? (exam ? 'Terminar y corregir' : 'Ver resultado') : 'Siguiente'}</button>${exam && n > 1 && s.b[0] !== 'l' ? '<button class="link" data-a="prev">Anterior</button>' : ''}</div>${exam ? '' : wrongBtn(S.i)}</div>`;
}
const T0 = () => TOPICS.find(t => t.id === S.topic);
// Todo acertado: hacen falta tres respuestas o más, o un texto o audio entero
const redondo = () => { const v = S.steps.map((s, i) => isSelf(s.k) ? null : score(i)).filter(x => x !== null); return total() === 1 && v.length && v.every(x => x === 1) && (v.length > 2 || S.steps.some(s => byId[s.id].qs || byId[s.id].gaps)); };
function resultado() {
  const exam = S.mode === 'exam', avg = total(), tp = S.topic || (S.mode === 'vocab' ? (S.words === 'pv' ? 'phrasal' : S.words === 'co' ? 'conectores' : VOC.some(t => t.id === S.words) ? S.words : 'vocabulario') : S.mode === 'clase' ? 'clase' : S.mode === 'oir' ? 'oir' : S.mode === 'lectura' ? 'lecturas' : exam ? 'examen' : S.lazo ? 'conectores' : S.verbo ? Irregulares.back(S.verbo) : S.mode === 'fallos' ? 'entrenar' : S.mode === 'bloque' && SKILL[S.blocks[0]] ? S.blocks[0] : ''), items = b => S.steps.map((s, i) => b && s.b !== b ? '' : detail(s, i)).join('');
  const wait = S.steps.some((s, i) => !Exam.is(s.k) && score(i) === null), self = S.steps.some(s => isSelf(s.k));
  return `<header class="top"><div class="in stack"><div class="done"><div class="stack">${redondo() ? Logros.gol(S.id) : ''}<h1>${exam ? (S.set ? `Examen ${S.set.split('-')[1]} de ${EX.level}` : 'Resultado del examen') : avg === null ? 'Terminado' : S.topic ? (S.mode === 'fijos' ? 'Ejercicios del tema' : 'Ronda al azar') : `Te ha salido un ${cafe(avg) === 'No me lo ponga' ? '«no me lo ponga»' : cafe(avg).toLowerCase()}`.replace(/un (nube|sombra)/, 'una $1')}</h1><p class="big">${avg === null ? (exam ? 'Sin nota' : 'Sin valorar') : exam ? points().join(' de ') : pct(avg)}</p></div>${avg === null || S.topic ? '' : glassBtn(avg)}</div>${avg === null || exam ? '' : `<p>${SAY.end.find(x => avg >= x[0])[1]}</p>`}${exam ? `<p>${avg === null ? '' : `${pct(avg)}. Nota orientativa. `}${S.blocks.some(b => !part(b).marks) ? 'Writing y Speaking no dan puntos: compara lo tuyo con el modelo.' : ''}</p>` : ''}
${exam && S.blocks.length > 1 ? `<div>${S.blocks.filter(b => part(b).marks).map(b => `<p>${paper(part(b))}, ${part(b).title.toLowerCase()}: <b>${points([b]).join(' de ')}</b></p>`).join('')}</div>` : ''}${self ? `<p class="soft">${wait ? 'Falta que valores tus respuestas abiertas, más abajo.' : 'Incluye tu propia valoración de las respuestas abiertas.'}</p>` : ''}</div></header>
<div class="in">${S.topic ? `<div class="meta">${glass(level(T0()))}<p>${goal(T0())}</p></div>` : ''}${S.kept ? '<p class="meta-note">Lo que has escrito está guardado en Mi clase, en «Tus textos».</p>' : ''}${wonBox()}${exam ? S.blocks.map(b => `<section class="gap"><h2>${paper(part(b))}, ${part(b).title.toLowerCase()}: ${esc(part(b).name)}</h2>${Exam.is(part(b).items[0].kind) ? Exam.result(part(b), S) + wrongBtn(S.steps.findIndex(s => s.b === b)) : part(b).items[0].kind === 'kwt' ? items(b) : S.steps.map((s, i) => s.b === b ? corrected(byId[s.id], S.ans[i] || []) + wrongBtn(i) : '').join('')}</section>`).join('') : `<section class="gap">${items()}</section>`}
<div class="act"><button class="btn" data-a="again">${{ exam: S.set ? 'Repetir este examen' : 'Otro examen al azar', cinco: 'Otros 5 minutos', bloque: 'Otra vez, con otros ejercicios', vocab: 'Otras 10', lazos: 'Otra ronda', verbos: 'Otra ronda', clase: 'Otro repaso', oir: 'Otro audio al azar', lectura: 'Otro texto al azar', fallos: dueOf(rlevel()).length ? 'Seguir repasando' : 'Ver mis fallos' }[S.mode] || 'Seguir con una ronda al azar'}</button><button class="btn alt" data-a="go" data-v="${tp || 'inicio'}">${tp === 'vocabulario' ? 'Volver a Vocabulario' : tp === 'clase' ? 'Volver a Mi clase' : tp === 'oir' ? 'Volver a Listening' : tp === 'lecturas' ? 'Volver a Reading' : tp === 'examen' ? 'Ver los exámenes' : tp === 'conectores' ? 'Volver a Conectores' : S.verbo ? 'Volver a los verbos' : tp === 'entrenar' ? 'Volver a Practicar' : SKILL[tp] ? 'Volver a ' + SKILL[tp][0] : tp ? 'Volver al tema' : 'Volver a Hoy'}</button></div></div>${note()}`;
}
const corrected = (x, a) => `<h3>${esc(x.title)}</h3>${x.gaps.map((g, n) => { const ok = gapOk(g, a[n]), mine = String(a[n] ?? '').trim(); return `<div class="fix ${ok ? 'ok' : ''}"><b>${n + 1}</b><div><p lang="en">${ok ? `<ins>${esc(mine)}</ins>` : `${mine ? `<s>${esc(mine)}</s>` : '<i lang="es">En blanco</i>'} <ins>${esc(g.a[0])}</ins>`}</p><p class="soft">${esc(g.why)}</p></div></div>`; }).join('')}<details><summary>Ver el texto completo</summary><div class="stack" lang="en">${paras(x, n => `<b>${esc(x.gaps[n].a[0])}</b>`)}</div></details>`;
const open = new Set();
function detail(s, i) {
  const x = byId[s.id], v = score(i), a = S.ans[i], name = s.v === 'say' ? x.say.q : s.v === 'again' ? x.again.q : s.v === 'mean' ? full(x) : x.q && !x.title ? x.q : x.title || x.text || Check.expand(x.a[0])[0];
  const mine = s.k === 'choice' || (s.k === 'vocab' && !s.typed) ? (s.v ? vopts(s, x) : x.opts)[a] : s.k === 'order' ? (a || []).map(w => x.words[w]).join(' ') : a;
  let h;
  if (s.k === 'repeat') h = `<div class="two"><button class="btn alt" data-a="sayid" data-v="${s.id}">Original</button>${S.recs?.[i] ? `<button class="btn alt" data-a="mine" data-v="${i}">Mi grabación</button>` : ''}</div>${rate(i)}`;
  else if (s.k === 'talk') h = `${S.recs?.[i] ? `<button class="btn alt" data-a="mine" data-v="${i}">Mi grabación</button>` : ''}<p class="model" lang="en">${esc(x.model)}</p>${rate(i, true)}`;
  else if (s.k === 'cloze') h = feedback(i, true);
  else if (s.k === 'kwt') h = `<p lang="en">${esc(x.s2).replace('___', `<b>${esc(solution(x))}</b>`)}</p><p>Palabra dada: <b>${x.key}</b></p><p>Tu respuesta: ${String(a || '').trim() ? `<b lang="en">${esc(a)}</b>` : 'en blanco'}. ${Math.round(v * 2)} de 2 puntos.</p><p>${esc(x.why)}</p>`;
  else if (s.k === 'mini' || s.k === 'email') h = `<p lang="en">${esc(x.q)}</p>${a ? `<p class="model" lang="en">${esc(a)}</p><button class="btn alt" data-a="copy" data-v="${i}">Copiar mi texto</button>` : '<p>No escribiste nada.</p>'}${freeReview(i, x)}`;
  else if (s.k === 'lectura') h = `<div class="stack lnum">${x.qs.map((q, n) => audioQ(q, n, s, a, true)).join('')}</div><details><summary>Ver el texto</summary><div class="stack" lang="en">${readText(x, true)}</div></details>`;
  else if (s.k === 'audios') h = `${x.qs.map((q, n) => audioQ(q, n, s, a, true)).join('')}${transcript(x)}`;
  else h = `<p>Tu respuesta: ${String(mine ?? '').trim() ? `<b lang="en">${esc(mine)}</b>` : 'en blanco'}</p>${s.k === 'choice' ? `<p>Correcta: <b lang="en">${esc(x.opts[x.a])}</b></p>` : ''}${feedback(i, true)}`;
  return `<details data-d="${i}" ${open.has(S.id + i) ? 'open' : ''}><summary><span class="pill ${v === null ? '' : v >= .75 ? 'g' : 'b'}">${v === null ? 'Por valorar' : v === 1 ? 'Bien' : v === 0 ? 'Mal' : pct(v)}</span> ${esc(name)}</summary><div class="stack">${h}${wrongBtn(i)}</div></details>`;
}

const VIEWS = { inicio, lecturas, aprender, entrenar, yo, writing: () => skill('writing'), speaking: () => skill('speaking'), cafes, ver, logros: () => Logros.view(), ranking: () => Liga.view(), gramatica, vocabulario, fallos, bloques: () => Mapa.map(), visita: () => Mapa.visit(), phrasal: () => Phrasal.view(), conectores: () => Conectores.view(), irregulares: () => Irregulares.view(), examen, oir, ...Clase.views, ...Profe.views, ...Practicar.views, ...Libreta.views, ...Retos.views, ...Amigos.views, ...Chat.views, ...Progreso.views, ...Avisos.views, ...Panel.views, ...Instalar.views, practica: () => sesion(), ...(Account.on && { cuenta: () => Account.view(h => head(h, '', 'inicio', 'Inicio', Art.motif('cuenta'))) }) };
// Cada sección tiene su color, en la cabecera y en los botones
const SEC = { ranking: 'logros', amigos: 'logros', chat: 'chat', semana: 'semana', elegir: 'semana', retos: 'retos', reto: 'retos', retado: 'retos', progreso: 'progreso', avisos: 'progreso', panel: 'progreso', sugerir: 'progreso', perfil: 'progreso', practicar: 'vocabulario', practicando: 'vocabulario', libreta: 'vocabulario', oir: 'listening', clase: 'clase', preparar: 'clase', dudas: 'clase', textos: 'clase', hablar: 'clase', nivel: 'gramatica', gramatica: 'gramatica', cafes: 'gramatica', ver: 'vocabulario', vocabulario: 'vocabulario', fallos: 'fallos', bloques: 'bloques', visita: 'bloques', phrasal: 'vocabulario', conectores: 'vocabulario', lazos: 'vocabulario', irregulares: 'vocabulario', verbos: 'vocabulario', examen: 'examen', lecturas: 'reading', lectura: 'reading', writing: 'writing', speaking: 'speaking', fijos: 'gramatica', ronda: 'gramatica', bloque: 'bloques', vocab: 'vocabulario', exam: 'examen' };
function render(top) {
  Store.visit(dayKey(new Date()));
  document.documentElement.dataset.sec = (view === 'practica' ? (S?.mode === 'bloque' && { writing: 'writing', speaking: 'speaking' }[S.blocks[0]]) || SEC[S?.mode] : TOPICS.some(t => t.id === view) ? 'gramatica' : VOC.some(t => t.id === view) ? 'vocabulario' : SEC[view]) || '';
  document.documentElement.dataset.tab = view;
  const t = TOPICS.find(t => t.id === view);
  const w = VOC.find(t => t.id === view);
  app.innerHTML = t ? tema(t) : w ? palabras(w) : VIEWS[view]();
  // Dibujos de Málaga: la escena de la cabecera y el remate del final. Dentro de los ejercicios no hay ninguno
  const sec = view === 'practica' || view === 'ranking' ? '' : Escenas.has(view) ? view : document.documentElement.dataset.sec, hd = $('.top:not(.home)');
  if (view === 'practica' ? S?.done : sec && sec !== 'bloques') {
    const v = S?.done ? total() : null, k = S?.done ? (v === null || v >= .5 ? v >= .8 ? 'bien' : 'medio' : 'flojo') : sec;
    Escenas.enter(S?.done ? k + S.id : k); hd?.insertAdjacentHTML('afterend', Escenas.scene(k)); if (!S?.done && !$('.vacio') && !TABS.some(t => t[0] === view)) app.insertAdjacentHTML('beforeend', Escenas.foot(document.documentElement.dataset.sec || k));
  } else if (view === 'visita') { const w = Mapa.where(); if (w && (!w.stage || w.stage > 4)) { Escenas.enter(w.place); hd?.insertAdjacentHTML('afterend', Escenas.scene(w.place)); } }
  else if (view !== 'practica' && view !== 'ranking') { Escenas.enter(view); if (view === 'bloques') app.insertAdjacentHTML('beforeend', Escenas.foot('bloques')); }
  Panel.vote(view); if (!busy()) app.insertAdjacentHTML('beforeend', tabBar()); Novedades.paint(view);
  if (top) { scrollTo(0, 0); app.focus({ preventScroll: true }); }
  if (S) keep(); autosave();
}
// Cada pantalla tiene su #nombre: así funciona el botón Atrás del móvil
function route() {
  Retos.link(); Amigos.link();
  const h = decodeURIComponent(location.hash.slice(1)), v = Phrasal.match(h) ? 'phrasal' : Conectores.match(h) ? 'conectores' : Irregulares.match(h) ? 'irregulares' : VIEWS[h] || [...TOPICS, ...VOC].some(t => t.id === h) ? h : 'inicio';
  if (v === 'practica' && !S) return go('inicio');
  if (v === 'visita' && !Mapa.active()) return go('bloques');
  if (v !== 'visita') Mapa.stop();
  if (v !== 'practica' && S) { Exam.stop(); Sound.stop(); Sound.stopRecording(); keep(); S = null; }
  if (v === 'inicio') reviewLv = null;
  clearInterval(tick); view = v; msg = ''; Novedades.enter(v); Chat.leave(); Clase.leave(); Profe.leave(v); Practicar.leave(v); Libreta.leave(v); Retos.leave(v); Amigos.leave(v); Avisos.leave(); if (['inicio', 'yo', 'logros', 'ranking'].includes(v)) Logros.tell(award()); Panel.leave(v); render(true); Instalar.enter(v); if (v === 'inicio') Liga.mira(); Uso.see(TOPICS.some(t => t.id === v) ? 'teoria' : VOC.some(t => t.id === v) ? 'listas' : v);
}
function go(v) { if (location.hash.slice(1) === v) route(); else location.hash = v; }
const refresh = () => { const y = scrollY; render(); scrollTo(0, y); };
const say = async (x, r) => { msg = ''; const e = await Sound.say(x, r); if (e === 'fail') { msg = 'No se ha podido cargar el audio. Comprueba la conexión y prueba otra vez.'; refresh(); } return e; };
const spoken = x => x.clip ? byId[x.clip] : x.lines ? x : { text: x.text || x.model, pack: x.pack };

/* ---------- grabar ---------- */
async function startRec() {
  const i = S.i, x = byId[step().id], sess = S;
  msg = ''; keep();
  try {
    const r = await Sound.record();
    if (S !== sess || S.i !== i || S.done) { r.stop(); return; }
    recState = { i, stop: r.stop }; refresh();
    const blob = await r.result; recState = null;
    if (blob.size) {
      const id = sess.id + '-' + i; if (!sess.recs?.[i]) { count('grabaciones'); Store.save(); } recs.set(id, blob); (sess.recs ??= {})[i] = id;
    }
    if (S === sess) refresh();
  } catch (e) {
    recState = null; if (S === sess) { if (e.name === 'NotAllowedError' || e.name === 'NotFoundError' || e.name === 'SecurityError') S.nomic = true; else msg = 'No he podido grabar. Prueba otra vez.'; refresh(); }
  }
}
const stopRec = () => { const r = recState; if (r) r.stop(); };
const playId = async id => { const b = recs.get(id); if (!b) { msg = 'Esa grabación ya no está: se borran al cerrar la app.'; refresh(); return 'fail'; } return Sound.play(b); };

/* ---------- acciones ---------- */
const A = {
  go, slevel(v) { st().slevel = v; Store.save(); refresh(); }, falevel(v) { reviewLv = v; refresh(); }, level(v) { st().level = v; Store.save(); refresh(); }, cinco() { start('cinco', Object.keys(PLAN.cinco)); }, flevel(v) { st().cinco = { ...st().cinco, lv: v }; Store.save(); refresh(); }, fup() { st().cinco = { ...st().cinco, lv: flevel(), up: !st().cinco?.up }; Store.save(); refresh(); }, look(v) { Object.assign(F, { q: '', state: 'todas', theme: v || '', n: 40 }); F.open.clear(); go('ver'); }, more() { F.n += 40; relist(); }, reveal(v) { F.open.add(v); relist(); },
  star(v) { st().stars[v] = starred(v) ? -Date.now() : Date.now(); Store.save(); if (view === 'ver') { relist(); $(`[data-a=star][data-v="${v}"]`)?.focus({ preventScroll: true }); } },
  words(v) { start('vocab', ['vocab'], v === 'pv' ? Phrasal.topic() : v === 'co' ? Conectores.topic() : VOC.find(t => t.id === v) || { level: v }); }, findword() { F.q = themeQ.trim(); F.state = 'todas'; F.n = 40; go('ver'); }, vlevel(v) { st().vlevel = v; themeQ = ''; Store.save(); refresh(); }, fallos() { dueOf(rlevel()).length ? start('fallos', ['fallos']) : go('fallos'); }, bloque(v) { start('bloque', [v]); },
  fijos(v) { start('fijos', ['grammar'], TOPICS.find(t => t.id === v)); }, ronda(v) { start('ronda', ['grammar', 'writing'], TOPICS.find(t => t.id === v)); },
  exam() { start('exam', EX.parts.map(p => p.id).filter(b => picked.includes(b))); },
  xfull(v) { start('exam', EX.parts.map(p => p.id), +v); }, xgo(v) { const s = halves()[`${EX.level}-${v}`]; if (s) { take(s); go('practica'); } },
  again() { if (S.lazo) return A.lazos(S.lazo); if (S.verbo) return A.verbos(S.verbo); if (S.set) return A.xfull(S.set.split('-')[1]); if (S.mode === 'fallos') return A.fallos(); if (S.mode === 'clase') return A.creview(); if (S.mode === 'oir') return A.oirazar(); if (S.mode === 'lectura') return A.leeazar(); if (S.words) return A.words(S.words); const t = TOPICS.find(t => t.id === S.topic); t ? A.ronda(t.id) : start(S.mode, S.blocks); },
  rdlevel(v) { st().rdlevel = v; Store.save(); refresh(); }, lee1(v) { readTop = {}; start('lectura', ['reading'], byId[v]); },
  // Al azar, primero los que no has leído
  leeazar() { const l = READS.filter(x => x.level === rdlevel() && x.id !== S?.steps[0].id), nw = l.filter(x => !(x.id in st().leidas)); A.lee1(shuffle(nw.length ? nw : l)[0].id); },
  rtab(v) { const y = scrollY; readTop[rtabs()] = y; (S.lt ??= {})[S.i] = +v; msg = ''; keep(); refresh(); scrollTo(0, (S.shown && v === '0' ? undefined : readTop[+v]) ?? Math.min(y, $('.lee').offsetTop - 160)); },
  fkeep(v) { const x = byId[v]; keepWord(x.term, x.es, full(x)); Store.save(); Libreta.items(); msg = ''; refresh(); },
  leekeep(v) { const x = byId[v]; for (const [term, es] of x.vocab) if (!inBook(term)) { const at = Date.now(), id = 'lib-' + uid(), ex = x.text.flatMap(t => t.match(/[^.!?]+[.!?]+["”']?/g) || [t]).find(f => flat(f).includes(plainTerm(term))) || ''; (st().libreta ??= []).push({ id, at, t: at, term, es, ex: ex.trim() }); st().mem[id] = today(); } Store.save(); Libreta.items(); refresh(); },
  elevel(v) { st().elevel = v; Store.save(); refresh(); }, oir1(v) { start('oir', ['listening'], byId[v]); },
  oirazar() { A.oir1(pickFrom(EARS.filter(x => x.level === elevel() && x.id !== S?.steps[0].id), 1)[0]); },
  xset(v) { picked = v === 'all' ? EX.parts.map(p => p.id) : v === 'use' ? first() : []; refresh(); }, xlevel(v) { EX = EXAMS.find(e => e.level === v); st().exlevel = v; Store.save(); picked = first(); refresh(); },
  resume() { const s = Store.local.get(SAVED); if (s) { take(s); go('practica'); } },
  discard() { Store.local.set(SAVED, null); refresh(); },
  leave() { go(S.topic || (S.verbo && Irregulares.back(S.verbo)) || (S.words === 'pv' ? 'phrasal' : S.words === 'co' || S.lazo ? 'conectores' : S.words ? 'vocabulario' : S.mode === 'exam' ? 'examen' : S.mode === 'fallos' ? 'fallos' : S.mode === 'oir' ? 'oir' : S.mode === 'lectura' ? 'lecturas' : S.mode === 'bloque' && SKILL[S.blocks[0]] ? S.blocks[0] : 'inicio')); },
  begin() { S.intro = false; render(true); },
  next, prev() { if (S.i && S.steps[S.i - 1].b === step().b) { Exam.stop(); Sound.stop(); Sound.stopRecording(); S.i--; msg = ''; render(true); } },
  check() {
    const a = S.ans[S.i], k = step().k, empty = k === 'cloze' ? byId[step().id].gaps.some((_, n) => !a?.[n]) : k === 'audios' || k === 'lectura' ? (a || []).filter(v => v != null && v !== '').length < byId[step().id].qs.length : k === 'choice' || (k === 'vocab' && !step().typed) ? a == null : !String(a ?? '').trim();
    if (empty) { msg = k === 'audios' || k === 'lectura' ? 'Te falta alguna pregunta.' : k === 'cloze' ? 'Te falta algún hueco.' : 'Responde antes de comprobar.'; return refresh(); }
    msg = ''; Sound.stop(); S.shown = true; refresh(); ($('.fb') || $('#main')).scrollIntoView({ block: 'center' }); $('#main').focus({ preventScroll: true });
  },
  opt(v, n) { if (n === '') S.ans[S.i] = +v; else (S.ans[S.i] ??= [])[+n] = +v; msg = ''; refresh(); },
  word(v) { (S.ans[S.i] ??= []).push(+v); refresh(); }, unword(v) { S.ans[S.i].splice(+v, 1); refresh(); },
  copyq() { S.ans[S.i] = byId[step().id].q; refresh(); const t = $('#ans'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); },
  play(v) { say(spoken(byId[step().id]), +v); },
  hush() { Sound.stop(); }, say(v, n) { say({ text: v, pack: n || undefined }); }, sayid(v) { say(spoken(byId[v])); },
  rec: startRec, recstop: stopRec, mine(v) { playId(S.recs[v]); },
  async both(v) { const s = S; if (await say(spoken(byId[S.steps[v].id])) === 'ok' && S === s) playId(S.recs[v]); },
  rate(v, n) { S.self[n] = +v; if (S.done) { schedule(S.steps[n].id, +v === 1); saveMarks(); } refresh(); },
  over(v, n) { S.over[n] = true; if (S.done) { st().review[S.steps[n].id] = { step: 0, due: null, at: Date.now() }; saveMarks(); } refresh(); },
  async copy(v) { try { await navigator.clipboard.writeText(S.ans[v]); msg = 'Texto copiado.'; } catch { msg = 'No he podido copiar. Selecciona el texto a mano.'; } refresh(); }
};
Object.assign(A, Exam.actions, Clase.actions, Profe.actions, Chat.actions, Practicar.actions, Libreta.actions, Retos.actions, Amigos.actions, Liga.actions, Novedades.actions, Avisos.actions, Panel.actions, Instalar.actions, Recordar.actions, Mapa.actions, Phrasal.actions, Conectores.actions, Irregulares.actions);
Clase.init({ head, glass, mix: shuffle, levels: LEVELS, arrow: ARROW, level, complete, goal, learnt, render, refresh, note, topics: () => TOPICS, themes: () => VOC.filter(t => !t.pv), add: x => { byId[x.id] = x; },
  draw: (items, n) => pickFrom(items, n), start: ids => start('clase', ['grammar'], { ids }), go, ears: () => EARS, say(t) { msg = t; refresh(); }, ear: id => byId[id], pickEar: (lv, not) => pickFrom(EARS.filter(x => x.level === lv && x.id !== not), 1)[0] || pickFrom(EARS.filter(x => x.id !== not), 1)[0] });
Profe.init({ head, mix: shuffle, arrow: ARROW, render, refresh, go, note, view: () => view, say(t) { msg = t; refresh(); }, item: id => byId[id], add: x => { byId[x.id] = x; }, theme: id => VOC.find(t => t.id === id),
  topics: () => TOPICS, themes: () => VOC.filter(t => !t.pv), level: () => st().nivel?.level || TOPICS.find(t => t.id === st().week?.topic)?.level || st().level || 'B2' });
Logros.init({ head, stat, box, places: () => PLACES, face: i => Art.rank(i) });
Phrasal.init({ head, sayBtn, levels: LEVELS, refresh, route });
Irregulares.init({ head, sayBtn, split, go, arrow: ARROW, levels: LEVELS, refresh, pick: (ids, n) => pickFrom(ids.map(id => byId[id]), n), start: (key, ids) => start('verbos', ['vocab'], { id: key, ids }) });
Conectores.init({ head, row, sayBtn, split, arrow: ARROW, levels: LEVELS, refresh, route, topicOf: id => TOPICS.find(t => t.id === id), start: (k, items) => start('lazos', ['vocab'], { id: k, ids: pickFrom(items, k === 'textos' ? 1 : 8) }) });
// Practicar y Mi libreta: palabras, memoria y pantallas de siempre
const words = {
  keepBtn,
  head, sayBtn, spk: SPK, shuffle, go, note, levels: LEVELS, themes: () => VOC, level: vlevel, view: () => view, starred: x => starred(x.id),
  render: top => { msg = ''; render(top); }, refresh: () => { msg = ''; refresh(); }, say(t) { msg = t; refresh(); setTimeout(() => { if (msg === t) { msg = ''; $('.toast')?.remove(); } }, 4000); },
  talk: (html, ok) => `<div class="talk">${Art.rank(st().cat)}<div class="bubble fb ${ok ? 'ok' : ''}">${html}</div></div>`, line: (ok, seed) => pickSay(ok ? 'ok' : 'no', seed), end: v => SAY.end.find(x => v >= x[0])[1],
  pick(items, n) { const by = new Map(items.map(x => [x.id, x])); return pickWords(items, n).map(id => by.get(id)); },
  add(x) { byId[x.id] = x; }, fresh(id) { st().mem[id] = today(); }, // recién apuntada: toca ya
  drop(id) { if (Store.local.get(SAVED)?.steps.some(s => s.id === id)) Store.local.set(SAVED, null); delete byId[id]; delete st().review[id]; },
  answer(id, ok, typed) { Logros.hit(ok); touch(id); schedule(id, ok); remember(id, ok); if (typed && ok) st().voc[id] = 1; Progreso.add('vocab', ok ? 1 : 0); count('ejercicios'); Store.save(); },
  // Al terminar: cuenta el día y devuelve los logros nuevos
  done() { const had = { ...st().got }, d = new Date(); st().days[`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`] = 1; award(); Store.save(); return LOG.awards.filter(a => st().got[a.id] && !had[a.id]).map(a => a.name); }
};
Libreta.init(words); Practicar.init(words);
Retos.init({ ...words, arrow: ARROW, topics: () => TOPICS, item: id => byId[id], setLevel(v) { st().vlevel = v; Store.save(); },
  mark(id, ok, typed) { if (typed && ok) st().voc[id] = 1; mapApi.mark(id, ok); } });
Novedades.init({ go, arrow: ARROW, view: () => view, act: (a, v) => A[a](v) });
Liga.init({ head, refresh, go, arrow: ARROW, view: () => view, cats: () => LOG.categories, valen, tipo: k => { const x = byId[k.split('#')[0]]; return !x ? '' : x.kind === 'vocab' || x.scene || /^v-/.test(x.pack) ? 'v' : ['choice', 'gap', 'fix', 'transform', 'translate', 'combine', 'order', 'cloze', 'kwt'].includes(x.kind) ? 'g' : ''; } });
Amigos.init({ head, refresh, arrow: ARROW, view: () => view, say: words.say, cats: () => LOG.categories, face: () => Art.rank(st().cat || 0) });
Avisos.init({ head, refresh, view: () => view }); Panel.init({ head, tabHead, refresh, go, view: () => view, level: flevel,
  // Para el panel: el nombre de cada tema, sitio, examen, texto o audio, y el enunciado de una pregunta con su respuesta
  name: (sec, id) => ({ calle: PLACES.find(p => p.id === id)?.name, examen: id.replace(/^(\w+)-(\d+)$/, 'Examen $2 de $1'), chat: Chat.test.days().find(d => d.id === id)?.title }[sec]) || [...TOPICS, ...VOC].find(t => t.id === id)?.title || byId[id]?.title,
  // Todo lo que hay en cada sección, para que en el panel salga también lo que nadie ha tocado
  all: sec => ({ gramatica: TOPICS, vocabulario: VOC.filter(t => /^(b1|b2|c1)-/.test(t.id) && !Phrasal.themes().includes(t)), reading: READS, listening: EARS, calle: PLACES, chat: Chat.test.days(), examen: LEVELS.flatMap(l => Array.from({ length: SETS }, (_, i) => ({ id: `${l}-${i + 1}`, level: l, title: `Examen ${i + 1} de ${l}` }))) }[sec] || []).map(x => ({ id: x.id, name: x.title || x.name, lv: x.level })),
  lv: (sec, id) => sec === 'examen' ? id.split('-')[0] : ([...TOPICS, ...VOC, ...Chat.test.days()].find(t => t.id === id) || byId[id])?.level,
  where: () => view === 'practica' ? S && !S.done ? Uso.of(S) : '' : view === 'chat' ? 'chat' : Mapa.active() && view === 'visita' ? 'calle' : { reto: 'retos', practicando: 'vocabulario', nivel: 'nivel' }[view] || '',
  question(id) {
    const x = byId[id]; if (!x || x.own) return null; const T = x.topic || VOC.find(t => t.id === x.theme) || (x.gaps ? x : null);
    const q = x.kind === 'vocab' ? full(x) : x.kind === 'order' ? 'Ordenar: ' + x.words.join(' / ') : (x.q && x.kind !== 'audios' ? x.q : '') || x.s2 || x.title || x.text || ''; if (!q) return null;
    const a = x.kind === 'vocab' ? x.es : x.opts && typeof x.a === 'number' ? x.opts[x.a] : Array.isArray(x.a) && typeof x.a[0] === 'string' ? Check.expand(x.a[0])[0] : '';
    return { q: q.replace(/[{}]/g, ''), a, where: T?.title || '' };
  } }); Instalar.init({ head, refresh, go, arrow: ARROW, view: () => view }); Recordar.init({ refresh, view: () => view }); Progreso.init({ head, talk, level: vlevel, glass, cafe, box, done: level, topics: lv => TOPICS.filter(t => t.level === lv), words: lv => VOC.filter(t => t.level === lv).flatMap(t => t.items),
  // Todos los ejercicios de un tipo que hay en un nivel, los mismos que salen al azar
  items: (k, lv) => [...TOPICS.filter(t => t.level === lv).flatMap(t => t[k] || []), ...(k === 'lectura' ? READS.filter(x => x.level === lv) : k === 'audios' ? EARS.filter(x => x.level === lv) : k === 'dictation' ? EARS.filter(x => x.level === lv).flatMap(x => x.dictation || []) : k === 'talk' || k === 'mini' ? VOC.filter(t => t.level === lv).flatMap(t => t[k + 's'] || []) : [])],
  lios: () => PLACES.flatMap(p => p.what.map(w => p.id + '.' + w.id)) });
Exam.init({ shuffle, opts, recorder, refresh, say, item: id => byId[id], play: () => Exam.play(S, S.i), pick(v) { (S.pick ??= {})[S.i] = v; refresh(); } });
const mapApi = { head, letras, arrow: ARROW, mix: shuffle, skills, quiz, go, count, render: top => { if (view === 'visita') render(top); },
  keep: (t, q, text) => Clase.keepText(t, q, text),
  mark(id, ok) { Logros.hit(ok); touch(id); schedule(id, ok); if (byId[id].kind === 'vocab') remember(id, ok); Progreso.answer(byId[id], ok ? 1 : 0); count('ejercicios'); Store.save(); },
  done(v) { Uso.end(v.uso || 'calle'); Progreso.lio(v);  const d = new Date(); st().days[`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`] = 1; count('lios'); Logros.tell(award()); Store.save(); } };
// Una palabra soltada en su sitio (arrastrar.js)
document.addEventListener('soltar', e => { if (view !== 'practica' || step()?.k !== 'order' || S.shown) return; const { w, at } = e.detail, l = (S.ans[S.i] || []).filter(x => x !== w); if (at !== null) l.splice(at, 0, w); S.ans[S.i] = l; refresh(); });
// Si la app se quedó abierta de ayer, al volver a ella también cuenta hoy
document.addEventListener('visibilitychange', () => { if (!document.hidden && TOPICS.length) { Store.visit(dayKey(new Date())); if (view === 'yo') refresh(); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](b.dataset.v, b.dataset.n); });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.i === 'tq') { themeQ = t.value; $('#themes').innerHTML = themeList(); }
  if (t.dataset.i === 'vq') { F.q = t.value; F.n = 40; relist(); }
  if (t.dataset.i === 'gap') { (S.ans[S.i] ??= [])[+t.dataset.n] = t.value; keep(); }
  if (t.dataset.i === 'ans') { S.ans[S.i] = t.value; keep(); const w = $('#wc'); if (w) w.textContent = Check.wordCount(t.value); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.c === 'ver') { F.n = 40; F.open.clear(); if (t.id === 'vhide') F.hide = t.checked; if (t.id === 'vst') F.state = t.value; if (t.id === 'vth') F.theme = t.value; if (t.id === 'vlv') { st().vlevel = t.value; F.theme = ''; Store.save(); } refresh(); $('#' + t.id).focus({ preventScroll: true }); }
  if (t.dataset.c === 'pick') { picked = t.checked ? [...picked, t.value] : picked.filter(b => b !== t.value); refresh(); $('#' + t.id).focus({ preventScroll: true }); }
  if (t.dataset.c === 'self') { const n = t.dataset.n; (S.self[n] ??= [])[+t.value] = t.checked; if (S.done) saveMarks(); refresh(); $('#' + t.id).focus({ preventScroll: true }); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.dataset.i === 'gap') { e.preventDefault(); ($('#gap-' + (+e.target.dataset.n + 1)) || $('#main')).focus(); return; }
  if (e.key === 'Enter' && e.target.id === 'ans' && !e.isComposing && !['mini', 'email', 'escrito'].includes(step().k)) { e.preventDefault(); $('#main').click(); } });
document.addEventListener('toggle', e => { if (e.target.dataset?.five) fiveOpen = e.target.open; const d = e.target.dataset?.d, p = e.target.dataset?.p; if (p) papersOpen[e.target.open ? 'add' : 'delete'](p); if (d !== undefined && S) open[e.target.open ? 'add' : 'delete'](S.id + d); }, true);

(async () => {
  try {
    const get = async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw r.status; return r.json(); };
    const ix = await get('content/index.json');
    Sound.groups(ix.packs);
    // Todo a la vez, para que abra igual de rápido aunque crezca el contenido
    const many = fs => Promise.all((fs || []).map(get)), one = async f => f && get(f);
    const [topics, exams, chat, voc, log, ears, places, phrasal, linkers, verbs, reads] = await Promise.all([many(ix.topics), many(ix.exams), one(ix.chat), many(ix.vocabulary), one(ix.awards), one(ix.listening), one(ix.places), one(ix.phrasal), one(ix.linkers), one(ix.irregular), one(ix.reading)]);
    READS = reads?.items || [];
    if (verbs) Irregulares.load(verbs);
    TOPICS = topics; Chat.load(chat); LOG = log; Logros.load(log); EARS = ears.items; PLACES = places?.places || []; VOC = voc.flatMap(v => v.themes);
    // Un nivel puede venir en varios archivos: se juntan sus partes por id
    for (const e of exams) { const was = EXAMS.find(x => x.level === e.level); if (!was) EXAMS.push(e); else for (const p of e.parts) { const q = was.parts.find(x => x.id === p.id); if (q) { q.items.push(...p.items); q.min = Math.max(q.min, p.min); } else was.parts.push(p); } }
    if (linkers) { Conectores.load(linkers); VOC.push(...Conectores.themes()); }
    if (phrasal) { Phrasal.load(phrasal); VOC.push(...Phrasal.themes()); for (const t of VOC) if (t.id === 'b2-phrasal-verbs') t.pv = true; }
  } catch { app.innerHTML = '<p class="wait">No se han podido cargar los ejercicios. Comprueba la conexión y vuelve a abrir la app.</p>'; return; }
  for (const t of TOPICS) for (const k of ['grammar', 'audios', 'dictation', 'order', 'combine', 'mini', 'email', 'repeat', 'talk']) for (const x of t[k] || []) { x.topic = t; x.pack = t.id; x.kind = k === 'grammar' ? x.type : k; byId[x.id] = x; }
  EXAMS.forEach(e => e.parts.forEach(Exam.prepare));
  for (const p of EXAMS.flatMap(e => e.parts)) for (const x of p.items) {
    byId[x.id] = x;
    // Un audio corto fallado vuelve suelto en Mis fallos
    if (p.paper === 'Listening' && x.opts && x.q) byId[x.id + '-r'] = { id: x.id + '-r', clip: x.id, kind: 'audios', title: 'Escucha y responde', lines: x.lines, pack: x.pack, qs: [{ q: x.q, opts: x.opts, a: x.opts.indexOf(x.a[0]) }] };
    if (x.kind) continue;
    x.kind = x.gaps ? 'cloze' : 'kwt';
    split(x);
  }
  for (const x of READS) { x.kind = 'lectura'; byId[x.id] = x; }
  for (const x of EARS) { Object.assign(x, { kind: 'audios', pack: x.id }); byId[x.id] = x; for (const d of x.dictation) { Object.assign(d, { kind: 'dictation', pack: x.id }); byId[d.id] = d; } }
  // Los audios que ya venían con los temas salen en la misma lista
  for (const t of TOPICS) for (const x of t.audios || []) EARS.push(Object.assign(x, { level: t.level, type: new Set(x.lines.map(l => l[0])).size > 1 ? 'conversation' : 'talk', secs: x.secs || Math.round(x.lines.map(l => l[1]).join(' ').split(' ').length / 2.8 / 5) * 5 }));
  for (const t of VOC) for (const x of t.items) { x.kind = 'vocab'; x.theme = t.id; x.pack = t.pack = 'v-' + t.id; byId[x.id] = x; }
  // Escenas cortas de los temas: dos frases y eliges qué contestar. La buena es la primera
  for (const t of VOC) for (const x of t.scenes || []) { Object.assign(x, { kind: 'choice', scene: true, a: 0, pack: t.pack, q: x.lines.map(l => l[1]).join(' ') }); byId[x.id] = x; }
  // Las preguntas abiertas de los temas de vocabulario sirven para hablar y para escribir
  for (const t of VOC) for (const [k, end, extra] of [['talk', 't', {}], ['mini', 'm', { title: 'Contesta por escrito' }]]) t[k + 's'] = (t.talk || []).map((y, i) => byId[`${t.id}-${end}${i + 1}`] = { ...y, ...extra, id: `${t.id}-${end}${i + 1}`, kind: k, pack: 'v-' + t.id, topic: { title: t.title, checklist: ['He usado al menos dos palabras de «' + t.title + '».', 'He repasado los tiempos verbales y la -s de la tercera persona.'] } });
  recent = new Set(st().recent || []);
  Phrasal.register(byId); Conectores.register(byId); Irregulares.register(byId);
  Clase.register(); Profe.register(); Libreta.register();
  // El chat: lo que se corrige a Loli entra en Mis fallos y en el progreso como cualquier frase de gramática
  const flatTerm = t => flat(t).replace(/^to /, '').trim(), noted = t => (st().libreta || []).some(w => !w.del && flatTerm(w.term) === flatTerm(t));
  Chat.init({ ...words, play: say, mark: mapApi.mark, noted, setLevel(v) { st().vlevel = v; Store.save(); },
    topic: id => TOPICS.find(t => t.id === id), due: () => dueIds().flatMap(id => [id, byId[id].topic?.id]).filter(Boolean),
    score(v) { Logros.hit(v > 0); Progreso.add('vocab', v); count('ejercicios'); },
    keep(term, es, ex) { const at = Date.now(), id = 'lib-' + uid(); (st().libreta ??= []).push({ id, at, t: at, term, es, ex }); st().mem[id] = today(); Store.save(); Libreta.items(); } });
  EX = EXAMS.find(e => e.level === st().exlevel) || EXAMS.find(e => e.level === 'B2'); picked = first();
  // Si el móvil recarga la página a mitad (por ejemplo al dar permiso al micro), se sigue donde estaba
  const s = Store.local.get(SAVED);
  if (s && !s.steps.every(p => byId[p.id])) Store.local.set(SAVED, null);
  else if (s && Date.now() - s.saved < 6e4) take(s);
  const midway = Mapa.init(mapApi, PLACES);
  addEventListener('hashchange', route);
  if (Retos.link() || Amigos.link()) S = null;
  ['#retos', '#amigos'].includes(location.hash) ? route() : S ? go('practica') : midway ? go('visita') : route();
  Avisos.send();
  Account.start(top => ['cuenta', 'ranking'].includes(view) && render(top), () => { if (view !== 'practica') refresh(); if (view === 'inicio') Liga.mira(); });
})();
}
