/* Pantallas del examen que no son Use of English: Reading, Writing, Listening y Speaking.
   Todo sale de los exámenes de content/ (uno por nivel). La clave 'ui' de cada parte dice qué pantalla usa. Los audios están en audio/x-<id>.json y los dibujos en img/<nivel>.json, que se cargan la primera vez que hacen falta.
   'preguntas' se corrige solo. 'escrito' y 'hablado' no dan puntos: llevan modelo y lista de comprobación. */
window.Exam = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const ABC = 'ABCDEFGH', lines = t => esc(t).replace(/\n/g, '<br>'), paras = t => t.split('\n\n').map(p => `<p>${lines(p)}</p>`).join('');
  const gapline = q => esc(q).replace('___', '<u>&emsp;&emsp;</u>');
  // Dibujos: cada <img data-pic> se rellena en cuanto está cargado el archivo de su nivel
  const books = {}, book = n => { const k = n.startsWith('b1x-') ? 'b1' : n.startsWith('c1-') ? 'c1' : 'b2'; return books[k] ??= fetch(`img/${k}.json`).then(r => r.ok ? r.json() : Promise.reject()).catch(() => { delete books[k]; return {}; }); };
  const paint = () => document.querySelectorAll('img[data-pic]:not([src])').forEach(async e => { const s = (await book(e.dataset.pic))[e.dataset.pic]; if (s) e.src = 'data:image/svg+xml,' + encodeURIComponent(s); });
  new MutationObserver(paint).observe(document.body, { childList: true, subtree: true });
  let api, tab = 0, tops = {}, playing = null, seen = '';

  // Deja cada elemento con la misma forma: qs = [{ q, a, why, ev }] y una manera de contestar (ui)
  const UI = { p5: 'opts', p6: 'sents', p7: 'letters', l1: 'opts', l2: 'type', l3: 'list', l4: 'opts', s1: 'interview', s2: 'photos', s3: 'discuss', s4: 'after' };
  const CHOICE = ['opts', 'pics', 'notice'];
  function prepare(p) {
    p.ui ??= UI[p.id];
    for (const x of p.items) {
      x.marks = p.marks; x.words = p.words;
      if (x.gaps || x.key) { if (!x.sents) continue; }
      if (p.paper === 'Writing') { x.kind = 'escrito'; x.checks = p.checklists; continue; }
      if (p.paper === 'Speaking') { x.kind = 'hablado'; if (x.audio) x.pack = 'x-' + x.id; continue; }
      if (p.ui === 'notice') x.kindOf = x.kind;
      x.kind = 'preguntas'; x.ui = p.ui;
      if (x.ui === 'sents') x.qs = x.gaps.map((g, n) => ({ ...g, q: `Hueco ${n + 1}` }));
      if (x.ui === 'list') x.qs = x.speakers.map((s, n) => ({ q: `Speaker ${n + 1}`, a: s.a, why: s.why, ev: s.ev, sp: n }));
      if (x.ui === 'list2') x.qs = x.tasks.flatMap((t, k) => x.speakers.map((s, n) => ({ q: `Speaker ${n + 1}`, a: [s.a[k]], why: s.why[k], ev: s.ev[k], sp: n, task: k })));
      x.qs ??= [{ q: x.q, opts: x.imgs || x.opts, a: x.a, why: x.why, ev: x.ev }];
      if (p.paper === 'Listening') { x.pack = 'x-' + x.id; x.clips = x.speakers || [x]; x.clips.forEach(c => c.pack = x.pack); }
    }
  }
  // Pasos de una parte: qué elementos tocan y, en Speaking, cada pregunta con su tiempo
  function steps(p, ids, before) {
    const get = id => p.items.find(x => x.id === id);
    if (p.ui === 'photos') return ids.map((id, n) => ({ id, v: n && get(id).short ? 'short' : 'long' }));
    if (p.ui === 'discuss') return ids.flatMap(id => [{ id, v: 'ideas' }, { id, v: 'decide' }]);
    if (p.ui === 'after') { const twin = p.items.find(x => before.some(s => s.id === x.after)) || get(ids[0]); return twin.qs.map((_, n) => ({ id: twin.id, v: n })); }
    return ids.map(id => { const x = get(id); return { id, ...(CHOICE.includes(x.ui) && { p: x.qs.map(q => api.shuffle(q.opts.map((_, i) => i))) }) }; });
  }
  const right = (x, n, v) => { const q = x.qs[n]; if (v == null || v === '') return false; return CHOICE.includes(x.ui) ? q.opts[v] === q.a[0] : x.ui === 'letters' ? ABC[v] === q.a[0] : x.ui === 'type' ? Check.matches(v, q.a) : v === q.a[0]; };
  const hits = (x, a) => x.qs.filter((_, n) => right(x, n, a?.[n])).length;

  // Lo que se pide en cada paso de Speaking
  function talk(s, x) {
    if (s.v === 'long') return { q: x.q, secs: x.secs, model: x.model, imgs: 1 };
    if (s.v === 'short') return { q: x.short, secs: x.shortSecs, model: x.shortModel, imgs: 1 };
    if (s.v === 'ideas') return { q: x.q, secs: x.secs, ideas: 1 };
    if (s.v === 'decide') return { q: x.decide, secs: x.decideSecs, ideas: 1, lines: 1 };
    if (x.qs) return { q: x.qs[s.v].q, secs: x.secs, model: x.qs[s.v].model };
    return x;
  }
  const task = (x, S, i) => x.options ? x.options.find(o => o.id === S.pick?.[i]) : x;
  const KIND = { essay: 'Essay', article: 'Article', email: 'Email', review: 'Review', report: 'Report', letter: 'Letter', proposal: 'Proposal', story: 'Story' };

  /* ---------- hacer ---------- */
  const mark = (t, name) => `<button data-a="xtab" data-v="${t}" aria-pressed="${tab === t}">${name}</button>`;
  const short = t => t.length > 70 ? t.slice(0, 60).replace(/\s+\S*$/, '') + '…' : t;
  // Las opciones de donde se elige una letra. Con dos tareas, cada una tiene las suyas
  const listOf = (x, q) => q?.task != null ? x.tasks[q.task].opts : x.people || x.sents || x.texts || x.opts;
  const select = (n, v, list, label) => `<select id="gap-${n}" data-i="gap" data-n="${n}" aria-label="${label}"><option value=""></option>${list.map(o => `<option value="${o.k}" ${v === o.k ? 'selected' : ''}>${o.k}. ${esc(short(o.name || o.text))}</option>`).join('')}</select>`;
  function questions(x, s, a) {
    return x.qs.map((q, n) => {
      const head = `<p class="q small" lang="en">${x.qs.length > 1 ? `<b>${n + 1}.</b> ` : ''}${x.ui === 'letters' ? `${esc(x.lead)} ` : ''}${gapline(q.q)}</p>`;
      if (x.ui === 'pics') return `<div class="stack">${head}<div class="picopts">${s.p[n].map(o => `<button class="opt" data-a="opt" data-v="${o}" data-n="${n}" aria-pressed="${o === a[n]}"><img data-pic="${esc(x.imgs[o])}" alt="${esc(x.alts[o])}" width="480" height="320"></button>`).join('')}</div></div>`;
      if (x.ui === 'match') return `<div class="stack"><p class="q small" lang="en"><b>${n + 1}. ${esc(q.name)}.</b> ${esc(q.q)}</p>${select(n, a[n], x.texts, q.name)}</div>`;
      if (x.ui === 'list2') return `${q.sp ? '' : `<h3 lang="en">Task ${q.task + 1}. ${esc(x.tasks[q.task].lead)}</h3><ul class="sents" lang="en">${x.tasks[q.task].opts.map(o => `<li><b>${o.k}</b> ${esc(o.text)}</li>`).join('')}</ul>`}<div class="stack"><p class="q small" lang="en">${esc(q.q)}</p>${select(n, a[n], x.tasks[q.task].opts, `Task ${q.task + 1}, ${q.q}`)}</div>`;
      if (CHOICE.includes(x.ui)) return `<div class="stack">${head}${api.opts(q.opts, s.p[n], a[n], null, n)}</div>`;
      if (x.ui === 'letters') return `<div class="stack">${head}<div class="abcd">${api.opts(x.people.map(p => p.k), x.people.map((_, i) => i), a[n], null, n)}</div></div>`;
      if (x.ui === 'list') return `<div class="stack">${head}${select(n, a[n], x.opts, q.q)}</div>`;
      return `<div class="stack">${head}<input type="text" id="gap-${n}" data-i="gap" data-n="${n}" aria-label="Hueco ${n + 1}" value="${esc(a[n])}" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="next"></div>`;
    }).join('');
  }
  const people = x => (x.people || x.texts).map(p => `<h3 lang="en">${p.k}. ${esc(p.name)}</h3><p>${lines(p.text)}</p>`).join('');
  function reading(x, s, a) {
    if (x.ui === 'notice') return `<div class="notice ${esc(x.kindOf)}" lang="en">${paras(x.text)}</div>${questions(x, s, a)}`;
    const text = x.people || x.texts ? people(x) : x.ui === 'sents' ? paras(x.text).replace(/\[\[(\d)\]\]/g, (_, n) => `<span class="gapbox wide"><b>${n}</b>${select(n - 1, a[n - 1], x.sents, 'Hueco ' + n)}</span>`) : paras(x.text);
    const other = x.ui === 'sents' ? `<ul class="sents" lang="en">${x.sents.map(o => `<li class="${a.includes(o.k) ? 'used' : ''}"><b>${o.k}</b> ${esc(o.text)}</li>`).join('')}</ul>` : questions(x, s, a);
    return `<p class="soft">${esc(x.intro)}</p><div class="tabs">${mark(0, 'Texto')}${mark(1, x.ui === 'sents' ? (x.sents[0].text.length > 200 ? 'Párrafos' : 'Frases') : x.ui === 'match' ? 'Personas' : 'Preguntas')}</div><div class="read" data-tab="${tab}"><div class="text" lang="en">${text}</div><div class="stack side">${other}</div></div>`;
  }
  function listening(x, s, a, S, i) {
    const n = S.plays[i] || 0, on = playing?.key === S.id + i;
    const bar = on ? `<p class="live" role="status">Suena la ${playing.round}.ª vez${x.clips.length > 1 ? `. Speaker ${playing.clip + 1}` : ''}</p>` : n >= 2 ? '<p class="soft" role="status">El audio ya ha sonado dos veces.</p>' : `<p class="soft">Lee antes ${x.qs.length > 1 ? 'las preguntas' : 'la pregunta'}. El audio suena dos veces seguidas y no se puede parar.</p><button class="btn" data-a="xplay">Poner el audio</button>`;
    return `<p lang="en">${esc(x.intro)}</p><div class="audio stack">${bar}</div>${questions(x, s, a)}`;
  }
  const range = x => x.words || [140, 190];
  function writing(x, S, i) {
    const t = task(x, S, i);
    const pick = x.options ? `<div class="opts three">${x.options.map(o => `<button class="opt" data-a="xpick" data-v="${o.id}" aria-pressed="${t === o}">${KIND[o.type]}</button>`).join('')}</div>` : '';
    if (!t) return `<p>Elige qué quieres escribir. Puedes mirarlas todas antes de empezar.</p>${pick}`;
    return `${pick}<div class="task" lang="en">${paras(t.q)}${t.notes ? `<p>Write about:</p><ol>${t.notes.map(o => `<li>${esc(o)}</li>`).join('')}</ol>` : ''}</div>
<textarea id="ans" class="long" data-i="ans" lang="en" aria-label="Tu texto" autocomplete="off" autocorrect="off" spellcheck="false">${esc(S.ans[i])}</textarea><p class="soft"><span id="wc">${Check.wordCount(S.ans[i])}</span> palabras, de ${range(x).join(' a ')}</p>`;
  }
  const pics = x => `<div class="pics">${x.imgs.map((f, n) => `<img data-pic="${esc(f)}" alt="${esc(x.alts[n])}" width="480" height="320">`).join('')}</div>`;
  // Las ideas para hablar en pareja, con dibujo si lo llevan
  const drawn = x => `<div class="pics small" lang="en">${x.opts.map((o, n) => `<figure><img data-pic="${esc(x.imgs[n])}" alt="" width="480" height="320"><figcaption>${esc(o)}</figcaption></figure>`).join('')}</div>`;
  const ideas = x => `<ul class="ideas" lang="en">${x.opts.map(o => `<li>${esc(o)}</li>`).join('')}</ul>`;
  function speaking(s, x, i) {
    const t = talk(s, x);
    return `${t.imgs ? pics(x) : ''}<p class="q" lang="en">${esc(t.q)}</p>${t.ideas ? (x.imgs ? drawn(x) : ideas(x)) : ''}<p class="soft">${t.secs < 60 ? `Unos ${t.secs} segundos` : t.secs === 60 ? 'Un minuto' : `${t.secs / 60} minutos`}. Puedes pasarte: la grabación la paras tú.</p>${api.recorder(i, true)}`;
  }
  function body(i, S) {
    const s = S.steps[i], x = api.item(s.id), a = S.ans[i] || [];
    if (seen !== S.id + i) { seen = S.id + i; tab = 0; tops = {}; }
    return s.k === 'escrito' ? writing(x, S, i) : s.k === 'hablado' ? speaking(s, x, i) : x.clips ? listening(x, s, a, S, i) : reading(x, s, a);
  }
  const heading = (s, x) => s.k === 'hablado' ? (s.v === 'decide' ? 'Ahora, decide' : 'Contesta en voz alta') : s.k === 'escrito' ? 'Escribe tu texto' : x.title || (x.ui === 'notice' ? { sign: 'Un cartel', message: 'Un mensaje', email: 'Un correo', note: 'Una nota' }[x.kindOf] || 'Lee y elige' : 'Escucha y elige');

  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  // Todo el audio dos veces seguidas, como en el examen
  async function play(S, i) {
    const x = api.item(S.steps[i].id), key = S.id + i, me = playing = { key, round: 1, clip: 0 };
    for (let r = 1; r <= 2; r++) for (let c = 0; c < x.clips.length; c++) {
      if (r + c > 1) await wait(c ? 1200 : 3000);
      if (playing !== me) return;
      me.round = r; me.clip = c; api.refresh();
      const e = await api.say(x.clips[c], x.clips[c].rate);
      if (playing !== me) return;
      if (e !== 'ok') { playing = null; return api.refresh(); }
      if (c === x.clips.length - 1) S.plays[i] = r;
    }
    playing = null; api.refresh();
  }
  const stop = () => { playing = null; };

  /* ---------- corregir ---------- */
  // Marca en el texto la frase que da la respuesta, con el número de la pregunta
  const proof = (t, qs) => qs.reduce((h, [q, n]) => q.ev ? h.replace(esc(q.ev), m => `<mark>${m}<sup>${n + 1}</sup></mark>`) : h, esc(t)).split('\n\n').map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
  function said(x, n, v) {
    if (v == null || v === '') return '';
    if (x.ui === 'pics') return x.alts[v];
    if (CHOICE.includes(x.ui)) return x.qs[n].opts[v];
    if (x.ui === 'letters') return named(x, ABC[v]);
    return x.ui === 'type' ? v : named(x, v, x.qs[n]);
  }
  const named = (x, k, q) => { const o = listOf(x, q).find(o => o.k === k); return o.name ? `${k}, ${o.name}` : `${k}. ${o.text}`; };
  const good = (x, n) => { const a = x.qs[n].a[0]; return x.ui === 'pics' ? x.alts[x.imgs.indexOf(a)] : CHOICE.includes(x.ui) ? a : x.ui === 'type' ? Check.expand(a)[0] : named(x, a, x.qs[n]); };
  function corrected(x, a = []) {
    const all = x.qs.map((q, n) => [q, n]);
    const rows = all.map(([q, n]) => { const ok = right(x, n, a[n]), mine = said(x, n, a[n]);
      return `<div class="fix ${ok ? 'ok' : ''}"><b>${n + 1}</b><div>${x.ui === 'sents' ? '' : `<p lang="en">${q.task != null ? `Task ${q.task + 1}. ` : ''}${q.name ? `<b>${esc(q.name)}.</b> ` : ''}${gapline(q.q)}</p>`}${x.ui === 'pics' ? `<img class="right" data-pic="${esc(q.a[0])}" alt="" width="480" height="320">` : ''}<p lang="${x.ui === 'pics' ? 'es' : 'en'}">${ok ? `<ins>${esc(mine)}</ins>` : `${mine ? `<s>${esc(mine)}</s>` : '<i lang="es">En blanco</i>'} <ins>${esc(good(x, n))}</ins>`}</p><p class="soft">${esc(q.why)}</p></div></div>`; }).join('');
    const text = x.clips ? x.clips.map((c, k) => `${x.speakers ? `<h3>Speaker ${k + 1}</h3>` : ''}${c.lines.map(l => proof(l[1], x.speakers ? all.filter(([q]) => q.sp === k) : all)).join('')}<button class="btn alt" data-a="xsay" data-v="${x.id}" data-n="${k}">Escuchar</button>`).join('')
      : x.people || x.texts ? (x.people || x.texts).map(p => `<h3>${p.k}. ${esc(p.name)}</h3>${proof(p.text, all.filter(([q]) => q.a[0] === p.k))}`).join('')
      : x.sents ? paras(x.text).replace(/\[\[(\d)\]\]/g, (_, n) => `<mark>${esc(x.sents.find(o => o.k === x.gaps[n - 1].a[0]).text)}<sup>${n}</sup></mark>`) : proof(x.text, all);
    return `<h3 lang="en">${esc(x.title || x.intro || heading({ k: x.kind }, x))}</h3>${rows}${[x.extra || []].flat().map(e => `<p class="soft">Sobraba la ${e.k}. ${esc(e.why)}</p>`).join('')}<details><summary>${x.clips ? 'Escuchar otra vez y leer la transcripción' : 'Ver en el texto dónde estaba'}</summary><div class="stack" lang="en">${text}</div></details>`;
  }
  const checks = (list, i, S) => `<div class="checks"><b>Márcalo si lo cumples</b>${list.map((c, n) => `<label><input type="checkbox" id="k-${i}-${n}" data-c="self" data-n="${i}" value="${n}" ${S.self[i]?.[n] ? 'checked' : ''}><span>${esc(c)}</span></label>`).join('')}</div>`;
  function written(x, i, S) {
    const t = task(x, S, i), mine = String(S.ans[i] || '').trim(), n = Check.wordCount(mine), [lo, hi] = range(x);
    if (!t) return '<p>No elegiste ninguna propuesta.</p>';
    return `<div class="task" lang="en">${paras(t.q)}</div>${mine ? `<h3>Tu texto</h3><p class="model" lang="en">${lines(mine)}</p><p class="soft">${n} palabras.${n < lo ? ` Te quedas corto: se piden al menos ${lo}.` : n > hi ? ` Te pasas: el máximo es ${hi}.` : ''}</p><button class="btn alt" data-a="copy" data-v="${i}">Copiar mi texto</button>${checks(x.checks[t.type], i, S)}` : '<p>No escribiste nada.</p>'}<details><summary>Ver texto modelo</summary><div class="stack model" lang="en">${paras(t.model)}</div></details>`;
  }
  function spoken(p, S) {
    const mine = S.steps.map((s, i) => [s, i]).filter(([s]) => s.b === p.id);
    return mine.map(([s, i]) => { const x = api.item(s.id), t = talk(s, x);
      return `<div class="spoke stack">${t.imgs ? pics(x) : ''}<p lang="en"><b>${esc(t.q)}</b></p>${S.recs?.[i] ? `<button class="btn alt" data-a="mine" data-v="${i}">Mi grabación</button>` : '<p class="soft">Sin grabar.</p>'}${t.model ? `<details><summary>Ver respuesta modelo</summary><p class="model" lang="en">${esc(t.model)}</p></details>` : ''}${t.lines ? `<details><summary>Ver un ejemplo de conversación</summary><div class="stack" lang="en">${x.audio ? `<button class="btn alt" data-a="sayid" data-v="${x.id}">Escuchar</button>` : ''}${x.lines.map(l => `<p><b>${l[0]}</b> ${esc(l[1])}</p>`).join('')}</div></details>` : ''}</div>`; }).join('') + checks(p.checklist, mine[0][1], S);
  }
  const result = (p, S) => p.paper === 'Speaking' ? spoken(p, S) : S.steps.map((s, i) => s.b !== p.id ? '' : s.k === 'escrito' ? written(api.item(s.id), i, S) : corrected(api.item(s.id), S.ans[i])).join('');

  const actions = {
    xtab(v) { const y = scrollY; tops[tab] = y; tab = +v; api.refresh(); scrollTo(0, tops[tab] ?? Math.min(y, document.querySelector('.tabs').offsetTop - 90)); },
    xplay() { api.play(); },
    xpick(v) { api.pick(v); },
    xsay(v, n) { const c = api.item(v).clips[+n]; api.say(c, c.rate); }
  };
  return { KIND, proof, task, init: a => { api = a; }, prepare, steps, hits, right, body, heading, play, stop, result, actions, secs: (s, x) => talk(s, x).secs, is: k => ['preguntas', 'escrito', 'hablado'].includes(k) };
})();
