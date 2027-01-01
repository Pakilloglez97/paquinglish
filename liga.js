/* Rankings: el de la semana, la racha y los logros, para todos o solo entre amigos. Pantalla #ranking, tarjeta en Hoy y aviso al abrir la app.
   Cada semana, de lunes a domingo, se premia una cosa distinta (PREMIOS, en el orden de LIGA en Code.gs). Quien gana lleva una biznaga junto a su nombre la semana siguiente.
   Todo va apuntado con tiza en la barra de una taberna: madera barra.webp, grano tiza.webp (máscara de .tz), letra tiza.woff2 (Caveat Brush, licencia OFL).
   Store.state.liga = { semana: { a: { ejercicio: puntos }, o: lo mismo, solo de oído, f: { ejercicio: 1 } lo fallado a la primera, solo la semana de El Fino, v: los puntos de vocabulario, solo la de El Diccionario, g: los de gramática, solo la de El Catedrático } }, las tres últimas semanas. Cada ejercicio cuenta una vez por semana: reconocer 1 punto, escribir una palabra u ordenar 2, la frase entera 3. Si se acierta de dos maneras, la que más vale.
   No cuenta lo que valora uno mismo, ni «mi respuesta también es correcta», ni las palabras propias. Los días salen de Store.state.days: días practicando, no días entrando.
   El servidor manda los números de cada uno (gente) y quién ganó (antes); el orden se hace aquí. n.liga: última semana en que salió el aviso. */
window.Liga = (() => {
  const PREMIOS = {
    currante: ['El Currante', 'quien más puntos haga. Repetir el mismo ejercicio no suma', 'punto', 'puntos'],
    fino: ['El Fino', 'quien más acierte a la primera, en porcentaje y con 50 preguntas o más', '% a la primera', '% a la primera'],
    dicc: ['El Diccionario', 'quien más puntos haga con palabras, phrasal verbs, conectores y verbos irregulares', 'punto', 'puntos'],
    cate: ['El Catedrático', 'quien más puntos haga en gramática', 'punto', 'puntos'],
    oreja: ['La Oreja de Oro', 'quien más puntos haga escuchando', 'punto', 'puntos']
  }, ORDEN = Object.keys(PREMIOS), UNO = 2974, KEEP = 3, MIN = 50; // MIN: preguntas para entrar en El Fino, igual que en Code.gs. UNO: la primera semana, la del lunes 28 de diciembre de 2026
  const st = () => Store.state, esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), $ = s => document.querySelector(s), size = o => Object.keys(o || {}).length, suma = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
  const LOCAL = 'paquinglish-liga', week = () => Uso.week(), premio = w => ORDEN[(((w - UNO) % 5) + 5) % 5], many = (n, p) => `${n} ${PREMIOS[p][n === 1 ? 2 : 3]}`;
  let api, data = null, off = false, asked = 0, sent = '', tab = 'semana', solo = !!Store.local.get(LOCAL + '-amigos');

  /* ---------- contar ---------- */
  function put(k, id, n = 1) {
    const o = st().liga ??= {}, w = week(), s = o[w] ??= w === UNO ? { z: { x: 1 } } : {}; (s[k] ??= {})[id] = Math.max(s[k][id] || 0, n);
    for (const x of Object.keys(o)) if (x <= w - KEEP) delete o[x];
  }
  // Un acierto y sus puntos, 0 si está mal y null si no cuenta (lo que valora uno mismo). Lo guarda quien llama, con su Store.save
  const have = id => st().liga?.[week()]?.a?.[id] || 0, gana = {}, chapa = n => n > 0 && Account.on && Account.user ? ` <span class="lgmas" title="Puntos para el ranking"><span aria-hidden="true">+${n}</span><span class="lgoc">, ${n === 1 ? '1 punto' : n + ' puntos'}</span></span>` : '';
  function hit(id, n, ear) { if (/^lib-/.test(id)) return; if (n === null) return; if (!n) { if (premio(week()) === 'fino' && !have(id)) put('f', id); return delete gana[id]; } gana[id] = Math.max(0, n - have(id)); put('a', id, n); if (ear) put('o', id, n); const t = { dicc: 'v', cate: 'g' }[premio(week())]; if (t && api.tipo(id) === t) put(t, id, n); }
  // El «+2» al acertar: mas, antes de apuntarlo; gano, después. Si ya sumó esta semana no sale
  const mas = l => chapa(l.reduce((t, [id, n]) => t + (/^lib-/.test(id) ? 0 : Math.max(0, n - have(id))), 0)), gano = id => chapa(gana[id]);
  /* Los primeros días de la primera semana, antes de haber puntos. Salen de Store.state.semana, que apunta la última vez de cada ejercicio, y se cuentan con la misma regla para todos.
     Aquí solo se añade a liga, nunca se quita. Code.gs (deAntes_) hace la misma cuenta para quien aún no ha abierto esta versión */
  const DESDE = 1798412400, HASTA = 1798540200; // lunes 28 a las 0:00 y martes 29 a las 11:30, hora de Madrid, en segundos
  function antes() {
    if (week() > UNO + 1) return; const L = st().liga ??= {}, s = L[UNO] || { z: { x: 1 } }, a = s.a ??= {}; let n = 0; // z: ya están en puntos
    const sube = (o, k, v) => { if ((o[k] || 0) < v) { o[k] = v; n++; } };
    if (!s.z) { for (const o of [a, s.o || {}]) for (const k in o) { const [id, i] = k.split('#'), v = api.valen(id); sube(o, k, (i === undefined ? v[0] : v[i])?.[1] || 1); } s.z = { x: 1 }; n++; }
    for (const [id, [t, ok]] of Object.entries(st().semana || {})) { const r = st().review[id]; if (t >= DESDE && t < HASTA && ok && !(r && r.step === 0 && Math.abs(r.at / 1e3 - t) < 2)) for (const [k, v] of api.valen(id)) sube(a, k, v); }
    if (n) { L[UNO] = s; Store.save(); }
  }
  function merge(a = {}, b = {}) {
    const o = {}; for (const s of [a, b]) for (const w in s) for (const k in s[w]) { const d = (o[w] ??= {})[k] = { ...o[w][k] }; for (const x in s[w][k]) d[x] = Math.max(d[x] || 0, s[w][k][x]); }
    Object.keys(o).sort((x, y) => y - x).slice(KEEP).forEach(w => delete o[w]); return o;
  }
  const days = () => new Set(Object.keys(st().days).map(k => { const [y, m, d] = k.split('-'); return Math.floor(Date.UTC(y, m - 1, d) / 864e5); }));
  // Lo mío al momento, igual que lo cuenta Code.gs (cuenta_)
  // El Fino: qué parte de lo hecho esta semana salió bien a la primera, y cuántas preguntas van
  function fino(w) { const { a = {}, f = {} } = st().liga?.[w] || {}, all = size({ ...a, ...f }); return [all < MIN ? 0 : Math.round(Object.keys(a).filter(k => !f[k]).length / all * 100), all]; }
  function num(w) {
    const s = st().liga || {}, n = (x, k) => suma(s[x]?.[k]);
    return { currante: n(w, 'a'), oreja: n(w, 'o'), fino: fino(w)[0], dicc: n(w, 'v'), cate: n(w, 'g') }[premio(w)];
  }
  function mine() {
    const w = week(), d = days(), t = Uso.today(); let r = 0, i = d.has(t) ? t : t - 1; while (d.has(i)) { r++; i--; }
    return { a: suma(st().liga?.[w]?.a), racha: r, n: num(w) };
  }

  /* ---------- servidor ---------- */
  const mineData = () => data && data.of === Account.user ? data : null, live = () => { const d = mineData(); return d?.w === week() ? d : null; };
  function ask(gap) {
    if (!Account.on || !Account.user || Date.now() - asked < gap) return; asked = Date.now(); const of = Account.user, w = week(); sent = JSON.stringify(mine());
    Account.gente().then(r => {
      antes(); sent = JSON.stringify(mine());
      // Con el Code.gs de antes solo hay logros
      data = r.gente ? { of, w: r.w, gente: r.gente, antes: r.antes } : { of, w: 0, viejo: true, gente: [...r.top, ...(r.top.some(x => x.yo) ? [] : [r.yo])], yo: r.yo, total: r.total }; off = false;
    }).catch(() => { off = true; }).then(() => {
      if (api.view() === 'ranking') { const t = $('#lg-tabla'), f = document.activeElement?.closest?.('#lg-tabla [data-a]')?.dataset; if (t) t.outerHTML = tabla(); if (f) $(`#lg-tabla [data-a=${f.a}][data-v=${f.v}]`)?.focus({ preventScroll: true }); } else if (api.view() === 'inicio') { const c = $('#lg-card'); if (c) c.outerHTML = card(); aviso(); }
    });
  }
  // En Hoy se pregunta al entrar, y antes si has sumado algo
  const mira = () => { if (Account.ready) antes(), ask(sent !== JSON.stringify(mine()) ? 5e3 : 12e4); };

  /* ---------- ordenar ---------- */
  function lista(k, friends) {
    const d = mineData(); if (!d) return []; const me = mine(), v = { semana: x => x.n, racha: x => x.racha, logros: x => x.logros }[k];
    const l = d.gente.filter(x => !friends || x.yo || x.am).map(x => x.yo && !d.viejo ? { ...x, ...me } : x).filter(x => k === 'logros' || v(x) > 0).map(x => ({ ...x, v: v(x), t: k === 'semana' ? x.a : 0 }));
    l.sort((a, b) => b.v - a.v || b.t - a.t || (a.user < b.user ? -1 : 1));
    l.forEach((x, i) => { const y = l[i - 1]; x.pos = d.viejo ? x.pos : y && y.v === x.v && y.t === x.t ? y.pos : i + 1; }); return l;
  }
  const biz = u => mineData()?.antes?.gana.includes(u) ? `<span class="lgb" role="img" aria-label="Ganó la semana pasada" title="Ganó la semana pasada">${BIZ}</span>` : '';
  const BIZ = `<svg viewBox="0 0 40 60" aria-hidden="true"><path d="M20 30V58" stroke="#4d9a5a" stroke-width="4" stroke-linecap="round"/><circle cx="20" cy="18" r="16" fill="#d5e2ec"/>${[[20, 18], [20, 7], [30, 13], [30, 24], [20, 29], [10, 24], [10, 13]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke="#b9c9d6"/><circle cx="${x}" cy="${y}" r="1.500" fill="#e9b949"/>`).join('')}</svg>`;

  /* ---------- dibujos de la taberna ---------- */
  // Barriles en fila, el del medio delante. Se corta por los lados según el ancho
  const barril = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#17120f"/><circle cx="${x}" cy="${y}" r="${r - 4}" fill="none" stroke="#3a322d" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r - 9}" fill="#6d2c1d"/>${[-3, -2, -1, 0, 1, 2, 3].map(i => { const a = i * r / 3.6, b = Math.sqrt((r - 9) ** 2 - a * a); return `<path d="M${x + a} ${y - b}V${y + b}" stroke="#43180f" stroke-width="2.200"/>`; }).join('')}<path d="M${x - r + 11} ${y - r * .2}A${r - 9} ${r - 9} 0 0 1 ${x + r - 11} ${y - r * .2}Q${x} ${y - r * .45} ${x - r + 11} ${y - r * .2}" fill="#fff" opacity=".07"/><path d="M${x - 5} ${y + r - 20}h10v12h-10z" fill="#c9b27a"/><path d="M${x - 9} ${y + r - 22}h18v5h-18z" fill="#8a7440"/>`;
  const marco = (x, c) => `<path d="M${x} 6h50v36h-50z" fill="#7a5a2c"/><path d="M${x + 5} 11h40v26h-40z" fill="${c}"/>`;
  const bodega = (h, b) => `<svg class="lgbod" width="1600" height="${h}" viewBox="-800 0 1600 ${h}" aria-hidden="true">${b}</svg>`;
  const esm = (x, y, t, z = 15) => `<rect x="${x - 42}" y="${y - 12}" width="84" height="24" rx="6" fill="#fbf7ea" stroke="#20262c" stroke-width="1.500"/><rect x="${x - 39}" y="${y - 9}" width="78" height="18" rx="4" fill="none" stroke="#20262c" stroke-width=".8"/><text x="${x}" y="${y + 5.5}" text-anchor="middle" font-family="Overpass,sans-serif" font-weight="700" font-size="${z}" letter-spacing="${z > 14 ? 1 : .5}" fill="#20262c"><tspan fill="#c22a22">${t[0]}</tspan>${t.slice(1)}</text>`;
  const LADOS = [6, 5, 4, 3, 2, 1].flatMap(i => [-i * 127, i * 127]);
  const FILA = bodega(160, LADOS.map(x => barril(x, 108, 70)).join('') + barril(0, 116, 74) + esm(-127, 108, 'XIMÉNEZ', 12.5) + esm(127, 108, 'PAJARETE', 12.5));
  const PILA = bodega(236, marco(-155, '#8fb6c9') + marco(107, '#9dbb8c') + marco(-330, '#c9a15f') + marco(280, '#c9a15f') + LADOS.map(x => barril(Math.sign(x) * (Math.abs(x) - 4), Math.abs(x) % 254 ? 100 : 214, Math.abs(x) % 254 ? 66 : 58)).join('') + barril(0, 170, 80) + esm(-123, 100, 'SECO') + esm(123, 100, 'DULCE'));
  // Palotes de cinco en cinco. Con cuentas largas cada palote vale más, para que quepan
  const paso = max => [1, 2, 5, 10, 20, 50, 100].find(u => max / u <= 40) || 500;
  const palos = n => { let o = ''; for (let i = 0; i < n; i++) { const g = Math.floor(i / 5), k = i % 5, x = g * 31 + 5, j = (i * 37 % 5 - 2) * .6; o += k < 4 ? `M${x + k * 5.6 + j} ${2 + j}L${x + k * 5.6 - 1 + j} 22` : `M${x - 4} ${18 + j}L${x + 21} ${5 - j}`; } const w = Math.ceil(n / 5) * 31; return `<svg class="lgpal" viewBox="0 0 ${w} 24" style="width:${w}px" aria-hidden="true"><path d="${o}"/></svg>`; };
  const CERCO = '<svg class="lgcer" viewBox="0 0 354 80" preserveAspectRatio="none" aria-hidden="true"><path d="M40 9Q180-6 318 7Q356 14 349 42Q342 74 190 75Q20 79 6 48Q-4 14 70 5"/></svg>';
  const RAYA = '<svg class="lgray" viewBox="0 0 200 8" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5Q100 0 197 4"/></svg>';
  const VASO = '<svg class="lgvaso" viewBox="0 0 60 78" aria-hidden="true"><ellipse cx="31" cy="72" rx="27" ry="6" fill="#0004"/><path d="M8 6h44l-5 64H13z" fill="#fff5" stroke="#fffc" stroke-width="2"/><path d="M10 30h40l-3.500 38H13.500z" fill="#7a2d12"/><path d="M10 30h40l-.6 7H10.600z" fill="#b2541f"/><path d="M15 12l3 50" stroke="#fff9" stroke-width="3"/></svg>';
  const AZUL = '<div class="lgazul" aria-hidden="true"></div>';

  /* ---------- la línea de Hoy ----------
     Solo tu puesto y a cuánto está el siguiente. Paco no quiere que diga si te adelantan */
  function corta() {
    const l = lista('semana'), me = l.find(x => x.yo), first = l[0]; if (!me) return first ? `Ranking: ${esc(Normas.n(first.user))} va 1.º con ${first.v}${premio(week()) === 'fino' ? ' %' : ''}` : 'Ranking: aún no suma nadie';
    const up = l.filter(x => x.pos < me.pos).at(-1), down = l.find(x => x.pos > me.pos), gap = up && up.v - me.v, u = premio(week()) === 'fino' ? ' %' : '';
    return `Vas ${me.pos}.º${up ? gap ? `, a ${gap}${u} de ${esc(Normas.n(up.user))}` : `, empatas con ${esc(Normas.n(up.user))}` : down ? `, ${esc(Normas.n(down.user))} va a ${me.v - down.v}${u}` : ' esta semana'}`;
  }
  function card() {
    if (!Account.on || (Account.user && mineData()?.viejo)) return ''; // un servidor de antes no sabe de semanas
    return `<button class="lgcard" id="lg-card" data-a="lgver" data-v="semana"><span class="tz">${!Account.user ? 'Ranking: entra y juega' : live() ? corta() : 'Ranking de la semana'}</span>${api.arrow}</button>`;
  }

  /* ---------- el aviso ----------
     Una vez por semana, al abrir: quién ganó la anterior y qué se premia ahora. La primera vez explica de qué va. Nunca en mitad de un ejercicio */
  const nombres = l => l.map(u => esc(Normas.n(u))).join(', ').replace(/, ([^,]*)$/, ' y $1');
  function aviso() {
    const d = live(), w = week(), p = premio(w), last = st().n.liga || 0, g = d?.antes?.gana || [];
    if (!d || last >= w || !size(st().days) || api.view() !== 'inicio' || document.hidden || $('dialog[open]') || document.activeElement?.matches('input,textarea,select')) return;
    if (last && !g.length) return; // la semana pasada no jugó nadie
    st().n.liga = w; Store.save(); const won = g.includes(Account.user), old = d.antes && PREMIOS[d.antes.premio][0], e = document.createElement('dialog'); e.className = 'rgdia lgdia'; e.setAttribute('aria-labelledby', 'lg-t');
    const y = (n, yo) => `<li${yo ? ' class="yo"' : ''}><span>${n}</span><b>${yo ? num(w - 1) : d.antes.n}${d.antes.premio === 'fino' ? ' %' : ''}</b></li>`;
    e.innerHTML = `<div class="lgmuro">${PILA}<div class="lgtapa"><p class="lgch">${!last ? 'Nuevo' : g.length > 1 ? 'Empate' : esc(Normas.n(g[0]))}</p>${last ? `<p class="tz" aria-hidden="true">${d.antes.n}${d.antes.premio === 'fino' ? ' %' : ''}</p>` : ''}</div></div><div class="lgbarra"><div class="lgcol"><h2 id="lg-t" class="tz" tabindex="-1">${!last ? '¡Se abre la cuenta!' : won ? (g.length > 1 ? '¡Habéis ganado!' : '¡Has ganado!') : `¡A esta ${g.length > 1 ? 'invitan' : 'invita'} ${nombres(g)}!`}</h2>${RAYA}
      ${last ? `<p class="tz lgc">${old} de la semana${won ? '. Llevas una biznaga junto a tu nombre hasta el domingo.' : ''}</p><div class="lgcu"><ul class="tz">${g.slice(0, 3).map(u => y(u === Account.user ? 'tú' : esc(Normas.n(u)))).join('')}${won ? '' : y('tú', true)}</ul>${VASO}</div>` : '<p class="tz lgc">Cada semana hay ranking y se premia una cosa. El lunes se pasa el trapo, y de cero.</p>'}
      <p class="tz lgam">${last ? 'Cuenta nueva' : 'Esta semana'}: ${PREMIOS[p][0]}</p><p class="tz">Gana ${PREMIOS[p][1]}.${last ? '' : ' Y lleva una biznaga junto a su nombre toda la semana siguiente.'}</p>
      <div class="lgpie"><button class="btn">Ver cómo va</button><button class="link rgno">Ahora no</button></div></div>${AZUL}${won ? Logros.confeti() : ''}</div>`;
    e.querySelector('.rgno').onclick = () => e.close(); e.onclose = () => e.remove(); e.querySelector('.btn').onclick = () => { e.close(); tab = 'semana'; solo = false; api.go('ranking'); };
    document.body.append(e); e.showModal(); e.querySelector('h2').focus();
  }

  /* ---------- la pantalla ---------- */
  const TABS = { semana: 'Semana', racha: 'Racha', logros: 'Logros' };
  const boton = (a, v, t, on, cls) => `<button class="${cls}" data-a="${a}" data-v="${v}" aria-pressed="${on}">${t}</button>`;
  // La barra entera: pestañas, cuenta, azulejos y lo que va debajo
  function tabla() {
    const d = mineData(), old = d?.viejo, k = old ? 'logros' : tab, p = premio(week());
    const tabs = old ? '' : `<div class="lgchs" role="group" aria-label="Qué ranking">${Object.entries(TABS).map(([v, t]) => boton('lgtab', v, t, v === tab, 'lgch')).join('')}</div>`;
    const quien = old ? '' : `<div class="lgq" role="group" aria-label="Con quién">${[['todos', 'todos'], ['amigos', 'mis amigos']].map(([v, t]) => boton('lgquien', v, `<span class="tz">${t}</span>${RAYA}`, (v === 'amigos') === solo, '')).join('')}</div>`;
    const wrap = (h, foot = '') => `<div id="lg-tabla"><div class="lgbarra"><div class="in">${tabs}<div class="lgcab"><h2 class="tz">${{ semana: PREMIOS[p][0], racha: 'La racha', logros: 'Los logros' }[k]}</h2>${quien}</div>${h}</div></div>${AZUL}${foot && `<div class="in"><section class="gap">${foot}</section></div>`}${d ? `<div class="in">${Normas.link(d.gente.map(x => x.user))}</div>` : ''}</div>`;
    if (!d) return wrap(`<p class="tz" role="status">${off ? 'No se ha podido cargar. Prueba más tarde.' : 'Cargando…'}</p>`);
    if (k === 'semana' && d.w !== week()) return wrap('<p class="tz" role="status">Ha empezado otra semana. Cargando…</p>');
    const cats = api.cats(), l = lista(k, solo && !old), i = l.findIndex(x => x.yo), me = l[i], total = old ? d.total : l.length, u = paso(l[0]?.v || 0), cosa = n => k === 'semana' ? p === 'fino' ? '%' : PREMIOS[p][n === 1 ? 2 : 3] : k === 'racha' ? n === 1 ? 'día' : 'días' : n === 1 ? 'logro' : 'logros';
    const li = x => `<li class="${x.yo ? 'me' : ''}">${x.yo ? CERCO : ''}<div class="lgn"><b class="tz"><i>${x.pos}.</i> <span>${x.yo ? 'Tú' : esc(Normas.n(x.user))}</span></b>${biz(x.user)}</div>${k === 'logros' ? `<div class="lgcat"><span class="mini">${Art.rank(x.cat)}</span>${esc((cats[x.cat] || cats[0]).name)}</div>` : palos(Math.max(1, Math.floor(x.v / u)))}<div class="lgv tz"><b>${x.v}</b> <small>${cosa(x.v)}</small></div></li>`;
    const intro = { semana: `Gana ${PREMIOS[p][1]}.`, racha: 'Días seguidos practicando. Entrar sin practicar no suma.', logros: 'Quién tiene más.' }[k];
    const alone = solo && !old && !d.gente.some(x => x.am), top = l.slice(0, 7), out = me && i >= 7;
    const where = out ? `<p class="puesto tz">Vas en el puesto <b>${me.pos}</b>${total ? ` de <b>${total}</b>` : ''}.</p>` : !me && l.length ? `<p class="puesto tz">${k === 'racha' ? 'Practica hoy y empiezas racha.' : p === 'fino' && k === 'semana' ? `Llevas ${fino(week())[1]} de las ${MIN} preguntas que hacen falta para salir aquí.` : 'Todavía no has sumado.'}</p>` : '';
    const list = l.length ? `<ol class="lgl">${top.map(li).join('')}${out ? (i > 7 ? '<li class="hueco tz" aria-hidden="true">···</li>' : '') + li(me) : ''}</ol>` : `<p class="tz">Todavía no ha sumado nadie. ${k === 'semana' ? 'El primero que haga algo se pone en cabeza.' : 'Practica hoy y estrénalo tú.'}</p>`;
    const nota = `${u > 1 && k !== 'logros' ? `Cada palote son ${u} ${cosa(u)}. ` : ''}${k === 'semana' ? 'El lunes se pasa el trapo, y de cero.' : ''}`;
    const g = d.antes?.gana || [], foot = k !== 'semana' ? '' : `${g.length ? `<p class="lgant">${BIZ}<span>La semana pasada ${g.length > 1 ? 'ganaron' : 'ganó'} <b>${nombres(g)}</b>, ${PREMIOS[d.antes.premio][0]}, con ${many(d.antes.n, d.antes.premio)}.</span></p>` : ''}<details class="lgsig"><summary>Cómo funciona y qué viene después</summary><div><p>Cuanto más tienes que escribir, más vale:</p><ul><li><b>1 punto</b> por elegir la buena, escuchar y leer, o los líos de la calle.</li><li><b>2 puntos</b> por escribir una palabra o poner la frase en orden.</li><li><b>3 puntos</b> por la frase entera: traducir, transformar, corregir o un dictado.</li></ul><p>Cada ejercicio cuenta una vez por semana, así que repetir el mismo no suma. Tampoco suma lo que te valoras tú. Si hay empate, manda quien lleve más puntos en total.</p><p>El lunes todos empiezan de cero y se premia otra cosa:</p><ol>${[1, 2, 3, 4].map(n => premio(week() + n)).map(x => `<li><b>${PREMIOS[x][0]}</b>, ${PREMIOS[x][1]}.</li>`).join('')}</ol></div></details>`;
    return wrap(`<p class="tz lgin">${intro}</p>${off ? '<p class="tz" role="status">Sin conexión. Esto es lo último que se cargó.</p>' : ''}${alone ? '<p class="tz">Todavía no tienes amigos aquí. Manda tu código y os veréis los dos.</p>' : ''}${where}${list}${nota ? `<p class="tz lgtr">${nota}</p>` : ''}`, foot);
  }
  function view() {
    const h = `<header class="top lgmuro">${FILA}<div class="in"><button class="back" data-a="go" data-v="inicio">Inicio</button></div><div class="lgtapa"><h1 class="lgch">Ranking</h1></div></header>`, end = `<div class="in">${Amigos.card()}<button class="btn alt gap" data-a="go" data-v="logros">Ver mis logros</button></div>`;
    const sin = (t, b = '') => `${h}<div class="lgbarra"><div class="in"><p class="tz">${t}</p>${b}</div></div>${AZUL}${end}`;
    if (!Account.on) return sin('El ranking necesita cuentas, y aquí no están activadas.');
    if (!Account.user) return sin('Entra en tu cuenta para ver los rankings y salir en ellos.', '<button class="btn" data-a="go" data-v="cuenta">Entrar</button>');
    ask(3e4); return h + tabla() + end;
  }
  const actions = {
    lgver(v) { if (!Account.user) return api.go('cuenta'); tab = v; api.go('ranking'); }, lgtab(v) { tab = v; api.refresh(); },
    lgquien(v) { solo = v === 'amigos'; Store.local.set(LOCAL + '-amigos', solo || null); api.refresh(); }
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && api && ['inicio', 'ranking'].includes(api.view())) mira(); });
  return { init(a) { api = a; }, hit, mas, gano, merge, mira, card, view, biz, actions, test: { antes, aviso, mine, premio, week, set: d => { data = d; }, lista, num } };
})();
