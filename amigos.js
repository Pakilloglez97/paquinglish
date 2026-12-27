/* Mis amigos. Cada cuenta tiene un código corto (AMIGO-XXXXXX). Quien lo mete se hace amigo de su dueño, y al revés, sin tener que aceptar nada:
   haber mandado el código ya es decir que sí. Al quitar a alguien, tu código cambia, para que no pueda volver con el de antes.
   Todo está en el Apps Script (acciones amigos, amigoNuevo y amigoQuitar). Sin CONFIG.accounts no se enseña nada. */
window.Amigos = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), $ = s => document.querySelector(s), show = c => 'AMIGO-' + c;
  const WAITING = 'paquinglish-amigo'; // código que llegó por un enlace y todavía no se ha usado: aguanta mientras te creas la cuenta
  let api, data = null, off = '', asked = 0, paste = '', msg = '', bad = false, busy = '', edit = false, sure = '', manual = false;
  const waiting = () => Store.local.get(WAITING), mine = () => data?.of === Account.user ? data : null;
  // Vale el mensaje entero, el código con AMIGO- delante o las seis letras solas
  function read(t) { t = String(t || '').toUpperCase(); const m = /AMIGO[-=\s]*([A-HJ-NP-Z2-9]{6})(?![A-Z0-9])/.exec(t) || /^\s*([A-HJ-NP-Z2-9]{6})\s*$/.exec(t); return m ? m[1] : ''; }
  function text() {
    const c = mine().code, b = Retos.base();
    return `¿Somos amigos en Paquinglish? Soy ${Account.user} y mi código es ${show(c)}\n${b ? `Toca aquí: ${b}#amigo=${c}` : 'Copia este mensaje y pégalo en Paquinglish, en «Mis amigos».'}`;
  }

  /* ---------- servidor ---------- */
  const take = (r, of) => { data = { of, code: r.code, list: r.list }; off = ''; asked = Date.now(); };
  const why = e => e.message === 'Acción desconocida.' ? 'Los amigos todavía no están activados. Prueba más tarde.' : e.message;
  // Cambia solo la lista y tu código, para no molestar a quien esté escribiendo
  function ask(gap = 3e4) {
    if (busy || Date.now() - asked < gap) return; asked = Date.now(); const of = Account.user;
    Account.amigos('amigos').then(r => take(r, of)).catch(e => { off = why(e); }).then(() => {
      if (api.view() !== 'amigos') return; const d = $('#am-datos'); if (Account.user && d) d.outerHTML = datos(); else api.refresh();
    });
  }
  async function run(key, action, d, done) {
    if (busy) return; busy = key; msg = ''; bad = false; api.refresh(); const of = Account.user;
    try { const r = await Account.amigos(action, d); take(r, of); done(r); } catch (e) { msg = why(e); bad = true; }
    busy = ''; if (api.view() === 'amigos') { api.refresh(); $('#am-msg')?.scrollIntoView({ block: 'center' }); }
  }
  const add = (code, from) => run(from, 'amigoNuevo', { code }, r => { msg = r.ya ? `${r.con} y tú ya erais amigos.` : `${r.con} y tú ya sois amigos.`; paste = ''; if (waiting() === code) Store.local.set(WAITING, null); });

  /* ---------- pantalla ---------- */
  const btn = (a, t, cls = '', v = '') => `<button class="btn ${cls}" data-a="${a}" data-v="${esc(v)}" ${busy ? 'disabled' : ''}>${busy === a ? 'Un momento…' : t}</button>`;
  function fila(x) {
    const c = api.cats()[x.cat] || api.cats()[0], n = `${x.logros} ${x.logros === 1 ? 'logro' : 'logros'}`;
    return `<li>${Art.rank(x.cat)}<b>${esc(x.user)}<small>${esc(c.name)}</small></b>${edit ? `<button class="link" data-a="amquitar" data-v="${esc(x.user)}" aria-label="Quitar a ${esc(x.user)}" ${busy ? 'disabled' : ''}>Quitar</button>` : `<small>${n}</small>`}</li>${sure === x.user ? `<li class="amsure"><div class="stack"><p><b>¿Quitar a ${esc(x.user)}?</b> Dejáis de ser amigos los dos y tu código cambia.</p><div class="two">${btn('amsi', 'Quitar', 'warn', x.user)}<button class="btn alt" data-a="amno">Cancelar</button></div></div></li>` : ''}`;
  }
  function datos() {
    const d = mine(); if (!d) return `<div id="am-datos"><p class="gap" role="status">${off ? esc(off) : 'Cargando…'}</p>${off ? '<button class="btn alt" data-a="amotra">Probar otra vez</button>' : ''}</div>`;
    return `<div id="am-datos">${off ? `<p class="soft gap" role="status">${esc(off)} Esto es lo último que se cargó.</p>` : ''}
<section class="gap"><h2>${d.list.length ? `Tienes ${d.list.length} ${d.list.length === 1 ? 'amigo' : 'amigos'}` : 'Todavía no tienes amigos aquí'}</h2>${d.list.length ? `<ul class="cats amigos">${d.list.map(fila).join('')}</ul><button class="link" data-a="amedit">${edit ? 'Listo' : 'Quitar a alguien'}</button>` : '<p>Manda tu código o mete el de otra persona.</p>'}</section>
<section class="gap stack"><h2>Tu código</h2><p class="reccode">${esc(show(d.code))}</p><a class="btn" href="${esc('https://wa.me/?text=' + encodeURIComponent(text()))}" target="_blank" rel="noopener">Enviar por WhatsApp</a><button class="btn alt" data-a="amcopiar">Copiar el mensaje</button>${manual ? `<label class="field"><span>Mantén pulsado para copiarlo</span><textarea id="am-text" rows="4" readonly>${esc(text())}</textarea></label>` : ''}</section></div>`;
  }
  function view() {
    const w = waiting(), h = api.head('Mis amigos', 'Uno manda su código, el otro lo mete y ya sois amigos los dos.', 'ranking', 'Ranking', `<span class="motif face">${api.face()}</span>`);
    if (!Account.on) return `${h}<div class="in"><p class="gap">Los amigos necesitan cuentas, y aquí no están activadas.</p></div>`;
    if (!Account.user) return `${h}<div class="in stack gap">${w ? `<p><b>Te han mandado el código ${esc(show(w))}.</b> Entra en tu cuenta o crea una y podrás usarlo.</p>` : '<p>Entra en tu cuenta para ver a tus amigos.</p>'}<button class="btn" data-a="go" data-v="cuenta">Entrar o crear cuenta</button></div>`;
    ask();
    return `${h}<div class="in">${msg ? `<p class="${bad ? 'ammal' : 'won'}" id="am-msg" role="status"><b>${esc(msg)}</b></p>` : ''}
${w ? `<section class="invite stack"><h2>Te han mandado un código</h2><p>Es <b>${esc(show(w))}</b>. Al aceptar, os veis los dos en la lista.</p>${btn('amvale', 'Hacernos amigos')}<button class="link" data-a="amluego">Ahora no</button></section>` : ''}
${datos()}
${w ? '' : `<section class="gap stack"><h2>¿Te han mandado un código?</h2><label class="field"><span>Código o mensaje entero</span><input type="text" id="am-code" value="${esc(paste)}" placeholder="AMIGO-XXXXXX" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false"></label>${btn('ampegar', 'Hacernos amigos', 'alt')}</section>`}
<section class="gap"><div class="rows"><button class="row" data-a="go" data-v="retos"><span><b>Retar a un amigo</b><span class="soft">Haces una ronda y le mandas las mismas preguntas</span></span>${api.arrow}</button></div></section></div>`;
  }
  // La fila que lleva aquí, en Ranking y en la cuenta
  const card = () => Account.on && Account.user ? `<button class="chrow" data-a="go" data-v="amigos">${api.face()}<span><b>Mis amigos</b><small>${waiting() ? 'Tienes un código sin usar' : 'Tu código, y cómo van'}</small></span></button>` : '';

  const actions = {
    ampegar() {
      const c = read(paste); if (c) return add(c, 'ampegar');
      msg = /#reto=|\b1\.(B1|B2|C1)\./.test(paste) ? 'Eso es un reto. Ábrelo en «Retar a un amigo».' : paste.trim() ? 'Ese código no está bien. Son seis letras o números detrás de AMIGO-.' : 'Escribe primero el código.'; bad = true; api.refresh(); $('#am-msg')?.scrollIntoView({ block: 'center' });
    },
    amvale() { const w = waiting(); if (w) add(w, 'amvale'); }, amluego() { Store.local.set(WAITING, null); msg = ''; api.refresh(); }, amotra() { off = ''; asked = 0; api.refresh(); },
    amedit() { edit = !edit; msg = sure = ''; api.refresh(); }, amquitar(v) { sure = v; api.refresh(); }, amno() { sure = ''; api.refresh(); },
    amsi(v) { run('amsi', 'amigoQuitar', { user: v }, () => { sure = ''; edit = false; msg = `${v} ya no está entre tus amigos. Tu código es nuevo.`; }); },
    async amcopiar() { try { await navigator.clipboard.writeText(text()); manual = false; api.say('Copiado. Pégalo donde quieras.'); } catch { manual = true; api.refresh(); $('#am-text')?.select(); } }
  };
  // El enlace #amigo=XXXXXX: se guarda el código y se limpia la dirección. No hace amigo a nadie hasta que se pulsa
  function link() {
    if (!/^#amigo=/i.test(location.hash)) return false; const c = read(location.hash.slice(1));
    if (Account.on && c) Store.local.set(WAITING, c); else { msg = 'Ese enlace está incompleto. Pide que te lo manden otra vez.'; bad = true; }
    try { history.replaceState(null, '', '#amigos'); } catch { location.hash = 'amigos'; } return true;
  }
  function leave(v) { if (v !== 'amigos') { msg = paste = sure = ''; edit = manual = bad = false; } }
  function init(a) {
    api = a; document.addEventListener('input', e => { if (e.target.id === 'am-code') paste = e.target.value; });
    document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.id === 'am-code') { e.preventDefault(); actions.ampegar(); } });
    // Al volver de WhatsApp, por si ya han usado tu código
    document.addEventListener('visibilitychange', () => { if (!document.hidden && api.view() === 'amigos' && Account.user) ask(5e3); });
  }
  return { init, leave, link, card, actions, views: { amigos: view }, read };
})();
