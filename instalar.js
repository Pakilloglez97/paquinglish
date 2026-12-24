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
  function enter(v) { if (old && !stuck && v === 'inicio') { if (tried(old)) { stuck = true; if (document.querySelector('.tiles')) api.refresh(); } else renew(); } }
  function init(a) {
    api = a; if (!web) return; look(); setInterval(look, 18e5); document.addEventListener('visibilitychange', look);
    navigator.serviceWorker?.register('sw.js').catch(() => {});
  }
  return { init, card, link, enter, actions, views: { instalar: view } };
})();
