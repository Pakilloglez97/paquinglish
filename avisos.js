/* «Esto está mal»: avisar de una frase rara, un audio malo o una respuesta buena que no cuela.
   Los avisos se guardan en Store.state.avisos como {id, t, at, item, why, q, a, ok, note}. Al borrarlos o enviarlos queda {id, t, del: 1}.
   Sin CONFIG.accounts se copian o se comparten a mano. Con cuenta, se envían solos a la hoja de Google. */
window.Avisos = (() => {
  const WHY = { raro: 'Suena raro', mia: 'Mi respuesta era correcta', errata: 'Hay una errata', otra: 'Otra cosa' }, TIT = { ...WHY, usuario: 'Denuncia de un nombre' };
  const MAX = 100, esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), cut = (s, n) => String(s ?? '').trim().slice(0, n);
  const FLAG = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 18V3M5 4h10l-2.5 3.5L15 11H5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ctx = new Map(); let api, box, now = null, why = '', msg = '', manual = false, sending = false;
  const all = () => (Store.state.avisos || []).filter(x => !x.del).sort((a, b) => b.t - a.t);
  const day = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

  // info() se lee al tocar el botón, así lleva la respuesta de ese momento
  function btn(item, info) { ctx.set(item, info); return `<div class="bajo">${Profe.btn(item)}<button class="wrong" data-a="avisar" data-v="${esc(item)}">${FLAG}Esto está mal</button></div>`; }

  /* ---------- la ventanita ---------- */
  function open(item) {
    const c = ctx.get(item)?.() || {}; now = { item, q: cut(c.q, 240), a: cut(c.a, 240), ok: cut(c.ok, 240) }; why = '';
    if (!box) {
      box = document.createElement('dialog'); box.className = 'aviso'; box.setAttribute('aria-labelledby', 'av-t'); document.body.append(box);
      box.addEventListener('click', e => { if (e.target === box) box.close(); }); // tocar fuera la cierra
      box.addEventListener('close', () => { box.innerHTML = ''; });
    }
    box.innerHTML = `<div class="stack"><h2 id="av-t">¿Qué está mal?</h2>${now.q ? `<p class="soft" lang="en">${esc(now.q)}</p>` : ''}
<div class="opts">${Object.entries(WHY).map(([k, t]) => `<button class="opt" data-a="avporque" data-v="${k}" aria-pressed="false">${t}</button>`).join('')}</div>
<label class="field"><span>Cuéntalo, si quieres</span><textarea id="av-note" maxlength="300" rows="2"></textarea></label>
<button class="btn" id="av-ok" data-a="avguardar" disabled>Guardar el aviso</button><button class="link" data-a="avcerrar">Cancelar</button></div>`;
    Sound.stop(); box.showModal();
  }
  function save() {
    if (!why || !now) return; put({ ...now, why, note: cut(box.querySelector('#av-note').value, 300) }); box.close(); now = null;
    if (Account.on && Account.user) send().then(ok => toast(ok ? 'Gracias. Aviso enviado.' : 'Aviso guardado. Se enviará cuando haya conexión.')); else toast('Aviso guardado. Lo tienes en Tu progreso.');
  }
  // Denuncia de un nombre (normas.js)
  function usuario(u, motivo) { put({ item: 'usuario', q: '', a: '', ok: '', why: 'usuario', note: `${u}: ${motivo}` }); send(); }
  function put(x) {
    const t = Date.now();
    const live = [{ id: (x.why === 'usuario' ? 'avu' : 'av') + t.toString(36) + Math.random().toString(36).slice(2, 6), t, at: t, ...x }, ...all()].slice(0, MAX);
    const kept = new Set(live.map(x => x.id)), gone = (Store.state.avisos || []).filter(x => !kept.has(x.id)).map(x => x.del ? x : { id: x.id, t, del: 1 });
    Store.state.avisos = [...live, ...gone.slice(-MAX)]; Store.save();
  }
  // Mensaje propio, para no redibujar el ejercicio que tienes delante
  function toast(t) { document.querySelectorAll('.toast').forEach(e => e.remove()); const p = document.createElement('p'); p.className = 'toast'; p.setAttribute('role', 'status'); p.textContent = t; document.body.append(p); setTimeout(() => p.remove(), 4000); }
  function drop(ids) { const t = Date.now(); Store.state.avisos = (Store.state.avisos || []).map(x => ids.includes(x.id) ? { id: x.id, t, del: 1 } : x); Store.save(); }

  /* ---------- enviar ---------- */
  // Solo con el servidor puesto y la cuenta abierta. Si falla, se queda guardado y se prueba en el siguiente aviso o al abrir la app
  async function send() {
    const list = all().slice(0, 50); if (sending || !Account.on || !Account.user || !Account.report || !list.length) return false;
    sending = true; try { await Account.report(list); drop(list.map(x => x.id)); if (api.view() === 'avisos') api.refresh(); return true; } catch { return false; } finally { sending = false; }
  }
  const text = () => `Avisos de Paquinglish (${all().length})\n\n` + all().map((x, i) => [`${i + 1}. ${TIT[x.why]} [${x.item}] ${day(x.at)}`, x.q && 'Ejercicio: ' + x.q, x.a && 'Respuesta dada: ' + x.a, x.ok && 'La app dice: ' + x.ok, x.note && 'Nota: ' + x.note].filter(Boolean).join('\n')).join('\n\n');

  function view() {
    const l = all(), share = !!navigator.share;
    return `${api.head('Avisos', 'Lo que has marcado como «Esto está mal».', 'progreso', 'Tu progreso')}<div class="in">
${l.length ? `<div class="act">${share ? '<button class="btn" data-a="avcompartir">Compartir todos</button>' : ''}<button class="btn ${share ? 'alt' : ''}" data-a="avcopiar">Copiar todos</button></div>${manual ? `<label class="field gap"><span>Mantén pulsado para copiarlo</span><textarea id="av-text" rows="8" readonly>${esc(text())}</textarea></label>` : ''}
<div class="cards gap">${l.map(x => `<article class="card one"><h3>${TIT[x.why]}</h3>${x.q ? `<p lang="en">${esc(x.q)}</p>` : ''}${x.a ? `<p class="soft">Contestaste: <b lang="en">${esc(x.a)}</b></p>` : ''}${x.note ? `<p>${esc(x.note)}</p>` : ''}<button class="link" data-a="avborrar" data-v="${x.id}" aria-label="Borrar este aviso">Borrar</button></article>`).join('')}</div>
<button class="link" data-a="avvaciar">Ya los he pasado, borrarlos todos</button>` : '<div class="vacio">' + Escenas.bit('biznaga') + '<p>No tienes ninguno. Si una frase suena rara o una respuesta buena no cuela, toca «Esto está mal» debajo del ejercicio.</p></div>'}</div>`;
  }
  const actions = {
    avisar: open, avcerrar() { box.close(); }, avguardar: save,
    avporque(v) { why = v; box.querySelectorAll('.opt').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); box.querySelector('#av-ok').disabled = false; },
    async avcompartir() { try { await navigator.share({ title: 'Avisos de Paquinglish', text: text() }); } catch (e) { if (e.name !== 'AbortError') actions.avcopiar(); } },
    async avcopiar() { try { await navigator.clipboard.writeText(text()); manual = false; api.refresh(); toast('Copiados. Pégalos donde quieras.'); } catch { manual = true; api.refresh(); document.querySelector('#av-text')?.select(); } },
    avborrar(v) { drop([v]); api.refresh(); }, avvaciar() { drop(all().map(x => x.id)); manual = false; api.refresh(); }
  };
  return { btn, usuario, toast, info: item => ctx.get(item)?.(), actions, send, count: () => all().length, views: { avisos: view }, init(a) { api = a; }, leave() { manual = false; ctx.clear(); if (box?.open) box.close(); } };
})();
