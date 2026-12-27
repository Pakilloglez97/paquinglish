/* Tres cosas: Uso cuenta qué secciones se usan, «Sugerencias» manda un mensaje a quien hace la app y «Panel» lo enseña todo.
   El panel solo sale en la cuenta que dice el Apps Script (DEV en Code.gs). Aquí se esconde la pestaña, pero quien decide es el servidor, en cada petición.
   Store.state.uso = { semana: { 'seccion.NIVEL': [empezadas, terminadas] } }. La semana es el número de lunes desde 1970. Las pantallas que solo se miran van sin nivel: [veces].
   Viaja con el progreso, así que no hace peticiones propias. No guarda nada de lo que se escribe. */
window.Uso = (() => {
  const KEEP = 26; let level = () => '', last = '';
  const week = () => Math.floor((Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5) + 3) / 7);
  function add(key, i) {
    const u = Store.state.uso ??= {}, w = u[week()] ??= {}, v = w[key] ??= i || key.includes('.') ? [0, 0] : [0]; v[i]++;
    Object.keys(u).sort((a, b) => b - a).slice(KEEP).forEach(k => delete u[k]);
    Store.local.set('paquinglish', Store.state); // sin Store.save: sube con lo siguiente que se guarde
  }
  const keyOf = (sec, lv) => sec + '.' + (lv || level());
  // Qué sección es una sesión de app.js
  const of = s => ({ exam: 'examen', oir: 'listening', lectura: 'reading', fallos: 'fallos', clase: 'clase', lazos: 'conectores', verbos: 'irregulares', cinco: 'cinco', fijos: 'gramatica', ronda: 'gramatica', bloque: s.blocks[0] === 'grammar' ? 'gramatica' : s.blocks[0], vocab: { pv: 'phrasal', co: 'conectores' }[s.words] || 'vocabulario' })[s.mode];
  const LOOK = { teoria: 'teoria', ver: 'listas', listas: 'listas', clase: 'miclase', preparar: 'miclase', textos: 'miclase', dudas: 'miclase', semana: 'plan', progreso: 'progreso', logros: 'logros', ranking: 'ranking', amigos: 'amigos' };
  function merge(a = {}, b = {}) {
    const o = {}; for (const u of [a, b]) for (const w in u) for (const k in u[w]) { const x = (o[w] ??= {})[k]; o[w][k] = u[w][k].map((n, i) => Math.max(n, x?.[i] || 0)); } return o;
  }
  return { week, of, merge, init(l) { level = l; }, start(sec, lv) { const k = keyOf(sec, lv); add(k, 0); return k; }, end(k) { if (k) add(k.includes('.') ? k : keyOf(k), 1); },
    see(v) { const k = LOOK[v]; if (k && v !== last) add(k, 0); last = v; } };
})();

window.Panel = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), $ = s => document.querySelector(s), n1 = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const SECS = { cinco: '5 minutos', calle: 'Sal a la calle', gramatica: 'Gramática', vocabulario: 'Vocabulario', phrasal: 'Phrasal verbs', conectores: 'Conectores', irregulares: 'Verbos irregulares', libreta: 'Mi libreta', reading: 'Reading', listening: 'Listening', writing: 'Writing', speaking: 'Speaking', examen: 'Exámenes', fallos: 'Mis fallos', retos: 'Reto del día', amigo: 'Retar a un amigo', chat: 'William y Loli', clase: 'Repaso de mi clase', nivel: 'Test de nivel' };
  const LOOKS = { teoria: 'Teoría de gramática', listas: 'Listas de palabras', miclase: 'Mi clase', plan: 'Plan de la semana', progreso: 'Tu progreso', logros: 'Logros', ranking: 'Ranking', amigos: 'Mis amigos' };
  const SKILLS = { grammar: 'Gramática', vocab: 'Vocabulario', reading: 'Reading', listening: 'Listening', writing: 'Writing', speaking: 'Speaking' };
  const WHY = { raro: 'Suena raro', mia: 'Mi respuesta era correcta', errata: 'Hay una errata', otra: 'Otra cosa' };
  const MAX = 400, DRAFT = 'paquinglish-sugerencia';
  let api, data = null, asked = 0, off = '', tab = 'uso', F = { w: 4, lv: '', me: false }, busy = '', msg = '', sent = false;
  const old = (e, t) => e.message === 'Acción desconocida.' ? t : e.message;
  const day = d => new Date(d * 864e5).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' }), date = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5), monday = w => w * 7 - 3;

  /* ---------- sugerencias ---------- */
  const draft = () => Store.local.get(DRAFT) || { text: '' };
  function sugerir() {
    const h = api.head('Sugerencias', '¿Qué cambiarías? ¿Qué echas en falta? ¿Qué te gusta?', 'inicio');
    if (!Account.on) return `${h}<div class="in"><p class="gap">Las sugerencias necesitan cuentas, y aquí no están activadas.</p></div>`;
    if (!Account.user) return `${h}<div class="in stack gap"><p>Entra en tu cuenta para mandar una sugerencia. Así se sabe de quién es.</p><button class="btn" data-a="go" data-v="cuenta">Entrar o crear cuenta</button></div>`;
    if (sent) return `${h}<div class="in stack gap"><p class="won" role="status"><b>Enviada. Gracias, ${esc(Account.user)}.</b></p><button class="btn" data-a="sgotra">Escribir otra</button><button class="btn alt" data-a="go" data-v="yo">Volver a Yo</button></div>`;
    const t = draft().text;
    return `${h}<div class="in stack gap"><label class="field"><span>Tu sugerencia</span><textarea id="sg-t" rows="6" maxlength="${MAX}">${esc(t)}</textarea></label><p class="soft" id="sg-n">${t.length} de ${MAX} letras</p>
${msg ? `<p role="status"><b>${esc(msg)}</b></p>` : ''}<button class="btn" data-a="sgenviar" ${busy ? 'disabled' : ''}>${busy ? 'Enviando…' : 'Enviar'}</button><p class="soft">Le llega a quien hace la app, con tu usuario. Puedes mandar cinco al día.</p></div>`;
  }
  async function enviar() {
    if (busy) return; const d = draft(), text = d.text.trim();
    if (text.length < 3) { msg = 'Escribe primero tu sugerencia.'; return api.refresh(); }
    // El id va con el borrador: si se corta y se repite, no llega dos veces
    if (!d.id) { d.id = 'sg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); Store.local.set(DRAFT, d); }
    busy = 'sg'; msg = ''; api.refresh();
    try { await Account.panel('sugerir', { id: d.id, text }); Store.local.set(DRAFT, null); sent = true; } catch (e) { msg = old(e, 'Las sugerencias todavía no están activadas. Lo que has escrito se queda guardado aquí.'); }
    busy = ''; if (api.view() === 'sugerir') api.refresh();
  }

  /* ---------- panel: datos ---------- */
  function ask(gap = 6e4) {
    if (Date.now() - asked < gap) return; asked = Date.now(); const of = Account.user;
    Account.panel('panel').then(r => { data = { ...r, of, at: Date.now() }; off = ''; Account.dev = fresh().length; }).catch(e => { off = old(e, 'Falta poner la versión nueva del Google Script.'); }).then(() => { if (api.view() === 'panel') api.refresh(); });
  }
  const fresh = () => data.sug.filter(x => !x.vista), folk = () => data.users.filter(u => F.me || u.user !== Account.user);
  // Suma del periodo y nivel elegidos: por sección, quién la usa, cuántas veces y cuántas termina
  function sum(users, weeks, lv) {
    const from = Uso.week() - weeks + 1, o = {};
    for (const u of users) for (const w in u.uso) if (w >= from) for (const k in u.uso[w]) {
      const [sec, l] = k.split('.'); if (lv && l && l !== lv) continue; const x = o[sec] ??= { who: new Set(), a: 0, b: 0 }, v = u.uso[w][k]; x.who.add(u.user); x.a += v[0]; x.b += v[1] || 0;
    }
    return o;
  }
  const order = (o, names) => Object.keys(names).filter(k => o[k]).map(k => ({ k, name: names[k], n: o[k].who.size, who: [...o[k].who], a: Math.max(o[k].a, o[k].b), b: o[k].b })).sort((x, y) => y.n - x.n || y.a - x.a);
  const active = (u, w) => u.uso[w] !== undefined || u.dias.some(d => Math.floor((d + 3) / 7) === w);

  /* ---------- panel: pantallas ---------- */
  const opt = (v, t, now) => `<option value="${v}" ${String(now) === String(v) ? 'selected' : ''}>${t}</option>`;
  function uso() {
    const us = folk(), o = sum(us, F.w, F.lv), l = order(o, SECS), look = order(o, LOOKS), top = Math.max(1, ...l.map(x => x.n)), who = new Set(l.flatMap(x => x.who)), a = l.reduce((n, x) => n + x.a, 0), b = l.reduce((n, x) => n + x.b, 0);
    const none = Object.keys(SECS).filter(k => !o[k]).map(k => SECS[k]), since = Math.min(...data.users.flatMap(u => Object.keys(u.uso).map(Number)));
    return `<div class="pnf"><label class="field"><span>Periodo</span><select id="pn-w" data-pn="w">${opt(1, 'Esta semana', F.w)}${opt(4, '4 semanas', F.w)}${opt(12, '12 semanas', F.w)}</select></label><label class="field"><span>Nivel</span><select id="pn-lv" data-pn="lv">${opt('', 'Todos', F.lv)}${['B1', 'B2', 'C1'].map(x => opt(x, x, F.lv)).join('')}</select></label></div>
<label class="pnme"><input type="checkbox" id="pn-me" data-pn="me" ${F.me ? 'checked' : ''}>Contarme también a mí</label>
<dl class="pnk"><div><dt>Personas</dt><dd>${who.size}</dd></div><div><dt>Prácticas</dt><dd>${a}</dd></div><div><dt>Terminadas</dt><dd>${a ? Math.round(b / a * 100) + ' %' : '–'}</dd></div></dl>
<section class="gap"><h2>Lo que más se usa</h2>${l.length ? `<ol class="pnl">${l.map(x => `<li><b>${x.name}</b><span class="pnb" aria-hidden="true"><i style="width:${x.n / top * 100}%"></i></span><span>${n1(x.n, 'persona', 'personas')}, ${n1(x.a, 'vez', 'veces')}. Terminadas, el ${Math.round(x.b / x.a * 100)} %</span></li>`).join('')}</ol><p class="soft">La barra es cuánta gente lo usa. Si empatan, va antes lo que más veces se hace.</p>` : '<p>Todavía no hay nada en este periodo.</p>'}</section>
${l.length && none.length ? `<section class="gap"><h2>Lo que nadie ha tocado</h2><p>${none.join(', ')}.</p></section>` : ''}
${look.length ? `<section class="gap"><h2>Pantallas que se miran</h2><ul class="pnm">${look.map(x => `<li><b>${x.name}</b><span>${n1(x.n, 'persona', 'personas')}, ${n1(x.a, 'vez', 'veces')}</span></li>`).join('')}</ul>${F.lv ? '<p class="soft">Aquí el nivel no cuenta.</p>' : ''}</section>` : ''}
${isFinite(since) ? `<p class="soft gap">Se cuenta desde la semana del ${day(monday(since))}.</p>` : ''}`;
  }
  const ago = t => { if (!t) return 'Aún no ha entrado'; const d = today() - Math.floor((t - new Date().getTimezoneOffset() * 6e4) / 864e5); return d <= 0 ? 'Hoy' : d === 1 ? 'Ayer' : `Hace ${d} días`; };
  function gente() {
    const us = [...folk()].sort((a, b) => b.t - a.t), now = Uso.week(), ws = [...Array(8)].map((_, i) => now - 7 + i), joined = u => Math.floor((Math.floor(u.alta / 864e5) + 3) / 7), since = n => us.filter(u => joined(u) > now - n).length;
    const bars = f => { const ns = ws.map(w => us.filter(u => f(u, w)).length), top = Math.max(1, ...ns); return `<ol class="pnw">${ws.map((w, i) => `<li title="Semana del ${day(monday(w))}: ${n1(ns[i], 'persona', 'personas')}"><b>${ns[i]}</b><i style="height:${ns[i] / top * 96}px"></i><span>${day(monday(w)).replace(' ', '<br>')}</span></li>`).join('')}</ol>`; };
    return `<label class="pnme"><input type="checkbox" id="pn-me" data-pn="me" ${F.me ? 'checked' : ''}>Contarme también a mí</label>
<dl class="pnk"><div><dt>Cuentas</dt><dd>${us.length}</dd></div><div><dt>Altas esta semana</dt><dd>${since(1)}</dd></div><div><dt>Altas en 4 semanas</dt><dd>${since(4)}</dd></div></dl>
<section class="gap"><h2>Altas cada semana</h2>${bars((u, w) => joined(u) === w)}</section>
<section class="gap"><h2>Gente que practica cada semana</h2>${bars(active)}<p class="soft">Cada barra empieza el lunes de esa fecha.</p></section>
<section class="gap"><h2>Quién es quién</h2>${us.map(u => {
      const fav = order(sum([u], 12, ''), SECS).sort((a, b) => b.a - a.a).slice(0, 3), sk = Object.keys(SKILLS).filter(k => u.dest[k]);
      return `<details class="pnp"><summary><span>${esc(u.user)}</span><small>${ago(u.t)}</small></summary><dl class="pnd"><div><dt>Cuenta creada</dt><dd>${u.alta ? day(Math.floor(u.alta / 864e5)) : '–'}</dd></div><div><dt>Nivel</dt><dd>${u.nivel || 'Sin elegir'}</dd></div><div><dt>Días que ha practicado</dt><dd>${u.total}</dd></div><div><dt>Logros</dt><dd>${u.logros}</dd></div><div><dt>Lo que más hace, en 12 semanas</dt><dd>${fav.length ? fav.map(x => `${x.name} (${x.a})`).join(', ') : 'Nada todavía'}</dd></div>${sk.length ? `<div><dt>Ejercicios hechos desde siempre</dt><dd>${sk.map(k => `${SKILLS[k]} ${u.dest[k]}`).join(', ')}</dd></div>` : ''}</dl></details>`; }).join('')}</section>`;
  }
  function buzon() {
    const card = x => `<article class="card one"><h3>${esc(x.user)}</h3><p class="soft">${date(x.fecha)}</p><p class="pnt">${esc(x.texto)}</p><button class="link" data-a="pnvista" data-v="${esc(x.id)}" data-n="${x.vista ? 0 : 1}" ${busy ? 'disabled' : ''}>${busy === x.id ? 'Un momento…' : x.vista ? 'Marcar como nueva' : 'Marcar como leída'}</button></article>`, f = fresh(), l = data.sug.filter(x => x.vista);
    return `${msg ? `<p role="status" class="gap"><b>${esc(msg)}</b></p>` : ''}<section class="gap"><h2>Sugerencias nuevas</h2>${f.length ? `<div class="cards">${f.map(card).join('')}</div>` : '<p>No hay ninguna sin leer.</p>'}</section>
${l.length ? `<section class="gap"><details><summary><span>Ya leídas</span><small>${l.length}</small></summary><div class="cards">${l.map(card).join('')}</div></details></section>` : ''}
<section class="gap"><h2>Avisos de «Esto está mal»</h2>${data.avisos.length ? `<div class="cards">${data.avisos.map(x => `<article class="card one"><h3>${WHY[x.motivo] || 'Otra cosa'}</h3><p class="soft">${esc(x.user)}, ${date(x.fecha)}</p>${x.frase ? `<p lang="en">${esc(x.frase)}</p>` : ''}${x.respuesta ? `<p>Contestó: <b lang="en">${esc(x.respuesta)}</b></p>` : ''}${x.correcta ? `<p>La app dice: <b lang="en">${esc(x.correcta)}</b></p>` : ''}${x.nota ? `<p class="pnt">${esc(x.nota)}</p>` : ''}<p class="soft">${esc(x.ejercicio)}</p></article>`).join('')}</div>` : '<p>No hay ninguno.</p>'}</section>`;
  }
  function panel() {
    const h = api.tabHead('Panel', 'Qué usa la gente y qué te dice.');
    if (Account.dev === undefined) return `${h}<div class="in"><p class="gap">Esta pantalla no es para tu cuenta.</p></div>`;
    ask(); if (data?.of !== Account.user) data = null;
    if (!data) return `${h}<div class="in"><p class="gap" role="status">${off ? esc(off) : 'Cargando…'}</p>${off ? '<button class="btn alt gap" data-a="pnotra">Probar otra vez</button>' : ''}</div>`;
    const f = fresh().length;
    return `${h}<div class="in pn"><div class="seg three" role="group" aria-label="Panel">${[['uso', 'Uso'], ['gente', 'Gente'], ['buzon', f ? `Buzón (${f})` : 'Buzón']].map(([k, t]) => `<button data-a="pntab" data-v="${k}" aria-pressed="${k === tab}">${t}</button>`).join('')}</div>
${off ? `<p class="soft" role="status">${esc(off)} Esto es lo último que se cargó.</p>` : ''}${{ uso, gente, buzon }[tab]()}
<button class="link gap" data-a="pnotra">Actualizar</button></div>`;
  }
  const actions = {
    sgenviar: enviar, sgotra() { sent = false; msg = ''; api.refresh(); $('#sg-t')?.focus(); },
    pntab(v) { tab = v; msg = ''; api.refresh(); }, pnotra() { off = ''; asked = 0; api.refresh(); },
    async pnvista(id, v) {
      if (busy) return; busy = id; msg = ''; api.refresh();
      try { await Account.panel('sugVista', { id, v: +v }); data.sug.find(x => x.id === id).vista = +v; Account.dev = fresh().length; } catch (e) { msg = e.message; }
      busy = ''; if (api.view() === 'panel') api.refresh();
    }
  };
  const ICON = '<svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true"><rect x="4" y="10" width="36" height="25" rx="4" fill="var(--yellow)"/><path d="M6 13l16 13 16-13" fill="none" stroke="#10202f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function init(a) {
    api = a; Uso.init(a.level);
    document.addEventListener('input', e => { if (e.target.id !== 'sg-t') return; const text = e.target.value; Store.local.set(DRAFT, { ...draft(), text }); $('#sg-n').textContent = `${text.length} de ${MAX} letras`; });
    document.addEventListener('change', e => { const k = e.target.dataset.pn; if (!k) return; F[k] = k === 'me' ? e.target.checked : k === 'w' ? +e.target.value : e.target.value; const id = e.target.id; api.refresh(); $('#' + id)?.focus({ preventScroll: true }); });
  }
  return { init, actions, icon: ICON, leave(v) { if (v !== 'sugerir') sent = false; msg = ''; }, views: { panel, sugerir },
    // La quinta pestaña, con las sugerencias sin leer
    tab: () => Account.dev === undefined ? [] : [['panel', Account.dev ? `Panel (${Account.dev})` : 'Panel', '<path d="M4 20V11M10 20V4M16 20v-7M21 20H3"/>']] };
})();
