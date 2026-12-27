/* Instalar la app en el móvil y mantenerla al día.
   Android: el botón abre el aviso de instalar del propio navegador. En iPhone, y dentro de otras apps, no se puede desde un botón: salen los pasos.
   Solo funciona en la web (CONFIG.appUrl), no en la vista previa. temas/subir-web.sh cambia version.json en cada subida. */
window.Instalar = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), KEY = 'paquinglish-instalada', ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  const inside = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
  let web = !!window.CONFIG?.appUrl; try { web = web && window.top === window.self; } catch { web = false; }
  let api = null, ask = null, seen = window.VERSION || null, old = false;
  const home = () => api && api.view() === 'inicio' && api.refresh();
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; if (Store.local.get(KEY)) { Store.local.set(KEY, null); home(); } if (api?.view() === 'instalar') api.refresh(); }); // si el navegador lo ofrece, es que no está instalada
  addEventListener('appinstalled', () => { ask = null; Store.local.set(KEY, 1); if (api?.view() === 'instalar') api.go('inicio'); else home(); });

  const show = () => web && (ios || android) && !inside() && !Store.local.get(KEY);
  // Navegadores metidos dentro de otra app (Instagram, Facebook...) y los que no son Chrome: ahí no sale el aviso de instalar
  const metido = /; wv\)|FBAN|FBAV|Instagram|Line\//.test(ua), chrome = /Chrome\//.test(ua) && !metido && !/SamsungBrowser|OPR\/|EdgA|Firefox/.test(ua), crios = /CriOS/.test(ua);
  const here = () => CONFIG.appUrl;
  const card = () => (stuck ? '<button class="chrow inst gap" data-a="renovar"><img src="icono/192.png" alt="" width="44" height="44"><span><b>Hay una versión nueva</b><small>Toca para actualizar</small></span></button>' : '') + (show() ? `<div class="instbox"><button class="chrow inst" data-a="instalar"><img src="icono/192.png" alt="" width="44" height="44"><span><b>Instalar en el móvil</b><small>Crea su icono, como otra app</small></span>${api.arrow}</button><button class="link" data-a="go" data-v="instalar">Cómo se hace</button></div>` : '');

  /* Dibujos de los pasos: un trozo de pantalla con lo que hay que tocar en amarillo */
  const pic = x => `<svg class="ipic" viewBox="0 0 96 76" aria-hidden="true"><rect x="2" y="2" width="92" height="72" rx="12" fill="var(--field)" stroke="var(--line)" stroke-width="2"/>${x}</svg>`;
  const L = (x, y, w, o = 1) => `<rect x="${x}" y="${y}" width="${w}" height="6" rx="3" fill="var(--soft)" opacity="${o}"/>`, HOT = 'fill="#ffd21f"', INK = 'fill="none" stroke="#10202f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
  const dots = v => [-7, 0, 7].map(d => `<circle cx="${v ? 78 : 78 + d}" cy="${v ? 20 + d : 20}" r="2.4" fill="#10202f"/>`).join('');
  const share = (x, y) => `<circle cx="${x}" cy="${y}" r="17" ${HOT}/><path d="M${x - 4} ${y - 2}h-4v11h16v-11h-4M${x} ${y + 3}v-13m-4 4 4-4 4 4" ${INK}/>`;
  const more = (x, y) => `<rect x="${x}" y="${y}" width="18" height="18" rx="4" ${INK}/><path d="M${x + 9} ${y + 5}v8m-4-4h8" ${INK}/>`;
  const PIC = {
    abrir: pic(`<circle cx="48" cy="38" r="22" ${HOT}/><path d="M57 29l-5 13-13 5 5-13z" fill="#10202f"/>`),
    puntos: pic(`<rect x="10" y="12" width="50" height="16" rx="8" fill="var(--bg)"/>${L(18, 17, 30)}<circle cx="78" cy="20" r="13" ${HOT}/>${dots(1)}${L(10, 42, 74, .35)}${L(10, 56, 52, .35)}`),
    compartir: pic(`${L(12, 12, 72, .35)}${L(12, 25, 50, .35)}${share(48, 53)}`),
    anadir: pic(`${L(14, 13, 48, .35)}<rect x="8" y="25" width="80" height="28" rx="8" ${HOT}/>${more(15, 30)}<rect x="41" y="36" width="38" height="6" rx="3" fill="#10202f"/>${L(14, 60, 40, .35)}`),
    activar: pic(`${L(12, 14, 60, .35)}<rect x="8" y="27" width="80" height="26" rx="8" fill="var(--bg)"/>${L(15, 37, 32)}<rect x="54" y="31" width="30" height="18" rx="9" ${HOT}/><circle cx="75" cy="40" r="6.5" fill="#10202f"/>${L(12, 60, 40, .35)}`),
    listo: `<span class="ipic hecho"><img src="icono/192.png" alt="" width="46" height="46"><small>Paquinglish</small></span>`
  };
  const steps = xs => `<ol class="pasos">${xs.map(([p, x]) => `<li><p>${x}</p>${PIC[p]}</li>`).join('')}</ol>`;
  let copied = '';
  function view() {
    const iphone = [
      ['abrir', crios ? 'Estás en Chrome y vale, sigue aquí.' : 'La página tiene que estar en <b>Safari</b>. Si vienes de WhatsApp o de otra app, toca la brújula o <b>Abrir en Safari</b>.'],
      ['compartir', crios ? 'Toca <b>Compartir</b>, arriba, junto a la dirección.' : 'Toca <b>Compartir</b>. Si no lo ves, está dentro del menú, junto a la dirección. En el iPad suele estar arriba a la derecha.'],
      ['anadir', 'Baja y toca <b>Añadir a pantalla de inicio</b>. Si no está, mira en «Ver más» o en «Editar acciones», al final.'],
      ['activar', 'Si sale <b>Abrir como app web</b>, déjalo activado.'],
      ['listo', 'Toca <b>Añadir</b> y ya tienes el icono.']];
    const droid = [
      ['abrir', android && !chrome ? 'Abre la página en <b>Chrome</b> con el botón de arriba.' : 'La página tiene que estar en <b>Chrome</b>. Si vienes de WhatsApp o de otra app, toca los tres puntos y <b>Abrir en Chrome</b>.'],
      ['puntos', 'Toca los <b>tres puntos</b>, arriba a la derecha.'],
      ['anadir', 'Toca <b>Añadir a pantalla de inicio</b> o <b>Instalar aplicación</b>.'],
      ['listo', 'Toca <b>Instalar</b> y ya tienes el icono.']];
    const top = ask ? '<button class="btn" data-a="instalar">Instalar ahora</button>' : android && !chrome ? `<a class="btn" href="intent://${esc(here().replace(/^https?:\/\//, ''))}#Intent;scheme=https;package=com.android.chrome;end">Abrir en Chrome</a>` : '';
    const ojo = Account.on ? `<p><b>Ojo:</b> en el iPhone, la app instalada no ve lo que has hecho en Safari. ${ios && Account.user ? 'Entra en ella con tu cuenta y lo tendrás todo.' : 'Crea antes una cuenta y entra con ella en la app para no perderlo.'}</p>` : '';
    // Salen los dos, por si se lo enseñas a alguien con otro móvil. El tuyo, primero y abierto
    const box = { apple: ['iPhone y iPad', steps(iphone) + ojo], android: ['Android', steps(droid)] };
    const one = k => `<details data-movil="${k}" ${opened[k] ? 'open' : ''}><summary>${box[k][0]}</summary><div class="stack">${box[k][1]}</div></details>`;
    return `${api.head('Instalar en el móvil', 'Se queda como una app más, con su icono y a pantalla completa.')}<div class="in stack instalar">${top ? `<div class="gap">${top}</div>` : ''}
<section class="gap">${(ios ? ['apple', 'android'] : ['android', 'apple']).map(one).join('')}</section>
<button class="btn alt" data-a="icopiar">Copiar el enlace</button>${copied ? `<p role="status">${copied}</p>` : ''}
${show() ? '<button class="link" data-a="instalada">Ya la tengo instalada</button>' : ''}</div>`;
  }
  const opened = { apple: !android, android: !ios };
  document.addEventListener('toggle', e => { const k = e.target.dataset?.movil; if (k) opened[k] = e.target.open; }, true);
  // Para volver a verlo cuando ya está instalada, desde la cuenta
  const link = () => web ? '<button class="link" data-a="go" data-v="instalar">Cómo instalarla en Android y en iPhone</button>' : '';
  const actions = {
    async instalar() { if (!ask) return api.go('instalar'); const e = ask; ask = null; try { await e.prompt(); await e.userChoice; } catch { api.go('instalar'); } },
    async icopiar() { try { await navigator.clipboard.writeText(here()); copied = 'Copiado. Pégalo en el navegador.'; } catch { copied = esc(here()); } api.refresh(); },
    renovar() { renew(); },
    instalada() { Store.local.set(KEY, 1); api.go('inicio'); }
  };

  /* ---------- al día ---------- */
  // subir-web.sh escribe en index.html la versión de la página (window.VERSION). Si en la web hay otra, se recarga en el inicio, nunca a mitad de un ejercicio.
  // Se intenta sola una vez por versión; si la página sigue siendo la vieja, sale un botón
  const last = () => fetch('version.json', { cache: 'no-store' }).then(r => r.json()).then(x => x.v).catch(() => null);
  let looked = 0, stuck = false;
  async function look() {
    if (!web || document.hidden || Date.now() - looked < 6e4) return; looked = Date.now();
    const v = await last(); if (!v) return; if (!seen) seen = v; old = v !== seen && v; enter(api.view());
  }
  const tried = v => { try { const t = sessionStorage.getItem('pq-version') === v; sessionStorage.setItem('pq-version', v); return t; } catch { return true; } };
  async function renew() { try { await fetch(location.pathname, { cache: 'reload' }); } catch { return; } if (api.view() === 'inicio') location.reload(); }
  function enter(v) { if (old && !stuck && v === 'inicio') { if (tried(old)) { stuck = true; if (document.querySelector('.five')) api.refresh(); } else renew(); } }
  function init(a) {
    api = a; if (!web) return; look(); setInterval(look, 18e5); document.addEventListener('visibilitychange', look);
    navigator.serviceWorker?.register('sw.js').catch(() => {});
  }
  return { ios, inside, init, card, link, enter, actions, views: { instalar: view } };
})();

/* Aviso diario para practicar, en «Yo». Cada móvil el suyo: se enciende, se elige la hora y lo manda el script de avisos (CONFIG.avisos: { url, clave }).
   Sin esa dirección no sale nada. La frase de cada día está en sw.js. El día que ya se ha practicado no avisa. */
window.Recordar = (() => {
  const KEY = 'paquinglish-recordar', cfg = window.CONFIG?.avisos, get = () => Store.local.get(KEY) || {}, set = v => Store.local.set(KEY, { ...get(), ...v });
  let api = null, msg = '', bad = false, busy = false, syncing = false;
  const web = () => { try { return !!cfg?.url && !!cfg.clave && window.top === window.self; } catch { return false; } };
  const can = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid'; } catch { return 'Europe/Madrid'; } };
  const day = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return [`${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`]; };
  const HOURS = Array.from({ length: 33 }, (_, i) => `${String(7 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`); // de 07:00 a 23:00
  const hour = () => HOURS.includes(get().h) ? get().h : '19:00';
  const oops = (m, code) => Object.assign(new Error(m), { mine: true, code });
  async function call(action, data) {
    let r; const stop = new AbortController(), t = setTimeout(() => stop.abort(), 30000);
    try { r = await (await fetch(cfg.url, { method: 'POST', body: JSON.stringify({ action, ...data }), signal: stop.signal })).json(); } catch { throw oops('No hay conexión con el servidor de avisos. Prueba otra vez.'); } finally { clearTimeout(t); }
    if (!r.ok) throw oops(r.error, r.code);
  }
  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function subscribe() {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(oops('La app no ha terminado de cargar. Ciérrala, ábrela y prueba otra vez.')), 15000))]);
    let s = await reg.pushManager.getSubscription();
    const k = s?.options?.applicationServerKey; if (k && String(new Uint8Array(k)) !== String(bytes(cfg.clave))) { await s.unsubscribe(); s = null; } // hecha con otra clave
    try { return (s || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(cfg.clave) })).endpoint; }
    catch { throw oops('Este navegador no deja poner avisos. Prueba con Chrome.'); }
  }
  // Una cosa cada vez, y lo que pase se dice debajo del interruptor
  async function run(f) { if (busy) return; busy = true; msg = ''; bad = false; draw(); try { msg = await f() || ''; } catch (e) { bad = true; msg = e.mine ? e.message : 'No ha podido ser. Prueba otra vez.'; } busy = false; draw(); }
  const draw = () => { if (api?.view() === 'yo') { const id = document.activeElement?.id; api.refresh(); if (/^rec-/.test(id)) document.getElementById(id)?.focus({ preventScroll: true }); } };
  const first = h => { const d = new Date(), now = d.getHours() * 60 + d.getMinutes(), [a, b] = h.split(':'); return now >= +a * 60 + +b || Store.state.days[day()[1]] ? 'mañana' : 'hoy'; };
  async function put(h) {
    const ep = await subscribe(), old = get().ep; await call('poner', { ep, h, tz: zone() }); if (old && old !== ep) call('quitar', { ep: old }).catch(() => {});
    set({ on: 1, h, ep, tz: zone(), hecho: '' }); premio(); practised();
  }
  // Logro por tener los avisos encendidos. También para quien ya los tenía, al abrir la app
  function premio() { const n = Store.state.n; if (!get().on || n.recordar) return; n.recordar = 1; Logros.tell(Logros.check()); Store.save(); }
  const actions = {
    recon() {
      if (get().on) return run(async () => { // primero en el móvil, que funciona sin conexión; el servidor borra solo las direcciones que ya no valen
        const { ep } = get(); await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); set({ on: 0, ep: '' }); call('quitar', { ep }).catch(() => {}); return 'Avisos quitados en este móvil.'; });
      const ask = Notification.requestPermission(); // lo primero tras el toque: el iPhone no lo admite más tarde
      run(async () => { const p = await ask; if (p === 'denied') return ''; if (p !== 'granted') throw oops('Para avisarte hace falta que digas que sí al permiso.'); await put(hour()); return `Hecho. El primero, ${first(hour())} sobre las ${hour()}.`; });
    },
    recprobar() { run(async () => { try { await call('probar', { ep: get().ep }); } catch (e) { if (e.code === 'nada') { await put(hour()); await call('probar', { ep: get().ep }); } else throw e; } return 'Enviado. Tarda unos segundos en llegar.'; }); }
  };
  document.addEventListener('change', e => { if (e.target.id !== 'rec-h') return; const h = e.target.value; run(async () => { await put(h); return `Cambiado. El próximo, ${first(h)} sobre las ${h}.`; }); });

  // Al practicar, avisa al servidor para que hoy no moleste. Si no hay conexión, lo vuelve a intentar al volver a la app
  async function practised() {
    const g = get(), [d, k] = day(); if (!web() || !g.on || !g.ep || g.hecho === d || !Store.state.days[k] || syncing) return; syncing = true;
    try { await call('hecho', { ep: g.ep, dia: d }); set({ hecho: d }); } catch {} syncing = false;
  }
  // Al abrir: el navegador puede haber cambiado la dirección de los avisos, o el móvil, de zona horaria
  async function sync() {
    if (document.hidden || !web() || !can() || !get().on || Notification.permission !== 'granted' || busy) return; premio();
    try { const ep = await subscribe(), g = get(); if (get().on && (ep !== g.ep || zone() !== g.tz)) await put(hour()); } catch {} practised();
  }
  function init(a) { api = a; if (!web()) return; sync(); document.addEventListener('visibilitychange', sync); const save = Store.save; Store.save = function () { save.call(Store); practised(); }; }

  function card() {
    if (!web()) return '';
    const ios = Instalar.ios, box = x => `<section class="recordar"><h2>Aviso diario</h2>${x}</section>`;
    if (!can()) return box(ios && !Instalar.inside() ? '<p>Para que el iPhone te avise, primero hay que tener la app instalada. Luego ábrela desde su icono y vuelve aquí.</p><button class="link" data-a="go" data-v="instalar">Cómo se instala</button>' : '<p>Este navegador no admite avisos. Prueba con la app instalada desde Chrome.</p>');
    const no = Notification.permission === 'denied', on = !!get().on && !no;
    return box(`<button class="interruptor" id="rec-on" role="switch" aria-checked="${on}" data-a="recon" ${busy || no ? 'disabled' : ''}><span><b>Recuérdame practicar</b><small>${on ? 'El día que ya hayas practicado, no te avisa' : 'Un aviso al día, a la hora que quieras'}</small></span><i aria-hidden="true"></i></button>
${on ? `<div class="rec-hora"><label for="rec-h">A las</label><select id="rec-h" ${busy ? 'disabled' : ''}>${HOURS.map(h => `<option ${h === hour() ? 'selected' : ''}>${h}</option>`).join('')}</select><button class="link" id="rec-p" data-a="recprobar" ${busy ? 'disabled' : ''}>Probar ahora</button></div>` : ''}
${no ? '<p>Tienes bloqueadas las notificaciones de Paquinglish. Actívalas en los ajustes del móvil y vuelve aquí.</p>' : busy ? '<p role="status">Un momento…</p>' : msg ? `<p role="${bad ? 'alert' : 'status'}">${msg.replace(/[&<>"]/g, '')}</p>` : ''}`);
  }
  return { init, card, actions };
})();
