/* Verbos irregulares: la lista para mirar (por parecidos o entera, de la A a la Z) y los ejercicios.
   Los ejercicios usan los tipos de siempre (cloze, gap y choice), así que los fallos vuelven solos en Mis fallos.
   El contenido está en content/irregulares.json, que sale de modulo-irregulares/montar.py. */
window.Irregulares = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const flat = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const KINDS = { formas: ['Las tres formas', 'Escribes el pasado y el participio'], frases: ['En una frase', 'Pones el verbo como toca'], elegir: ['Elige la buena', 'Entre formas que suenan bien y no existen'], ed: ['Cómo suena la -ed', 'Con los verbos regulares'] };
  const ROUND = 8;
  let api, D = { groups: [], verbs: [], regular: [], ed: {} }, open = '', level = '', hide = false, q = ''; const seen = new Set();
  const load = d => { D = d; };
  const three = v => [v.base, v.past.join(' / '), v.part.join(' / ')], packOf = v => 'v-irr-' + v.group;
  function register(byId) {
    for (const v of D.verbs) {
      const base = { level: v.level, pack: packOf(v) }, line = `${v.base}, ${v.past.join('/')}, ${v.part.join('/')}: ${v.es}.${v.why ? ' ' + v.why : ''}`;
      const x = { ...base, id: v.id, kind: 'cloze', title: `${v.base}: ${v.es}`, text: 'Pasado: [[1]]\n\nParticipio: [[2]]', s: v.s, gaps: [{ a: v.past, why: 'Pasado simple.' }, { a: v.part, why: 'Participio.' + (v.why ? ' ' + v.why : '') }] };
      byId[x.id] = x; api.split(x);
      x.gaps.forEach((g, n) => Object.assign(byId[`${x.id}-${n}`], { q: n ? `${v.base}, ${v.past[0]}, ___` : `${v.base}, ___, ${v.part[0]}`, why: `${n ? 'Participio' : 'Pasado simple'}. ${line}`, own1: n ? 'Escribe el participio' : 'Escribe el pasado simple', s: v.s, pack: x.pack, level: v.level }));
      for (const e of v.ex) {
        byId[e.id] = { ...base, id: e.id, kind: 'gap', q: `${e.q} (${v.base})`, a: e.a, why: line, s: e.s, own1: 'Pon el verbo como toca' };
        byId[e.id + 'c'] = { ...base, id: e.id + 'c', kind: 'choice', q: e.q, opts: e.opts, a: 0, why: line, s: e.s, own1: 'Elige la forma correcta' };
      }
    }
    const L = Object.keys(D.ed);
    for (const r of D.regular) byId[r.id] = { id: r.id, level: 'B1', pack: 'v-irr-ed', kind: 'choice', q: r.past, opts: L.map(k => D.ed[k][0]), a: L.indexOf(r.snd), why: `${D.ed[r.snd][1]}. ${r.base}: ${r.es}.`, s: r.s, own1: '¿Cómo suena el final?' };
  }
  /* ---------- rondas ---------- */
  // Una ronda se llama tipo|grupo|nivel, para poder repetirla y volver a la misma pantalla
  const from = (g, l) => D.verbs.filter(v => (!l || v.level === l) && (!D.groups.some(x => x.id === g) || v.group === g));
  function start(key) {
    const [k, g, l] = key.split('|'), vs = from(g, l), of = { formas: vs.map(v => v.id), frases: vs.flatMap(v => v.ex.map(e => e.id)), elegir: vs.flatMap(v => v.ex.map(e => e.id + 'c')), ed: D.regular.map(r => r.id) };
    if (k !== 'mezcla') return api.start(key, api.pick(of[k], ROUND));
    // Un poco de todo, y en los grupos con verbos de sobra sin repetir verbo
    const ids = [], verb = id => id.replace(/-[px]c?$/, '');
    for (const [t, n] of [['formas', 3], ['frases', 3], ['elegir', 2]]) { const free = of[t].filter(id => !ids.some(y => verb(y) === verb(id))); ids.push(...api.pick(free.length >= n ? free : of[t], n)); }
    api.start(key, [0, 3, 6, 1, 4, 7, 2, 5].map(i => ids[i]).filter(Boolean));
  }
  const back = key => { const g = key.split('|')[1]; return 'irregulares' + (g ? '-' + g : ''); };

  /* ---------- pantallas ---------- */
  const n = l => l.length === 1 ? '1 verbo' : l.length + ' verbos';
  const seg = () => { const lv = [['', 'Todos'], ...api.levels.filter(x => D.verbs.some(v => v.level === x)).map(x => [x, x])]; return `<div class="seg gap" role="group" aria-label="Nivel" style="grid-template-columns:repeat(${lv.length},1fr)">${lv.map(([v, t]) => `<button data-a="irrnivel" data-v="${v}" aria-pressed="${v === level}"><b>${t}</b><small>${from(open, v).length}</small></button>`).join('')}</div>`; };
  function verb(v) {
    const [a, b, c] = three(v), cover = hide && !seen.has(v.id);
    return `<article class="irr"><p class="irr3" lang="en"><b>${esc(a)}</b>${cover ? `<button class="cover" data-a="irrver" data-v="${v.id}" lang="es">Ver las otras dos</button>` : `<b>${esc(b)}</b><b>${esc(c)}</b>`}</p>${api.sayBtn(v.s, packOf(v))}<p class="irres">${esc(v.es)} <small class="lvl">${v.level}</small></p>${v.why && !cover ? `<p class="soft irrwhy">${esc(v.why)}</p>` : ''}</article>`;
  }
  const HEAD = '<p class="irr3 irrhead" aria-hidden="true"><span>Infinitivo</span><span>Pasado</span><span>Participio</span></p>';
  const list = () => { const t = flat(q), l = from(open, open === 'lista' && t ? '' : level).filter(v => open !== 'lista' || !t || flat([v.base, ...v.past, ...v.part, v.es].join(' ')).includes(t)); return l.length ? HEAD + l.map(verb).join('') : `<p>${t && open === 'lista' ? 'No encuentro ninguno.' : `En ${level} no hay ninguno de estos.`}</p>`; };
  const sw = () => `<label class="switch"><input type="checkbox" id="irrhide" ${hide ? 'checked' : ''}><span>Tapar el pasado y el participio</span></label>`;
  function view() {
    if (open === 'ed') return `${api.head('La -ed de los regulares', 'Se escribe siempre igual, pero suena de tres maneras.', 'irregulares', 'Verbos irregulares')}<div class="in"><div class="act"><button class="btn" data-a="verbos" data-v="ed">Practicar 8 al azar</button></div>
${Object.entries(D.ed).map(([k, [t, why]]) => `<section class="gap"><h2>${esc(t)}</h2><p class="soft">${esc(why)}.</p><div class="irrs">${D.regular.filter(r => r.snd === k).map(r => `<article class="irr"><p class="irr3 dos" lang="en"><b>${esc(r.base)}</b><b>${esc(r.past)}</b></p>${api.sayBtn(r.s, 'v-irr-ed')}<p class="irres">${esc(r.es)}</p></article>`).join('')}</div></section>`).join('')}</div>`;
    const g = D.groups.find(x => x.id === open), all = open === 'lista';
    if (g || all) {
      const l = from(open, level);
      return `${api.head(all ? 'De la A a la Z' : `<small>${esc(g.title)}</small>`, all ? 'Todos los irregulares, con lo que significan.' : esc(g.desc), 'irregulares', 'Verbos irregulares')}<div class="in">${seg()}
<div class="act"><button class="btn" data-a="verbos" data-v="mezcla" ${l.length ? '' : 'disabled'}>Practicar estos</button></div>
${all ? `<label class="field gap"><span>Buscar un verbo</span><input type="search" id="irrq" value="${esc(q)}" placeholder="went, romper…" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label>` : ''}<div class="gap">${sw()}</div><div class="irrs" id="irrs">${list()}</div></div>`;
    }
    return `${api.head('Verbos irregulares', 'Agrupados por parecidos, que así entran mejor.', 'vocabulario', 'Vocabulario')}<div class="in">${seg()}
<div class="act"><button class="btn" data-a="verbos" data-v="mezcla">Practicar 8 al azar</button><button class="btn alt" data-a="irrgrupo" data-v="lista">Ver la lista entera</button></div>
<div class="kinds">${Object.entries(KINDS).map(([k, [t, d]]) => `<button class="kind" data-a="verbos" data-v="${k}"><b>${t}</b><small>${d}</small></button>`).join('')}</div>
<section class="gap"><h2>Por parecidos</h2><div class="rows">${D.groups.map(x => `<button class="row theme" data-a="irrgrupo" data-v="${x.id}"><span><b>${esc(x.title)}</b><span class="soft">${n(from(x.id, level))}. ${esc(x.desc)}</span></span>${api.arrow}</button>`).join('')}</div></section>
<section class="gap"><h2>Y los regulares</h2><div class="rows"><button class="row theme" data-a="irrgrupo" data-v="ed"><span><b>La -ed de los regulares</b><span class="soft">${n(D.regular)}. Cómo suena worked, played o wanted</span></span>${api.arrow}</button></div></section></div>`;
  }
  const actions = {
    irrnivel(v) { level = v; api.refresh(); }, irrgrupo(v) { q = ''; api.go('irregulares-' + v); }, irrver(v) { seen.add(v); api.refresh(); },
    verbos(k) { start(k.includes('|') ? k : `${k}|${open}|${k === 'ed' ? '' : level}`); }
  };
  // #irregulares es la portada; #irregulares-te, un grupo; -lista, todos; -ed, los regulares
  const match = h => { if (h === 'irregulares') { open = ''; return true; } const g = h.startsWith('irregulares-') && h.slice(12); if (!g || !(g === 'lista' || g === 'ed' || D.groups.some(x => x.id === g))) return false; if (g !== open) seen.clear(); open = g; if (g !== 'lista') Sound.load('v-irr-' + g); return true; };
  function init(a) {
    api = a;
    document.addEventListener('input', e => { if (e.target.id === 'irrq') { q = e.target.value; document.querySelector('#irrs').innerHTML = list(); } });
    document.addEventListener('change', e => { if (e.target.id === 'irrhide') { hide = e.target.checked; seen.clear(); api.refresh(); document.querySelector('#irrhide').focus({ preventScroll: true }); } });
  }
  return { init, load, register, view, actions, match, back, count: () => D.verbs.length };
})();
