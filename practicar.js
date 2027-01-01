/* Practicar: los ejercicios clásicos de vocabulario (tarjetas, elegir, escribir, parejas, escuchar y ordenar letras).
   Sirve para cualquier lista de palabras: un nivel, un tema, las guardadas con estrella o la libreta. Sin reloj: la ronda dura
   unos 5 minutos por el número de ejercicios. Cada respuesta va a la memoria de palabras de siempre con api.answer. */
window.Practicar = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const $ = s => document.querySelector(s), PAIRS = 5;
  // Cuántos ejercicios hacen unos 5 minutos en cada tipo. En parejas, cuántos paneles de cinco
  const KINDS = {
    tarjetas: { n: 20, name: 'Tarjetas', desc: 'Piensa la respuesta y dale la vuelta' },
    elegir: { n: 20, name: 'Elegir la traducción', desc: 'Una buena entre cuatro' },
    escribir: { n: 14, name: 'Escribirla en inglés', desc: 'Con la primera letra de pista' },
    parejas: { n: 5, name: 'Unir parejas', desc: 'Cada palabra con su significado' },
    escuchar: { n: 14, name: 'Escuchar', desc: 'Elige o escribe lo que oyes' },
    letras: { n: 14, name: 'Ordenar las letras', desc: 'Monta la palabra letra a letra' }
  };
  const AZAR = { words: 14, boards: 2 };
  const DIRS = { mix: 'Los dos', en: 'De inglés', es: 'De español' };
  const HELP = { tarjetas: '¿Te la sabes?', elegir: '¿Qué significa?', elegirEs: '¿Cómo se dice?', escribir: 'Escríbela en inglés', parejas: 'Une las parejas', escuchar: '¿Qué has oído?', escucharType: 'Escribe lo que falta', letras: 'Ordena las letras' };
  let api, R = null, src = '', theme = '', dir = 'mix', deaf = false;

  /* ---------- palabras ---------- */
  const flat = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const parts = es => flat(es).replace(/\([^)]*\)/g, '').split(/[,;/]/).map(p => p.trim().replace(/^(el|la|los|las|un|una) /, '')).filter(Boolean);
  // Dos palabras que comparten significado no pueden salir juntas: las dos serían correctas
  const clash = (x, y) => (x.type === 'linker' && x.group === y.group) || flat(x.term) === flat(y.term) || parts(x.es).some(p => parts(y.es).includes(p));
  const all = () => api.themes().flatMap(t => t.items);
  const levels = () => api.levels.filter(l => api.themes().some(t => t.level === l));
  const starred = () => all().filter(api.starred);
  function items(id) {
    if (id === 'estrella') return starred();
    if (id === 'libreta') return Libreta.items();
    if (id === 'pv') return Phrasal.items();
    if (id === 'co') return Conectores.items();
    return api.themes().find(t => t.id === id)?.items || api.themes().filter(t => t.level === id).flatMap(t => t.items);
  }
  const title = id => id === 'estrella' ? 'Con estrella' : id === 'libreta' ? 'Mi libreta' : id === 'pv' ? 'Phrasal verbs' : id === 'co' ? 'Conectores' : api.themes().find(t => t.id === id)?.title || 'Todo ' + id;
  const phrase = x => x.own ? x.ex || '' : x.q ? x.q.replace('___', x.a[0]) : '';
  const letters = x => x.term.replace(/[^a-z]/gi, '');
  const can = {
    tarjetas: () => true, elegir: () => true, escribir: () => true, parejas: () => true,
    escuchar: x => !deaf && !x.own && !!x.pack && !!x.q && x.opts?.length > 2,
    letras: x => /^[a-z' -]+$/i.test(x.term) && letters(x).length > 2 && letters(x).length < 15 && new Set(letters(x).toLowerCase()).size > 1
  };
  function others(x, n) {
    const t = api.themes().find(t => t.id === x.theme), lv = t ? t.level : api.level(), pool = api.themes().filter(t => t.level === lv).flatMap(t => t.items);
    const same = pool.filter(y => y.type === x.type), out = [];
    for (const y of [...api.shuffle(x.own ? [...Libreta.items(), ...pool] : same.length > 8 ? same : pool), ...api.shuffle(pool)]) { if (out.length === n) break; if (y.id !== x.id && ![x, ...out].some(z => clash(z, y))) out.push(y); }
    return out;
  }

  /* ---------- montar la ronda ---------- */
  function step(k, x) {
    const s = { k, id: x.id, x };
    if (k === 'tarjetas' || k === 'elegir') s.d = dir === 'mix' ? (Math.random() < .5 ? 'en' : 'es') : dir;
    if (k === 'elegir') s.opts = api.shuffle([x, ...others(x, 3)]);
    if (k === 'escuchar') { s.type = Math.random() < .5; s.p = api.shuffle(x.opts.map((_, i) => i)); }
    if (k === 'letras') { const w = letters(x).split(''); let g = 0; do s.p = api.shuffle(w.map((_, i) => i)); while (s.p.map(i => w[i]).join('') === w.join('') && ++g < 20); s.w = w; s.a = []; }
    return s;
  }
  // Paneles de cinco parejas, sin dos significados iguales en el mismo
  function boards(xs, n) {
    const out = [];
    for (const x of xs) { const b = out.find(b => b.length < PAIRS && !b.some(y => clash(x, y))); if (b) b.push(x); else if (out.length < n) out.push([x]); }
    return out.filter(b => b.length > 1).map(b => ({ k: 'parejas', xs: b, l: api.shuffle(b), r: api.shuffle(b), ok: [], bad: [] }));
  }
  function build(k, id) {
    const from = items(id), pick = (list, n) => api.pick(list, n);
    if (k === 'parejas') return boards(pick(from, KINDS.parejas.n * PAIRS), KINDS.parejas.n);
    if (k !== 'azar') return pick(from.filter(can[k]), KINDS[k].n).map(x => step(k, x));
    const xs = pick(from, AZAR.words), pool = xs.length < 8 ? [...xs, ...xs] : xs, seen = {}; let bag = [];
    const steps = pool.map(x => {
      if (bag.length < 3) bag = [...bag, ...api.shuffle(['tarjetas', 'elegir', 'escribir', 'escuchar', 'letras', 'elegir'])];
      let i = bag.findIndex(k => can[k](x) && !(seen[x.id] || []).includes(k)); const kind = i < 0 ? 'elegir' : bag.splice(i, 1)[0];
      (seen[x.id] ??= []).push(kind); return step(kind, x);
    });
    // Las parejas llevan otras palabras cuando hay de sobra
    const left = from.filter(x => !xs.includes(x)), b = boards(pick(left.length >= PAIRS ? left : from, AZAR.boards * PAIRS), AZAR.boards);
    b.forEach((s, i) => steps.splice(Math.round(steps.length * (i + 1) / (b.length + 1)), 0, s));
    return steps;
  }
  function begin(k) {
    const steps = build(k, src); if (!steps.length) return;
    const uso = Uso.start({ pv: 'phrasal', co: 'conectores', libreta: 'libreta' }[src] || 'vocabulario', api.themes().find(t => t.id === src)?.level || (api.levels.includes(src) ? src : ''), api.themes().some(t => t.id === src) ? src : '', steps.length);
    R = { k, src, uso, steps, i: 0, marks: [], done: false, text: '', seed: Math.random() };
    [...new Set(steps.flatMap(s => s.xs || [s.x]).map(x => x.pack).filter(Boolean))].forEach(Sound.load);
    api.go('practicando'); if (steps[0].k === 'escuchar') play(1);
  }

  /* ---------- respuestas ---------- */
  const cur = () => R.steps[R.i];
  const bare = t => Check.norm(t).replace(/^(to|a|an|the) /, '');
  function right(s) {
    if (s.over) return true; const x = s.x;
    if (s.k === 'elegir') return s.a === x.id;
    if (s.k === 'letras') return s.a.map(i => s.w[i]).join('') === s.w.join('');
    if (s.k === 'escuchar') return s.type ? Check.matches(R.text, [x.a[0]]) : s.a === 0;
    // Si dos palabras tienen el mismo significado en español, valen las dos
    const same = api.themes().flatMap(t => t.items).filter(y => y.es === x.es).map(y => y.term.replace(/[{}|]/g, ''));
    return Check.matches(R.text, [x.term.replace(/[{}|]/g, ''), ...x.a, ...same]) || bare(R.text) === bare(x.term);
  }
  // Puntos para el ranking: elegir 1, escribirla o montarla letra a letra 2
  const tanto = (s, x, ok) => [x.id, s.k === 'tarjetas' || s.over ? null : ok ? s.k === 'escribir' || s.k === 'letras' || s.type ? 2 : 1 : 0, s.k === 'escuchar'];
  function mark(x, ok, typed) { const s = cur(); R.marks.push({ x, ok }); Liga.hit(...tanto(s, x, ok)); api.answer(x.id, ok, typed); }
  // Se apunta al pasar a la siguiente, por si antes dices que tu respuesta también valía
  function commit() { const s = R && !R.done && cur(); if (s?.shown && !s.saved) { s.saved = true; mark(s.x, right(s), s.k === 'escribir' || !!s.type); } }
  function next() {
    commit(); Sound.stop(); R.text = '';
    if (++R.i >= R.steps.length) { R.done = true; Uso.end(R.uso); Store.state.n['modo-' + R.k] = 1; R.won = api.done(); return api.render(true); }
    Uso.at(R.uso, R.i + 1, R.steps.length);
    api.render(true); if (cur().k === 'escuchar') play(1);
  }
  const play = rate => { const s = cur(), me = R; if (s?.x) Sound.say({ text: phrase(s.x), pack: s.x.pack }, rate).then(e => { if (e === 'fail' && R === me && cur() === s) { s.mute = true; api.refresh(); } }); };
  function show() { cur().shown = true; Sound.stop(); api.refresh(); ($('.fb') || $('#main'))?.scrollIntoView({ block: 'center' }); $('#main')?.focus({ preventScroll: true }); }

  /* ---------- pantallas ---------- */
  function valid() { if (!src || (!items(src).length && !['estrella', 'libreta'].includes(src))) src = api.level(); }
  function elegir() {
    valid(); const xs = items(src), n = xs.length, stars = starred().length, mine = Libreta.items().length, th = api.themes().find(t => t.id === theme);
    const opt = (v, t, off) => `<option value="${esc(v)}" ${v === src ? 'selected' : ''} ${off ? 'disabled' : ''}>${esc(t)}</option>`;
    const back = th && src === th.id ? [th.id, th.title] : src === 'libreta' ? ['libreta', 'Mi libreta'] : src === 'pv' ? ['phrasal', 'Phrasal verbs'] : src === 'co' ? ['conectores', 'Conectores'] : ['vocabulario', 'Vocabulario'];
    return `${api.head('Practicar', 'Rondas de unos 5 minutos. Sin reloj.', ...back)}<div class="in">
<label class="field gap"><span>¿Con qué palabras?</span><select id="p-src" data-p="src">${th ? opt(th.id, th.title) : ''}${levels().map(l => opt(l, 'Todo ' + l)).join('')}${opt('pv', 'Phrasal verbs')}${opt('co', 'Conectores')}${opt('estrella', `Con estrella (${stars})`, !stars)}${opt('libreta', `Mi libreta (${mine})`, !mine)}</select></label>
${n ? `<div class="act"><button class="btn" data-a="pstart" data-v="azar">Al azar, un poco de todo</button></div>
<div class="kinds">${Object.entries(KINDS).map(([k, v]) => { const ok = k === 'parejas' ? n > 1 : xs.some(can[k]); return `<button class="kind" data-a="pstart" data-v="${k}" ${ok ? '' : 'disabled'}><b>${v.name}</b><small>${ok ? v.desc : k === 'escuchar' ? 'Estas no tienen audio grabado' : 'Faltan palabras'}</small></button>`; }).join('')}</div>
<fieldset class="dir"><legend>Tarjetas y elegir</legend><div class="seg">${Object.entries(DIRS).map(([k, t]) => `<button data-a="pdir" data-v="${k}" aria-pressed="${k === dir}">${t}</button>`).join('')}</div></fieldset>` : `<div class="vacio">${Escenas.bit('macetas')}<p>${src === 'libreta' ? 'Tu libreta está vacía.' : 'Aún no has guardado ninguna palabra. En «Ver palabras» se guardan con la estrella.'}</p></div>`}</div>${api.note()}`;
  }
  const spk = x => { const t = phrase(x); return x.own ? Libreta.spk(t || x.term) : t ? api.sayBtn(t, x.pack) : ''; };
  const ex = x => { const t = phrase(x), h = x.own ? esc(t) : esc(x.q || '').replace('___', `<b>${esc(x.a[0])}</b>`); return t || spk(x) ? `<div class="ex"><p lang="en">${h}</p>${spk(x)}</div>` : ''; };
  function body(s) {
    const x = s.x, dis = s.shown ? 'disabled' : '', big = (t, l) => `<p class="pword" lang="${l}">${esc(t)}</p>`;
    const field = `<input type="text" id="p-ans" value="${esc(R.text)}" aria-label="Tu respuesta" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" ${dis}>`;
    const cls = (ok, mine) => s.shown ? (ok ? 'good' : mine ? 'bad' : '') : '';
    if (s.k === 'tarjetas') {
      const en = s.d === 'en';
      if (!s.flip) return `<button class="flip" data-a="pflip">${big(en ? x.term : x.es, en ? 'en' : 'es')}<span class="soft">Toca para darle la vuelta</span></button>`;
      return `<div class="flip back2">${big(x.term, 'en')}<p>${esc(x.es)}</p>${ex(x)}</div>`;
    }
    if (s.k === 'elegir') {
      const en = s.d === 'en';
      return `${big(en ? x.term : x.es, en ? 'en' : 'es')}<div class="opts">${s.opts.map(y => `<button class="opt ${cls(y.id === x.id, y.id === s.a)}" lang="${en ? 'es' : 'en'}" data-a="popt" data-v="${esc(y.id)}" aria-pressed="${y.id === s.a}" ${dis}>${esc(en ? y.es : y.term)}</button>`).join('')}</div>`;
    }
    if (s.k === 'escribir') return `${big(x.es, 'es')}<p class="soft">Empieza así: <span lang="en">${esc(x.term.split(' ').map(w => w[0] + '…').join(' '))}</span></p>${field}`;
    if (s.k === 'escuchar') return `<div class="two"><button class="btn alt" data-a="pplay" data-v="1">Escuchar</button><button class="btn alt" data-a="pplay" data-v="0.75">Más despacio</button></div>${s.mute ? '<p role="status"><b>No se ha podido cargar el audio.</b></p>' : ''}
${s.type ? `<p class="q" lang="en">${esc(x.q).replace('___', '<u>&emsp;&emsp;</u>')}</p>${field}` : `<div class="opts">${s.p.map(n => `<button class="opt ${cls(n === 0, n === s.a)}" lang="en" data-a="popt" data-v="${n}" aria-pressed="${n === s.a}" ${dis}>${esc(x.opts[n])}</button>`).join('')}</div>`}${s.shown ? '' : '<button class="link" data-a="pdeaf">Ahora no puedo escuchar</button>'}`;
    if (s.k === 'letras') {
      let n = 0; // los espacios, guiones y apóstrofos ya vienen puestos
      const slots = x.term.split(' ').map(w => `<span class="pw">${w.split('').map(c => { if (!/[a-z]/i.test(c)) return `<i class="sep">${esc(c)}</i>`; const i = n++, on = s.a[i]; return on === undefined ? '<i class="slot"></i>' : `<button class="slot on" lang="en" data-a="punlet" data-v="${i}" ${dis}>${esc(s.w[on])}</button>`; }).join('')}</span>`).join('');
      return `${big(x.es, 'es')}<div class="pslots" aria-label="Tu palabra">${slots}</div>${s.shown ? '' : `<div class="ptiles" aria-label="Letras">${s.p.map(i => `<button class="tl" lang="en" data-a="plet" data-v="${i}" ${s.a.includes(i) ? 'disabled' : ''}>${esc(s.w[i])}</button>`).join('')}</div>`}`;
    }
    const cell = (y, side) => { const done = s.ok.includes(y.id); return `<button class="pr ${done ? 'did' : ''} ${s.miss?.[side] === y.id ? 'miss2' : ''}" lang="${side === 'l' ? 'en' : 'es'}" data-a="ppair" data-n="${side}" data-v="${esc(y.id)}" aria-pressed="${s.sel?.[side] === y.id}" ${done ? 'disabled' : ''}>${esc(side === 'l' ? y.term : y.es)}</button>`; };
    return `<div class="pairs">${s.l.map((y, i) => cell(y, 'l') + cell(s.r[i], 'r')).join('')}</div><p class="soft" role="status">${s.miss ? 'Esas dos no van juntas.' : s.ok.length === s.xs.length ? 'Todas unidas.' : 'Toca una palabra y luego su significado.'}</p>`;
  }
  function fb(s) {
    const ok = right(s), x = s.x, typed = s.k === 'escribir' || s.type;
    return `${api.talk(`<strong>${ok ? 'Bien.' : 'No es esa.'} ${api.line(ok, R.seed + x.id)}${Liga.mas([tanto(s, x, ok)])}</strong><p><b lang="en">${esc(x.term)}</b>: ${esc(x.es)}</p>${x.why ? `<p>${esc(x.why)}</p>` : ''}${ex(x)}`, ok)}${!ok && typed && R.text.trim() ? '<button class="link" data-a="pover">Mi respuesta también es correcta</button>' : ''}${ok ? '' : api.keepBtn(x)}`;
  }
  function ronda() {
    if (!R) return elegir(); if (R.done) return fin();
    const s = cur(), n = R.steps.length, h = s.k === 'elegir' && s.d === 'es' ? HELP.elegirEs : s.k === 'escuchar' && s.type ? HELP.escucharType : HELP[s.k];
    const act = s.k === 'tarjetas' ? (s.flip ? '<div class="two"><button class="btn alt" data-a="pknow" data-v="0">No la sabía</button><button class="btn" id="main" data-a="pknow" data-v="1">La sabía</button></div>' : '<button class="btn" id="main" data-a="pflip">Dar la vuelta</button>')
      : s.k === 'parejas' ? (s.ok.length === s.xs.length ? '<button class="btn" id="main" data-a="pnext">Siguiente</button>' : '')
      : s.shown ? '<button class="btn" id="main" data-a="pnext">Siguiente</button>' : ((s.k === 'elegir' || (s.k === 'escuchar' && !s.type)) ? '' : '<button class="btn" id="main" data-a="pcheck">Comprobar</button>');
    return `<header class="bar"><div class="in"><button data-a="pquit">Salir</button><b>${esc(title(R.src))} ${R.i + 1}/${n}</b></div><div class="sea" aria-hidden="true"><i style="--from:${Math.max(0, R.i - 1) / n};--to:${R.i / n}">${Art.boat()}</i></div></header>
<div class="in stack prac"><h2>${h}</h2>${body(s)}${s.shown ? fb(s) : ''}${s.empty ? '<p role="status"><b>Responde antes de comprobar.</b></p>' : ''}${act ? `<div class="act">${act}</div>` : ''}${Avisos.btn(s.x ? s.x.id : s.xs.map(x => x.id).join(' '), () => ({ q: `${h}: ${s.x ? s.x.term : s.xs.map(x => x.term).join(', ')}`, ok: s.x ? s.x.es : '', a: s.k === 'letras' ? s.a.map(i => s.w[i]).join('') : s.k === 'escuchar' && !s.type ? s.x.opts[s.a] : s.opts ? s.opts.find(y => y.id === s.a)?.[s.d === 'en' ? 'es' : 'term'] : R.text }))}</div>${api.note()}`;
  }
  function fin() {
    const ok = R.marks.filter(m => m.ok).length, n = R.marks.length, bad = [...new Map(R.marks.filter(m => !m.ok).map(m => [m.x.id, m.x])).values()];
    return `<header class="top"><div class="in stack">${n > 2 && ok === n ? Logros.gol(R.seed) : ''}<h1>${n ? 'Ronda terminada' : 'Sin respuestas'}</h1><p class="big">${ok} de ${n}</p>${n ? `<p>${api.end(ok / n)}</p>` : ''}</div></header><div class="in">
${R.won?.length ? `<div class="won"><b>${R.won.length > 1 ? 'Logros nuevos' : 'Logro nuevo'}:</b> ${R.won.map(esc).join(', ')}</div>` : ''}
${bad.length ? `<section class="gap"><h2>Para mirar otra vez</h2><p class="soft">Vuelven en Mis fallos.</p><div class="cards">${bad.map(x => `<article class="card"><div><h3 lang="en">${esc(x.term)}</h3><p>${esc(x.es)}</p></div>${ex(x)}${api.keepBtn(x)}</article>`).join('')}</div></section>` : ''}
<div class="act"><button class="btn" data-a="pstart" data-v="${R.k}">Otra ronda</button><button class="btn alt" data-a="go" data-v="practicar">Cambiar de ejercicio</button></div></div>${api.note()}`;
  }

  /* ---------- acciones ---------- */
  const actions = {
    // Desde un nivel, un tema, las guardadas o la libreta
    prac(v) { if (v) src = v; else valid(); theme = api.themes().some(t => t.id === src) ? src : ''; api.go('practicar'); },
    pdir(v) { dir = v; Store.local.set('paquinglish-sentido', v); api.refresh(); },
    pstart(v) { begin(v); }, pquit() { api.go('practicar'); }, pnext: next, pplay(v) { play(+v); },
    pflip() { cur().flip = true; api.refresh(); $('#main')?.focus({ preventScroll: true }); },
    pknow(v) { mark(cur().x, v === '1', false); next(); },
    popt(v) { const s = cur(); s.a = s.k === 'escuchar' ? +v : v; show(); },
    pcheck() { const s = cur(); if (s.k === 'letras' ? s.a.length < s.w.length : !R.text.trim()) { s.empty = true; return api.refresh(); } s.empty = false; show(); },
    pover() { cur().over = true; api.refresh(); },
    plet(v) { const s = cur(); s.a.push(+v); s.empty = false; if (s.a.length === s.w.length) show(); else api.refresh(); }, punlet(v) { cur().a.splice(+v, 1); api.refresh(); },
    ppair(v, side) {
      const s = cur(); s.miss = null; s.sel = { ...s.sel, [side]: s.sel?.[side] === v ? undefined : v };
      const { l, r } = s.sel;
      if (l && r) { s.sel = null; if (l === r) { s.ok.push(l); mark(s.xs.find(x => x.id === l), !s.bad.includes(l), false); } else { s.miss = { l, r }; s.bad.push(l); } }
      api.refresh(); if (s.ok.length === s.xs.length) $('#main').focus({ preventScroll: true });
    },
    // Quita lo de escuchar de lo que queda de ronda y de las siguientes, hasta cerrar la app
    pdeaf() { deaf = true; Sound.stop(); const rest = R.steps.slice(R.i).map(s => s.k === 'escuchar' ? step('elegir', s.x) : s); R.steps = [...R.steps.slice(0, R.i), ...rest]; if (R.k === 'escuchar') R.k = 'elegir'; api.render(true); }
  };
  // Al salir a otra pantalla se guarda lo contestado
  function leave(v) { if (v === 'practicando') return; if (v === 'practicar') deaf = false; if (!R) return; Sound.stop(); commit(); if (!R.done && R.marks.length) api.done(); R = null; }
  function init(a) {
    api = a; const d = Store.local.get('paquinglish-sentido'); if (DIRS[d]) dir = d;
    document.addEventListener('input', e => { if (e.target.id === 'p-ans' && R) R.text = e.target.value; });
    document.addEventListener('change', e => { if (e.target.dataset.p === 'src') { src = e.target.value; api.refresh(); $('#p-src').focus({ preventScroll: true }); } });
    document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'p-ans' && !e.isComposing) { e.preventDefault(); $('#main').click(); } });
  }
  return { init, leave, actions, views: { practicar: elegir, practicando: ronda } };
})();
