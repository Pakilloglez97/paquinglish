/* Uso cuenta qué se usa, Encuesta pregunta (voto, tres preguntas y una a la semana), «Sugerencias» manda un mensaje y «Panel» lo enseña todo.
   El panel solo sale en la cuenta que dice el Apps Script (DEV en Code.gs). Aquí se esconde la pestaña, pero quien decide es el servidor, en cada petición.
   Todo viaja con el progreso, sin peticiones propias, y se borra con la cuenta. En Store.state:
   uso = { semana: { 'seccion.NIVEL': [empezadas, terminadas], 'seccion.NIVEL:cual': [...], pantalla: [veces], 't_seccion': [segundos], 'h_18': [segundos entre las 18 y las 19] } }, 12 semanas. La semana es el número de lunes desde 1970
   dia = lo mismo por días, los últimos 15
   deja = { sesion: [fecha, 'seccion.NIVEL:cual', pregunta, de cuántas] }; al terminarla queda [fecha]
   votos = { 'seccion:cual': [fecha, 1 o -1, nivel] }; voto = último día que se preguntó
   uno = [fecha, sección]: lo primero que se hizo
   perfil = { t, para, edad, por }; semanal = { semana: [fecha, pregunta, respuesta] }, con respuesta null si se saltó o se borró
   El tiempo cuenta con la app a la vista y tocándola: se para a los 2 minutos sin tocar, salvo que suene un audio o se esté grabando.
   No se guarda nada de lo que se escribe en los ejercicios. */
window.Uso = (() => {
  const WEEKS = 12, DAYS = 15, LEFT = 40, VOTES = 150; let level = () => '', last = '', pend = null;
  const st = () => Store.state, today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5), week = () => Math.floor((today() + 3) / 7);
  week.FIRST = 2973; // la semana en que se empezó a contar, un domingo
  const save = () => Store.local.set('paquinglish', st()); // sin Store.save: sube con lo siguiente que se guarde
  const newest = (o, n) => Object.keys(o).sort((a, b) => o[b][0] - o[a][0]).slice(n).forEach(k => delete o[k]);
  function add(key, i, by = 1) {
    for (const [f, now, keep] of [['uso', week(), WEEKS], ['dia', today(), DAYS]]) {
      const u = st()[f] ??= {}, w = u[now] ??= {}, v = w[key] ??= key.includes('.') ? [0, 0] : [0]; v[i] += by;
      Object.keys(u).sort((a, b) => b - a).slice(keep).forEach(k => delete u[k]);
    }
  }
  const both = (t, i) => { add(t.k, i); if (t.det) add(t.k + ':' + t.det, i); };
  // Una práctica: sección, nivel, cuál (tema, sitio, examen...), cuántas preguntas tiene y, si ya tiene nombre, su sid
  const token = (sec, lv, det = '', sid) => ({ k: sec + '.' + (lv || level()), det: /^[\w-]{1,40}$/.test(det || '') ? det : '', sid });
  function start(sec, lv, det, n, sid) {
    if (!st().uno && !Object.keys(st().uso || {}).length && !Object.keys(st().days || {}).length) st().uno = [Date.now(), sec];
    const t = token(sec, lv, det, sid || (n ? Date.now().toString(36) + Math.random().toString(36).slice(2, 5) : '')); pend = null; both(t, 0); if (n) at(t, 1, n); save(); return t;
  }
  // Por qué pregunta va. Lo que no se termina se queda aquí
  function at(t, i, n) {
    if (!t?.sid) return; const d = st().deja ??= {}, x = d[t.sid]; if (x && (x.length < 2 || x[2] === i)) return;
    d[t.sid] = [Date.now(), t.k + (t.det ? ':' + t.det : ''), i, n]; newest(d, LEFT); save();
  }
  function end(t) {
    if (!t) return; if (typeof t === 'string') t = t.includes('.') ? { k: t } : token(t); // prácticas empezadas antes de esta versión
    both(t, 1); if (t.sid) (st().deja ??= {})[t.sid] = [Date.now()]; const [sec, lv] = t.k.split('.'); if (sec !== 'nivel') pend = { key: sec + (t.det ? ':' + t.det : ''), lv }; save();
  }
  /* El tiempo. Se junta en memoria y se apunta cada medio minuto o al salir */
  const TICK = 5, IDLE = 12e4; let touched = Date.now(), ticked = Date.now(), where = () => '', spent = {};
  function tick() {
    const now = Date.now(), gone = Math.min(TICK * 2, Math.round((now - ticked) / 1e3)); ticked = now;
    if (document.hidden || (now - touched > IDLE && !Sound.busy)) return; for (const k of ['t_' + (where() || 'resto'), 'h_' + new Date().getHours()]) spent[k] = (spent[k] || 0) + gone;
    if (Object.values(spent).reduce((a, b) => a + b, 0) >= 60) flush();
  }
  function flush() { const l = Object.entries(spent).filter(x => x[1]); if (!l.length) return; spent = {}; l.forEach(([k, n]) => add(k, 0, n)); save(); }
  function clock(f) {
    where = f; setInterval(tick, TICK * 1e3); for (const e of ['pointerdown', 'keydown', 'scroll', 'input']) document.addEventListener(e, () => { touched = Date.now(); }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else touched = ticked = Date.now(); }); addEventListener('pagehide', flush);
  }
  // Qué sección es una sesión de app.js
  const of = s => ({ exam: 'examen', oir: 'listening', lectura: 'reading', fallos: 'fallos', clase: 'clase', lazos: 'conectores', verbos: 'irregulares', cinco: 'cinco', fijos: 'gramatica', ronda: 'gramatica', bloque: s.blocks[0] === 'grammar' ? 'gramatica' : s.blocks[0], vocab: { pv: 'phrasal', co: 'conectores' }[s.words] || 'vocabulario' })[s.mode];
  const LOOK = { teoria: 'teoria', ver: 'listas', listas: 'listas', clase: 'miclase', preparar: 'miclase', textos: 'miclase', dudas: 'miclase', semana: 'plan', progreso: 'progreso', logros: 'logros', ranking: 'ranking', amigos: 'amigos' };
  function merge(a = {}, b = {}) {
    const o = {}; for (const u of [a, b]) for (const w in u) for (const k in u[w]) { const x = (o[w] ??= {})[k]; o[w][k] = u[w][k].map((n, i) => Math.max(n, x?.[i] || 0)); } return o;
  }
  const latest = (a = {}, b = {}) => { const o = { ...a }; for (const k in b) if (!o[k] || b[k][0] >= o[k][0]) o[k] = b[k]; return o; };
  function join(out, o, n) {
    for (const k of ['uso', 'dia']) out[k] = merge(o[k], n[k]); for (const k of ['deja', 'votos', 'semanal']) out[k] = latest(o[k], n[k]);
    out.voto = Math.max(o.voto || 0, n.voto || 0); out.perfil = (o.perfil?.t || 0) > (n.perfil?.t || 0) ? o.perfil : n.perfil || {}; if (o.uno || n.uno) out.uno = [o.uno, n.uno].filter(Boolean).sort((a, b) => a[0] - b[0])[0];
  }
  return { today, week, of, merge, join, token, start, at, end, tick, flush, init(l, w) { level = l; clock(w); },
    see(v) { const k = LOOK[v]; if (k && v !== last) { add(k, 0); save(); } last = v; },
    /* El voto. Se ofrece en la pantalla del resultado, como mucho una vez al día y no de lo mismo en dos semanas */
    asking(view) {
      if (!pend) return null; pend.view ??= view; if (pend.view !== view) return pend = null;
      if (pend.show === undefined) { const v = st().votos?.[pend.key]; pend.show = !!Account.user && (st().voto || 0) < today() && !(v && Date.now() - v[0] < 14 * 864e5); if (pend.show) { st().voto = today(); save(); } }
      return pend.show ? { v: pend.v } : null;
    },
    vote(v) { if (!pend?.show) return; pend.v = pend.v === v ? 0 : v; const o = st().votos ??= {}; if (pend.v) o[pend.key] = [Date.now(), pend.v, pend.lv]; else delete o[pend.key]; newest(o, VOTES); Store.save(); } };
})();

/* Preguntas que se pueden saltar siempre. Las de la semana salen por turno, la misma para todos. No cambiar el orden: se guarda el número */
window.Encuesta = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), $ = s => document.querySelector(s), st = () => Store.state;
  const PERFIL = { para: ['¿Para qué quieres el inglés?', { trabajo: 'Trabajo', examen: 'Un examen', viajes: 'Viajar', gusto: 'Por gusto' }], edad: ['¿Qué edad tienes?', { a: 'Menos de 18', b: '18 a 24', c: '25 a 34', d: '35 a 49', e: '50 o más' }], por: ['¿Cómo conociste la app?', { amigo: 'Por un amigo', redes: 'Por redes', otro: 'De otra forma' }] };
  const SEMANA = [
    ['¿Qué te falta en la app?'],
    ['¿Se la recomendarías a un amigo, del 0 al 10?', 10],
    ['¿Cómo ves los ejercicios?', ['Fáciles', 'En su punto', 'Difíciles']],
    ['¿Qué quitarías o cambiarías?'],
    ['¿Cuándo sueles practicar?', ['Por la mañana', 'A mediodía', 'Por la tarde', 'Por la noche']],
    ['¿Qué te hace volver a la app?']];
  const FIRST = 2973, MAX = 400; // 2973: semana del 21 de diciembre de 2026
  let api, text = '', thanks = '', bye = false, box = false, skip = new Set();
  const qOf = w => (w - FIRST + SEMANA.length * 1e3) % SEMANA.length, on = () => Account.on && Account.user, KEYS = Object.keys(PERFIL), any = () => KEYS.some(k => st().perfil?.[k]);
  // med: ha contestado alguna y falta otra. Mientras, el regalo sigue en Hoy
  const asked = () => !!st().perfil?.t && !st().perfil.med;
  const put = p => { st().perfil = { ...p, t: Date.now() }; Store.save(); };
  const answers = () => Object.entries(st().semanal || {}).filter(([, x]) => x[2] !== null && SEMANA[x[1]]).sort((a, b) => b[0] - a[0]);
  const said = (q, v) => Array.isArray(SEMANA[q][1]) ? SEMANA[q][1][v] : v;

  function perfil() {
    const h = api.head('Sobre ti', 'Tres preguntas de tocar. Contesta las que quieras, o ninguna.', 'inicio'); if (!on()) return `${h}<div class="in stack gap"><p>Entra en tu cuenta para contestar.</p><button class="btn" data-a="go" data-v="cuenta">Entrar o crear cuenta</button></div>`;
    const p = st().perfil || {}, l = answers();
    return `${h}<div class="in stack gap"><p class="soft">Sirve para saber a quién ayuda la app y mejorarla. Lo lee solo quien la hace, con tu usuario. Puedes cambiarlo o borrarlo cuando quieras.</p>
${Object.entries(PERFIL).map(([k, [q, o]]) => `<fieldset class="enq"><legend>${q}</legend><div>${Object.entries(o).map(([v, t]) => `<button class="opt" data-a="enperfil" data-n="${k}" data-v="${v}" aria-pressed="${p[k] === v}">${t}</button>`).join('')}</div></fieldset>`).join('')}
<button class="btn" data-a="enlisto">${any() ? 'Listo' : 'Saltar'}</button>${any() ? '<button class="link" data-a="enborrar">Borrar estas respuestas</button>' : ''}
${l.length ? `<section class="gap"><h2>Lo que has contestado</h2><div class="cards">${l.map(([w, x]) => `<article class="card one"><p><b>${SEMANA[x[1]][0]}</b></p><p class="pnt">${esc(said(x[1], x[2]))}</p><button class="link" data-a="enquitar" data-v="${w}">Borrar</button></article>`).join('')}</div></section>` : ''}</div>`;
  }
  /* El regalo de Hoy. Sale a quien tiene cuenta y no ha contestado ni dicho que no. Si en esta visita ya ha salido el otro, a pantalla completa, espera (window.regaloVisto) */
  const paquete = o => `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 30h44v26a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" fill="#d8322c"/><path d="M10 30h44v6H10z" fill="#00000022"/><path d="M27 30h10v29H27z" fill="#ffd21f"/><g ${o ? 'transform="rotate(-16 8 22) translate(-3 -9)"' : ''}><path d="M32 18c-4-11-17-12-16-4 1 5 9 5 16 4 7 1 15 1 16-4 1-8-12-7-16 4z" fill="none" stroke="#ffd21f" stroke-width="4.5" stroke-linejoin="round"/><rect x="6" y="19" width="52" height="12" rx="3" fill="#ee4a3f"/><path d="M27 19h10v12H27z" fill="#ffd21f"/></g></svg>`;
  const left = () => KEYS.filter(k => !st().perfil?.[k] && !skip.has(k));
  function step(k, v) {
    const p = { ...st().perfil }; if (v) p[k] = v; else skip.add(k); delete p.med; const end = KEYS.every(x => p[x] || skip.has(x)); if (!end) p.med = 1;
    if (v || end) put(p); if (end) { bye = true; box = false; } api.refresh(); (bye ? $('.regalo') : $('.regbox .opt'))?.focus({ preventScroll: true });
  }
  function gift() {
    if (!on()) return ''; if (bye) return `<section class="regalo fin" tabindex="-1" role="status">${paquete(1)}<span><b>¡Gracias!</b><small>Paquillo te lo agradece.</small></span></section>`;
    if (asked() || window.regaloVisto) return ''; const l = left(), k = l[0]; if (!k) return '';
    if (!box) return `<button class="regalo" data-a="enregalo" aria-expanded="false">${paquete()}<span><b>Tienes un regalo</b><small>Tócalo para abrirlo</small></span></button>`;
    const [q, o] = PERFIL[k];
    return `<section class="regbox"><div class="regalo">${paquete(1)}<span><b>El regalo, en realidad, es ayudar a Paquillo</b><small>Responde estas preguntas para que mejore la app.</small></span></div>
<fieldset class="enq"><legend>${q}</legend><div>${Object.entries(o).map(([v, t]) => `<button class="opt" data-a="enreg" data-n="${k}" data-v="${v}">${t}</button>`).join('')}</div></fieldset>
<p class="soft">Pregunta ${KEYS.length - l.length + 1} de ${KEYS.length}. Lo lee solo Paquillo, con tu usuario. Puedes cambiarlo o borrarlo en Tu cuenta.</p><div class="reglinks"><button class="link" data-a="enotra" data-v="${k}">Saltar esta</button><button class="link" data-a="ennoreg">No, gracias</button></div></section>`;
  }
  // En Hoy, la de la semana: desde el día siguiente a contestar las tres
  function card() {
    if (!on()) return ''; const w = Uso.week(), p = st().perfil;
    if (thanks) return `<section class="encard"><p role="status"><b>${thanks}</b></p></section>`;
    if (!asked()) return '';
    if (st().semanal?.[w] || Date.now() - p.t < 864e5 || Object.keys(st().entra || {}).length < 3) return '';
    const [q, o] = SEMANA[qOf(w)], b = (v, t) => `<button class="opt" data-a="ensemana" data-v="${v}">${t}</button>`;
    return `<section class="encard"><h3>La pregunta de la semana</h3><p id="en-q"><b>${q}</b></p>${!o ? `<textarea id="en-t" rows="3" maxlength="${MAX}" aria-labelledby="en-q">${esc(text)}</textarea><button class="btn" data-a="enenviar">Enviar</button>` : Array.isArray(o) ? `<div class="enops">${o.map((t, i) => b(i, t)).join('')}</div>` : `<div class="en10">${[...Array(o + 1)].map((_, i) => b(i, i)).join('')}</div>`}
<p class="soft">Lo lee quien hace la app, con tu usuario, para mejorarla. Puedes borrarlo en Tu cuenta.</p><button class="link" data-a="ensalta">Esta semana no</button></section>`;
  }
  function answer(v) { const w = Uso.week(); (st().semanal ??= {})[w] = [Date.now(), qOf(w), v]; for (const k in st().semanal) if (k <= w - 26) delete st().semanal[k]; text = ''; thanks = v === null ? '' : 'Gracias. Apuntado.'; Store.save(); api.refresh(); }
  const actions = {
    enperfil(v, k) { const p = { ...st().perfil }; if (p[k] === v) delete p[k]; else p[k] = v; const m = !asked() && KEYS.some(x => !p[x]); delete p.med; if (m) p.med = 1; put(p); api.refresh(); }, enlisto() { if (!asked()) { const p = { ...st().perfil }; delete p.med; put(p); } api.go('inicio'); },
    enregalo() { box = !box; api.refresh(); if (box) $('.regbox .opt')?.focus({ preventScroll: true }); }, enreg(v, k) { step(k, v); }, enotra(k) { step(k); }, ennoreg() { const p = { ...st().perfil }; delete p.med; put(p); box = false; api.refresh(); }, enborrar() { put({}); api.refresh(); }, 
    ensemana: v => answer(+v), enenviar() { const t = ($('#en-t')?.value || '').trim().slice(0, MAX); if (t) answer(t); else $('#en-t')?.focus(); }, ensalta() { answer(null); },
    enquitar(w) { const x = st().semanal?.[w]; if (x) st().semanal[w] = [Date.now(), x[1], null]; Store.save(); api.refresh(); }
  };
  return { PERFIL, SEMANA, said, card, actions, views: { perfil }, gift, leave(v) { if (v !== 'inicio') { thanks = ''; bye = box = false; skip.clear(); } }, link: () => `<button class="link" data-a="go" data-v="perfil">Sobre ti y tus respuestas</button>`, pending: () => on() && !asked(),
    init(a) { api = a; document.addEventListener('input', e => { if (e.target.id === 'en-t') text = e.target.value; }); } };
})();

window.Panel = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), $ = s => document.querySelector(s), n1 = (n, a, b) => `${n} ${n === 1 ? a : b}`, folks = n => n1(n, 'persona', 'personas'), times = n => n1(n, 'vez', 'veces');
  const SECS = { cinco: '5 minutos', calle: 'Sal a la calle', gramatica: 'Gramática', vocabulario: 'Vocabulario', phrasal: 'Phrasal verbs', conectores: 'Conectores', irregulares: 'Verbos irregulares', libreta: 'Mi libreta', reading: 'Reading', listening: 'Listening', writing: 'Writing', speaking: 'Speaking', examen: 'Exámenes', fallos: 'Mis fallos', retos: 'Reto del día', amigo: 'Retar a un amigo', chat: 'William y Loli', clase: 'Repaso de mi clase', nivel: 'Test de nivel' };
  const LOOKS = { teoria: 'Teoría de gramática', listas: 'Listas de palabras', miclase: 'Mi clase', plan: 'Plan de la semana', progreso: 'Tu progreso', logros: 'Logros', ranking: 'Ranking', amigos: 'Mis amigos' };
  const SKILLS = { grammar: 'Gramática', vocab: 'Vocabulario', reading: 'Reading', listening: 'Listening', writing: 'Writing', speaking: 'Speaking' };
  const WHY = { raro: 'Suena raro', mia: 'Mi respuesta era correcta', errata: 'Hay una errata', otra: 'Otra cosa', usuario: 'Denuncia de un nombre' };
  const MAX = 400, DRAFT = 'paquinglish-sugerencia';
  let api, data = null, asked = 0, off = '', tab = 'uso', F = { w: 0, lv: '', me: false }, busy = '', msg = '', sent = false; const open = new Set(); let para = '', resp = '', rmsg = '', rbusy = false;
  const old = (e, t) => e.message === 'Acción desconocida.' ? t : e.message;
  const day = d => new Date(d * 864e5).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' }), wday = d => new Date(d * 864e5).toLocaleDateString('es-ES', { weekday: 'short', timeZone: 'UTC' }), date = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const today = Uso.today, dayOf = t => Math.floor((t - new Date().getTimezoneOffset() * 6e4) / 864e5), monday = w => w * 7 - 3;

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

  /* ---------- voto al terminar ---------- */
  const THUMB = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v9H3v-9zM7 11l4-8c1.700 0 2.500 1.200 2.500 2.600V9H19a2 2 0 0 1 2 2.300l-1.200 7A2 2 0 0 1 17.800 20H7" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  function vote(view) {
    const a = Uso.asking(view), at = [...document.querySelectorAll('#app .act')].at(-1), box = at || [...document.querySelectorAll('#app .in')].at(-1); if (!a || !box) return;
    const b = (v, t, c) => `<button class="opt ${c}" data-a="pnvoto" data-v="${v}" aria-pressed="${a.v === v}">${THUMB}${t}</button>`;
    box.insertAdjacentHTML(at ? 'beforebegin' : 'beforeend', `<section class="pnvote"><p><b>${a.v ? 'Gracias. Apuntado.' : '¿Te ha gustado?'}</b> <span class="soft">Si quieres, dilo. Ayuda a mejorar la app.</span></p><div class="two">${b(1, 'Me gusta', '')}${b(-1, 'No mucho', 'down')}</div></section>`);
  }

  /* ---------- panel: datos ---------- */
  const EVER = 99; // «Desde siempre»
  const NEW = 'Para ver esto falta poner la versión nueva del Google Script.';
  function ask(gap = 6e4) {
    if (Date.now() - asked < gap) return; asked = Date.now(); const of = Account.user;
    Account.panel('panel').then(r => {
      data = { ...r, of, users: r.users.map(u => ({ dia: {}, deja: [], votos: {}, perfil: {}, sem: {}, ult: u.t ? dayOf(u.t) : 0, ...u })) };
      if (!(r.v >= 3)) data.sug = r.sug.map(x => ({ ...x, estado: x.vista ? 'hecho' : '' }));
      // El primer día solo se contó por semanas, pero esa semana entera es ese domingo
      for (const u of data.users) if (u.uso[Uso.week.FIRST]) u.dia = { ...u.dia, [monday(Uso.week.FIRST) + 6]: { ...u.dia[monday(Uso.week.FIRST) + 6], ...u.uso[Uso.week.FIRST] } }; off = ''; Account.dev = fresh().length;
    }).catch(e => { off = old(e, 'Falta poner la versión nueva del Google Script.'); }).then(() => { if (api.view() === 'panel') api.refresh(); });
  }
  let bz = 'sug', undo = null; const can = () => data.v >= 3, fresh = () => [...data.sug, ...(can() ? data.avisos : [])].filter(x => !x.estado), folk = () => data.users.filter(u => F.me || u.user !== Account.user);
  // Desde qué día cuenta el periodo. F.w: 0 son los últimos 7 días; si no, semanas enteras
  const since = () => F.w === EVER ? 0 : F.w ? monday(Uso.week() - F.w + 1) : today() - 6;
  // Suma por sección, entre dos días (o semanas): quién, empezadas, terminadas y lo mismo por tema, sitio...
  function sum(users, f, from, to, lv) {
    const o = {}, plus = (x, u, v) => { x.who.add(u.user); const y = x.by[u.user] ??= [0, 0]; y[0] += v[0]; y[1] += v[1] || 0; x.a += v[0]; x.b += v[1] || 0; }, box = () => ({ who: new Set(), by: {}, a: 0, b: 0, det: {} });
    for (const u of users) for (const w in u[f]) if (+w >= from && +w <= to) for (const k in u[f][w]) { if (k[1] === '_') continue;
      const [main, det] = k.split(':'), [sec, l] = main.split('.'); if (lv && l && l !== lv) continue; const s = o[sec] ??= box(); plus(det ? s.det[det] ??= box() : s, u, u[f][w][k]);
    }
    return o;
  }
  // Desde siempre: sale de lo que cada cuenta tenía hecho, sin fechas ni veces. El servidor manda los números de orden de las personas
  function ever() {
    const o = {}; for (const k in data.siempre || {}) {
      const [sec, det] = k.split(':'), who = new Set(data.siempre[k].map(i => data.users[i]?.user).filter(u => u && (F.me || u !== Account.user))); if (!who.size || (F.lv && det && api.lv(sec, det) && api.lv(sec, det) !== F.lv)) continue;
      const s = o[sec] ??= { who: new Set(), a: 0, b: 0, det: {} }, x = det ? s.det[det] = { a: 0, b: 0, det: {} } : s; x.who = who; x.by = Object.fromEntries([...who].map(u => [u, null]));
    }
    return o;
  }
  const seconds = (us, key) => { const f = F.w ? 'uso' : 'dia', from = F.w ? Uso.week() - F.w + 1 : today() - 6; let n = 0; for (const u of us) for (const w in u[f]) if (+w >= from) n += u[f][w][key]?.[0] || 0; return n; };
  const spell = s => { const m = Math.round(s / 60); return m < 1 ? 'menos de 1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
  const minutes = (u, f, from) => Object.keys(u[f]).filter(w => +w >= from).reduce((n, w) => n + Object.keys(u[f][w]).filter(k => k.startsWith('t_')).reduce((a, k) => a + u[f][w][k][0], 0), 0);
  const period = us => F.w === EVER ? ever() : F.w ? sum(us, 'uso', Uso.week() - F.w + 1, 1e9, F.lv) : sum(us, 'dia', today() - 6, 1e9, F.lv);
  const order = (o, name) => Object.keys(o).map(k => ({ k, name: name(k), n: o[k].who.size, a: Math.max(o[k].a, o[k].b), b: o[k].b, det: o[k].det, by: o[k].by })).filter(x => x.name).sort((x, y) => y.n - x.n || y.a - x.a);
  const total = l => ({ who: new Set(l.flatMap(x => x.who)).size, a: l.reduce((n, x) => n + x.a, 0), b: l.reduce((n, x) => n + x.b, 0) });
  const secsOf = o => Object.keys(o).filter(k => SECS[k]).map(k => ({ who: [...o[k].who], a: Math.max(o[k].a, o[k].b), b: o[k].b }));
  const active = (u, a, b) => u.dias.some(d => d >= a && d <= b);
  const share = (a, b) => `${a} de ${b} (${b ? Math.round(a / b * 100) : 0}\u00a0%)`;
  // Votos del periodo: { seccion: { up, no, who, det } }
  function votes(us) {
    const o = {}; for (const u of us) for (const k in u.votos) { const [t, v, l] = u.votos[k], [sec, det] = k.split(':'); if (dayOf(t) < since() || (F.lv && l !== F.lv) || !SECS[sec]) continue; const s = o[sec] ??= { up: 0, no: 0, who: new Set(), by: {}, det: {} }, d = s.det[det || ''] ??= { up: 0, no: 0 }, y = s.by[u.user] ??= [0, 0]; y[v > 0 ? 0 : 1]++; s.who.add(u.user); s[v > 0 ? 'up' : 'no']++; d[v > 0 ? 'up' : 'no']++; } return o;
  }
  // Prácticas sin terminar del periodo. Lo de la última hora puede seguir en marcha
  function left(us) {
    const o = {}; for (const u of us) for (const [t, k, i, n] of u.deja) { const [main, det] = k.split(':'), [sec, l] = main.split('.'); if (dayOf(t) < since() || Date.now() - t < 36e5 || (F.lv && l !== F.lv)) continue; const s = o[sec] ??= { n: 0, who: new Set(), at: {} }; s.n++; s.who.add(u.user); const p = `${i} de ${n}`; s.at[p] = (s.at[p] || 0) + 1; } return o;
  }

  /* ---------- panel: pantallas ---------- */
  const opt = (v, t, now) => `<option value="${v}" ${String(now) === String(v) ? 'selected' : ''}>${t}</option>`, me = () => `<label class="pnme"><input type="checkbox" id="pn-me" data-pn="me" ${F.me ? 'checked' : ''}>Contarme también a mí</label>`;
  const chart = (cols, cls = '', say = folks) => { const top = Math.max(1, ...cols.map(c => c.n)); return `<ol class="pnw ${cls}">${cols.map(c => `<li title="${c.title}: ${say(c.n)}"><b>${c.n}</b><i style="height:${c.n / top * 96}px"></i><span>${c.label}</span></li>`).join('')}</ol>`; };
  // Barras con su número al lado: [nombre, valor, texto]
  const hbars = (l, small) => { const top = Math.max(1, ...l.map(x => x[1])); return `<ul class="pnh2 ${small ? 'pnchi' : ''}">${l.map(([t, n, x]) => `<li><span>${t}</span><b>${x ?? n}</b><i aria-hidden="true"><u style="width:${n / top * 100}%"></u></i></li>`).join('')}</ul>`; };
  // Votos a los dos lados de una raya, todos a la misma escala
  const duel = (up, no, top) => `<span class="pnv"><b>${no}</b><i class="no" aria-hidden="true"><u style="width:${no / top * 100}%"></u></i><i aria-hidden="true"><u style="width:${up / top * 100}%"></u></i><b>${up}</b></span>`;
  const duelKey = '<p class="pnkey"><span class="no">No mucho</span><span>Me gusta</span></p>';
  // Lo terminado, relleno; lo que no, hueco
  const done = (a, b, top) => `<span class="pns" aria-hidden="true">${b ? `<i style="width:${b / top * 100}%"></i>` : ''}${a > b ? `<i class="hueco" style="width:${(a - b) / top * 100}%"></i>` : ''}</span>`;
  const doneKey = '<p class="pnkey fin"><span>Terminadas</span><span class="hueco">Sin terminar</span></p>';
  const bar = v => `<span class="pnb" aria-hidden="true"><i style="width:${v * 100}%"></i></span>`;
  function uso() {
    const us = folk(), o = period(us), l = order(o, k => SECS[k]), look = order(o, k => LOOKS[k]), top = Math.max(1, ...l.map(x => x.n)), T = total(secsOf(o)), zero = Object.keys(SECS).filter(k => !o[k]).map(k => ({ k, name: SECS[k], n: 0, a: 0, b: 0, det: {} })), all = [...l, ...zero], EV = F.w === EVER, mine = !F.me && !EV && total(secsOf(period(data.users.filter(u => u.user === Account.user)))).a, V = votes(us), L = left(us);
    const begin = Math.min(...data.users.flatMap(u => Object.keys(u.dia).map(Number))), t = today();
    let days = '';
    if (!F.w) {
      const now = us.filter(u => active(u, t - 6, t)).length, was = us.filter(u => active(u, t - 13, t - 7)).length, B = begin <= t - 13 && total(secsOf(sum(us, 'dia', t - 13, t - 7, F.lv)));
      const diff = (a, b) => a === b ? 'igual' : a > b ? `${a - b} más` : `${b - a} menos`;
      days = `<section class="gap"><h2>Día a día</h2>${chart([...Array(7)].map((_, i) => t - 6 + i).map(d => ({ n: us.filter(u => active(u, d, d)).length, title: day(d), label: `${wday(d)}<br>${new Date(d * 864e5).getUTCDate()}` })), 'siete')}<p>Han practicado ${folks(now)}. Los 7 días de antes, ${was}.</p>
${B ? `<p>Prácticas: ${T.a}, ${diff(T.a, B.a)} que los 7 días de antes (${B.a}). Terminadas: ${T.b}, ${diff(T.b, B.b)} (${B.b}).</p>` : `<p class="soft">${isFinite(begin) ? `Las prácticas se cuentan desde el ${day(begin)}. Se podrán comparar con los 7 días de antes a partir del ${day(begin + 13)}.` : data.v ? 'Todavía no hay detalle por días.' : NEW}</p>`}</section>`;
    }
    // Quién: por usuario, de más a menos veces
    const ranked = by => Object.entries(by || {}).sort((a, b) => (b[1]?.[0] || 0) - (a[1]?.[0] || 0) || (a[0] < b[0] ? -1 : 1));
    const names = by => { const l = ranked(by), t = l.slice(0, 10).map(([u, v]) => esc(u) + (v ? ` ${Math.max(...v)}` : '')).join(', '); return t + (l.length > 10 ? ` y ${l.length - 10} más` : ''); };
    const people = (x, v) => `<h3>Quién lo usa</h3><ul class="pnd2">${ranked(x.by).map(([u, n]) => { const y = v?.by[u]; return `<li><b>${esc(u)}</b><span>${[n && `${times(Math.max(...n))}, ${n1(n[1], 'terminada', 'terminadas')}`, y && (y[0] + y[1] === 1 ? (y[0] ? 'Ha votado que le gusta' : 'Ha votado que no mucho') : `Votos: ${y[0]} a favor, ${y[1]} en contra`)].filter(Boolean).join('. ') || 'Lo ha hecho'}</span></li>`; }).join('')}</ul>`;
    const inside = x => {
      const v = V[x.k], d = L[x.k], ds = order(x.det, k => api.name(x.k, k)), rest = api.all(x.k).filter(y => !x.det[y.id] && (!F.lv || !y.lv || y.lv === F.lv)), secs = EV ? 0 : seconds(us, 't_' + x.k), at = d && Object.entries(d.at).sort((a, b) => b[1] - a[1])[0], word = x.k === 'calle' ? 'el paso' : 'la pregunta';
      const kids = ds.slice(0, 12), more = ds.slice(12), li = y => { const z = v?.det[y.k]; return `<li><b>${esc(y.name)}</b><span>${folks(y.n)}${EV ? '' : `, ${times(y.a)}. Terminadas, ${share(y.b, y.a)}`}${z ? `. Votos: ${z.up} a favor, ${z.no} en contra` : ''}</span><span>${names(y.by)}</span></li>`; };
      return `${secs ? `<p>Tiempo: ${spell(secs)} en total${x.a ? `, ${spell(secs / x.a)} cada vez` : ''}.</p>` : ''}${x.a ? `${doneKey}${done(x.a, x.b, x.a)}` : ''}${v ? `${duelKey}${duel(v.up, v.no, Math.max(v.up, v.no))}<p>Votos: ${v.up} a favor y ${v.no} en contra, de ${folks(v.who.size)}.</p>` : ''}${d ? `<p>${d.n === 1 ? '1 se quedó' : `${d.n} se quedaron`} a medias, de ${folks(d.who.size)}. Donde más: en ${word} ${at[0]} (${times(at[1])}).</p>${Object.keys(d.at).length > 1 ? hbars(Object.entries(d.at).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t, n]) => [`En ${word} ${t}`, n]), 1) : ''}` : ''}${x.n ? people(x, v) : ''}${ds.length ? `<h3>Uno a uno</h3><ul class="pnd2">${kids.map(li).join('')}</ul>${more.length ? `<details data-pd="m-${x.k}" ${open.has('m-' + x.k) ? 'open' : ''}><summary><span class="mas">Otros ${more.length}</span></summary><ul class="pnd2">${more.map(li).join('')}</ul></details>` : ''}` : ''}${rest.length ? `<details data-pd="z-${x.k}" ${open.has('z-' + x.k) ? 'open' : ''}><summary><span class="mas">${rest.length === 1 ? '1 sin tocar' : `${rest.length} sin tocar`}</span></summary><p class="soft">${rest.map(y => esc(y.name)).join(', ')}.</p></details>` : ''}`;
    };
    const liked = Object.keys(V).map(k => ({ k, ...V[k] })).sort((a, b) => (b.up - b.no) - (a.up - a.no) || b.up - a.up);
    const best = Object.entries(V).flatMap(([k, x]) => Object.entries(x.det).filter(y => y[0]).map(([d, y]) => ({ ...y, name: api.name(k, d) && `${SECS[k]}: ${api.name(k, d)}` }))).filter(x => x.name && x.up > x.no).sort((a, b) => (b.up - b.no) - (a.up - a.no)).slice(0, 8);
    return `<div class="pnf"><label class="field"><span>Periodo</span><select id="pn-w" data-pn="w">${opt(0, 'Últimos 7 días', F.w)}${opt(4, '4 semanas', F.w)}${opt(12, '12 semanas', F.w)}${opt(EVER, 'Desde siempre', F.w)}</select></label><label class="field"><span>Nivel</span><select id="pn-lv" data-pn="lv">${opt('', 'Todos', F.lv)}${['B1', 'B2', 'C1'].map(x => opt(x, x, F.lv)).join('')}</select></label></div>
${me()}${mine ? `<p class="soft">${mine === 1 ? 'Hay 1 práctica tuya sin sumar' : `Hay ${mine} prácticas tuyas sin sumar`}. Marca la casilla para verlas.</p>` : ''}
${EV ? '<p class="gap">Lo que cada cuenta tenía hecho, también antes de empezar a contar. Aquí no hay fechas, veces ni tiempo.</p>' : `<dl class="pnk"><div><dt>Personas</dt><dd>${T.who}</dd></div><div><dt>Prácticas</dt><dd>${T.a}</dd></div><div><dt>Terminadas</dt><dd>${T.b}</dd></div></dl>${l.length ? '' : `<section class="pnvacio stack"><p><b>Todavía no hay prácticas en este periodo.</b></p><p>Se empezó a contar el ${day(monday(Uso.week.FIRST) + 6)} por la noche, y solo a quien ha abierto la app desde entonces con su cuenta. Lo de antes está en «Desde siempre».</p><button class="btn alt" data-a="pnsiempre">Ver desde siempre</button></section>`}`}${days}
<section class="gap"><h2>Lo que más gusta</h2>${liked.length ? `${duelKey}<ol class="pnl">${liked.map(x => `<li><b>${SECS[x.k]}</b>${duel(x.up, x.no, Math.max(...liked.flatMap(y => [y.up, y.no])))}<span>${share(x.up, x.up + x.no)} votos a favor, de ${folks(x.who.size)}</span></li>`).join('')}</ol>${best.length ? `<h3 class="pnh">Uno a uno, los mejor votados</h3><ul class="pnm">${best.map(x => `<li><b>${esc(x.name)}</b><span>${x.up} a favor, ${x.no} en contra</span></li>`).join('')}</ul>` : ''}` : `<p>${data.v ? 'Todavía no hay votos en este periodo. Se pregunta al terminar, como mucho una vez al día.' : NEW}</p>`}</section>
<section class="gap"><h2>Todos los ejercicios</h2><p class="soft">De más a menos usado. Toca uno para ver quién lo usa y verlo por temas, sitios o textos.</p><ol class="pnl">${all.map(x => { const i = inside(x), h = `<b>${x.name}</b>${x.n ? bar(x.n / top) : ''}<span>${!x.n ? 'Nadie todavía' : EV ? folks(x.n) : `${folks(x.n)}, ${times(x.a)}. Terminadas, ${share(x.b, x.a)}`}</span>`; return `<li>${i ? `<details data-pd="${x.k}" ${open.has(x.k) ? 'open' : ''}><summary>${h}</summary><div>${i}</div></details>` : h}</li>`; }).join('')}</ol></section>
${EV || !l.length ? '' : `<section class="gap"><h2>Se acaba o se deja</h2>${doneKey}<ol class="pnl">${[...l].sort((a, b) => b.a - a.a).map(x => `<li><b>${x.name}</b>${done(x.a, x.b, Math.max(...l.map(y => y.a)))}<span>Terminadas, ${share(x.b, x.a)}</span></li>`).join('')}</ol></section>`}
${EV || !data.v ? '' : (h => `<section class="gap"><h2>Tiempo en cada sección</h2>${h.length ? `${hbars(h.map(([k, n]) => [SECS[k], n, spell(n)]))}<p class="soft">Entre todos, con la app en pantalla y usándola. Aquí el nivel no cuenta.</p>` : '<p>Todavía no hay tiempo apuntado en este periodo.</p>'}</section>`)(Object.keys(SECS).map(k => [k, seconds(us, 't_' + k)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]))}
${EV ? '' : horas()}
${look.length ? `<section class="gap"><h2>Pantallas que se miran</h2>${hbars(look.map(x => [x.name, x.a, `${folks(x.n)}, ${times(x.a)}`]))}${F.lv ? '<p class="soft">Aquí el nivel no cuenta.</p>' : ''}</section>` : ''}`;
  }
  // Entre todos, no persona a persona. El servidor ya lo manda sumado: [segundos, los tuyos]
  function horas() {
    if (!data.v) return `<section class="gap"><h2>A qué hora se practica</h2><p>${NEW}</p></section>`;
    const h = data.horas?.[F.w ? F.w === 4 ? 'w4' : 'w12' : 'd7'] || {}, B = [[6, 9], [9, 12], [12, 15], [15, 18], [18, 21], [21, 24], [0, 6]], n = B.map(([a, b]) => Object.keys(h).filter(k => +k >= a && +k < b).reduce((x, k) => x + h[k][0] + (F.me ? h[k][1] : 0), 0)), top = Math.max(1, ...n), sum = n.reduce((a, b) => a + b, 0);
    return `<section class="gap"><h2>A qué hora se practica</h2>${sum ? `<ol class="pnw siete">${B.map(([a, b], i) => `<li title="De ${a} a ${b}: ${spell(n[i])}"><b>${Math.round(n[i] / 60)}</b><i style="height:${n[i] / top * 96}px"></i><span>${a} a<br>${b} h</span></li>`).join('')}</ol><p class="soft">Minutos entre todos, ${spell(sum)} en total. Aquí el nivel no cuenta.</p>` : '<p>Todavía no hay tiempo apuntado en este periodo.</p>'}</section>`;
  }
  const ago = u => { if (!u.ult) return 'Aún no ha entrado'; const d = today() - u.ult; return d <= 0 ? 'Hoy' : d === 1 ? 'Ayer' : `Hace ${d} días`; };
  const perfilOf = (u, k) => Encuesta.PERFIL[k][1][u.perfil[k]];
  function gente() {
    const us = [...folk()].sort((a, b) => b.ult - a.ult || b.t - a.t), now = Uso.week(), ws = [...Array(8)].map((_, i) => now - 7 + i), alta = u => dayOf(u.alta), joined = u => Math.floor((alta(u) + 3) / 7), lately = n => us.filter(u => alta(u) > today() - n).length;
    const weekly = f => chart(ws.map(w => ({ n: us.filter(u => f(u, w)).length, title: 'Semana del ' + day(monday(w)), label: day(monday(w)).replace(' ', '<br>') })));
    const back = [[1, 'Al día siguiente o después'], [7, 'Cuando ya habían pasado 7 días'], [30, 'Cuando ya habían pasado 30 días']].map(([n, t]) => { const all = us.filter(u => u.alta && today() - alta(u) >= n), b = all.filter(u => u.ult - alta(u) >= n).length; return `<li><b>${t}</b>${all.length ? `${bar(b / all.length)}<span>Han vuelto ${share(b, all.length)}</span>` : `<span>Nadie lleva aún ${n1(n, 'día', 'días')} dado de alta</span>`}</li>`; }).join('');
    const weekOf = u => chart(ws.map(w => ({ n: u.dias.filter(d => d >= monday(w) && d <= monday(w) + 6).length, title: 'Semana del ' + day(monday(w)), label: day(monday(w)).replace(' ', '<br>') })), '', n => n1(n, 'día', 'días'));
    const uno = {}; us.forEach(u => { if (SECS[u.uno]) uno[u.uno] = (uno[u.uno] || 0) + 1; }); const firsts = Object.entries(uno).sort((a, b) => b[1] - a[1]);
    const who = Object.entries(Encuesta.PERFIL).map(([k, [q, o]]) => { const l = Object.keys(o).map(v => [o[v], us.filter(u => u.perfil[k] === v).length]).filter(x => x[1]), n = l.reduce((a, x) => a + x[1], 0); return n ? `<li><b>${q}</b>${hbars(k === 'edad' ? l : l.sort((a, b) => b[1] - a[1]), 1)}<span>${n === 1 ? 'Ha contestado 1 persona' : `Han contestado ${n} personas`} de ${us.length}.</span></li>` : ''; }).join('');
    return `${me()}<dl class="pnk"><div><dt>Cuentas</dt><dd>${us.length}</dd></div><div><dt>Altas, últimos 7 días</dt><dd>${lately(7)}</dd></div><div><dt>Altas, últimos 28 días</dt><dd>${lately(28)}</dd></div></dl>
<section class="gap"><h2>Quién vuelve</h2><ol class="pnl">${back}</ol>${firsts.length ? `<h3 class="pnh">Lo primero que hicieron</h3>${hbars(firsts.map(([k, n]) => [SECS[k], n, folks(n)]))}` : `<p class="soft">${data.v ? 'Lo primero que hacen saldrá con las cuentas nuevas.' : NEW}</p>`}</section>
<section class="gap"><h2>Quiénes son</h2>${who ? `<ul class="pnl">${who}</ul>` : `<p>${data.v ? 'Nadie ha contestado todavía.' : NEW}</p>`}</section>
<section class="gap"><h2>Altas cada semana</h2>${weekly((u, w) => joined(u) === w)}</section>
<section class="gap"><h2>Gente que practica cada semana</h2>${weekly((u, w) => active(u, monday(w), monday(w) + 6))}<p class="soft">Cada barra empieza el lunes de esa fecha.</p></section>
<section class="gap"><h2>Quién es quién</h2>${us.map(u => {
      const fav = order(sum([u], 'uso', 0, 1e9, ''), k => SECS[k]).sort((a, b) => b.a - a.a).slice(0, 8), vt = Object.keys(u.votos).filter(k => SECS[k.split(':')[0]]).map(k => [k, u.votos[k][1]]), vn = s => vt.filter(x => x[1] === s).map(([k]) => { const [sec, det] = k.split(':'), n = det && api.name(sec, det); return SECS[sec] + (n ? ` (${esc(n)})` : ''); }).slice(0, 10).join(', '), sk = Object.keys(SKILLS).filter(k => u.dest[k]), row = (t, v) => v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : '';
      return `<details class="pnp" data-pd="u-${esc(u.user)}" ${open.has('u-' + u.user) ? 'open' : ''}><summary><span>${esc(u.user)}</span><small>${ago(u)}</small></summary><dl class="pnd">${row('Última conexión', u.t && date(u.t))}${row('Tiempo en la app', data.v && (minutes(u, 'uso', 0) ? `${minutes(u, 'dia', today() - 6) ? spell(minutes(u, 'dia', today() - 6)) : 'Nada'} en los últimos 7 días, ${spell(minutes(u, 'uso', 0))} en 12 semanas` : 'Nada apuntado todavía'))}${row('Cuenta creada', u.alta && day(alta(u)))}${row('Nivel', u.nivel || 'Sin elegir')}${row('Para qué, edad y cómo llegó', Object.keys(Encuesta.PERFIL).map(k => perfilOf(u, k)).filter(Boolean).join(', '))}${row('Lo primero que hizo', SECS[u.uno])}${row('Días que ha practicado', String(u.total))}${row('Días practicados cada semana', weekOf(u))}${row('Logros', String(u.logros))}${row('Lo que más hace, en 12 semanas', fav.length ? hbars(fav.map(x => [x.name, x.a, times(x.a)]), 1) : 'Nada todavía')}${row('Ha votado que le gusta', vn(1))}${row('Ha votado que no mucho', vn(-1))}${row('Ejercicios hechos desde siempre', sk.length ? hbars(sk.map(k => [SKILLS[k], u.dest[k]]), 1) : '')}</dl></details>`; }).join('')}</section>`;
  }
  // Las falladas por dos personas o más. [vistas, falladas, yo vista, yo fallada]
  function fallos() {
    if (!data.v) return `<p class="gap">${NEW}</p>`;
    const l = Object.entries(data.fallos || {}).map(([id, [s, f, ms, mf]]) => ({ id, s: s + (F.me ? ms : 0), f: f + (F.me ? mf : 0), x: api.question(id) })).filter(q => q.x && q.f > 1).sort((a, b) => b.f - a.f || b.f / b.s - a.f / a.s).slice(0, 25);
    return `${me()}<section class="gap"><h2>Preguntas más falladas</h2><p>Si casi todos fallan la misma, o es muy difícil o está mal hecha.</p>${l.length ? `<div class="cards">${l.map(q => `<article class="card one"><p lang="en"><b>${esc(q.x.q)}</b></p>${q.x.a ? `<p>Correcta: <b lang="en">${esc(q.x.a)}</b></p>` : ''}${bar(q.f / q.s)}<p>La han fallado ${share(q.f, q.s)}.</p><p class="soft">${[esc(q.x.where), q.id].filter(Boolean).join(', ')}</p></article>`).join('')}</div>` : '<p class="gap">Todavía no hay ninguna que hayan fallado dos personas.</p>'}<p class="soft gap">Cuenta desde siempre y aunque luego la acertaran. No sale lo que contestaron.</p></section>`;
  }
  function semana() {
    const o = {}; for (const u of folk()) for (const w in u.sem) (o[w] ??= []).push({ user: u.user, q: u.sem[w][0], v: u.sem[w][1] });
    return Object.keys(o).sort((a, b) => b - a).map(w => { const q = o[w][0].q, S = Encuesta.SEMANA[q], l = o[w].filter(x => x.q === q); if (!S) return ''; const n = l.length;
      const res = !S[1] ? `<div class="stack">${l.map(x => `<p class="pnt"><b>${esc(x.user)}:</b> ${esc(x.v)}</p>`).join('')}</div>` : Array.isArray(S[1]) ? hbars(S[1].map((t, i) => [t, l.filter(x => +x.v === i).length]), 1) : `<p>Media de <b>${(l.reduce((a, x) => a + +x.v, 0) / n).toLocaleString('es-ES', { maximumFractionDigits: 1 })}</b>, del 0 al 10.</p>${chart([...Array(11)].map((_, i) => ({ n: l.filter(x => +x.v === i).length, title: 'Nota ' + i, label: i })), 'once')}`;
      return `<article class="card one"><h3>${S[0]}</h3><p class="soft">Semana del ${day(monday(+w))}. ${n === 1 ? 'Ha contestado 1 persona' : `Han contestado ${n} personas`}.</p>${res}</article>`; }).join('');
  }
  // Una bandeja: lo pendiente, y plegado lo hecho y lo descartado. body pinta lo de dentro
  const bandeja = (l, kind, body, none, fem) => {
    const card = x => `<article class="card one">${body(x)}${respuesta(x)}${!can() || !x.id ? '' : x.estado ? `<button class="link" data-a="pnmarca" data-v="${esc(x.id)}" data-n="" ${busy ? 'disabled' : ''}>${busy === x.id ? 'Un momento…' : 'Volver a pendientes'}</button>` : `<div class="two pnmk"><button class="btn" data-a="pnmarca" data-v="${esc(x.id)}" data-n="hecho" ${busy ? 'disabled' : ''}>${busy === x.id ? 'Un momento…' : 'Hecho'}</button><button class="btn alt" data-a="pnmarca" data-v="${esc(x.id)}" data-n="descartado" ${busy ? 'disabled' : ''}>Descartar</button></div>`}</article>`;
    const fold = (e, t) => { const m = l.filter(x => x.estado === e), k = `${kind}-${e}`; return m.length ? `<details data-pd="${k}" ${open.has(k) ? 'open' : ''}><summary><span>${t}</span><small>${m.length}</small></summary><div class="cards">${m.map(card).join('')}</div></details>` : ''; }, p = l.filter(x => !x.estado);
    return `${p.length ? `<div class="cards">${p.map(card).join('')}</div>` : `<p>${none}</p>`}${can() ? `<div class="stack gap">${fold('hecho', fem ? 'Hechas' : 'Hechos')}${fold('descartado', fem ? 'Descartadas' : 'Descartados')}</div>` : `<p class="soft">${NEW}</p>`}`;
  };
  // Lo contestado, y el sitio para escribir. Al mandarla, el mensaje pasa a hecho
  function respuesta(x) {
    if (!(data.v >= 4) || !x.id) return ''; const r = x.resp;
    if (para === x.id) return `<div class="pnresp stack"><label class="field"><span>Tu respuesta a ${esc(x.user)}</span><textarea id="pn-resp" rows="5" maxlength="${MAX}">${esc(resp)}</textarea></label><p class="soft" id="pn-resp-n">${resp.length} de ${MAX} letras</p>${rmsg ? `<p role="alert"><b>${esc(rmsg)}</b></p>` : ''}<button class="btn" data-a="pnenviar" data-v="${esc(x.id)}" ${rbusy ? 'disabled' : ''}>${rbusy ? 'Enviando…' : 'Enviar respuesta'}</button><button class="link" data-a="pnresp" data-v="">Cancelar</button></div>`;
    return `${r ? `<div class="pnresp"><p class="soft">Le has contestado. ${r.leido ? 'Ya la ha leído.' : 'Aún no la ha leído.'}</p><p class="pnt">${esc(r.texto)}</p></div>` : ''}<button class="link" data-a="pnresp" data-v="${esc(x.id)}">${r ? 'Cambiar la respuesta' : 'Responder'}</button>`;
  }
  // En Hoy, para quien escribió: la respuesta, de una en una, hasta que toca «Entendido»
  function reply() {
    const x = Account.replies[0]; if (!x) return '';
    return `<section class="contesta" id="contesta"><h2>${ICON}<span>Paquillo te ha contestado</span></h2>${x.tuyo || x.frase ? `<div class="tuyo"><p class="soft">${x.frase ? 'Tu aviso:' : 'Tu sugerencia:'}</p>${x.frase ? `<p>${esc(x.frase)}</p>` : ''}${x.tuyo ? `<p class="pnt">${esc(x.tuyo)}</p>` : ''}</div>` : ''}<p class="pnt">${esc(x.texto)}</p>${rmsg ? `<p role="alert"><b>${esc(rmsg)}</b></p>` : ''}<button class="btn" data-a="pnleida" data-v="${esc(x.id)}" ${rbusy ? 'disabled' : ''}>${rbusy ? 'Un momento…' : 'Entendido'}</button></section>`;
  }
  function buzon() {
    const s = semana(), n = l => l.filter(x => !x.estado).length, say = k => k ? n1(k, 'pendiente', 'pendientes') : 'Nada pendiente', ans = folk().reduce((a, u) => a + Object.keys(u.sem).length, 0);
    const T = { sug: ['Sugerencias', say(n(data.sug))], mal: ['Esto está mal', can() ? say(n(data.avisos)) : String(data.avisos.length)], resp: ['Respuestas', ans ? n1(ans, 'respuesta', 'respuestas') : 'Ninguna'] };
    return `<div class="seg three pnbz" role="group" aria-label="Buzón">${Object.entries(T).map(([k, [t, c]]) => `<button data-a="pnbz" data-v="${k}" aria-pressed="${k === bz}"><b>${t}</b><small>${c}</small></button>`).join('')}</div>
${msg ? `<p role="status" class="pnmsg"><b>${esc(msg)}</b>${undo ? '<button class="link" data-a="pndeshacer">Deshacer</button>' : ''}</p>` : ''}
<section>${{
      sug: () => `<h2>Sugerencias</h2><p class="soft">Lo que te escriben desde el botón de Sugerencias.</p>${bandeja(data.sug, 's', x => `<h3>${esc(x.user)}</h3><p class="soft">${date(x.fecha)}</p><p class="pnt">${esc(x.texto)}</p>`, 'No hay ninguna pendiente.', 1)}`,
      mal: () => `<h2>Esto está mal</h2><p class="soft">Avisos de ejercicios con algún fallo.</p>${bandeja(data.avisos, 'a', x => `<h3>${WHY[x.motivo] || 'Otra cosa'}</h3><p class="soft">${esc(x.user)}, ${date(x.fecha)}</p>${x.frase ? `<p lang="en">${esc(x.frase)}</p>` : ''}${x.respuesta ? `<p>Contestó: <b lang="en">${esc(x.respuesta)}</b></p>` : ''}${x.correcta ? `<p>La app dice: <b lang="en">${esc(x.correcta)}</b></p>` : ''}${x.nota ? `<p class="pnt">${esc(x.nota)}</p>` : ''}<p class="soft">${esc(x.ejercicio)}</p>`, 'No hay ninguno pendiente.')}`,
      resp: () => `<h2>La pregunta de la semana</h2>${s ? `<p class="soft">Lo han contestado sabiendo que lo lees tú.</p><div class="cards">${s}</div>` : `<p>${data.v ? 'Nadie ha contestado todavía.' : NEW}</p>`}`
    }[bz]()}</section>`;
  }
  function panel() {
    const h = api.tabHead('Panel', 'Qué usa la gente y qué te dice.');
    if (Account.dev === undefined) return `${h}<div class="in"><p class="gap">Esta pantalla no es para tu cuenta.</p></div>`;
    ask(); if (data?.of !== Account.user) data = null;
    if (!data) return `${h}<div class="in"><p class="gap" role="status">${off ? esc(off) : 'Cargando…'}</p>${off ? '<button class="btn alt gap" data-a="pnotra">Probar otra vez</button>' : ''}</div>`;
    const f = fresh().length;
    return `${h}<div class="in pn"><div class="seg four" role="group" aria-label="Panel">${[['uso', 'Uso'], ['gente', 'Gente'], ['fallos', 'Fallos'], ['buzon', f ? `Buzón (${f})` : 'Buzón']].map(([k, t]) => `<button data-a="pntab" data-v="${k}" aria-pressed="${k === tab}">${t}</button>`).join('')}</div>
${off ? `<p class="soft" role="status">${esc(off)} Esto es lo último que se cargó.</p>` : ''}${{ uso, gente, fallos, buzon }[tab]()}
<button class="link gap" data-a="pnotra">Actualizar</button></div>`;
  }
  const actions = {
    sgenviar: enviar, sgotra() { sent = false; msg = ''; api.refresh(); $('#sg-t')?.focus(); }, pnvoto(v) { Uso.vote(+v); api.refresh(); },
    pntab(v) { tab = v; msg = ''; undo = null; api.refresh(); }, pnsiempre() { F.w = EVER; api.refresh(); }, pnotra() { off = ''; asked = 0; api.refresh(); },
    pnresp(id) { if (rbusy) return; para = id; rmsg = ''; resp = id ? [...data.sug, ...data.avisos].find(x => x.id === id)?.resp?.texto || '' : ''; api.refresh(); if (id) $('#pn-resp')?.focus(); },
    async pnenviar(id) {
      const texto = resp.trim(); if (rbusy) return; if (texto.length < 2) { $('#pn-resp')?.focus(); return; } rbusy = true; rmsg = ''; api.refresh();
      try { await Account.panel('contestar', { id, texto }); const x = [...data.sug, ...data.avisos].find(y => y.id === id); x.resp = { texto, leido: 0 }; x.estado = 'hecho'; para = resp = ''; undo = null; msg = `Enviada. A ${x.user} le saldrá al abrir la app.`; Account.dev = fresh().length; } catch (e) { rmsg = e.message; }
      rbusy = false; if (api.view() === 'panel') api.refresh();
    },
    async pnleida(id) { if (rbusy) return; rbusy = true; rmsg = ''; api.refresh(); try { await Account.replied(id); } catch (e) { rmsg = e.message; } rbusy = false; if (api.view() === 'inicio') api.refresh(); },
    pnbz(v) { bz = v; para = ''; msg = ''; undo = null; api.refresh(); }, pndeshacer() { if (undo) actions.pnmarca(undo.id, undo.estado, 1); },
    async pnmarca(id, estado, back) {
      if (busy) return; const x = [...data.sug, ...data.avisos].find(y => y.id === id), was = x.estado || ''; busy = id; msg = ''; undo = null; api.refresh();
      try { await Account.panel('marcar', { id, estado }); x.estado = estado; Account.dev = fresh().length; if (!back && estado) { msg = estado === 'hecho' ? 'Marcado como hecho.' : 'Descartado.'; undo = { id, estado: was }; } } catch (e) { msg = e.message; }
      busy = ''; if (api.view() === 'panel') api.refresh();
    }
  };
  const ICON = '<svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true"><rect x="4" y="10" width="36" height="25" rx="4" fill="var(--yellow)"/><path d="M6 13l16 13 16-13" fill="none" stroke="#10202f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function init(a) {
    api = a; Uso.init(a.level, a.where); Encuesta.init(a);
    document.addEventListener('input', e => { if (e.target.id === 'pn-resp') { resp = e.target.value; $('#pn-resp-n').textContent = `${resp.length} de ${MAX} letras`; } if (e.target.id !== 'sg-t') return; const text = e.target.value; Store.local.set(DRAFT, { ...draft(), text }); $('#sg-n').textContent = `${text.length} de ${MAX} letras`; });
    document.addEventListener('toggle', e => { const k = e.target.dataset?.pd; if (k) open[e.target.open ? 'add' : 'delete'](k); }, true);
    document.addEventListener('change', e => { const k = e.target.dataset.pn; if (!k) return; F[k] = k === 'me' ? e.target.checked : k === 'w' ? +e.target.value : e.target.value; const id = e.target.id; api.refresh(); $('#' + id)?.focus({ preventScroll: true }); });
  }
  return { init, actions: { ...actions, ...Encuesta.actions }, vote, reply, icon: ICON, leave(v) { if (v !== 'sugerir') sent = false; msg = ''; Encuesta.leave(v); }, views: { panel, sugerir, ...Encuesta.views },
    // La quinta pestaña, con las sugerencias sin leer
    tab: () => Account.dev === undefined ? [] : [['panel', Account.dev ? `Panel (${Account.dev})` : 'Panel', '<path d="M4 20V11M10 20V4M16 20v-7M21 20H3"/>']] };
})();
