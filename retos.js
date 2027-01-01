/* Reto del día y Retar a un amigo. Sin servidor: la ronda sale de una semilla (el día y el nivel) y el enlace lleva dentro
   qué preguntas son y qué acertó quien lo manda. Así los dos hacen lo mismo aunque la app haya cambiado entre medias.
   Con CONFIG.accounts y la cuenta abierta, además se ve qué han sacado hoy los demás. Sin reloj: unos 5 minutos por el número de preguntas. */
window.Retos = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), $ = s => document.querySelector(s);
  // Qué lleva cada reto. Aquí se ajustan las cantidades
  const PLAN = {
    todo: { name: 'De todo', n: { elegir: 3, hueco: 2, frase: 2, orden: 1, palabra: 2, escribir: 1, oir: 1 } },
    gram: { name: 'Gramática', n: { elegir: 5, hueco: 3, frase: 2, orden: 2 } },
    voc: { name: 'Vocabulario', n: { palabra: 5, escribir: 3, oir: 4 } }
  };
  const ASK = { elegir: 'Elige la opción', hueco: 'Rellena el hueco', fix: 'Corrige la frase', transform: 'Dilo de otra forma', translate: 'Tradúcela al inglés', orden: 'Ordena la frase', palabra: 'Elige la palabra', escribir: 'Escribe la palabra', oir: '¿Qué has oído?' };
  const HALF = 'paquinglish-retos', NAME = 'paquinglish-nombre', KEEP = 60;
  let api, R = null, plan = 'todo', invite = null, paste = '', msg = '', deaf = false, board = null, asked = 0, askedKey = '';

  /* ---------- semilla ---------- */
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); return (h ^ h >>> 16) >>> 0; };
  // Solo letras y números, para que ningún chat corte el enlace
  const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const tiny = (s, n) => { let h = hash(s), o = ''; for (let i = 0; i < n; i++) { if (i === 5) h = hash(s + '~'); o += AZ[h % 62]; h = Math.floor(h / 62); } return o; };
  const mix = (xs, seed) => xs.map((x, i) => [hash(seed + '|' + i), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  // El día del reto, en la hora de cada móvil: cambia a medianoche
  const today = () => { const d = new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
  const date = d => new Date(d * 864e5).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' });

  /* ---------- preguntas ---------- */
  const full = x => x.q.replace('___', x.a[0]);
  const okWord = x => x.kind === 'vocab' && x.pack && x.q?.includes('___') && x.opts?.length > 2;
  // De qué bancos sale cada tipo, en un nivel
  function pool(k, lv) {
    const ts = api.topics().filter(t => t.level === lv), g = ty => ts.flatMap(t => t.grammar).filter(x => ty.includes(x.type));
    if (k === 'elegir') return g(['choice']); if (k === 'hueco') return g(['gap']); if (k === 'frase') return g(['fix', 'transform', 'translate']);
    if (k === 'orden') return ts.flatMap(t => t.order || []);
    return api.themes().filter(t => t.level === lv).flatMap(t => t.items).filter(okWord);
  }
  // Cada pregunta tiene un número que sale de la semilla y de su id, y entran las más bajas. Si se añaden o se quitan
  // ejercicios, el resto del reto apenas se mueve
  const rank = (xs, seed) => xs.map(x => [hash(seed + '|' + x.id), x]).sort((a, b) => a[0] - b[0] || (a[1].id < b[1].id ? -1 : 1)).map(x => x[1]);
  // En el del día, cada pregunta solo puede salir uno de cada 7, 14, 28... días, según cuántas haya
  const TURNS = [112, 56, 28, 14, 7], TYPE = ['palabra', 'palabra', 'escribir', 'oir'];
  function pick(lv, p, seed, d) {
    const out = [], used = new Set();
    for (const [k, n] of Object.entries(PLAN[p].n)) {
      let xs = pool(k, lv); if (d && TYPE.includes(k)) xs = xs.filter(x => TYPE[hash('tipo' + x.id) % 4] === k);
      const e = d && TURNS.find(e => xs.length >= e * n * 1.6), of = i => e ? xs.filter(x => hash('turno' + x.id) % e === i % e) : [];
      // Si a ese día le tocan pocas, se completa con las del día más lejano
      const near = e ? [0, 1, 2, 3].flatMap(i => rank(of(i ? d + (e >> 1) + i - 1 : d), seed + k)) : [];
      for (const x of [...near, ...rank(xs, seed + k)].filter(x => !used.has(x.id)).slice(0, n)) { used.add(x.id); out.push([k, x]); }
    }
    return mix(out, seed).map(([k, x]) => ({ k, id: x.id }));
  }
  const daily = (d, lv) => pick(lv, 'todo', `dia${d}${lv}`, d);
  // El tipo va en una letra delante de cada pregunta, porque una palabra se puede elegir, escribir o escuchar
  const LET = { elegir: 'e', hueco: 'h', frase: 'f', orden: 'o', palabra: 'p', escribir: 'w', oir: 'l' };
  const mark = q => LET[q.k] + tiny(q.id, 5);
  const keyOf = (d, lv, code) => d ? `d${d}-${lv}` : 'a' + tiny(code, 8);

  /* ---------- enlace ---------- */
  const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const un64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
  const name = () => (Account.user || Store.local.get(NAME) || '').slice(0, 20);
  // 1.nivel.tipo.día.preguntas.aciertos.nombre.control
  function encode(r) {
    const s = ['1', r.lv, r.p, r.d ? r.d.toString(36) : '0', r.code, r.marks || '0', b64(name()) || '0'].join('.'); return s + '.' + tiny(s, 3);
  }
  function decode(t) {
    const m = /1\.(B1|B2|C1)\.(todo|gram|voc)\.([0-9a-z]+)\.([\w-]+)\.([01]+)\.([\w-]+)\.([\w-]{3})(?![\w-])/.exec(String(t || '')); if (!m) return null;
    const [all, lv, p, d, code, marks, who, sum] = m; if (tiny(all.slice(0, -4), 3) !== sum || code.length % 6 || code.length > 180 || marks.length !== code.length / 6) return null;
    let n = ''; try { n = who === '0' ? '' : un64(who).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20); } catch { return null; }
    const day = parseInt(d, 36); return { lv, p, d: day > 20000 && day <= today() + 1 ? day : 0, code, marks, who: n || 'Tu rival' };
  }
  // Las preguntas de un código que siguen existiendo en esta app, con su posición
  function solve(code, lv) {
    const by = {}; for (const k of Object.keys(LET)) for (const x of pool(k, lv)) by[LET[k] + tiny(x.id, 5)] = { k, id: x.id };
    return code.match(/.{6}/g).map((c, i) => by[c] && { ...by[c], i, c }).filter(Boolean);
  }
  // Dentro de otra página (la vista previa de Claude) la dirección no sirve para compartir: se manda el código
  const base = () => { if (window.CONFIG?.appUrl) return CONFIG.appUrl; try { if (window.top !== window.self) return ''; } catch { return ''; } return /^https?:$/.test(location.protocol) ? location.origin + location.pathname : ''; };
  const hits = m => [...m].filter(c => c === '1').length;
  const grid = m => [...m].map(c => c === '1' ? '🟩' : '🟥').join('').replace(/((?:🟩|🟥){6})(?=.)/gu, '$1\n');
  function text(r) {
    const c = encode(r), b = base(), n = r.marks.length, h = hits(r.marks), what = r.d ? `Reto del día de Paquinglish, ${r.lv}, ${date(r.d)}` : `Te reto en Paquinglish. ${r.lv}, ${PLAN[r.p].name.toLowerCase()}`;
    return `${what}\n${grid(r.marks)}\nHe sacado ${h} de ${n}. ¿Me ganas?\n${b ? b + '#reto=' + c : 'Copia este mensaje entero y pégalo en Paquinglish, en «Reto del día»:\n' + c}`;
  }

  /* ---------- lo guardado ---------- */
  // retos: clave -> {t, d, lv, p, code, marks, vs: {nombre: {code, marks}}}
  const saved = () => Store.state.retos ??= {};
  const half = () => Store.local.get(HALF) || {};
  const keepHalf = (k, v) => { const h = half(); if (v) h[k] = { ...v, at: Date.now() }; else delete h[k]; Store.local.set(HALF, Object.fromEntries(Object.entries(h).sort((a, b) => b[1].at - a[1].at).slice(0, 6))); };
  function rival(k, inv) { const r = saved()[k]; if (!r || !inv || (inv.who === name() && inv.marks === r.marks)) return; (r.vs ??= {})[inv.who] = { code: inv.code, marks: inv.marks }; Store.save(); }
  function prune() { const s = saved(), ks = Object.keys(s).sort((a, b) => s[b].t - s[a].t); ks.slice(KEEP).forEach(k => delete s[k]); }
  // Al juntar dos móviles vale el primer intento, y se suman los rivales
  function merge(a = {}, b = {}) { const o = { ...a }; for (const k in b) { const x = o[k], y = b[k]; o[k] = !x ? y : { ...(x.t <= y.t ? x : y), vs: { ...x.vs, ...y.vs } }; } return o; }
  // Solo se comparan las preguntas que han hecho los dos
  function versus(r, v) {
    const mine = {}, a = r.code.match(/.{6}/g); a.forEach((c, i) => mine[c] = r.marks[i]); let me = 0, you = 0, n = 0;
    v.code.match(/.{6}/g).forEach((c, i) => { if (c in mine) { n++; me += +mine[c]; you += +v.marks[i]; } });
    return { me, you, n, short: n < Math.max(a.length, v.marks.length) };
  }

  /* ---------- jugar ---------- */
  function begin(o) {
    const k = keyOf(o.d, o.lv, o.code); if (saved()[k]) { rival(k, o.inv); return show(k); }
    const h = half()[k], qs = solve(h?.code || o.code, o.lv); if (!qs.length) { msg = 'Ese reto ya no se puede hacer: sus preguntas han cambiado.'; return api.go('retos'); }
    R = { key: k, d: o.d, lv: o.lv, p: o.p, inv: o.inv || h?.inv, qs, code: qs.map(q => q.c).join(''), i: 0, ans: h?.ans || {}, over: h?.over || {}, seed: k };
    if (h && h.code !== R.code) { R.ans = {}; R.over = {}; } // la app ha cambiado a mitad
    while (R.i < qs.length - 1 && R.ans[R.i] !== undefined) R.i++;
    if (R.ans[R.i] !== undefined) return end();
    R.uso = Uso.token(o.d ? 'retos' : 'amigo', o.lv, '', k); if (!h) Uso.start(o.d ? 'retos' : 'amigo', o.lv, '', qs.length, k);
    setup(); [...new Set(qs.map(q => api.item(q.id).pack).filter(Boolean))].forEach(Sound.load);
    api.go('reto'); hear();
  }
  const cur = () => R.qs[R.i], item = q => api.item(q.id);
  const store = () => keepHalf(R.key, { d: R.d, lv: R.lv, p: R.p, code: R.code, ans: R.ans, over: R.over, inv: R.inv });
  function setup() { Uso.at(R.uso, R.i + 1, R.qs.length); Object.assign(R, { text: '', a: null, shown: false, empty: false, mute: false, put: [] }); const q = cur(), x = item(q); const n = q.k === 'orden' ? x.words : x.opts || []; R.perm = mix(n.map((_, i) => i), R.seed + q.id); if (q.k === 'orden' && R.perm.every((v, i) => v === i)) R.perm.reverse(); }
  const picks = q => ['elegir', 'palabra', 'oir'].includes(q.k);
  function good(i) {
    if (R.over[i]) return true; const q = R.qs[i], x = item(q), a = R.ans[i];
    if (picks(q)) return a === (x.kind === 'vocab' ? 0 : x.a);
    if (q.k === 'orden') return Check.matches((a || []).map(w => x.words[w]).join(' '), x.a);
    return Check.gap(a, x.a, x.q, x.stem);
  }
  const play = r => { const me = R, i = R.i; Sound.say({ text: full(item(cur())), pack: item(cur()).pack }, r).then(e => { if (e === 'fail' && R === me && R.i === i) { R.mute = true; api.refresh(); } }); };
  const hear = () => { if (cur().k === 'oir' && !deaf) play(1); };
  function answer(a) { R.ans[R.i] = a; R.shown = true; R.empty = false; Sound.stop(); store(); api.refresh(); $('.fb')?.scrollIntoView({ block: 'center' }); $('#main')?.focus({ preventScroll: true }); }
  // Puntos para el ranking: elegir 1, escribir una palabra u ordenar 2, la frase entera 3
  const tanto = () => { const q = cur(), x = item(q); return [q.id, R.over[R.i] ? null : good(R.i) ? picks(q) ? 1 : { fix: 3, transform: 3, translate: 3, combine: 3 }[x.kind] || 2 : 0, q.k === 'oir' && !deaf && !R.mute]; };
  // Se apunta al pasar a la siguiente, por si antes dices que tu respuesta también valía
  function commit() { if (R?.shown && !R.told) { R.told = true; const q = cur(); api.mark(q.id, good(R.i), q.k === 'escribir'); Liga.hit(...tanto()); Store.save(); store(); } }
  function next() { if (!R) return; commit(); R.told = false; if (R.i + 1 >= R.qs.length) return end(); R.i++; setup(); api.render(true); hear(); }
  function end() {
    Uso.end(R.uso || (R.d ? 'retos.' : 'amigo.') + R.lv); Sound.stop(); const k = R.key, marks = R.qs.map((_, i) => good(i) ? '1' : '0').join('');
    saved()[k] = { t: Date.now(), d: R.d, lv: R.lv, p: R.p, code: R.code, marks }; prune(); rival(k, R.inv); keepHalf(k, null);
    const won = api.done(); R = null; askedKey = '';
    last = { k, won }; show(k);
  }
  let last = null, seen = '';
  function show(k) { seen = k; api.go('retado'); }

  /* ---------- con cuenta: lo de hoy entre todos ---------- */
  const online = () => Account.on && Account.user && Account.reto;
  // Pide la lista del día y, si ya lo has hecho, manda de paso tu resultado. El servidor se queda con el primero
  function ask(r, gap = 3e4) {
    const k = keyOf(r.d, r.lv, ''), me = saved()[k]; if (askedKey === k && Date.now() - asked < gap) return; askedKey = k; asked = Date.now();
    // Se cambia solo la tabla, sin redibujar la pantalla
    const put = l => { if (askedKey !== k) return; board = l ? { k, l, at: Date.now() } : { ...(board?.k === k && board), k, off: true }; const t = $('#r-tabla'); if (t && table) t.outerHTML = ranking(table, true); };
    Account.reto({ day: r.d, lv: r.lv, ...(me && { hits: hits(me.marks), n: me.marks.length }) }).then(x => put(x.list)).catch(() => put(null));
  }
  // Con la tabla delante se vuelve a pedir cada 45 segundos y al volver a la app. Si nadie toca la pantalla en 10 minutos, para
  let table = null, touched = Date.now();
  function again(gap) { if (!document.hidden && table && $('#r-tabla') && online() && Date.now() - touched < 6e5) ask(table, gap); }
  function ranking(r, got) {
    table = null; if (!Account.on || !r.d || Math.abs(r.d - today()) > 1) return ''; const open = (b, x = '') => `<section class="gap" id="r-tabla"><h2>${r.d === today() ? 'Ranking de hoy' : 'Ranking del ' + date(r.d)}, ${r.lv}</h2>${b}${x}</section>`;
    if (!online()) return open('<p>Entra en tu cuenta para ver cómo van los demás y salir en la tabla.</p><button class="btn alt" data-a="go" data-v="cuenta">Entrar</button>');
    table = r; if (!got) ask(r); const b = board?.k === keyOf(r.d, r.lv, '') ? board : null, l = b?.l;
    const at = b?.at ? new Date(b.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '';
    return open(!l ? `<p class="soft">${b ? 'No hay conexión con el servidor.' : 'Cargando…'}</p>` : l.length ? `<ol class="retors">${l.map(x => `<li class="${x.yo ? 'me' : ''} ${x.pos < 4 ? 'p' + x.pos : ''}"><i>${x.pos}</i><span>${esc(Normas.n(x.user))}</span><b>${x.hits} de ${x.n}</b></li>`).join('')}</ol>` : '<p>Todavía no lo ha hecho nadie. Sé el primero.</p>',
      l ? `<p class="soft">Cuenta el primer intento. ${b.off ? `Sin conexión, esto es de las ${at}.` : `Se actualiza sola, última vez a las ${at}.`}</p>${Normas.link(l.map(x => x.user))}` : '');
  }

  /* ---------- pantallas ---------- */
  const note = () => msg ? `<p class="won" role="status">${esc(msg)}</p>` : '';
  const dayKey = lv => keyOf(today(), lv, '');
  // Para la portada
  function card() {
    const lv = api.level(), r = saved()[dayKey(lv)];
    return `<button class="reto" data-a="go" data-v="retos"><span><b>Reto del día</b><small>${r ? `Hecho, ${hits(r.marks)} de ${r.marks.length}. Pica a alguien` : half()[dayKey(lv)] ? 'Lo tienes a medias' : 'El mismo para todos. Mañana, otro'}</small></span>${Escenas.fondo('reto', !!r)}</button>`;
  }
  function retos() {
    const lv = api.level(), k = dayKey(lv), r = saved()[k], h = half()[k], open = Object.entries(half()).filter(([x, y]) => !y.d || y.d !== today()), old = Object.entries(saved()).filter(([x]) => x !== k).sort((a, b) => b[1].t - a[1].t).slice(0, 5);
    const inv = invite, ik = inv && keyOf(inv.d, inv.lv, inv.code), gone = inv ? inv.code.length / 6 - solve(inv.code, inv.lv).length : 0;
    const line = ([x, y]) => { const v = Object.entries(y.vs || {}), one = v.length === 1 && versus(y, v[0][1]); return `<button class="row" data-a="rver" data-v="${esc(x)}"><span><b>${y.d ? 'Reto del ' + date(y.d) : PLAN[y.p].name}, ${y.lv}</b><span class="soft">${one ? `Tú ${one.me}, ${esc(v[0][0])} ${one.you}` : `${hits(y.marks)} de ${y.marks.length}${v.length ? `, contra ${v.length}` : ''}`}</span></span>${api.arrow}</button>`; };
    return `${api.head('Reto del día', `Hoy, ${date(today())}. Las mismas preguntas para todos, unos 5 minutos y sin reloj.`)}<div class="in">${note()}
${inv ? `<section class="invite stack"><h2>${esc(inv.who)} te reta</h2><p>${inv.d ? `Reto del ${date(inv.d)}` : PLAN[inv.p].name}, ${inv.lv}. Ha sacado <b>${hits(inv.marks)} de ${inv.marks.length}</b>.</p>${gone ? `<p class="soft">${gone === 1 ? 'Una pregunta ya no está' : `${gone} preguntas ya no están`} en la app. No ${gone === 1 ? 'cuenta' : 'cuentan'} para ninguno.</p>` : ''}<button class="btn" data-a="raceptar">${saved()[ik] ? 'Ver quién gana' : 'Aceptar el reto'}</button><button class="link" data-a="rno">Ahora no</button></section>` : ''}
<div class="seg gap" role="group" aria-label="Nivel">${api.levels.map(l => { const y = saved()[dayKey(l)]; return `<button data-a="rlevel" data-v="${l}" aria-pressed="${l === lv}"><b>${l}</b><small>${y ? `${hits(y.marks)} de ${y.marks.length}` : 'Sin hacer'}</small></button>`; }).join('')}</div>
<button class="btn" data-a="${r ? 'rver' : 'rdia'}" data-v="${r ? k : lv}">${r ? 'Ver tu resultado' : h ? 'Seguir con el reto de hoy' : 'Empezar el reto de hoy'}</button>
${ranking({ d: today(), lv })}
<section class="gap stack"><h2>Retar a un amigo</h2><p>Haces tú primero una ronda y luego se la mandas por WhatsApp. Le salen las mismas preguntas.</p><div class="seg three" role="group" aria-label="De qué">${Object.entries(PLAN).map(([x, y]) => `<button data-a="rplan" data-v="${x}" aria-pressed="${x === plan}">${y.name}</button>`).join('')}</div><button class="btn alt" data-a="rnuevo">Crear un reto de ${lv}</button></section>
${open.length ? `<section class="gap"><h2>A medias</h2><div class="rows">${open.map(([x, y]) => `<button class="row" data-a="rseguir" data-v="${esc(x)}"><span><b>${y.d ? 'Reto del ' + date(y.d) : PLAN[y.p].name}, ${y.lv}</b><span class="soft">Vas por la ${Math.min(y.code.length / 6, Object.keys(y.ans).length + 1)} de ${y.code.length / 6}${y.inv ? `. Te reta ${esc(y.inv.who)}` : ''}</span></span>${api.arrow}</button>`).join('')}</div></section>` : ''}
<section class="gap stack"><h2>¿Te han retado?</h2><p>Toca el enlace que te han mandado. Si no se abre aquí, pega el mensaje.</p><label class="field"><span>Mensaje o enlace</span><input type="text" id="r-code" value="${esc(paste)}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label><button class="btn alt" data-a="rpegar">Abrir el reto</button></section>
${old.length ? `<section class="gap"><h2>Los últimos</h2><div class="rows">${old.map(line).join('')}</div></section>` : ''}</div>`;
  }
  const spk = x => api.sayBtn(full(x), x.pack);
  function solution(q, x) { return q.k === 'elegir' ? x.q.replace('___', x.opts[x.a]) : ['palabra', 'escribir', 'oir'].includes(q.k) ? full(x) : q.k === 'hueco' ? x.q.replace(/___(\s*\([^)]*\))?/, Check.expand(x.a[0])[0]) : Check.expand(x.a[0])[0]; }
  function body(q, x) {
    const dis = R.shown ? 'disabled' : '', gap = esc(x.q || '').replace('___', '<u>&emsp;&emsp;</u>'), es = `<p class="soft">${esc(x.es || '')}</p>`;
    const field = `<input type="text" id="r-ans" value="${esc(R.text)}" aria-label="Tu respuesta" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" ${dis}>`;
    if (picks(q)) {
      const right = x.kind === 'vocab' ? 0 : x.a, by = q.k === 'oir' && !deaf && !R.mute;
      return `${by ? '<div class="two"><button class="btn alt" data-a="rplay" data-v="1">Escuchar</button><button class="btn alt" data-a="rplay" data-v="0.75">Más despacio</button></div>' : ''}${q.k === 'oir' && !by ? '<p class="soft">Sin audio, va por escrito.</p>' : ''}${by && !R.shown ? '' : `<p class="q" lang="en">${gap}</p>`}${q.k === 'palabra' || (q.k === 'oir' && !by) ? es : ''}
<div class="opts">${R.perm.map(n => `<button class="opt ${R.shown ? (n === right ? 'good' : n === R.ans[R.i] ? 'bad' : '') : ''}" lang="en" data-a="ropt" data-v="${n}" aria-pressed="${n === R.ans[R.i]}" ${dis}>${esc(x.opts[n])}</button>`).join('')}</div>${by && !R.shown ? '<button class="link" data-a="rsordo">Ahora no puedo escuchar</button>' : ''}`;
    }
    if (q.k === 'orden') return `<div class="rline" data-frase lang="en" aria-label="Tu frase">${R.put.map((w, i) => `<button class="rchip" data-a="rquita" data-v="${i}" data-w="${w}" ${dis}>${esc(x.words[w])}</button>`).join('') || '<span class="soft pista" lang="es">Toca las palabras o arrástralas a su sitio</span>'}</div>${R.shown ? '' : `<div class="rchips" data-banco>${R.perm.map(w => `<button class="rchip" lang="en" data-a="rpon" data-v="${w}" data-w="${w}" ${R.put.includes(w) ? 'disabled' : ''}>${esc(x.words[w])}</button>`).join('')}</div>`}`;
    if (q.k === 'escribir') return `<p class="q" lang="en">${gap}</p><p class="soft">${esc(x.es)}. Empieza así: <span lang="en">${esc(Check.expand(x.a[0])[0].split(' ').map(w => w[0] + '…').join(' '))}</span></p>${field}`;
    return `<p class="q" lang="${x.type === 'translate' ? 'es' : 'en'}">${gap}</p>${x.stem ? `<p>Empieza por: <b lang="en">${esc(x.stem)}</b></p>` : ''}${q.k === 'hueco' ? `<p class="soft">${Check.ask(x.q)}</p>` : ''}${field}`;
  }
  function reto() {
    if (!R) return retos(); const q = cur(), x = item(q), n = R.qs.length, ok = R.shown && good(R.i), typed = !picks(q) && q.k !== 'orden', h = q.k === 'oir' && (deaf || R.mute) ? ASK.palabra : ASK[q.k] || ASK[x.type];
    const fb = R.shown ? api.talk(`<strong>${ok ? 'Bien.' : 'No es esa.'} ${api.line(ok, R.seed + q.id)}${Liga.mas([tanto()])}</strong><div class="ex"><p lang="en">${esc(solution(q, x))}</p>${okWord(x) ? spk(x) : ''}</div>${x.kind === 'vocab' ? `<p><b lang="en">${esc(x.term)}</b>: ${esc(x.es)}</p>` : ''}${x.why ? `<p>${esc(x.why)}</p>` : ''}`, ok) + (!ok && typed ? '<button class="link" data-a="rvale">Mi respuesta también es correcta</button>' : '') + (!ok && x.kind === 'vocab' ? api.keepBtn(x) : '') : '';
    const rep = window.Avisos?.btn ? Avisos.btn(q.id, () => ({ q: `${h}: ${x.q || solution(q, x)}`, a: !R.shown ? '' : picks(q) ? x.opts[R.ans[R.i]] : q.k === 'orden' ? R.put.map(w => x.words[w]).join(' ') : R.text, ok: solution(q, x) })) : '';
    return `<header class="bar"><div class="in"><button data-a="rsalir">Salir</button><b>${R.d ? 'Reto del día' : 'Reto'} ${R.i + 1}/${n}</b></div><div class="sea" aria-hidden="true"><i style="--from:${Math.max(0, R.i - 1) / n};--to:${R.i / n}">${Art.boat()}</i></div></header>
<div class="in stack prac"><h2>${h}</h2>${body(q, x)}${fb}${R.empty ? '<p role="status"><b>Responde antes de comprobar.</b></p>' : ''}${R.shown ? '<div class="act"><button class="btn" id="main" data-a="rnext">Siguiente</button></div>' : picks(q) ? '' : '<div class="act"><button class="btn" id="main" data-a="rcheck">Comprobar</button></div>'}${rep}</div>`;
  }
  function retado() {
    const r = saved()[seen]; if (!r) return retos();
    const h = hits(r.marks), n = r.marks.length, vs = Object.entries(r.vs || {}), fresh = last?.k === seen ? last : null, link = !!base();
    const qs = solve(r.code, r.lv).filter(q => r.marks[q.i] === '0'), acc = Account.user, wa = 'https://wa.me/?text=' + encodeURIComponent(text(r));
    return `<header class="top"><div class="in stack"><button class="back" data-a="go" data-v="retos">Reto del día</button><h1>${r.d ? 'Reto del ' + date(r.d) : 'Tu reto'}, ${r.lv}</h1>${h === n ? Logros.gol(fresh && seen) : ''}<p class="big">${h} de ${n}</p><p class="rgrid" aria-hidden="true">${[...r.marks].map(c => `<i class="${c === '1' ? 'y' : ''}"></i>`).join('')}</p>${fresh ? `<p>${api.end(h / n)}</p>` : ''}</div></header><div class="in">${note()}
${fresh?.won?.length ? `<div class="won"><b>${fresh.won.length > 1 ? 'Logros nuevos' : 'Logro nuevo'}:</b> ${fresh.won.map(esc).join(', ')}</div>` : ''}
${vs.map(([who, v]) => { const c = versus(r, v), t = c.me > c.you ? `Le ganas a ${esc(who)}` : c.me < c.you ? `Te gana ${esc(who)}` : `Empate con ${esc(who)}`; return `<section class="duel stack"><h2>${t}</h2><div class="two"><p><span>Tú</span><b>${c.me}</b></p><p><span>${esc(who)}</span><b>${c.you}</b></p></div>${c.short ? `<p class="soft">Contando las ${c.n} preguntas que habéis hecho los dos. La app ha cambiado entre medias.</p>` : ''}</section>`; }).join('')}
<section class="gap stack"><h2>${vs.length ? 'Devuélvesela' : r.d ? 'Pica a alguien' : 'Mándaselo'}</h2><p>${vs.length ? 'Mándale tu resultado para que lo vea en su app.' : 'Le llegan tus aciertos y las mismas preguntas.'}${link ? '' : ' Desde esta vista previa no hay enlace: va un código para pegar.'}</p>
${acc ? '' : `<label class="field"><span>Tu nombre, para que sepa quién es</span><input type="text" id="r-name" value="${esc(name())}" maxlength="20" autocomplete="nickname"></label>`}
<a class="btn" id="r-wa" href="${esc(wa)}" target="_blank" rel="noopener">Enviar por WhatsApp</a><button class="btn alt" data-a="rcopiar">Copiar el mensaje</button>${manual ? `<label class="field"><span>Mantén pulsado para copiarlo</span><textarea id="r-text" rows="7" readonly>${esc(text(r))}</textarea></label>` : ''}</section>
${ranking(r)}
${qs.length ? `<section class="gap"><h2>Lo que has fallado</h2><p class="soft">Vuelve en Mis fallos.</p><div class="cards">${qs.map(q => { const x = item(q); return `<article class="card rfail"><p lang="en"><b>${esc(solution(q, x))}</b></p>${x.kind === 'vocab' ? `<p class="soft"><span lang="en">${esc(x.term)}</span>: ${esc(x.es)}</p>` : ''}${x.why ? `<p class="soft">${esc(x.why)}</p>` : ''}${x.kind === 'vocab' ? api.keepBtn(x) : ''}</article>`; }).join('')}</div></section>` : ''}
<div class="act"><button class="btn alt" data-a="go" data-v="retos">Más retos</button></div></div>${api.note()}`;
  }

  /* ---------- acciones ---------- */
  let manual = false;
  const clear = () => { msg = ''; };
  function open(t) { const o = decode(t); if (!o) { msg = 'Ese reto está incompleto. Pide que te lo manden otra vez y copia el mensaje entero.'; invite = null; return false; } invite = o; msg = ''; return true; }
  const fresh = (lv, p) => { let s; const r = crypto.getRandomValues(new Uint32Array(2)); s = 'amigo' + r[0].toString(36) + r[1].toString(36); return pick(lv, p, s); };
  // Pone una palabra en su sitio de la frase, o la quita. Se corrige al pulsar Comprobar, para poder recolocarlas
  function put(w, at) { R.put = R.put.filter(x => x !== w); if (at !== null) R.put.splice(at, 0, w); R.empty = false; api.refresh(); }
  document.addEventListener('soltar', e => { if (api?.view() === 'reto' && R && !R.shown && cur().k === 'orden') put(e.detail.w, e.detail.at); });
  const actions = {
    rlevel(v) { clear(); api.setLevel(v); api.refresh(); }, rplan(v) { plan = v; api.refresh(); },
    rdia(v) { clear(); begin({ d: today(), lv: v, p: 'todo', code: daily(today(), v).map(mark).join('') }); },
    rnuevo() { clear(); begin({ d: 0, lv: api.level(), p: plan, code: fresh(api.level(), plan).map(mark).join('') }); },
    rseguir(k) { const h = half()[k]; if (h) begin(h); }, raceptar() { const v = invite; invite = null; begin({ ...v, inv: v }); }, rno() { invite = null; api.refresh(); },
    rpegar() { if (/amigo[-=]/i.test(paste) && Amigos.read(paste)) { location.hash = 'amigo=' + Amigos.read(paste); paste = ''; return; } if (open(paste)) paste = ''; api.render(true); }, rver(k) { clear(); last = null; show(k); },
    ropt(v) { answer(+v); }, rplay(v) { play(+v); }, rsordo() { deaf = true; Sound.stop(); api.refresh(); },
    rpon(v) { put(+v, R.put.length); }, rquita(v) { R.put.splice(+v, 1); api.refresh(); },
    rcheck() { if (cur().k === 'orden') { if (R.put.length === item(cur()).words.length) return answer([...R.put]); R.empty = true; return api.refresh(); } if (!R.text.trim()) { R.empty = true; return api.refresh(); } answer(R.text); },
    rvale() { R.over[R.i] = 1; store(); api.refresh(); }, rnext: next, rsalir() { api.go('retos'); },
    async rcopiar() { try { await navigator.clipboard.writeText(text(saved()[seen])); manual = false; api.say('Copiado. Pégalo donde quieras.'); } catch { manual = true; api.refresh(); $('#r-text')?.select(); } }
  };
  function leave(v) { if (v !== 'reto') { if (R) { Sound.stop(); commit(); if (Object.keys(R.ans).length) api.done(); R = null; } deaf = false; } if (v !== 'retado') manual = false; if (!['retos', 'retado'].includes(v)) msg = ''; }
  // El enlace: se guarda el reto y se limpia la dirección, para que recargar no lo repita
  function link() { const m = /^#reto=(.+)$/.exec(location.hash); if (!m) return false; open(m[1]); try { history.replaceState(null, '', '#retos'); } catch { location.hash = 'retos'; } return true; }
  function init(a) {
    api = a;
    document.addEventListener('input', e => { const t = e.target; if (t.id === 'r-ans' && R) R.text = t.value; if (t.id === 'r-code') paste = t.value; if (t.id === 'r-name') { Store.local.set(NAME, t.value.trim().slice(0, 20)); $('#r-wa').href = 'https://wa.me/?text=' + encodeURIComponent(text(saved()[seen])); } });
    addEventListener('pointerdown', () => { touched = Date.now(); again(6e4); }); setInterval(() => again(4e4), 45e3);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { touched = Date.now(); again(1e4); } });
    document.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.isComposing) return; if (e.target.id === 'r-ans') { e.preventDefault(); $('#main').click(); } if (e.target.id === 'r-code') { e.preventDefault(); actions.rpegar(); } });
  }
  return { init, leave, link, base, merge, card, actions, views: { retos, reto, retado }, test: { daily, pick, encode, decode, solve, versus, mark, today, pool, PLAN, now: () => item(cur()) } };
})();
