/* Mi clase, plan de la semana y test de nivel.
   Todo se guarda con el resto del progreso: clases (lo visto y las correcciones), textos (para el profesor), week (plan) y nivel (último test). */
window.Clase = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const DAY = 864e5, uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6), MAX_TEXTS = 20;
  const st = () => Store.state, live = l => (l || []).filter(x => !x.del).sort((a, b) => b.at - a.at);
  const iso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const noon = s => new Date(s + 'T12:00').getTime(), date = t => new Date(t).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'long' });
  const topic = id => api.topics().find(t => t.id === id);
  let api, F = null, sure = '', writing = null; const opened = new Set();

  /* ---------- mi clase ---------- */
  // Cada corrección es un ejercicio más: sale la frase mal dicha y hay que escribirla bien
  const fixes = c => c.fixes.filter(f => f.good && f.bad);
  const register = () => live(st().clases).forEach(c => fixes(c).forEach(f => api.add({ id: f.id, kind: 'fix', type: 'fix', q: f.bad, a: [plain(f.good)], why: 'Corrección de tu clase del ' + date(c.at) + '.' })));
  const plain = t => t.replace(/[{}|]/g, ''); // las llaves tienen otro uso en las respuestas
  const steps = () => {
    const recent = live(st().clases).slice(0, 4), last = recent[0], mine = api.mix([...recent.flatMap(fixes), ...Profe.fixes().slice(0, 20)]).sort((a, b) => (st().used[a.id] || 0) - (st().used[b.id] || 0)).slice(0, 5).map(f => f.id);
    const ts = (last?.topics || []).map(topic).filter(Boolean), out = [];
    // El resto, hasta 10, a partes iguales entre los temas de la última clase
    const each = ts.length ? Math.ceil((10 - mine.length) / ts.length) : 0;
    for (const t of ts) out.push(...api.draw(t.grammar, each));
    return api.mix([...mine, ...out.slice(0, 10 - mine.length)]);
  };
  const blank = () => ({ id: uid(), day: iso(Date.now()), topics: [], note: '', fixes: [], bad: '', good: '', old: false });
  function form() {
    const T = api.topics(), names = F.topics.map(topic).filter(Boolean);
    return `<section class="panel stack gap"><h2>${F.old ? 'Cambiar la clase' : 'Apuntar la clase'}</h2>
<label class="field"><span>Día</span><input type="date" id="c-day" data-i="clase" data-k="day" value="${F.day}" max="${iso(Date.now())}"></label>
<label class="field"><span>¿Qué gramática habéis visto?</span><select id="c-topic" data-c="ctopic"><option value="">Añadir un tema</option>${api.levels.map(l => `<optgroup label="${l}">${T.filter(t => t.level === l && !F.topics.includes(t.id)).map(t => `<option value="${t.id}">${esc(t.title)}</option>`).join('')}</optgroup>`).join('')}</select></label>
${names.length ? `<div class="chips">${names.map(t => `<button class="chip" data-a="cuntopic" data-v="${t.id}" aria-label="Quitar ${esc(t.title)}"><span lang="en">${esc(t.title)}</span> ×</button>`).join('')}</div>` : ''}
<h3>¿Qué te han corregido?</h3>
${F.fixes.map(f => `<div class="err"><s lang="en">${esc(f.bad)}</s><b lang="en">${esc(f.good)}</b><button class="link" data-a="cunfix" data-v="${f.id}">Quitar</button></div>`).join('')}
<label class="field"><span>Lo que dijiste</span><input type="text" id="c-bad" data-i="clase" data-k="bad" value="${esc(F.bad)}" lang="en" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="I am agree"></label>
<label class="field"><span>Cómo se dice</span><input type="text" id="c-good" data-i="clase" data-k="good" value="${esc(F.good)}" lang="en" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="I agree"></label>
<button class="btn alt" data-a="cfix">Añadir otra</button>
<label class="field"><span>Notas, si quieres</span><textarea id="c-note" data-i="clase" data-k="note">${esc(F.note)}</textarea></label>
<button class="btn" data-a="csave">Guardar</button><button class="link" data-a="ccancel">Cancelar</button></section>`;
  }
  const card = c => `<details data-m="${c.id}" ${opened.has(c.id) ? 'open' : ''}><summary><b>${date(c.at)}</b> <span class="soft">${[c.topics.length ? `${c.topics.length} ${c.topics.length === 1 ? 'tema' : 'temas'}` : '', c.fixes.length ? `${c.fixes.length} ${c.fixes.length === 1 ? 'corrección' : 'correcciones'}` : ''].filter(Boolean).join(', ') || 'Solo notas'}</span></summary><div class="stack">
${c.topics.map(topic).filter(Boolean).map(t => `<button class="link" data-a="go" data-v="${t.id}" lang="en">${esc(t.title)}</button>`).join('')}
${c.fixes.map(f => `<div class="err"><s lang="en">${esc(f.bad)}</s><b lang="en">${esc(f.good)}</b></div>`).join('')}${c.note ? `<p class="pre">${esc(c.note)}</p>` : ''}
<div class="two"><button class="btn alt" data-a="cedit" data-v="${c.id}">Cambiar</button><button class="btn alt" data-a="cdel" data-v="${c.id}">${sure === c.id ? 'Sí, borrar' : 'Borrar'}</button></div></div></details>`;
  const textCard = t => `<details data-m="${t.id}" ${opened.has(t.id) ? 'open' : ''}><summary><b>${esc(t.title)}</b> <span class="soft">${date(t.at)}, ${Check.wordCount(t.text)} palabras${t.seen ? '. Ya visto' : ''}</span></summary><div class="stack">${t.q ? `<p class="soft pre" lang="en">${esc(t.q)}</p>` : ''}<p class="model pre" lang="en">${esc(t.text)}</p>
${Profe.fixBtn(t)}<div class="two"><button class="btn alt" data-a="tcopy" data-v="${t.id}">Copiar</button><button class="btn alt" data-a="tseen" data-v="${t.id}">${t.seen ? 'Volver a pendiente' : 'Ya lo ha visto'}</button></div><button class="link" data-a="tdel" data-v="${t.id}">${sure === t.id ? 'Sí, borrar este texto' : 'Borrar'}</button></div></details>`;
  function clase() {
    const cs = live(st().clases), n = F ? 0 : steps().length;
    return `${api.head('Mi clase', 'Apunta lo que veis y lo que te corrigen. Con eso sale tu repaso de la semana.', 'inicio', 'Inicio', Art.motif('clase'))}<div class="in">
${F ? form() : `<div class="act"><button class="btn" data-a="go" data-v="preparar">Preparar la clase</button>${n ? `<button class="btn alt" data-a="creview">Repasar mi clase, ${n} ${n === 1 ? 'ejercicio' : 'ejercicios'}</button>` : ''}<button class="btn alt" data-a="cnew">Apuntar la clase</button></div>
${Profe.rows()}
${cs.length ? `<section class="gap"><h2>Clases anteriores</h2>${cs.map(card).join('')}</section>` : ''}`}</div>${api.note()}`;
  }
  function textos() {
    const ts = live(st().textos), todo = ts.filter(t => !t.seen);
    return `${api.head('Tus textos', 'Enséñaselos al profesor y pega aquí su corrección.', 'clase', 'Mi clase')}<div class="in">
<section class="gap"><p class="soft">Lo que escribes en los ejercicios de redacción y en el examen se guarda aquí solo, a partir de 25 palabras.</p>
${todo.length > 1 ? `<button class="btn alt" data-a="tall">Copiar los ${todo.length} pendientes</button>` : ''}${ts.map(textCard).join('')}
${writing === null ? '<button class="link" data-a="twrite">Escribir un texto libre</button>' : `<div class="panel stack"><label class="field"><span>Tu texto</span><textarea id="t-text" class="long" data-i="tfree" lang="en" autocomplete="off" autocorrect="off" spellcheck="false">${esc(writing)}</textarea></label><div class="two"><button class="btn" data-a="tsave">Guardar</button><button class="btn alt" data-a="tcancel">Cancelar</button></div></div>`}</section></div>${api.note()}`;
  }
  const save = () => { Store.save(); register(); };
  function addFix() {
    const bad = F.bad.trim(), good = F.good.trim(); if (!bad && !good) return true;
    if (!bad || !good) { api.say('Escribe las dos: lo que dijiste y cómo se dice.'); return false; }
    F.fixes.push({ id: 'mc-' + uid(), bad, good }); F.bad = F.good = ''; return true;
  }
  // Guarda un texto escrito en la app para enseñárselo al profesor
  function keepText(title, q, text) {
    if (Check.wordCount(text) < 25 || live(st().textos).some(t => t.text === text)) return false;
    st().textos = [...(st().textos || []), { id: uid(), at: Date.now(), t: Date.now(), title, q, text }];
    live(st().textos).slice(MAX_TEXTS).forEach(t => drop('textos', t.id)); return true;
  }
  // Al borrar queda la marca, para que no reaparezca al juntar con lo guardado en la cuenta
  const drop = (k, id) => st()[k] = st()[k].map(x => x.id === id ? { id, at: x.at, t: Date.now(), del: 1 } : x);
  const copy = async t => { try { await navigator.clipboard.writeText(t); api.say('Copiado.'); } catch { api.say('No he podido copiar. Selecciona el texto a mano.'); } };
  const asText = t => `${t.title}, ${date(t.at)}\n${t.q ? '\n' + t.q + '\n' : ''}\n${t.text}`;

  /* ---------- plan de la semana ---------- */
  const monday = () => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7, 12)); };
  const order = () => { // de qué tema toca: lo de clase, lo empezado, lo que dijo el test y, si no, el siguiente de tu nivel
    const T = api.topics(), open = t => t && !api.complete(t), cls = live(st().clases)[0], lv = api.levels.indexOf(st().nivel?.level || st().level || 'B2');
    const fresh = T.filter(t => api.levels.indexOf(t.level) >= Math.max(0, lv)), begun = T.filter(t => { const v = api.level(t); return v > 0 && v < 1; });
    return [...new Set([...(cls && Date.now() - cls.at < 10 * DAY ? cls.topics : []).map(topic), topic(st().week?.topic), ...begun, ...(st().nivel?.topics || []).map(x => topic(x.id)), ...fresh, ...T].filter(open))];
  };
  const themes = lv => { const V = api.themes(), left = t => t.items.length - api.learnt(t.items); return [...V.filter(t => t.level === lv), ...V.filter(t => t.level !== lv)].filter(t => left(t) > 0); };
  function week() {
    const k = monday(), w = st().week;
    if (w?.k === k && (!w.topic || topic(w.topic)) && api.themes().some(t => t.id === w.theme)) { w.topic ??= order()[0]?.id || ''; return w; }
    const t = order()[0], old = w && api.themes().find(x => x.id === w.theme && api.learnt(x.items) < x.items.length), v = themes(t?.level || 'C1');
    return st().week = { k, topic: t?.id || '', theme: (old || v[Math.floor(Math.random() * Math.min(3, v.length))] || api.themes()[0]).id, words: 0, listen: 0 };
  }
  const ear = w => api.ear(w.ear) || api.ear(w.ear = api.pickEar(topic(w.topic)?.level || 'B2'));
  const ROUNDS = 3;
  function rows() {
    const w = week(), t = topic(w.topic), v = api.themes().find(x => x.id === w.theme);
    return [
      t && { k: 'topic', name: 'Gramática', title: t.title, en: 1, v: api.complete(t) ? 1 : api.level(t), info: api.goal(t), go: ['go', t.id] },
      { k: 'theme', name: 'Vocabulario', title: v.title, v: Math.min(1, w.words / ROUNDS), info: `${Math.min(w.words, ROUNDS)} de ${ROUNDS} rondas`, go: ['words', v.id] },
      { k: 'listen', name: 'Listening', title: ear(w).title, en: 1, v: Math.min(1, w.listen), info: w.listen ? 'Hecho' : 'Unos 5 minutos, con dos frases de dictado', go: ['oir1', w.ear] }
    ].filter(Boolean);
  }
  const summary = () => { const r = rows(), n = r.filter(x => x.v >= 1).length, nx = r.find(x => x.v < 1); return `<button class="weekly" data-a="go" data-v="semana"><span><b>Plan de la semana</b><small>${nx ? `Toca: ${esc(nx.title)}` : 'Hecho. Hasta el lunes.'}</small></span><span class="hechos">${n} de ${r.length}</span>${Escenas.fondo('plan', r.map(x => x.v >= 1))}</button>`; };
  function semana() {
    const r = rows(), all = r.every(x => x.v >= 1);
    return `${api.head('Plan de la semana', all ? 'Hecho. El lunes tienes otro.' : 'Un tema, sus palabras y un listening. Cada lunes se renueva.')}<div class="in stack gap">
${r.map(x => `<section class="panel stack dibujo">${Escenas.bit({ topic: 'cafes', theme: 'espeto', listen: 'sombrero' }[x.k])}<div><small class="soft">${x.name}</small><h2 ${x.en ? 'lang="en"' : ''}>${x.v >= 1 ? '✓ ' : ''}${esc(x.title)}</h2></div><div><span class="track"><i style="width:${x.v * 100}%"></i></span><p class="soft">${x.info}</p></div><button class="btn ${x.v >= 1 ? 'alt' : ''}" data-a="${x.go[0]}" data-v="${x.go[1]}">${x.v >= 1 ? 'Seguir practicando' : x.v ? 'Seguir' : 'Empezar'}</button>${x.v < 1 ? `<button class="link" data-a="wswap" data-v="${x.k}">Prefiero otro</button>` : ''}</section>`).join('')}</div>${api.note()}`;
  }
  // «Prefiero otro»: la lista entera por niveles, siempre en el mismo orden
  let pick = null;
  const PICK = { topic: ['Elige la gramática', 'El tema que quieres para esta semana.'], theme: ['Elige el vocabulario', 'Las palabras que quieres para esta semana.'], listen: ['Elige el listening', 'El audio que quieres para esta semana.'] };
  const time = x => x.secs < 60 ? `${x.secs} segundos` : `${Math.floor(x.secs / 60)} min${x.secs % 60 ? ` ${x.secs % 60} s` : ''}`;
  function elegir() {
    pick ??= { k: 'topic', lv: '' }; const w = week(), k = pick.k, all = k === 'topic' ? api.topics() : k === 'theme' ? api.themes() : api.ears(), now = k === 'listen' ? ear(w).id : w[k], lv = pick.lv || all.find(x => x.id === now)?.level || 'B2';
    const info = x => k === 'topic' ? esc(x.intro) : k === 'theme' ? esc(x.desc) : time(x), done = x => k === 'topic' ? api.complete(x) : k === 'theme' ? api.learnt(x.items) >= x.items.length : x.id in (st().ears || {});
    return `${api.head(...PICK[k], 'semana', 'Plan de la semana')}<div class="in stack gap"><button class="btn alt" data-a="wany">Que me toque uno al azar</button>
<div class="seg three" role="group" aria-label="Nivel">${api.levels.map(l => `<button data-a="wlevel" data-v="${l}" aria-pressed="${l === lv}" ${all.some(x => x.level === l) ? '' : 'disabled'}>${l}</button>`).join('')}</div>
<div class="rows">${all.filter(x => x.level === lv).map(x => `<button class="row" data-a="wpick" data-v="${x.id}" ${x.id === now ? 'aria-current="true"' : ''}><span><b ${k === 'theme' ? '' : 'lang="en"'}>${esc(x.title)}</b><span class="soft">${info(x)}</span></span>${x.id === now ? '<span class="go">Ahora</span>' : done(x) ? '<span class="go">Hecho</span>' : api.arrow}</button>`).join('')}</div></div>`;
  }
  function choose(id) {
    const w = week(), k = pick.k;
    if (k === 'listen') { if (w.ear !== id) w.listen = 0; w.ear = id; } else { if (k === 'theme' && w.theme !== id) w.words = 0; w[k] = id; }
    pick = null; Store.save(); api.go('semana');
  }
  // Cuenta para el plan lo que se hace por cualquier camino, no solo desde aquí
  function did(S) {
    const w = week();
    if (S.words === w.theme) w.words++;
    if (S.steps.some((s, i) => ['audios', 'dictation'].includes(s.k) && S.ans[i] != null) && S.mode === 'oir') w.listen++;
  }

  /* ---------- test de nivel ---------- */
  const KEY = 'paquinglish-nivel'; let bank = null, N = Store.local.get(KEY);
  const loadBank = async () => { if (bank) return; try { const r = await fetch('content/nivel.json', { cache: 'no-cache' }); if (!r.ok) throw 0; bank = await r.json(); if (N && !N.end && !bank.items.some(x => x.id === N.q)) N = null; } catch { bank = null; api.say('No se ha podido cargar el test. Comprueba la conexión y prueba otra vez.'); } api.refresh(); };
  const keepN = () => Store.local.set(KEY, N);
  function ask() {
    const q = Nivel.next(bank, N.answers, st().nivelUsed || {});
    if (!q) { Uso.end('nivel'); const r = Nivel.result(bank, N.answers, api.topics().filter(api.complete).map(t => t.id)); st().nivel = { at: Date.now(), level: r.level, between: r.between, topics: r.topics }; if (st().week) st().week.topic = null; N.end = true; N.q = null; Store.save(); }
    else { N.q = q.id; N.p = api.mix(q.opts.map((_, i) => i)); (st().nivelUsed ??= {})[q.id] = (st().nivelUsed[q.id] || 0) + 1; Store.save(); }
    keepN(); api.render(true);
  }
  function nivel() {
    const top = (h, p) => api.head(h, p, 'gramatica', 'Gramática');
    if (!bank) { loadBank(); return `${top('Test de nivel')}<div class="in"><p class="gap">Cargando…</p></div>${api.note()}`; }
    if (N && !N.end) {
      const q = bank.items.find(x => x.id === N.q), n = N.answers.length + 1;
      return `${top(`Pregunta ${n} de ${bank.questions}`)}<div class="in stack gap"><p class="q" lang="en">${esc(q.q).replace('___', '<u>&emsp;&emsp;</u>')}</p><div class="opts">${N.p.map(i => `<button class="opt" data-a="nans" data-v="${i}" lang="en">${esc(q.opts[i])}</button>`).join('')}</div><button class="link" data-a="nans" data-v="-1">No lo sé</button></div>`;
    }
    const r = st().nivel, why = { fallado: 'Lo has fallado en el test', siguiente: 'Es lo siguiente de tu nivel' };
    if (r) {
      const bad = N?.end ? N.answers.map((a, i) => [bank.items.find(x => x.id === a.id), N.said[i], a.ok]).filter(x => x[0] && !x[2]) : [];
      return `${top(r.between ? `Entre ${r.between.join(' y ')}` : `Tu nivel: ${r.level}`, bank.texts[r.level])}<div class="in"><p class="soft gap">${esc(bank.texts.note)}</p>
${r.topics.length ? `<section class="gap"><h2>Empieza por aquí</h2><div class="rows">${r.topics.map(x => [topic(x.id), x.why]).filter(x => x[0]).map(([t, w]) => `<button class="row topic" data-a="go" data-v="${t.id}">${api.glass(api.level(t))}<span><b lang="en">${esc(t.title)}</b><span class="soft">${api.complete(t) ? 'Completo' : why[w]}</span></span>${api.arrow}</button>`).join('')}</div></section>` : ''}
${bad.length ? `<section class="gap"><h2>Lo que has fallado</h2>${bad.map(([q, v]) => `<div class="fix"><b></b><div><p lang="en">${esc(q.q)}</p><p lang="en">${v >= 0 ? `<s>${esc(q.opts[v])}</s>` : '<i lang="es">No lo sabías</i>'} <ins>${esc(q.opts[q.a])}</ins></p><p class="soft">${esc(q.why)}</p></div></div>`).join('')}</section>` : ''}
<div class="act"><button class="btn alt" data-a="nstart">Repetir el test</button></div></div>`;
    }
    return `${top('Test de nivel', 'Para saber por qué temas empezar.')}<div class="in stack gap"><p>Son ${bank.questions} preguntas de elegir, sin reloj. Se van haciendo más fáciles o más difíciles según contestas. Lo que falles lo ves al final.</p><p class="soft">${esc(bank.texts.note)}</p><button class="btn" data-a="nstart">Empezar</button></div>`;
  }
  const link = () => { const r = st().nivel; return `<button class="btn alt" data-a="go" data-v="nivel">${N && !N.end ? 'Seguir con el test de nivel' : r ? `Test de nivel: ${r.between ? r.between.join('-') : r.level}` : 'Test de nivel: por dónde empezar'}</button>`; };

  const actions = {
    cnew() { F = blank(); api.render(true); }, ccancel() { F = null; api.render(true); },
    cuntopic(v) { F.topics = F.topics.filter(t => t !== v); api.refresh(); }, cunfix(v) { F.fixes = F.fixes.filter(f => f.id !== v); api.refresh(); },
    cfix() { if (F.bad.trim() || F.good.trim() ? addFix() : (api.say('Escribe primero la corrección.'), false)) { api.refresh(); document.querySelector('#c-bad').focus(); } },
    csave() {
      if (!addFix()) return; if (!F.topics.length && !F.fixes.length && !F.note.trim()) return api.say('Apunta algo antes de guardar.');
      const c = { id: F.id, at: noon(F.day || iso(Date.now())), t: Date.now(), topics: F.topics, note: F.note.trim(), fixes: F.fixes };
      st().clases = [...(st().clases || []).filter(x => x.id !== c.id), c]; if (!F.old && c.topics.length && st().week) st().week.topic = null; // el plan pasa a seguir la clase
      F = null; save(); api.render(true);
    },
    cedit(v) { const c = st().clases.find(c => c.id === v); F = { ...c, day: iso(c.at), topics: [...c.topics], fixes: [...c.fixes], bad: '', good: '', old: true }; api.render(true); },
    cdel(v) { if (sure !== v) { sure = v; return api.refresh(); } sure = ''; st().clases.find(c => c.id === v).fixes.forEach(f => { delete st().review[f.id]; }); drop('clases', v); save(); api.refresh(); },
    creview() { api.start(steps()); },
    tcopy(v) { copy(asText(st().textos.find(t => t.id === v))); }, tall() { copy(live(st().textos).filter(t => !t.seen).map(asText).join('\n\n\n')); },
    tseen(v) { const t = st().textos.find(t => t.id === v); t.seen = !t.seen; t.t = Date.now(); Store.save(); api.refresh(); },
    tdel(v) { if (sure !== v) { sure = v; return api.refresh(); } sure = ''; Profe.gone(v); drop('textos', v); Store.save(); api.refresh(); },
    twrite() { writing = ''; api.refresh(); document.querySelector('#t-text').focus(); }, tcancel() { writing = null; api.refresh(); },
    tsave() { if (Check.wordCount(writing) < 25) return api.say('Escribe al menos 25 palabras.'); keepText('Texto libre', '', writing.trim()); writing = null; Store.save(); api.refresh(); },
    wswap(k) { pick = { k, lv: '' }; api.go('elegir'); }, wlevel(v) { pick.lv = v; api.refresh(); }, wpick: choose,
    // Sin pensar: otro que no haya salido ya esta semana
    wany() { const w = week(), k = pick.k; if (k === 'listen') return choose(api.pickEar(topic(w.topic)?.level || 'B2', w.ear));
      const l = (k === 'topic' ? order() : themes(topic(w.topic)?.level || 'B2')).map(x => x.id), skip = [...(w.skip || []), w[k]], to = l.find(id => !skip.includes(id)); w.skip = to ? skip : [w[k]]; choose(to || l.find(id => id !== w[k]) || w[k]); },
    nstart() { Uso.start('nivel'); N = { answers: [], said: [] }; ask(); },
    nans(v) { const q = bank.items.find(x => x.id === N.q); N.answers.push(Nivel.answer(q, +v === q.a)); N.said.push(+v); ask(); }
  };
  document.addEventListener('input', e => { const t = e.target; if (t.dataset.i === 'clase') F[t.dataset.k] = t.value; if (t.dataset.i === 'tfree') writing = t.value; });
  document.addEventListener('change', e => { if (e.target.dataset.c === 'ctopic' && e.target.value) { F.topics.push(e.target.value); api.refresh(); document.querySelector('#c-topic').focus({ preventScroll: true }); } });
  document.addEventListener('toggle', e => { const m = e.target.dataset?.m; if (m) opened[e.target.open ? 'add' : 'delete'](m); }, true);
  return { init: a => { api = a; }, actions, views: { clase, semana, elegir, nivel }, textos, register, keepText, did, summary, link, leave() { sure = ''; } };
})();
