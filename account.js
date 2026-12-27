/* Cuentas: entrar, crear, recuperar y sincronizar el progreso con Apps Script. Sin CONFIG.accounts no hace nada. */
(function () {
  const KEY = 'paquinglish-cuenta', url = window.CONFIG?.accounts || '', esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  let me = Store.local.get(KEY), mode = 'entrar', msg = '', busy = false, again = null, sending = false, recovery = '', form = {}, email = '', pend = false, ready = false, timer, redraw = () => {};
  const setMe = v => { me = v; Store.local.set(KEY, v); };
  const WAIT = 45000, SLOW = 7000;
  async function call(action, data = {}) {
    let r; const stop = new AbortController(), t = setTimeout(() => stop.abort(), WAIT);
    try { r = await (await fetch(url, { method: 'POST', body: JSON.stringify({ action, ...data }), signal: stop.signal })).json(); } // sin cabeceras: así Apps Script no necesita CORS previo
    catch { throw Object.assign(new Error(stop.signal.aborted ? 'Google está tardando demasiado en contestar. Prueba otra vez, no se va a duplicar nada.' : 'No hay conexión con el servidor. Prueba otra vez.'), { retry: true }); }
    finally { clearTimeout(t); }
    if (r.ok) return r;
    if (r.code === 'sesion') setMe(null);
    throw Object.assign(new Error(r.error), { retry: r.code === 'cola' });
  }
  // La contraseña no sale del móvil: se envía una clave derivada
  async function derive(user, pass) {
    const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(pass), 'PBKDF2', false, ['deriveBits']);
    const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: e.encode('paquinglish:' + user.trim().toLowerCase()) }, k, 256);
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  /* ---------- progreso ---------- */
  // base: fecha de lo último que sabemos que hay en la cuenta. Si otro móvil ha guardado entre medias, el servidor lo devuelve, se junta y se guarda otra vez
  let nueva = false; // recién dada de alta en este móvil
  let base = 0, line = Promise.resolve();
  function join(saved) { Store.adopt(me.user, saved); base = saved?.t || 0; Store.state.t = Math.max(Date.now(), base + 1); }
  async function send(n = 0) {
    clearTimeout(timer); if (!me) return; const t = Store.state.t, r = await call('save', { token: me.token, progress: JSON.stringify(Store.state), base });
    if (!r.conflict) { base = t; return; } if (n > 3) throw new Error('No se ha podido guardar. Prueba otra vez.');
    join(JSON.parse(r.progress)); return send(n + 1);
  }
  const push = () => line = line.catch(() => {}).then(() => send()); // de uno en uno
  // Hasta haber traído lo del servidor no se sube nada, para no pisarlo
  const sync = () => ready ? push() : pull(), soft = () => { if (!document.activeElement?.matches('input')) redraw(); };
  async function pull() {
    const r = await call('load', { token: me.token }); email = r.email; if (me) setMe({ user: me.user, token: me.token, dev: r.dev }); // dev: solo en la cuenta del panel
    join(r.progress ? JSON.parse(r.progress) : null); ready = true; push().catch(() => {}); Amigos.mira();
  }
  function enter(r) { ready = false; clearTimeout(timer); setMe({ user: r.user, token: r.token }); rank = null; asked = 0; if (r.recovery) recovery = r.recovery; }
  // El progreso llega después: la pantalla no lo espera
  async function signed(r) { enter(r); pull().then(soft).catch(() => {}); }
  Store.onSave = () => { if (!url || !me) return; clearTimeout(timer); timer = setTimeout(() => sync().catch(() => {}), 2500); };

  /* ---------- formularios ---------- */
  const checkPass = f => { if (f.pass.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.'); if (f.pass !== f.pass2) throw new Error('Las contraseñas no coinciden.'); };
  const DO = {
    async entrar(f) { await signed(await call('login', { user: f.user, key: await derive(f.user, f.pass) })); mode = 'cuenta'; },
    async crear(f) {
      checkPass(f); const key = await derive(f.user, f.pass); enter(await call('register', { user: f.user, key })); nueva = true; mode = 'cuenta';
      // La cuenta ya está y el código sale en pantalla. El progreso y el correo van por detrás
      const mail = f.email.trim(), token = me.token; if (mail) sending = true;
      pull().catch(() => {}).then(async () => { if (!mail) return soft(); try { await call('setEmail', { token, key, email: mail }); pend = true; } catch (e) { msg = 'La cuenta está creada, pero el correo no se ha guardado: ' + e.message; } sending = false; soft(); });
    },
    async codigo(f) { checkPass(f); await signed(await call('recover', { user: f.user, code: f.code, key: await derive(f.user, f.pass) })); mode = 'cuenta'; },
    async pedir(f) { await call('emailCode', { user: f.user }); mode = 'correo'; msg = 'Si esa cuenta tiene un correo confirmado, te llegará un código en un par de minutos. Mira también en spam.'; },
    async correo(f) { checkPass(f); await signed(await call('recoverEmail', { user: f.user, code: f.code, key: await derive(f.user, f.pass) })); mode = 'cuenta'; },
    async email(f) { const r = await call('setEmail', { token: me.token, key: await derive(me.user, f.pass), email: f.email }); if (r.email === '') { email = ''; msg = 'Correo quitado.'; } else pend = true; mode = 'cuenta'; },
    async confirmar(f) { email = (await call('confirmEmail', { token: me.token, code: f.code })).email; pend = false; msg = 'Correo confirmado. Ya sirve para recuperar la cuenta.'; },
    async nuevo(f) { recovery = (await call('newCode', { token: me.token, key: await derive(me.user, f.pass) })).recovery; mode = 'cuenta'; },
    async borrar(f) { await call('deleteAccount', { token: me.token, key: await derive(me.user, f.pass) }); setMe(null); Store.reset(); email = ''; pend = false; mode = 'entrar'; msg = 'Cuenta borrada.'; }
  };
  const CLICK = {
    async salir() { await sync(); await call('logout', { token: me.token }).catch(() => {}); setMe(null); Store.reset(); email = ''; pend = false; mode = 'entrar'; },
    async copiar() { try { await navigator.clipboard.writeText(recovery); msg = 'Código copiado.'; } catch { msg = 'No he podido copiarlo. Apúntalo a mano.'; } },
    async otra() { const f = again; again = null; if (f) await f(); },
    async guardado() { recovery = ''; msg = ''; const alta = nueva; nueva = false; if (alta && Encuesta.pending() && !sending && !pend && !Store.local.get('paquinglish-amigo')) location.hash = 'perfil'; } // al darse de alta, las tres preguntas, salvo que falte confirmar el correo o usar el código de un amigo
  };
  async function run(f) {
    if (busy) return; busy = true; msg = ''; const redo = f === CLICK.otra ? again : f; redraw();
    const t = setTimeout(() => { const b = document.querySelector('form .btn[disabled],[data-k=otra][disabled]'); if (b) b.textContent = 'Google está tardando, espera…'; }, SLOW);
    try { await f(); again = null; form = { user: form.user }; } catch (e) { msg = e.message; again = e.retry ? redo : null; }
    clearTimeout(t); busy = false; redraw();
  }
  document.addEventListener('submit', e => { const n = e.target.dataset.f; if (!n) return; e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); form = { user: f.user, email: f.email, code: f.code }; run(() => DO[n](f)); });
  document.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; if (b.dataset.k === 'modo') { mode = b.dataset.v; msg = ''; again = null; redraw(true); } else run(CLICK[b.dataset.k]); });

  /* ---------- pantallas ---------- */
  const inp = (n, label, extra = '') => `<label class="field"><span>${label}</span><input name="${n}" id="c-${n}" value="${/pass/.test(n) ? '' : esc(form[n])}" ${extra}></label>`;
  const U = () => inp('user', 'Usuario', 'type="text" required autocomplete="username" autocapitalize="off" spellcheck="false"');
  const P = l => inp('pass', l || 'Contraseña', 'type="password" required autocomplete="current-password"');
  const P2 = () => '<p class="ojo"><b>Invéntate una contraseña nueva.</b> No pongas ninguna que uses en otro sitio.</p>' + inp('pass', 'Contraseña nueva, de 8 caracteres o más', 'type="password" required minlength="8" autocomplete="new-password"') + inp('pass2', 'Repite la contraseña', 'type="password" required autocomplete="new-password"');
  const C6 = () => inp('code', 'Código de 6 cifras', 'type="text" required inputmode="numeric" autocomplete="one-time-code"');
  const F = (n, body, btn) => `<form data-f="${n}" class="stack">${body}<button class="btn" ${busy ? 'disabled' : ''}>${busy ? 'Un momento…' : btn}</button></form>`;
  const to = (m, t) => `<button class="link" data-k="modo" data-v="${m}">${t}</button>`;
  const V = {
    entrar: () => ['Entrar', F('entrar', U() + P(), 'Entrar') + to('crear', 'Crear una cuenta') + to('codigo', 'He olvidado la contraseña')],
    crear: () => ['Crear cuenta', F('crear', U() + '<p class="soft">El usuario se verá en el ranking. La app cuenta qué usas, cuándo, a qué hora y cuánto rato, dónde lo dejas y qué preguntas fallas, y tus votos. Quien la hace lo ve con tu usuario, para mejorarla. Lo que escribes en los ejercicios no sale ahí.</p>' + P2() + inp('email', 'Correo, opcional. Solo para recuperar la cuenta', 'type="email" autocomplete="email"'), 'Crear cuenta') + to('entrar', 'Ya tengo cuenta')],
    codigo: () => ['Recuperar la cuenta', '<p>Usa el código que te dimos al crear la cuenta.</p>' + F('codigo', U() + inp('code', 'Código de recuperación', 'type="text" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"') + P2(), 'Cambiar contraseña') + to('pedir', 'No tengo el código, envíame uno al correo') + to('entrar', 'Volver a entrar')],
    pedir: () => ['Recuperar por correo', '<p>Solo funciona si añadiste y confirmaste un correo.</p>' + F('pedir', U(), 'Enviarme un código') + to('codigo', 'Usar el código de recuperación')],
    correo: () => ['Recuperar por correo', F('correo', U() + C6() + P2(), 'Cambiar contraseña') + to('pedir', 'Pedir otro código')],
    email: () => [email ? 'Cambiar el correo' : 'Añadir un correo', F('email', inp('email', email ? 'Correo nuevo. Déjalo vacío para quitarlo' : 'Correo', 'type="email" autocomplete="email"') + P('Tu contraseña'), 'Guardar') + to('cuenta', 'Cancelar')],
    nuevo: () => ['Código de recuperación nuevo', '<p>Sirve para entrar si olvidas la contraseña. Si tenías otro, dejará de valer.</p>' + F('nuevo', P('Tu contraseña'), 'Sacar un código nuevo') + to('cuenta', 'Cancelar')],
    borrar: () => ['Borrar la cuenta', '<p>Se borra la cuenta y todo tu progreso. No se puede deshacer.</p>' + F('borrar', P('Tu contraseña'), 'Borrar para siempre') + to('cuenta', 'Cancelar')],
    cuenta: () => [esc(me.user), recovery ? `<div class="stack"><h2>Guarda este código</h2><p>Es la forma de entrar si olvidas la contraseña. <b>No volverá a salir.</b> Si tenías otro, ya no vale.</p><p class="reccode">${esc(recovery)}</p><button class="btn alt" data-k="copiar">Copiar</button><button class="btn" data-k="guardado">Ya lo he guardado</button></div>`
      : `<p>Tu progreso se guarda en la cuenta. La app cuenta qué usas, cuándo, a qué hora y cuánto rato, dónde lo dejas y qué preguntas fallas, y tus votos. Quien la hace lo ve con tu usuario, para mejorarla. Lo que escribes en los ejercicios no sale ahí.</p>${sending ? '<p>Enviando un código a tu correo…</p>' : pend ? `<h2>Confirma tu correo</h2><p>Te hemos enviado un código. Caduca en 15 minutos.</p>${F('confirmar', C6(), 'Confirmar')}` : `<p>Correo para recuperarla: <b>${email ? esc(email) : 'ninguno'}</b></p>`}${sending ? '' : to('email', email || pend ? 'Cambiar el correo' : 'Añadir un correo')}${Encuesta.link()}${to('nuevo', 'Sacar un código de recuperación nuevo')}<button class="btn alt" data-k="salir" ${busy ? 'disabled' : ''}>Cerrar sesión</button>${to('borrar', 'Borrar la cuenta')}`]
  };
  let rank = null, asked = 0;
  function ranking(cats) {
    if (!me) return '<p>Entra en tu cuenta para ver el ranking.</p><button class="btn alt" data-a="go" data-v="cuenta">Entrar</button>';
    if (Date.now() - asked > 3e4) { asked = Date.now(); sync().then(() => call('ranking', { token: me.token })).then(r => { rank = r; redraw(); }).catch(() => { rank = rank || 'mal'; redraw(); }); }
    if (!rank) return '<p>Cargando…</p>'; if (rank === 'mal') return '<p>No se ha podido cargar. Prueba más tarde.</p>';
    const li = x => `<li class="${x.yo ? 'me' : ''}"><i>${x.pos}</i><b>${esc(x.user)}<small><span class="mini">${Art.rank(x.cat)}</span>${esc(cats[x.cat].name)}</small></b><small>${x.logros} ${x.logros === 1 ? 'logro' : 'logros'}</small></li>`;
    // Fuera de los primeros, tu puesto entre todos. Un Code.gs anterior no manda el total: entonces va solo el puesto
    const out = !rank.top.some(x => x.yo) && `<p class="puesto">Vas en el puesto <b>${rank.yo.pos}</b>${rank.total ? ` de <b>${rank.total}</b>` : ''}.</p>`;
    return `${out || ''}<ol class="cats">${rank.top.map(li).join('')}${!out ? '' : (rank.yo.pos > rank.top.length + 1 ? '<li class="hueco" aria-hidden="true">···</li>' : '') + li(rank.yo)}</ol>`;
  }
  window.Account = {
    get dev() { return me?.dev; }, set dev(n) { if (me) setMe({ ...me, dev: n }); }, // sugerencias sin leer; sin definir, no hay panel
    panel: (action, d) => call(action, { token: me.token, ...d }),
    ranking, report: items => call('report', { token: me.token, items }),
    reto: d => call('reto', { token: me.token, ...d }),
    amigos: (action, d) => call(action, { token: me.token, ...d }),
    on: !!url, get user() { return me?.user; },
    view(head) { const m = me ? (['email', 'nuevo', 'borrar'].includes(mode) ? mode : 'cuenta') : ['cuenta', 'email', 'nuevo', 'borrar'].includes(mode) ? 'entrar' : mode; const [t, b] = V[m](); return `${head(t)}<div class="in stack gap">${msg ? `<p role="status"><b>${esc(msg)}</b></p>` : ''}${again ? `<button class="btn" data-k="otra" ${busy ? 'disabled' : ''}>${busy ? 'Un momento…' : 'Probar otra vez'}</button>` : ''}${b}${!recovery && m === 'cuenta' ? Amigos.card() : ''}${!recovery && ['cuenta', 'entrar'].includes(m) ? Instalar.link() : ''}</div>`; },
    start(draw, onData) { redraw = draw; if (url && me) pull().then(onData).catch(() => {}); }
  };
})();
