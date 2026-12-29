/* El mapa de Málaga. En cada sitio te cruzas con alguien que tiene un lío.
   Un lío se monta al azar con tres piezas: quién, qué le pasa y un giro. Las piezas están en content/lugares.json
   y sus voces en audio/lu-*.json. Al final se tira de los ejercicios de la app, a tu nivel. */
window.Mapa = (() => {
  // Dónde está el dibujo de cada sitio en Art.city (x, y, ancho y alto, sobre 360 x 400), para abrirlo tocándolo
  const HIT = { venta: [200, 12, 64, 50], rosaleda: [246, 106, 76, 56], feria: [36, 84, 54, 60], piso: [226, 166, 46, 38], este: [306, 198, 46, 38], centro: [196, 226, 58, 66], chiringuito: [268, 334, 72, 34], aeropuerto: [4, 296, 118, 52], teatinos: [92, 68, 54, 52], universidad: [72, 4, 78, 58], pueblos: [2, 202, 78, 70] };
  const KEEP = 'paquinglish-visita', esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const STEPS = ['Escucha', 'Contesta', 'Habla', 'Escribe', 'El reto'];
  let api, P = [], V = null, run = 0, rec = null, clip = null, msg = '';
  const st = () => Store.state, any = a => a[Math.floor(Math.random() * a.length)], mix = n => api.mix([...Array(n).keys()]);
  const place = () => P.find(p => p.id === V.place), who = () => place().who.find(x => x.id === V.who), what = () => place().what.find(x => x.id === V.what), twist = () => place().twist.find(x => x.id === V.twist);
  const seen = x => st().used[x.id] || 0;
  // De las piezas que menos han salido, una al azar. Así no se repite ninguna hasta haberlas visto todas
  const least = (list, not) => { const l = list.length > 1 ? list.filter(x => x.id !== not) : list, m = Math.min(...l.map(seen)); return any(l.filter(x => seen(x) === m)); };
  // Primero el lío que menos ha salido, y para él una pareja de persona y giro que aún no haya tocado
  const key = (p, w, k, t) => (['chiringuito', 'aeropuerto', 'piso'].includes(p.id) ? p.id[0] : p.id) + p.who.indexOf(w) + p.what.indexOf(k) + p.twist.indexOf(t);
  function deal(p) {
    const last = st().lugar || {}, k = least(p.what, last.what), done = new Set(st().lios);
    const all = p.who.flatMap(w => p.twist.filter(t => !t.not.includes(w.id)).map(t => [w, t])), fresh = all.filter(([w, t]) => !done.has(key(p, w, k, t)));
    const pool = fresh.length ? fresh : all, other = pool.filter(([w, t]) => w.id !== last.who && t.id !== last.twist), l = other.length ? other : pool;
    const n = ([w, t]) => seen(w) + seen(t), m = Math.min(...l.map(n)), [w, t] = any(l.filter(x => n(x) === m));
    return { place: p.id, who: w.id, what: k.id, twist: t.id, key: key(p, w, k, t) };
  }
  const visits = p => p.what.reduce((n, x) => n + seen(x), 0);
  // El sitio al azar: de los menos visitados, y nunca dos veces seguidas el mismo
  const anywhere = () => { const l = P.length > 1 ? P.filter(p => p.id !== st().lugar?.place) : P, m = Math.min(...l.map(visits)); return any(l.filter(p => visits(p) === m)); };
  const gifts = p => p.what.filter(x => st().gifts[x.id]);
  const say = t => t.replace(/\{(a|he|his|him)\}/gi, (_, k) => { const m = who().sex === 'M', r = { a: m ? 'this guy' : 'this woman', he: m ? 'he' : 'she', his: m ? 'his' : 'her', him: m ? 'him' : 'her' }[k.toLowerCase()]; return k[0] < 'a' ? r[0].toUpperCase() + r.slice(1) : r; });
  const save = () => Store.local.set(KEEP, V && V.stage < 5 ? { ...V, saved: Date.now() } : null);

  /* ---------- voz ---------- */
  const voice = (v, t) => Sound.say({ text: v + '|' + t });
  const mine = () => who().voice === 'emma' || who().voice === 'isabella' ? 'george' : 'emma';
  const load = () => { Sound.load('lu-' + V.what.slice(3)); Sound.load(`lu-${V.place}-${who().voice}`); };
  function stop() { run++; Sound.stop(); if (rec) rec.stop(); document.querySelectorAll('.msg.on').forEach(e => e.classList.remove('on')); }
  async function speak(lines) {
    stop(); msg = ''; const me = run; await Promise.all([Sound.load('lu-' + V.what.slice(3)), Sound.load(`lu-${V.place}-${who().voice}`)]);
    for (const t of lines) {
      if (me !== run) return;
      document.querySelectorAll('.msg.on').forEach(e => e.classList.remove('on'));
      const b = [...document.querySelectorAll('.msg[data-v]')].findLast(e => e.dataset.v === t); b?.classList.add('on');
      const r = await voice(who().voice, t); if (me !== run) return; b?.classList.remove('on');
      if (r === 'fail') { msg = 'No se ha podido cargar el audio. Comprueba la conexión y prueba otra vez.'; show(); return; }
    }
  }

  /* ---------- pantallas ---------- */
  const line = t => `<button class="msg" data-a="mline" data-v="${esc(t)}" lang="en" aria-label="${who().name}: ${esc(t)} Escuchar">${Art.person(who().face)}<span class="bubble"><small>${who().name}</small>${esc(t)}</span></button>`;
  const you = t => `<div class="msg you"><span class="bubble" lang="en">${esc(t)}</span></div>`;
  const NOTE = ['ok', '', ''], PTS = [1, .5, 0];
  const answered = (r, n) => you(r[n][0]) + line(r[n][1]) + `<p class="aside ${NOTE[n]}">${esc(r[n][2])}</p>`;
  const pickers = r => `<p class="soft">Dilo en voz alta y tócalo.</p><div class="opts" id="turn" lang="en">${V.perm.map(o => `<button class="opt say" data-a="mpick" data-v="${o}">${esc(r[o][0])}</button>`).join('')}</div>`;
  const nextBtn = t => `<button class="btn" id="main" data-a="mnext">${t}</button>`;
  const views = [
    () => { const q = what().q, a = V.a0, d = a !== undefined; return `<p class="soft">${esc(place().where)}. ${esc(place().go)}</p><p>${esc(who().desc)}</p><div class="chat">${[who().hello, ...what().d].map(line).join('')}</div><button class="btn alt" data-a="mhear">Escuchar otra vez</button>
<h2 lang="en">${esc(q.q)}</h2><div class="opts" lang="en">${V.perm.map(o => `<button class="opt ${d ? (o === 0 ? 'good' : o === a ? 'bad' : '') : ''}" data-a="mq" data-v="${o}" ${d ? 'disabled' : ''}>${esc(q.opts[o])}</button>`).join('')}</div>
${d ? `<div class="fb ${a === 0 ? 'ok' : ''}" role="status"><strong>${a === 0 ? 'Eso es.' + Liga.gano(`lio.${V.place}.${V.what}`) : 'No era eso.'}</strong><p>${esc(q.why)}</p></div>${nextBtn('Contestarle')}` : ''}`; },
    () => { const w = what(), t = twist(), one = V.a1 !== undefined, two = V.a2 !== undefined, turn = V.part === 1;
      return `<p>¿Qué le dices? Según lo que elijas, reacciona de una forma o de otra.</p><div class="chat">${line(w.d.at(-1))}${one ? answered(w.r, V.a1) : ''}${turn ? t.d.map(line).join('') : ''}${two ? answered(t.r, V.a2) : ''}</div>
${!one ? pickers(w.r) : !turn ? nextBtn('Seguir') : !two ? pickers(t.r) : nextBtn('Seguir')}`; },
    () => { const k = what().talk, can = Sound.canRecord && !V.nomic; return `<div class="chat">${line(k.prompt)}</div><p>${esc(k.q)} Con cuatro o cinco frases basta.</p>
${rec ? `<p class="live">Grabando</p><button class="btn warn" data-a="mstop">Parar</button>` : can ? `<button class="btn ${clip ? 'alt' : ''}" data-a="mrec">${clip ? 'Grabar otra vez' : 'Contestarle y grabarme'}</button>${clip ? '<button class="btn alt" data-a="mmine">Escuchar mi grabación</button>' : ''}` : '<p class="soft">Aquí no hay acceso al micrófono. Contéstale en voz alta igualmente.</p>'}
${V.model ? `<h3>Lo que podrías decirle</h3><p class="model" lang="en">${esc(k.model)}</p><button class="btn alt" data-a="mmodel">Escuchar el ejemplo</button><p><b>¿Cómo te ha salido?</b></p><div class="rate" style="grid-template-columns:repeat(3,1fr)">${[[0, 'Me he trabado'], [.5, 'Regular'], [1, 'Bien']].map(([v, t]) => `<button class="opt" data-a="mrate" data-v="${v}">${t}</button>`).join('')}</div>` : rec ? '' : '<button class="btn alt" data-a="mshow">Ya está. Ver un ejemplo</button>'}`; },
    () => { const w = what().write; return `<p>${esc(w.q)}</p><p class="soft">Como si fuera un WhatsApp. Dos o tres frases.</p><h3>Un ejemplo</h3><p class="model" id="mejemplo" lang="en">${esc(say(w.model))}</p><h3>Tu mensaje</h3><textarea id="mtext" lang="en" aria-label="Tu mensaje" autocomplete="off" autocorrect="off" spellcheck="false">${esc(V.text)}</textarea>
${V.sent ? `<p class="soft">${V.kept ? 'Tu mensaje se ha guardado en Mi clase, por si quieres enseñárselo a tu profesor.' : 'Compara tu mensaje con el ejemplo: fíjate en los pasados.'}</p>${nextBtn('Al reto final')}` : `<button class="btn" id="main" data-a="msend">Enviar</button><button class="link" data-a="mskip">Hoy no escribo</button>`}`; },
    () => { const q = V.quiz[V.i], a = V.qa[V.i], d = a !== undefined; return `<div class="talk">${Art.person(who().face)}<div class="bubble"><p>${V.i ? `Vas ${V.qa.filter(x => x === 0).length} de ${V.i}.` : `${who().name} se va ya. Para llevarte el recuerdo de este lío, ayúdale con tres cosas más.`}</p></div></div>
<p class="soft">${V.i + 1} de ${V.quiz.length}. ${esc(q.from)}</p><p class="q" lang="en">${q.html}</p><div class="opts">${q.perm.map(o => `<button class="opt ${d ? (o === 0 ? 'good' : o === a ? 'bad' : '') : ''}" data-a="mquiz" data-v="${o}" ${d ? 'disabled' : ''}>${esc(q.opts[o])}</button>`).join('')}</div>
${d ? `<div class="fb ${a === 0 ? 'ok' : ''}" role="status"><strong>${a === 0 ? 'Bien.' + Liga.gano(q.id) : 'No es esa. Va a Mis fallos.'}</strong><p>${esc(q.why)}</p></div>${nextBtn(V.i + 1 < V.quiz.length ? 'Siguiente' : 'Despedirte')}` : ''}`; },
    () => { const e = V.end, [ic, nm] = what().gift; return `<div class="chat">${line(who().bye[e])}</div>
<section class="prize ${e ? 'none' : ''}"><span aria-hidden="true">${e ? '👋' : ic}</span><div><h2>${e ? ['', 'Os habéis entendido a medias', 'Se va peor que vino'][e] : esc(nm)}</h2><p>${e ? 'Esta vez te quedas sin recuerdo. El lío volverá con otra persona.' : V.isnew ? 'Recuerdo nuevo para la estantería.' : 'Este ya lo tenías, pero la historia ha sido otra.'}</p></div></section>
<button class="btn" data-a="msomewhere">Que me pase otra cosa</button><button class="btn alt" data-a="go" data-v="bloques">Volver al mapa</button>`; }
  ];
  // Lo que se manda si avisas de que algo está mal
  function aviso() {
    if (V.stage === 4) { const q = V.quiz[V.i]; return { q: byText(q.html), a: q.opts[V.qa[V.i]], ok: q.opts[0] }; }
    const w = what(), q = [w.q.q, w.d.at(-1), w.talk.prompt, w.write.q][V.stage];
    return { q: `${place().name}, ${w.title}. ${q}`, a: [w.q.opts[V.a0], [w.r[V.a1]?.[0], twist().r[V.a2]?.[0]].filter(Boolean).join(' / '), '', V.text][V.stage], ok: V.stage ? '' : w.q.opts[0] };
  }
  const byText = h => h.replace('<u>&emsp;&emsp;</u>', '___').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
  function visit() {
    if (!V) return '';
    return `<header class="top story"><div class="in stack"><button class="back" data-a="go" data-v="bloques">El mapa</button><div class="stack"><p class="placa chica" aria-label="${esc(place().name)}">${api.letras(esc(place().name))}</p><h1>${esc(what().title)}</h1></div></div></header>
<div class="in stack story"><ol class="steps five5">${STEPS.map((s, k) => `<li class="${k === V.stage ? 'cur' : k < V.stage ? 'did' : ''}" ${k === V.stage ? 'aria-current="step"' : ''}>${s}</li>`).join('')}</ol>${views[V.stage]()}${msg ? `<p class="note" role="alert">${msg}</p>` : ''}${V.stage < 5 ? Avisos.btn(V.stage === 4 ? V.quiz[V.i].id : [V.place, V.who, V.what, V.twist, V.stage].join(' '), aviso) : ''}</div>`;
  }
  function map() {
    if (!P.length) return `${api.head('Hoy solo una cosa', 'Elige qué te apetece practicar.', 'inicio', 'Inicio')}<div class="in"><div class="rows gap">${api.skills()}</div></div>`;
    const all = P.flatMap(p => p.what), got = all.filter(x => st().gifts[x.id]).length;
    return `${api.head('Sal a la calle', 'Elige un sitio. Alguien tiene un lío y te va a tocar a ti.', 'inicio', 'Inicio', Escenas.guiri())}
<div class="city">${Art.city()}${P.filter(p => HIT[p.id]).map(p => { const [x, y, w, h] = HIT[p.id]; return `<button class="hit" tabindex="-1" aria-hidden="true" style="left:${x / 3.6}%;top:${y / 4}%;width:${w / 3.6}%;height:${h / 4}%" data-a="mvisit" data-v="${p.id}"></button>`; }).join('')}${P.map(p => `<button class="pin" style="left:${p.x}%;top:${p.y}%" data-a="mvisit" data-v="${p.id}"><i></i><span class="placa">${api.letras(esc(p.name.replace(/^El (chi|aer|piso)/, (_, k) => k[0].toUpperCase() + k.slice(1)).replace(/ de Loli| de al lado/, '')))}</span></button>`).join('')}</div><div class="in">
<button class="btn" data-a="msomewhere">Sorpréndeme</button>
<section class="gap"><h2>Tus recuerdos</h2><p class="soft">${got} de ${all.length}. Te llevas uno cuando alguien se va contento.</p><ul class="shelf">${all.filter(x => st().gifts[x.id]).map(x => `<li title="${esc(x.gift[1])}"><span role="img" aria-label="${esc(x.gift[1])}">${x.gift[0]}</span></li>`).join('')}${'<li class="no"><span aria-hidden="true">?</span></li>'.repeat(got < all.length ? Math.min(5 - got % 5, all.length - got) : 0)}</ul></section>
<section class="gap"><h2>¿Hoy solo una cosa?</h2><div class="rows">${api.skills()}</div></section></div>`;
  }

  /* ---------- la visita ---------- */
  const show = (top = false) => { const y = scrollY; api.render(top); if (!top) scrollTo(0, y); save(); };
  const toEnd = () => (document.querySelector('#main') || document.querySelector('#turn'))?.scrollIntoView({ block: 'end' });
  function begin(p) {
    stop(); msg = ''; clip = null; V = { ...deal(p), stage: 0, part: 0, perm: mix(3), pts: [], text: '', qa: [], i: 0 };
    st().lios = [...st().lios, V.key].slice(-1500); st().lugar = { place: V.place, who: V.who, what: V.what, twist: V.twist }; for (const k of ['who', 'what', 'twist']) st().used[V[k]] = (st().used[V[k]] || 0) + 1;
    V.uso = Uso.start('calle', '', V.place, 5); Store.save(); save(); load(); api.go('visita'); speak([who().hello, ...what().d]);
  }
  function stage(n) {
    stop(); msg = ''; V.stage = n; V.perm = mix(3); Uso.at(V.uso, n + 1, 5);
    if (n === 4) { V.quiz = api.quiz(3); if (!V.quiz.length) return finish(); }
    show(true); if (n === 2) speak([what().talk.prompt]);
  }
  function finish() {
    const v = V.pts.reduce((a, b) => a + b, 0) / V.pts.length; V.end = v >= .7 ? 0 : v >= .4 ? 1 : 2; V.stage = 5;
    if (!V.end) { V.isnew = !st().gifts[V.what]; st().gifts[V.what] = (st().gifts[V.what] || 0) + 1; }
    api.done(V); show(true); speak([who().bye[V.end]]);
  }
  const actions = {
    mvisit(v) { begin(P.find(p => p.id === v)); }, msomewhere() { begin(anywhere()); },
    mline(v) { speak([v]); }, mhear() { speak([who().hello, ...what().d]); },
    mq(v) { stop(); V.a0 = +v; V.pts.push(+v === 0 ? 1 : 0); Liga.hit(`lio.${V.place}.${V.what}`, +v === 0 ? 1 : 0, true); show(); toEnd(); },
    mpick(v) {
      stop(); const r = V.part ? twist().r : what().r; V[V.part ? 'a2' : 'a1'] = +v; V.pts.push(PTS[v]); show(); toEnd(); speak([r[v][1]]);
    },
    mnext() {
      if (V.stage === 1 && !V.part) { stop(); V.part = 1; V.perm = mix(3); show(); toEnd(); return speak(twist().d); }
      if (V.stage === 4) { if (V.i + 1 < V.quiz.length) { V.i++; return show(true); } return finish(); }
      stage(V.stage + 1);
    },
    async mrec() {
      stop(); msg = ''; save(); const me = V;
      try {
        const r = await Sound.record(); if (V !== me || me.stage !== 2) return r.stop();
        rec = r; show();
        const b = await r.result; rec = null; if (V !== me) return; if (b.size) { if (!clip) api.count('grabaciones'); clip = b; } if (me.stage === 2) show();
      } catch (e) { rec = null; if (V === me) { if (['NotAllowedError', 'NotFoundError', 'SecurityError'].includes(e.name)) V.nomic = true; else msg = 'No he podido grabar. Prueba otra vez.'; show(); } }
    },
    mstop() { rec?.stop(); }, mmine() { stop(); Sound.play(clip); }, mshow() { stop(); V.model = true; show(); },
    async mmodel() { stop(); await Sound.load('lu-' + V.what.slice(3)); voice(mine(), what().talk.model); },
    mrate(v) { V.pts.push(+v); stage(3); },
    msend() {
      if (V.text.trim().split(/\s+/).filter(Boolean).length < 6) { msg = 'Escribe al menos una frase entera.'; return show(); }
      msg = ''; V.sent = true; V.pts.push(1); V.kept = api.keep(what().title, what().write.q, V.text.trim()); show(); toEnd();
    },
    mskip() { stage(4); },
    mquiz(v) { V.qa[V.i] = +v; V.pts.push(+v === 0 ? 1 : 0); Liga.hit(V.quiz[V.i].id, +v === 0 ? 1 : 0); api.mark(V.quiz[V.i].id, +v === 0); show(); toEnd(); }
  };
  document.addEventListener('input', e => { if (e.target.id === 'mtext' && V) { V.text = e.target.value; save(); } });
  return { map, visit, actions, stop, active: () => !!V, where: () => V && { place: V.place, stage: V.stage },
    init(a, places) {
      api = a; P = places; const v = Store.local.get(KEEP);
      // Si la página se recarga a mitad (por ejemplo al dar permiso al micro), se sigue donde estaba
      if (v && P.some(p => p.id === v.place && [p.who, p.what, p.twist].every((l, i) => l.some(x => x.id === v[['who', 'what', 'twist'][i]])))) { V = v; delete V.nomic; load(); return Date.now() - v.saved < 6e4; }
    }, deal: id => deal(P.find(p => p.id === id)), anywhere };
})();
