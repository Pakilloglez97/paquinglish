/* El chat de William y Loli: un mensaje al día.
   William cuenta su último lío y conversáis: cuatro turnos, dos de contestar en buen inglés y dos de aconsejarle, que deciden cuál de los cuatro finales sale (days con long: 1). Loli, que está aprendiendo, escribe con dos fallos y tú los corriges.
   Los días están en content/chat.json y sus voces en audio/<id>.json; el formato, en contenido-chat/GUIA.md.
   Store.state.chat = { n: cuántos se han terminado, seen: { id: día en que se terminó }, day: { d, t, id, a, done } }. No se repite ninguno hasta haberlos visto todos. */
window.Chat = (() => {
  const LEVELS = ['B1', 'B2', 'C1'], NAME = { nigel: 'William', loli: 'Loli' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const $ = s => document.querySelector(s), plain = t => t.replace(/\[\[|\]\]/g, '');
  let api, drawn = 0, DAYS = [], word = '', ask = false, msg = '', text = '', fresh = -1, run = 0, kept = '';
  const C = () => { const c = Store.state.chat ??= {}; c.seen ??= {}; return c; };
  const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
  const of = lv => DAYS.filter(x => x.level === lv);
  // Si un nivel aún no tiene mensajes, vale el más cercano que los tenga
  const level = () => { const lv = api.level(), i = LEVELS.indexOf(lv); return [lv, ...LEVELS.filter(l => l !== lv).sort((a, b) => Math.abs(LEVELS.indexOf(a) - i) - Math.abs(LEVELS.indexOf(b) - i))].find(l => of(l).length); };

  /* ---------- a quién le toca escribir ---------- */
  // Dos de William y uno de Loli. Van en orden, y los de Loli se adelantan si su tema está en Mis fallos
  // Cada día uno distinto, aunque el de ayer se quedara sin contestar: ese vuelve cuando se acaban los nuevos.
  // Los que ya han asomado en este móvil se apuntan aparte: { d: hoy, lv: { B1: el de hoy }, past: { id: día en que asomó } }
  // Los domingos, si el nivel los tiene, toca partido: William desde la grada. Esos días no cuentan para el turno de Loli
  const sunday = () => (today() + 4) % 7 === 0, games = () => DAYS.filter(x => x.match && C().seen[x.id]).length;
  const KEY = 'paquinglish-chat';
  function choose() {
    const lv = level(), game = sunday() && of(lv).some(x => x.match), all = of(lv).filter(x => !!x.match === game), seen = C().seen, m = Store.local.get(KEY) || {}, past = m.past ??= {}, day = C().day;
    if (m.d !== today()) { m.d = today(); m.lv = {}; }
    const same = all.find(x => x.id === m.lv[lv]); if (same && !seen[same.id]) return same;
    if (day && day.d < today() && !day.done) past[day.id] ??= day.d;
    const left0 = all.filter(x => past[x.id] && past[x.id] < today() && !seen[x.id]), x = pick(all, seen, past, (Math.max(0, (C().n || 0) - games()) + left0.length) % 3);
    m.lv[lv] = x.id; past[x.id] = today(); Store.local.set(KEY, m); return x;
  }
  function pick(all, seen, past, turn) {
    let left = all.filter(x => !seen[x.id]);
    // Vistos todos, vuelve a empezar por la mitad más antigua
    if (!left.length) left = [...all].sort((a, b) => seen[a.id] - seen[b.id]).slice(0, Math.ceil(all.length / 2));
    const unseen = left.filter(x => !past[x.id]); left = unseen.length ? unseen : [...left].sort((a, b) => (past[a.id] || 0) - (past[b.id] || 0));
    const mine = left.filter(x => x.who === (turn === 2 ? 'loli' : 'nigel')), from = mine.length ? mine : left, weak = new Set(api.due());
    return from.find(x => x.fixes?.some(f => weak.has(f.topic))) || from[0];
  }
  // El de hoy se queda fijo al abrirlo. Uno sin empezar cambia si cambias de nivel
  function now() {
    const c = C().day, x = c?.d === today() && DAYS.find(x => x.id === c.id);
    return x && (c.done || c.a.length || x.level === level()) ? x : choose();
  }
  const state = x => { const c = C().day; return c?.d === today() && c.id === x.id ? c : null; };
  function open(x) { return state(x) || (C().day = { d: today(), t: Date.now(), id: x.id, a: [], done: 0 }); }

  /* ---------- los mensajes de Loli ---------- */
  // Cada fallo, con el mensaje en que está
  const holes = x => x.msgs.flatMap((m, i) => /\{(.+?)\}/.test(m) ? [i] : []);
  const swap = (m, w) => m.replace(/\{(.+?)\}/, () => w);
  const fixed = (x, i) => { const n = holes(x).indexOf(i); return n < 0 ? x.msgs[i] : swap(x.msgs[i], x.fixes[n].a[0]); };
  const right = (x, n, v) => { const f = x.fixes[n], m = x.msgs[holes(x)[n]]; return Check.matches(v, forms([...f.a, ...f.a.map(w => swap(m, w))])); };
  // Check compara lo escrito con 'd ya deshecho, así que cada respuesta va también con had o would entero
  const full = t => t.replace(/'d\b(?=\s+(?:(?:never|already|always|just|only|still|not|also|really)\s+)*([a-z]+))/gi, (_, w) => /^(better|been|gone|done|seen|known|had|made|said|told|taken|lost|left|got|found|forgotten|\w+ed)$/i.test(w) ? ' had' : ' would');
  const forms = list => [...new Set(list.flatMap(t => [t, full(t)]))];
  // Cada fallo es también un ejercicio de corregir la frase, para que vuelva en Mis fallos
  const items = [];
  function register() {
    for (const x of DAYS) x.fixes?.forEach((f, n) => {
      const s = x.msgs[holes(x)[n]].split(/(?<=[.?!])\s+/).find(s => s.includes('{'));
      const e = { id: `${x.id}-${n + 1}`, kind: 'fix', q: s.replace(/[{}]/g, ''), a: forms(f.a.map(w => swap(s, w))), why: f.why, topic: api.topic(f.topic) };
      items.push([e, f.a.map(w => swap(s, w)), swap(s, f.wrong)]); api.add(e);
    });
  }

  /* ---------- piezas de la pantalla ---------- */
  const spk = (t, who) => `<button class="spk" data-a="chsay" data-v="${esc(t)}" aria-label="Escuchar a ${NAME[who]}: ${esc(t)}">${api.spk}</button>`;
  const bubble = (who, html, say, n) => `<div class="msg ${who} ${n >= fresh && fresh >= 0 ? 'new' : ''}" style="--n:${Math.max(0, n - fresh)}" ${say ? `data-say="${esc(say)}"` : ''}>${Art.face(who)}<div class="bubble"><small>${NAME[who]}</small><div class="line"><p lang="en">${html}</p>${say ? spk(say, who) : ''}</div></div></div>`;
  const you = (t, n) => `<div class="msg you ${n >= fresh && fresh >= 0 ? 'new' : ''}" style="--n:${Math.max(0, n - fresh)}"><span class="bubble" lang="en">${esc(t)}</span></div>`;
  function marked(x, m) {
    return esc(m).replace(/\[\[(.+?)\]\]/g, (_, t) => `<span class="mk" role="button" tabindex="0" data-a="chword" data-v="${t}" aria-expanded="${word === t}">${t}</span>`);
  }
  const meaning = x => {
    if (x.long) { const w = x.words.find(w => w.in === word); return w ? `<p class="mean" role="status"><b lang="en">${esc(w.term)}</b> ${esc(w.es)}</p>` : ''; }
    const all = x.msgs.flatMap(m => [...m.matchAll(/\[\[(.+?)\]\]/g)].map(r => esc(r[1]))), i = all.indexOf(esc(word));
    return i < 0 ? '' : `<p class="mean" role="status"><b lang="en">${esc(x.words[i].term)}</b> ${esc(x.words[i].es)}</p>`;
  };
  const wrong = (x, q, a, ok) => Avisos.btn(x.id, () => ({ q, a, ok }));

  /* ---------- las conversaciones largas ---------- */
  // s.a = [qué se contesta, qué se le aconseja, qué se contesta, cómo acaba]
  const TURNS = 4, path = (x, s) => x.ways[s.a[1]], ending = (x, s) => path(x, s).ends[s.a[3]];
  const options = (x, k, s) => k === 0 ? x.r : k === 1 ? x.opts.map(t => ({ t })) : k === 2 ? path(x, s).r : path(x, s).ends;
  // Lo que escribe William después de cada turno
  const after = (x, s, k) => k === 0 ? [x.r[s.a[0]].back, x.then] : k === 1 ? path(x, s).m : k === 2 ? [path(x, s).r[s.a[2]].back, path(x, s).then] : [ending(x, s).m, ending(x, s).loli];
  const told = (x, s) => [...x.msgs, ...s.a.flatMap((_, k) => after(x, s, k))];
  // La buena no sale siempre en el mismo sitio, pero en cada conversación el orden no cambia
  const mix = (list, seed) => { const n = [...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7); return list.map((_, i) => (i + n) % list.length); };
  function larga(x, s) {
    let n = 0; const k = s.a.length, out = [], said = (m, who = 'nigel') => out.push(bubble(who, marked(x, m), plain(m), n++) + (word && m.includes(`[[${word}]]`) ? meaning(x) : ''));
    x.msgs.forEach(m => said(m));
    s.a.forEach((v, j) => {
      const all = options(x, j, s), r = all[v]; out.push(you(r.t, n++));
      if (r.note) { const best = all.find(r => r.ok === 2); out.push(`<p class="aside ${r.ok ? 'ok' : ''}">${esc(r.note)}${r.ok < 2 ? `<br>Lo mejor aquí: <b lang="en">${esc(best.t)}</b>` : ''}</p>`); }
      after(x, s, j).forEach((m, i) => said(m, j === 3 && i ? 'loli' : 'nigel'));
    });
    const chat = `<div class="chat">${out.join('')}</div>`;
    if (k < TURNS) {
      const list = options(x, k, s), tip = k % 2;
      return `${chat}<section class="gap stack" id="turn"><h2>${tip ? '¿Qué le aconsejas?' : '¿Qué le contestas?'}</h2>${tip ? `<p class="soft">${k === 1 ? 'Las dos están bien dichas. Lo que elijas cambia lo que pasa.' : 'De esto depende cómo acaba.'}</p>` : ''}<div class="opts" lang="en">${mix(list, x.id + k).map(i => `<button class="opt" data-a="chturn" data-v="${k}-${i}">${esc(list[i].t)}</button>`).join('')}</div></section>`;
    }
    const mine = took(x, s), good = [0, 2].map(j => options(x, j, s));
    return `${chat}<section class="rule"><h2>${esc(ending(x, s).name)}</h2><p class="soft">Es uno de los cuatro finales de este lío. Con otros consejos habría acabado de otra manera.</p></section>
<section class="rule"><h2>Te llevas</h2><div>${mine.map(w => `<div class="err"><b lang="en">${esc(w.term)}</b><span>${esc(w.es)}</span></div>`).join('')}</div>
${mine.every(w => api.noted(w.term)) ? '<p class="soft" role="status">Están en Mi libreta.</p>' : '<button class="link" data-a="chkeep">Guardar en Mi libreta</button>'}</section>${end(x, told(x, s).map(plain).join(' '), s.a.map((v, j) => options(x, j, s)[v].t).join(' / '), good.map(l => l.find(r => r.ok === 2).t).join(' / '))}`;
  }
  // Las expresiones que han salido por el camino elegido
  const took = (x, s) => { const all = told(x, s).join(' '); return x.words.filter(w => all.includes(`[[${w.in}]]`)); };

  function nigel(x, s) {
    if (x.long) return larga(x, s);
    const n = x.msgs.length, p = s.a[0], r = x.replies[p], order = [0, 1, 2].map(i => (i + x.id.length + +x.id.slice(-2)) % 3);
    const chat = x.msgs.map((m, i) => bubble('nigel', marked(x, m), plain(m), i) + (word && m.includes(`[[${word}]]`) ? meaning(x) : '')).join('');
    if (!r) return `<div class="chat">${chat}</div><section class="gap stack" id="turn"><h2>¿Qué le contestas?</h2><div class="opts" lang="en">${order.map(i => `<button class="opt" data-a="chpick" data-v="${i}">${esc(x.replies[i].t)}</button>`).join('')}</div></section>`;
    const best = x.replies.find(r => r.ok === 2);
    return `<div class="chat">${chat}${you(r.t, n)}<p class="aside ${r.ok ? 'ok' : ''}">${esc(r.note)}</p>
${bubble('nigel', esc(r.back), r.back, n + 1)}${x.close.map(([w, t], i) => bubble(w, esc(t), t, n + 2 + i)).join('')}</div>
${r.ok < 2 ? `<section class="rule"><h2>Lo mejor aquí</h2><p lang="en"><b>${esc(best.t)}</b></p><p class="soft">${esc(best.note)}</p></section>` : ''}
<section class="rule"><h2>Te llevas</h2><div>${x.words.map(w => `<div class="err"><b lang="en">${esc(w.term)}</b><span>${esc(w.es)}</span></div>`).join('')}</div>
${x.words.every(w => api.noted(w.term)) ? '<p class="soft" role="status">Están en Mi libreta.</p>' : '<button class="link" data-a="chkeep">Guardar en Mi libreta</button>'}</section>${end(x, x.msgs.map(plain).join(' '), r.t, best.t)}`;
  }

  function loli(x, s) {
    const h = holes(x), k = s.a.length, f = x.fixes[k], n = x.msgs.length;
    const chat = x.msgs.map((m, i) => {
      const j = h.indexOf(i);
      if (j < 0) return bubble('loli', esc(m), m, i);
      const [a, w, b] = /^(.*?)\{(.+?)\}(.*)$/s.exec(m).slice(1).map(esc);
      if (j >= k) return bubble('loli', `${a}<mark class="${j === k ? 'cur' : ''}">${w}</mark>${b}`, '', i);
      return bubble('loli', `${a}<s>${w}</s> <b>${esc(x.fixes[j].a[0])}</b>${b}`, fixed(x, i), i) + `<p class="aside ${s.a[j].ok ? 'ok' : ''}">${s.a[j].ok ? 'Bien corregido.' + Liga.gano(`${x.id}-${j + 1}`) : `Tú: <span lang="en">${esc(s.a[j].v)}</span>.`} ${esc(x.fixes[j].why)}</p>`;
    }).join('');
    if (!f) return `<div class="chat">${chat}${x.close.map(([w, t], i) => bubble(w, esc(t), t, n + i)).join('')}</div>${end(x, x.msgs.join(' ').replace(/[{}]/g, ''), s.a.map(a => a.v).join(' / '), x.fixes.map(f => f.a[0]).join(' / '))}`;
    const opts = [f.a[0], ...f.bad], order = [0, 1, 2].map(i => (i + k + +x.id.slice(-2)) % 3), pick = x.level === 'B1' || ask;
    return `<div class="chat">${chat}</div><section class="gap stack" id="turn"><h2>¿Cómo se dice bien?</h2>
<p class="wrongbit" lang="en"><mark class="cur">${esc(f.wrong)}</mark></p>
${pick ? `<div class="opts" lang="en">${order.map(i => `<button class="opt" data-a="chfix" data-v="${esc(opts[i])}">${esc(opts[i])}</button>`).join('')}</div>`
      : `<input type="text" id="ch-t" lang="en" value="${esc(text)}" aria-label="Escribe el trozo corregido" placeholder="Escribe solo ese trozo, bien" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">${msg ? `<p class="soft" role="status">${msg}</p>` : ''}
<button class="btn" data-a="chcheck">Corregir</button><button class="link" data-a="chask">Prefiero elegir entre tres</button>`}</section>`;
  }
  const end = (x, q, a, ok) => `<section class="gap stack">${kept ? `<p role="status"><b>Logro nuevo:</b> ${esc(kept)}</p>` : ''}<p>Mañana te escriben otra vez.</p><button class="btn" data-a="go" data-v="inicio">Volver a Hoy</button>${wrong(x, q, a, ok)}</section>`;

  function view() {
    const x = now(), s = open(x), lv = level(); Sound.load(x.id);
    return `${api.head(s.done ? `<span>${esc(x.title)}</span>` : `${NAME[x.who]} te ha escrito`, x.who === 'nigel' ? (s.done ? (x.match ? 'Domingo de partido' : 'El último lío de William') : `${x.match ? 'Está en la grada de La Rosaleda. ' : ''}Toca lo marcado para ver qué significa.`) : (s.done ? 'Corregido por ti' : 'Loli está aprendiendo, como tú. Échale una mano con lo marcado.'))}
<div class="in chatday">${x.who === 'nigel' ? nigel(x, s) : loli(x, s)}
${!s.done && !s.a.length && LEVELS.filter(l => of(l).length).length > 1 ? `<div class="seg three gap" role="group" aria-label="Nivel">${LEVELS.filter(l => of(l).length).map(l => `<button data-a="chlevel" data-v="${l}" aria-pressed="${l === lv}">${l}</button>`).join('')}</div>` : ''}</div>${api.note()}`;
  }
  // En Inicio, una sola fila pequeña
  function card() {
    if (!DAYS.length) return '';
    const x = now(), s = state(x), done = s?.done, half = x.long && s?.a.length && !done, first = plain(half ? told(x, s).at(-1) : x.msgs[0]).replace(/[{}]/g, ''); drawn = today();
    return `<button class="chrow ${done ? 'did' : ''}" data-a="go" data-v="chat">${Art.face(x.who)}<span><b>${done ? esc(x.title) : half ? 'William espera tu respuesta' : `${NAME[x.who]} te ha escrito`}</b><small ${done ? '' : 'class="peek" lang="en"'}>${done ? 'Leído. Mañana, otro mensaje' : esc(first)}</small></span>${done ? '' : '<i aria-hidden="true">1</i>'}</button>`;
  }

  /* ---------- acciones ---------- */
  const stop = () => { run++; Sound.stop(); };
  // Suenan seguidos los mensajes que acaban de llegar
  async function speak(lines, x) { stop(); const me = ++run; for (const t of lines) { if (me !== run || await Sound.say({ text: t, pack: x.id }) !== 'ok') return; } }
  function show(from, top) {
    const y = scrollY; fresh = from; api.render(false); fresh = -1; scrollTo(0, y);
    // En las largas se ve arriba lo que acabas de contestar, y debajo lo que llega
    if (top) { document.querySelector('.chatday .msg.new')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    const e = $('#turn') || document.querySelectorAll('.chatday .msg.new')[0]; e?.scrollIntoView({ block: e.id ? 'end' : 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  function finish(x, s) { if (s.a.length === 1 && !x.long) Uso.start('chat', x.level, x.id); Uso.end(Uso.token('chat', x.level, x.id)); s.done = 1; s.t = Date.now(); C().seen[x.id] = today(); C().n = (C().n || 0) + 1; if (x.who === 'loli' && s.a.every(a => a.ok)) Store.state.n.loli = (Store.state.n.loli || 0) + 1; kept = api.done().join(', '); }
  function answer(v) {
    const x = now(), s = open(x), n = s.a.length, ok = right(x, n, v); if (s.done) return;
    s.a.push({ v, ok: ok ? 1 : 0 }); text = msg = ''; ask = false; Liga.hit(`${x.id}-${n + 1}`, ok ? 3 : 0); api.mark(`${x.id}-${n + 1}`, ok, x.fixes[n].topic);
    const last = s.a.length === x.fixes.length; if (s.a.length === 1 && !last) Uso.start('chat', x.level, x.id); if (last) finish(x, s); Store.save();
    show(last ? x.msgs.length : -1); speak([fixed(x, holes(x)[n]), ...(last ? x.close.map(c => c[1]) : [])], x);
  }
  const actions = {
    chsay(v) { stop(); api.play({ text: v, pack: now().id }); },
    chword(v) { word = word === v ? '' : v; api.refresh(); },
    chpick(v) { const x = now(), s = open(x); if (s.done) return; s.a = [+v]; word = ''; const r = x.replies[v]; api.score(r.ok / 2); finish(x, s); Store.save(); show(x.msgs.length); speak([r.back, ...x.close.map(c => c[1])], x); },
    chturn(v) {
      const x = now(), s = open(x), [k, i] = v.split('-').map(Number); if (s.done || s.a.length !== k) return;
      const from = told(x, s).length + k, r = options(x, k, s)[i]; if (!k) Uso.start('chat', x.level, x.id);
      s.a.push(i); s.t = Date.now(); word = ''; if (r.note) api.score(r.ok / 2); if (s.a.length === TURNS) finish(x, s); Store.save();
      show(from, 1); speak(after(x, s, k).map(plain), x);
    },
    chfix: answer,
    chcheck() { const v = $('#ch-t').value.trim(); if (!v) { msg = 'Escribe el trozo corregido.'; api.refresh(); $('#ch-t').focus(); return; } answer(v); },
    chask() { ask = true; msg = ''; api.refresh(); },
    chkeep() { const x = now(); if (x.long) { const s = open(x), all = told(x, s); took(x, s).forEach(w => { if (!api.noted(w.term)) api.keep(w.term, w.es, plain(all.find(m => m.includes(`[[${w.in}]]`)))); }); api.refresh(); return; } x.words.forEach((w, i) => { if (!api.noted(w.term)) api.keep(w.term, w.es, plain(x.msgs.find(m => m.includes([...x.msgs.join(' ').matchAll(/\[\[(.+?)\]\]/g)][i][0])))); }); api.refresh(); },
    chlevel(v) { api.setLevel(v); word = text = msg = ''; ask = false; stop(); api.render(true); }
  };
  // Si la app se quedó abierta de un día para otro, al volver sale el mensaje nuevo
  const wake = () => { if (!document.hidden && drawn && drawn !== today() && api?.view() === 'inicio') api.refresh(); };
  document.addEventListener('visibilitychange', wake); setInterval(wake, 6e4);
  document.addEventListener('input', e => { if (e.target.id === 'ch-t') text = e.target.value; });
  document.addEventListener('keydown', e => {
    if (['Enter', ' '].includes(e.key) && e.target.classList?.contains('mk')) { e.preventDefault(); actions.chword(e.target.dataset.v); return; }
    if (e.key === 'Enter' && e.target.id === 'ch-t' && !e.isComposing) { e.preventDefault(); actions.chcheck(); }
  });
  // Al juntar dos móviles: lo visto en cualquiera, y del día de hoy el que esté terminado
  function merge(a = {}, b = {}) {
    const seen = { ...a.seen }; for (const k in b.seen) seen[k] = Math.max(seen[k] || 0, b.seen[k]);
    const day = !a.day || !b.day ? a.day || b.day : a.day.d !== b.day.d ? (a.day.d > b.day.d ? a.day : b.day) : a.day.done !== b.day.done ? (a.day.done ? a.day : b.day) : a.day.t > b.day.t ? a.day : b.day;
    return { seen, n: Math.max(a.n || 0, b.n || 0), ...(day && { day }) };
  }
  return { views: { chat: view }, actions, card, merge, leave(v) { run++; word = text = msg = kept = ''; ask = false; }, load(d) { DAYS = d?.days || []; }, init(a) { api = a; register(); }, test: { choose, now, days: () => DAYS, right, full, items: () => items, topic: id => api.topic(id) } };
})();
