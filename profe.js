/* Preparar la clase con el profesor: el resumen para mandarle, las dudas, sus correcciones y preguntas para hablar.
   Todo sale de reglas y de lo que ya está guardado, sin IA. En Store.state:
   semana: por ejercicio, [segundos de la última vez, aciertos, fallos], de los últimos 15 días
   dudas: {id, t, at, item, q, a, ok, note, done}; al borrar queda {id, t, at, del: 1}
   correg: frases corregidas por el profesor que has elegido repasar, {id, t, at, text, bad, good}
   hablar: las preguntas que tienes ahora, {ids}. La corrección entera va en el propio texto, en textos[].fix */
window.Profe = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), $ = s => document.querySelector(s);
  const DAY = 864e5, uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6), st = () => Store.state, many = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const live = k => (st()[k] || []).filter(x => !x.del).sort((a, b) => b.at - a.at), drop = (k, id) => st()[k] = st()[k].map(x => x.id === id ? { id, at: x.at, t: Date.now(), del: 1 } : x);
  const date = t => new Date(t).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'long' });
  const ASK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 4h14v9H9l-4 4v-4H3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  let api, bank = null, failed = false, box, now = null, sure = '', cor = null, draft = null, off = new Set(['hablar']), free = '', lang = 'es'; const drafts = new Map();

  /* ---------- lo que has hecho desde la última clase ---------- */
  const KEEP = 15 * DAY, MAX = 500;
  function log(id, ok) {
    const s = st().semana ??= {}, t = Math.round(Date.now() / 1000), o = s[id] && (t - s[id][0]) * 1000 < 7 * DAY ? s[id] : [0, 0, 0];
    s[id] = [t, o[1] + (ok ? 1 : 0), o[2] + (ok ? 0 : 1)]; st().semana = trim(s);
  }
  const trim = s => { const l = Object.entries(s).filter(([, v]) => Date.now() - v[0] * 1000 < KEEP); return Object.fromEntries(l.length > MAX ? l.sort((a, b) => b[1][0] - a[1][0]).slice(0, MAX) : l); };
  const merge = (a = {}, b = {}) => { const o = { ...a }; for (const k in b) if (!o[k] || b[k][0] >= o[k][0]) o[k] = b[k]; return trim(o); };
  // Desde la última clase apuntada antes de hoy. Si no hay o queda lejos, los últimos 7 días
  function since() { const d = new Date(); d.setHours(0, 0, 0, 0); const c = live('clases').find(c => c.at < +d); return c && Date.now() - c.at < 14 * DAY ? { at: c.at, cls: true } : { at: Date.now() - 7 * DAY, cls: false }; }
  function week() {
    const from = since(), rows = new Map(Object.entries(st().semana || {}).filter(([, v]) => v[0] * 1000 >= from.at).map(([id, v]) => [id, { ok: v[1], bad: v[2] }]));
    // Los fallos de antes de existir este registro están en los repasos
    for (const [id, r] of Object.entries(st().review)) if (r.step === 0 && r.due && r.at >= from.at && !rows.has(id) && !id.startsWith('mc-')) rows.set(id, { ok: 0, bad: 1 });
    const T = new Map(), V = new Map(), words = [], hear = new Set(), talk = new Set();
    for (const [id, r] of rows) {
      const x = api.item(id); if (!x) continue;
      if (x.kind === 'vocab' && x.theme) { const v = V.get(x.theme) || { n: 0, bad: 0 }; v.n++; v.bad += r.bad; V.set(x.theme, v); words.push({ x, ...r }); }
      else if (x.topic?.grammar?.includes(x)) { const v = T.get(x.topic) || { n: 0, bad: 0, ex: null, most: 0 }; v.n += r.ok + r.bad; v.bad += r.bad; if (r.bad > v.most) { v.most = r.bad; v.ex = x; } T.set(x.topic, v); }
      else if (x.kind === 'audios') hear.add(id); else if (['repeat', 'talk'].includes(x.kind)) talk.add(id);
    }
    const d0 = new Date(from.at); d0.setHours(0, 0, 0, 0);
    const days = Object.keys(st().days).filter(k => { const [y, m, d] = k.split('-'); return new Date(y, m - 1, d) >= d0; }).length;
    const by = m => [...m].sort((a, b) => b[1].n - a[1].n);
    return { from, days, topics: by(T), themes: by(V), words, hear: hear.size, talk: talk.size, texts: live('textos').filter(t => t.at >= from.at).length,
      exams: Object.entries(st().exams || {}).filter(([, e]) => e.at >= from.at),
      hard: [...T].filter(([, v]) => v.bad > 1 || v.bad / v.n >= .5).sort((a, b) => b[1].bad - a[1].bad).slice(0, 3), lost: words.filter(w => w.bad).sort((a, b) => b.bad - a.bad).slice(0, 8).map(w => w.x) };
  }

  /* ---------- el resumen ---------- */
  const L = {
    es: { hi: 'Hola, te paso lo mío para la clase.', did: 'Lo que he hecho', days: n => many(n, 'día', 'días') + ' de práctica', gr: 'Gramática', vo: 'Vocabulario', w: n => many(n, 'palabra', 'palabras'), hear: n => many(n, 'audio', 'audios') + ' de listening', talk: n => many(n, 'ejercicio', 'ejercicios') + ' de speaking', texts: n => many(n, 'texto escrito', 'textos escritos'), exam: 'Examen', hard: 'Lo que más me cuesta', bad: (b, n) => `${many(b, 'fallo', 'fallos')} de ${n}`, eg: 'Por ejemplo', words: 'Palabras que se me resisten', ask: 'Dudas', mine: 'Yo puse', ok: 'La app dice', text: 'Texto para corregir', task: 'Enunciado', talkq: 'Preguntas para hablar', use: 'Usando' },
    en: { hi: "Hi, here's my part for the class.", did: "What I've done", days: n => many(n, 'day', 'days') + ' of practice', gr: 'Grammar', vo: 'Vocabulary', w: n => many(n, 'word', 'words'), hear: n => many(n, 'listening', 'listenings'), talk: n => many(n, 'speaking exercise', 'speaking exercises'), texts: n => many(n, 'text', 'texts') + ' written', exam: 'Exam', hard: 'What I find hardest', bad: (b, n) => `${many(b, 'mistake', 'mistakes')} out of ${n}`, eg: 'For example', words: "Words I can't remember", ask: 'Questions', mine: 'I put', ok: 'The app says', text: 'Text to correct', task: 'Task', talkq: 'Conversation questions', use: 'Using' }
  };
  // La frase entera y bien dicha, para que el profesor vea de qué va el fallo
  function right(x) {
    const a = x.kind === 'choice' ? x.opts[x.a] : Array.isArray(x.a) && typeof x.a[0] === 'string' ? Check.expand(x.a[0])[0] : ''; if (!a) return '';
    return x.q?.includes('___') ? x.q.replace('___', a).replace(/\s*\([^)]*\)\s*$/, '') : (x.stem ? x.stem + ' ' : '') + a;
  }
  const dudas = () => live('dudas').filter(d => !d.done), texts = () => live('textos').filter(t => !t.seen);
  function parts() {
    const w = week(), h = hablar(), did = [w.days && many(w.days, 'día', 'días'), w.topics.length && many(w.topics.length, 'tema', 'temas'), w.words.length && many(w.words.length, 'palabra', 'palabras'), w.hear && many(w.hear, 'audio', 'audios')].filter(Boolean).join(', ');
    return { w, list: [
      { k: 'did', t: 'Lo que he hecho', d: did || 'Nada todavía', on: !!did },
      { k: 'hard', t: 'Lo que más me cuesta', d: [w.hard.length && many(w.hard.length, 'tema', 'temas'), w.lost.length && many(w.lost.length, 'palabra', 'palabras')].filter(Boolean).join(' y ') || 'Sin fallos que contar', on: !!(w.hard.length + w.lost.length) },
      { k: 'dudas', t: 'Mis dudas', d: dudas().length ? many(dudas().length, 'pendiente', 'pendientes') : 'Ninguna pendiente', on: !!dudas().length },
      ...texts().map(t => ({ k: 't-' + t.id, t: t.title, d: `Texto de ${Check.wordCount(t.text)} palabras, ${date(t.at)}`, on: true })),
      { k: 'hablar', t: 'Preguntas para hablar', d: 'Las que tienes ahora en su pantalla', on: !!h.length }
    ] };
  }
  function compose() {
    const { w, list } = parts(), l = L[lang], yes = k => list.some(x => x.k === k && x.on && !off.has(k)), out = [l.hi], sec = (t, a) => { a = a.filter(Boolean); if (a.length) out.push(`${t.toUpperCase()}\n${a.join('\n')}`); };
    if (yes('did')) sec(l.did, [w.days && '- ' + l.days(w.days), w.topics.length && `- ${l.gr}: ${w.topics.slice(0, 5).map(([t]) => t.title).join(', ')}`, w.words.length && `- ${l.vo}: ${l.w(w.words.length)}${lang === 'es' ? ` (${w.themes.slice(0, 4).map(([id]) => api.theme(id)?.title).filter(Boolean).join(', ')})` : ''}`,
      w.hear && '- ' + l.hear(w.hear), w.talk && '- ' + l.talk(w.talk), w.texts && '- ' + l.texts(w.texts), ...w.exams.map(([k, e]) => `- ${l.exam} ${k.replace('-', ', ')}: ${e.g}/${e.m}`)]);
    if (yes('hard')) sec(l.hard, [...w.hard.map(([t, v]) => `- ${t.title} (${l.bad(v.bad, v.n)})${v.ex && right(v.ex) ? `. ${l.eg}: "${right(v.ex)}"` : ''}`), w.lost.length && `- ${l.words}: ${w.lost.map(x => `${x.term}${lang === 'es' ? ` (${x.es})` : ''}`).join(', ')}`]);
    if (yes('dudas')) sec(l.ask, dudas().map((d, i) => `${i + 1}. ${[d.note, d.q && `"${d.q}"`, d.a && `${l.mine}: ${d.a}`, d.ok && `${l.ok}: ${d.ok}`].filter(Boolean).join('\n   ')}`));
    for (const t of texts()) if (yes('t-' + t.id)) sec(l.text, [t.q && `${l.task}: ${t.q}\n`, t.text]);
    if (yes('hablar')) sec(l.talkq, hablar().map((h, i) => `${i + 1}. ${h.q}\n   ${l.use}: ${uses(h).map(u => u.term).join(', ')}`));
    return { text: out.join('\n\n'), dudas: yes('dudas') ? dudas().map(d => d.id) : [], textos: texts().filter(t => yes('t-' + t.id)).map(t => t.id) };
  }
  const wa = () => 'https://wa.me/?text=' + encodeURIComponent(draft.text);
  function preparar() {
    const H = (p, to = 'clase', t = 'Mi clase') => api.head('Preparar la clase', p, to, t, Art.motif('clase'));
    if (draft) return `${H('Léelo y cambia lo que quieras antes de mandarlo.')}<div class="in stack gap">
<label class="field"><span>Tu mensaje</span><textarea id="p-text" class="long" data-p="draft">${esc(draft.text)}</textarea></label>
<div class="stack">${navigator.share ? '<button class="btn" data-a="pshare">Compartir</button>' : ''}<a class="btn ${navigator.share ? 'alt' : ''}" id="p-wa" href="${esc(wa())}" target="_blank" rel="noopener">Mandar por WhatsApp</a><button class="btn alt" data-a="pcopy">Copiar</button></div>
${draft.dudas.length + draft.textos.length ? `<section class="panel stack"><h2>Después de la clase</h2><p class="soft">Así lo de este mensaje no vuelve a salir en el siguiente.</p><button class="btn alt" data-a="pseen">Ya lo hemos visto</button></section>` : ''}
<button class="link" data-a="pback">Volver a elegir. Se pierde lo que hayas cambiado</button></div>${api.note()}`;
    const { w, list } = parts(), any = list.some(x => x.on && !off.has(x.k));
    return `${H('Elige qué quieres contarle y te preparo un mensaje.')}<div class="in stack gap">
<p class="soft">${w.from.cls ? `Desde tu última clase, ${date(w.from.at)}.` : 'De los últimos 7 días.'}</p>
<div class="elige">${list.map(x => `<label class="switch"><input type="checkbox" id="p-${x.k}" data-p="part" value="${x.k}" ${x.on && !off.has(x.k) ? 'checked' : ''} ${x.on ? '' : 'disabled'}><span><b ${x.k.startsWith('t-') ? 'lang="en"' : ''}>${esc(x.t)}</b><span class="soft">${esc(x.d)}</span></span></label>`).join('')}</div>
<label class="field"><span>Idioma del mensaje</span><select id="p-lang" data-p="lang"><option value="es" ${lang === 'es' ? 'selected' : ''}>Español</option><option value="en" ${lang === 'en' ? 'selected' : ''}>Inglés</option></select></label>
<button class="btn" data-a="pmake" ${any ? '' : 'disabled'}>Preparar el mensaje</button></div>${api.note()}`;
  }

  /* ---------- dudas ---------- */
  const mine = item => dudas().find(d => d.item === item);
  const btn = item => `<button class="wrong" data-a="dask" data-v="${esc(item)}">${ASK}${mine(item) ? 'En tus dudas' : 'Preguntar en clase'}</button>`;
  function dask(item) {
    const had = mine(item), c = had || Avisos.info(item) || {}, cut = s => String(s ?? '').trim().slice(0, 240); now = { item, q: cut(c.q), a: cut(c.a), ok: cut(c.ok), had };
    if (!box) {
      box = document.createElement('dialog'); box.className = 'aviso'; box.setAttribute('aria-labelledby', 'd-t'); document.body.append(box);
      box.addEventListener('click', e => { if (e.target === box) box.close(); }); box.addEventListener('close', () => { box.innerHTML = ''; });
    }
    box.innerHTML = `<div class="stack"><h2 id="d-t">Preguntar en clase</h2>${now.q ? `<p class="soft" lang="en">${esc(now.q)}</p>` : ''}
<label class="field"><span>¿Qué quieres preguntar? Si quieres, déjalo en blanco</span><textarea id="d-note" maxlength="300" rows="2" placeholder="¿Por qué no vale con since?">${esc(had?.note)}</textarea></label>
<button class="btn" data-a="dsave">${had ? 'Guardar' : 'Guardar la duda'}</button><button class="link" data-a="${had ? 'dout' : 'dclose'}">${had ? 'Quitar de mis dudas' : 'Cancelar'}</button></div>`;
    Sound.stop(); box.showModal();
  }
  // El botón cambia sin redibujar el ejercicio que tienes delante
  const paint = item => document.querySelectorAll('[data-a=dask]').forEach(b => { if (b.dataset.v === item) b.outerHTML = btn(item); });
  const add = d => { const t = Date.now(); st().dudas = [...(st().dudas || []), { id: 'du' + uid(), t, at: t, ...d }]; live('dudas').slice(60).forEach(x => drop('dudas', x.id)); Store.save(); };
  function vdudas() {
    const all = live('dudas'), open = all.filter(d => !d.done), done = all.filter(d => d.done);
    const body = d => `${d.note ? `<h3>${esc(d.note)}</h3>` : ''}${d.q ? `<p lang="en">${esc(d.q)}</p>` : ''}${d.a ? `<p class="soft">Contestaste: <b lang="en">${esc(d.a)}</b></p>` : ''}${d.ok ? `<p class="soft">La app dice: <b lang="en">${esc(d.ok)}</b></p>` : ''}`;
    const del = d => `<button class="link" data-a="ddel" data-v="${d.id}">${sure === d.id ? 'Sí, borrar' : 'Borrar'}</button>`;
    return `${api.head('Dudas para preguntar', 'Lo que quieres que te expliquen en clase.', 'clase', 'Mi clase')}<div class="in">
${open.length ? `<div class="cards gap">${open.map(d => `<article class="card one">${body(d)}<div class="two"><button class="btn alt" data-a="ddone" data-v="${d.id}">Ya resuelta</button>${del(d)}</div></article>`).join('')}</div>` : `<div class="vacio">${Escenas.bit('biznaga')}<p>No tienes ninguna. Toca «Preguntar en clase» debajo de cualquier ejercicio, o escríbela aquí.</p></div>`}
<section class="panel stack gap"><label class="field"><span>Otra duda</span><textarea id="d-free" data-p="free" maxlength="300" rows="2">${esc(free)}</textarea></label><button class="btn ${open.length ? 'alt' : ''}" data-a="dfree">Apuntarla</button></section>
${done.length ? `<section class="gap"><details><summary>Resueltas (${done.length})</summary><div class="stack">${done.map(d => `<article class="card one">${body(d)}<div class="two"><button class="link" data-a="ddone" data-v="${d.id}">Volver a pendiente</button>${del(d)}</div></article>`).join('')}</div></details></section>` : ''}</div>${api.note()}`;
  }

  /* ---------- la corrección del profesor ---------- */
  const key = w => w.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[^a-z0-9']/g, ''), toks = s => s.split(/\s+/).filter(Boolean);
  const sents = t => t.replace(/\r/g, '').split(/\n+/).flatMap(l => l.split(/(?<=[.!?]["'”’)]?)\s+(?=["'“‘(]?[A-Z0-9¡¿])/)).map(s => s.trim()).filter(Boolean);
  function lcs(A, B) {
    const T = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
    for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) T[i][j] = A[i] === B[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
    return T;
  }
  // Palabra a palabra: ['=', tuya, suya], ['-', tuya] o ['+', '', suya]
  function words(a, b) {
    const A = toks(a), B = toks(b), KA = A.map(key), KB = B.map(key), T = lcs(KA, KB), out = []; let i = 0, j = 0;
    while (i < A.length || j < B.length) {
      if (i < A.length && j < B.length && KA[i] === KB[j]) out.push(['=', A[i++], B[j++]]);
      else if (j >= B.length || (i < A.length && T[i + 1][j] >= T[i][j + 1])) out.push(['-', A[i++], '']);
      else out.push(['+', '', B[j++]]);
    }
    return out;
  }
  // Empareja las frases por lo que se parecen. El profesor puede haber juntado o partido dos
  function pairs(a, b) {
    const A = sents(a), B = sents(b), n = A.length, m = B.length, K = s => toks(s).map(key), memo = new Map();
    const same = (x, y) => { const k = x + '\n' + y; if (!memo.has(k)) { const p = K(x), q = K(y), c = lcs(p, q)[0][0]; memo.set(k, c * 2 / (p.length + q.length || 1) >= .35 ? c : 0); } return memo.get(k); };
    const best = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0)), mv = Array.from({ length: n + 1 }, () => Array(m + 1).fill(null)), J = (l, i, k) => l.slice(i, i + k).join(' ');
    for (let i = n; i >= 0; i--) for (let j = m; j >= 0; j--) {
      if (i === n && j === m) continue; let top = -1, at;
      for (const [p, q] of [[1, 1], [1, 2], [2, 1], [1, 0], [0, 1]]) {
        if (i + p > n || j + q > m) continue; let g = 0;
        if (p && q) { g = same(J(A, i, p), J(B, j, q)); if (!g) continue; g -= p + q > 2 ? 1.5 : 0; }
        if (g + best[i + p][j + q] > top) { top = g + best[i + p][j + q]; at = [p, q]; }
      }
      best[i][j] = top; mv[i][j] = at;
    }
    const out = []; let i = 0, j = 0;
    while (i < n || j < m) { const [p, q] = mv[i][j]; out.push([J(A, i, p), J(B, j, q)]); i += p; j += q; }
    return out;
  }
  // Lo que se puede repasar de una frase: entera si es corta. Si es larga, el trozo de cada cambio
  function pieces(d) {
    const ch = d.map((x, i) => x[0] !== '=' ? i : -1).filter(i => i >= 0); if (!ch.length || !d.some(x => x[0] === '=')) return [];
    const cuts = []; if (d.length <= 14) cuts.push([0, d.length - 1]);
    else for (const i of ch) { const l = cuts.at(-1); if (l && i - l[1] < 6) l[1] = i; else cuts.push([i, i]); }
    return cuts.map(([a, b]) => {
      if (d.length > 14) { a = Math.max(0, a - 3); b = Math.min(d.length - 1, b + 3); }
      const s = d.slice(a, b + 1), side = n => (a ? '… ' : '') + s.map(x => x[n]).filter(Boolean).join(' ') + (b < d.length - 1 ? ' …' : '');
      return { bad: side(1), good: side(2) };
    }).filter(p => !Check.matches(p.bad, [plain(p.good)]));
  }
  const plain = t => t.replace(/[{}|]/g, ''); // las llaves tienen otro uso en las respuestas
  function compare(t) {
    const P = pairs(t.text, t.fix).map(([a, b]) => { const d = a && b ? words(a, b) : null; return { a, b, d, p: d ? pieces(d) : [] }; }); let n = 0;
    P.forEach(x => x.p.forEach(p => { p.n = n++; })); return P;
  }
  const show = (d, me) => d.filter(x => x[0] !== (me ? '+' : '-')).map(x => x[0] === '=' ? me || x[1] === x[2] ? esc(x[me ? 1 : 2]) : `<u>${esc(x[2])}</u>` : me ? `<s>${esc(x[1])}</s>` : `<ins>${esc(x[2])}</ins>`).join(' ');
  function vtextos() {
    const t = cor && live('textos').find(t => t.id === cor.id); if (!t) cor = null; if (!cor) return Clase.textos();
    const top = p => api.head('La corrección', p, 'textos', 'Tus textos');
    if (cor.edit) return `${top('Pega aquí el texto que te ha corregido, entero.')}<div class="in stack gap">
<label class="field"><span>Texto corregido</span><textarea id="co-text" class="long" data-p="cor" lang="en" autocomplete="off" autocorrect="off" spellcheck="false">${esc(drafts.get(t.id) ?? t.fix ?? t.text)}</textarea></label>
<p class="soft">${t.fix ? '' : 'Te he puesto el tuyo, por si prefieres ir cambiándolo a mano.'}</p><button class="btn" data-a="cocmp">Comparar</button><button class="link" data-a="coempty">Vaciar para pegar</button></div>${api.note()}`;
    const P = compare(t), all = P.flatMap(x => x.p), eq = P.filter(x => x.d && x.a === x.b).length, odd = P.filter(x => !x.d).length > P.length / 2;
    if (!cor.on) { const old = live('correg').filter(c => c.text === t.id); cor.on = new Set(all.filter(p => !cor.saved || old.some(o => o.good === p.good && o.bad === p.bad)).map(p => p.n)); }
    const n = all.filter(p => cor.on.has(p.n)).length;
    return `${top(eq === P.length ? 'Ni un cambio. Así da gusto.' : 'Marca lo que quieras repasar.')}<div class="in stack gap">
${odd ? '<p class="soft">Se parecen poco. Comprueba que has pegado la corrección de este texto y que está entera.</p>' : ''}
${P.map(x => x.d && x.a === x.b ? `<p class="igual" lang="en">${esc(x.a)}</p>` : `<article class="panel stack"><div class="par"><div><small class="soft">Tú</small><p lang="en">${x.d ? show(x.d, true) : x.a ? `<s>${esc(x.a)}</s>` : '<i lang="es">No estaba</i>'}</p></div><div><small class="soft">Tu profe</small><p lang="en">${x.d ? show(x.d) : x.b ? `<ins>${esc(x.b)}</ins>` : '<i lang="es">La ha quitado</i>'}</p></div></div>
${x.p.map(p => `<label class="switch"><input type="checkbox" id="co-${p.n}" data-p="pick" value="${p.n}" ${cor.on.has(p.n) ? 'checked' : ''}><span>Repasar <b lang="en">${esc(p.good)}</b></span></label>`).join('')}${x.d && !x.p.length ? '<p class="soft">Solo cambian mayúsculas, puntuación o una forma corta.</p>' : ''}</article>`).join('')}
${all.length ? `<button class="btn" data-a="cosave">${n ? `Guardar ${n} en los repasos` : 'Guardar sin repasar nada'}</button>` : '<button class="btn" data-a="cosave">Guardar</button>'}<button class="link" data-a="coedit">Cambiar el texto corregido</button></div>${api.note()}`;
  }
  // Cada frase elegida es un ejercicio más: sale como la escribiste y hay que escribirla bien
  const fixes = () => live('correg');
  const register = () => fixes().forEach(f => api.add({ id: f.id, kind: 'fix', type: 'fix', q: f.bad, a: [plain(f.good)], why: 'Corrección de un texto tuyo, ' + date(f.at) + '.' }));
  const forget = id => { drop('correg', id); delete st().review[id]; };

  /* ---------- preguntas para hablar ---------- */
  const load = async () => { if (bank) return; try { const r = await fetch('content/preguntas.json', { cache: 'no-cache' }); if (!r.ok) throw 0; bank = await r.json(); failed = false; } catch { failed = true; } if (['hablar', 'preparar'].includes(api.view())) api.refresh(); };
  const quests = th => (bank?.[th] || []).map(x => ({ ...x, th }));
  const uses = h => h.use.map(u => api.item(u) || { term: u });
  function hablar() {
    if (!bank) { if (!failed) load(); return []; }
    const ids = st().hablar?.ids || [], have = ids.map(id => quests(id.replace(/^pc-|-\d+$/g, '')).find(q => q.id === id)).filter(Boolean);
    return have.length ? have : pick();
  }
  // Tres con palabras de tu semana y dos con su gramática. Si falta algo, del plan y de tu nivel
  function pick() {
    const w = week(), seen = new Set(w.words.map(x => x.x.id)), now = new Set(st().hablar?.ids || []), lv = api.level(), out = [], turns = q => (st().used[q.id] || 0) + (now.has(q.id) ? 1 : 0);
    const take = (groups, n) => { for (const g of groups) { if (!n) return; const l = api.mix(quests(g).filter(q => !out.includes(q))); if (!l.length || out.some(q => q.th === g)) continue; const s = q => turns(q) * 3 - q.use.filter(u => seen.has(u)).length; out.push(l.sort((a, b) => s(a) - s(b))[0]); n--; } };
    const near = (l, k) => [...api.mix(l.slice(0, 6)), ...[st().week?.[k]].filter(Boolean)], of = f => api.mix(f().filter(t => t.level === lv).map(t => t.id));
    take([...near(w.themes.map(([id]) => id), 'theme'), ...of(api.themes)], 3); take([...near(w.topics.map(([t]) => t.id), 'topic'), ...of(api.topics)], 2);
    out.forEach(q => { st().used[q.id] = (st().used[q.id] || 0) + 1; }); st().hablar = { ids: out.map(q => q.id) }; Store.save(); return out;
  }
  function vhablar() {
    const top = api.head('Preguntas para hablar', 'Para usar en clase lo que has practicado.', 'clase', 'Mi clase');
    if (!bank) { if (!failed) load(); return `${top}<div class="in"><p class="gap">${failed ? 'No se han podido cargar. Comprueba la conexión.' : 'Cargando…'}</p>${failed ? '<button class="btn" data-a="hload">Probar otra vez</button>' : ''}</div>`; }
    const l = hablar(), used = new Set(l.flatMap(h => h.use)), more = week().words.filter(w => !used.has(w.x.id)).sort((a, b) => b.bad - a.bad).slice(0, 6);
    return `${top}<div class="in"><div class="cards gap">${l.map(h => `<article class="card one"><h3 lang="en">${esc(h.q)}</h3><p class="soft">Intenta usar:</p><ul class="usa">${uses(h).map(u => `<li><b lang="en">${esc(u.term)}</b>${u.es ? ` <span class="soft">${esc(u.es)}</span>` : ''}</li>`).join('')}</ul></article>`).join('')}</div>
${more.length ? `<section class="gap"><h2>Si puedes, cuela también estas</h2><p>${more.map(w => `<b lang="en">${esc(w.x.term)}</b> <span class="soft">${esc(w.x.es)}</span>`).join(', ')}.</p></section>` : ''}
<div class="act"><button class="btn" data-a="hnew">Otras preguntas</button></div></div>`;
  }

  /* ---------- lo que se ve en Mi clase ---------- */
  function rows() {
    const d = dudas().length, t = live('textos'), p = t.filter(x => !x.seen).length, r = (v, n, s) => `<button class="row theme" data-a="go" data-v="${v}"><span><b>${n}</b><span class="soft">${s}</span></span>${api.arrow}</button>`;
    return `<section class="gap"><h2>Para el profesor</h2><div class="rows">${r('dudas', 'Dudas para preguntar', d ? many(d, 'pendiente', 'pendientes') : 'Ninguna pendiente')}${r('textos', 'Tus textos', t.length ? (p ? many(p, 'sin enseñar', 'sin enseñar') : 'Todos vistos') : 'Lo que escribes se guarda aquí')}${r('hablar', 'Preguntas para hablar', 'Con las palabras de tu semana')}</div></section>`;
  }
  // En cada texto guardado
  const fixBtn = t => `<button class="btn ${t.fix ? 'alt' : ''}" data-a="coopen" data-v="${t.id}">${t.fix ? 'Ver la corrección' : 'Pegar la corrección'}</button>`;

  const toast = t => Avisos.toast(t);
  const actions = {
    pmake() { draft = compose(); api.render(true); }, pback() { draft = null; api.render(true); },
    async pshare() { try { await navigator.share({ text: draft.text }); } catch (e) { if (e.name !== 'AbortError') actions.pcopy(); } },
    async pcopy() { try { await navigator.clipboard.writeText(draft.text); toast('Copiado. Pégalo donde quieras.'); } catch { const e = $('#p-text'); e.focus(); e.select(); toast('No he podido copiarlo solo. Está seleccionado: cópialo a mano.'); } },
    pseen() { const t = Date.now(); for (const [k, f] of [['dudas', 'done'], ['textos', 'seen']]) st()[k] = (st()[k] || []).map(x => draft[k].includes(x.id) && !x.del ? { ...x, [f]: true, t } : x); draft = null; Store.save(); api.go('clase'); },
    dask, dclose() { box.close(); }, dout() { drop('dudas', now.had.id); Store.save(); box.close(); paint(now.item); toast('Quitada de tus dudas.'); },
    dsave() { const note = $('#d-note').value.trim(), { had, ...d } = now; if (had) { const x = st().dudas.find(x => x.id === had.id); x.note = note; x.t = Date.now(); Store.save(); } else add({ ...d, note }); box.close(); paint(d.item); toast(had ? 'Guardada.' : 'Duda guardada. La tienes en Mi clase.'); },
    dfree() { if (!free.trim()) return api.say('Escribe primero la duda.'); add({ item: '', q: '', a: '', ok: '', note: free.trim() }); free = ''; api.refresh(); },
    ddone(v) { const d = st().dudas.find(d => d.id === v); d.done = !d.done; d.t = Date.now(); Store.save(); api.refresh(); },
    ddel(v) { if (sure !== v) { sure = v; return api.refresh(); } sure = ''; drop('dudas', v); Store.save(); api.refresh(); },
    coopen(v) { const t = st().textos.find(t => t.id === v); cor = { id: v, edit: !t.fix, saved: !!t.fix }; api.render(true); },
    coedit() { cor.edit = true; cor.on = null; api.render(true); }, coempty() { drafts.set(cor.id, ''); api.refresh(); $('#co-text').focus(); },
    cocmp() { const v = $('#co-text').value.trim(); if (!v) return api.say('Pega primero el texto corregido.'); const t = st().textos.find(t => t.id === cor.id); if (t.fix !== v) cor.saved = false; t.fix = v; t.t = Date.now(); drafts.delete(cor.id); cor.edit = false; cor.on = null; Store.save(); api.render(true); },
    cosave() {
      const t = st().textos.find(t => t.id === cor.id), at = Date.now(), all = compare(t).flatMap(x => x.p).filter(p => cor.on.has(p.n)), old = fixes().filter(c => c.text === t.id), is = (a, b) => a.good === b.good && a.bad === b.bad;
      old.filter(o => !all.some(p => is(o, p))).forEach(o => forget(o.id));
      const add = all.filter(p => !old.some(o => is(o, p))).map(p => ({ id: 'mc-' + uid(), t: at, at, text: t.id, bad: p.bad, good: p.good }));
      st().correg = [...(st().correg || []), ...add]; add.forEach(f => { st().review[f.id] = { step: 0, due: at, at }; });
      t.seen = true; t.t = at; register(); Store.save(); cor = null; api.render(true); toast(all.length ? `${many(all.length, 'frase', 'frases')} en Mis fallos y en el repaso de tu clase.` : 'Corrección guardada.');
    },
    hnew() { pick(); api.render(true); }, hload() { failed = false; api.refresh(); }
  };
  document.addEventListener('input', e => {
    const t = e.target, k = t.dataset.p;
    if (k === 'draft') { draft.text = t.value; $('#p-wa').href = wa(); } if (k === 'free') free = t.value; if (k === 'cor') drafts.set(cor.id, t.value);
  });
  document.addEventListener('change', e => {
    const t = e.target, k = t.dataset.p; if (!['part', 'lang', 'pick'].includes(k)) return;
    if (k === 'part') off[t.checked ? 'delete' : 'add'](t.value); if (k === 'lang') lang = t.value; if (k === 'pick') cor.on[t.checked ? 'add' : 'delete'](+t.value);
    api.refresh(); $('#' + t.id)?.focus({ preventScroll: true });
  });
  return { init(a) { api = a; }, log, merge, btn, rows, fixBtn, fixes, register, actions, views: { preparar, dudas: vdudas, textos: vtextos, hablar: vhablar },
    // Al borrar un texto se van también sus frases de los repasos
    gone(id) { fixes().filter(f => f.text === id).forEach(f => forget(f.id)); }, leave(v) { sure = ''; cor = null; if (v !== 'preparar') draft = null; if (box?.open) box.close(); }, compare };
})();
