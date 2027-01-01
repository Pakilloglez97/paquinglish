/* Denunciar un nombre de usuario y dejar de verlo. Lo pide Google Play cuando unos ven lo que escriben otros (aquí, el nombre en los rankings).
   La denuncia viaja como un aviso de «Esto está mal» con why: 'usuario', así que no hace falta cambiar el servidor: llega al Buzón del panel.
   Store.state.ocultos = { usuario: fecha }, en negativo si se vuelve a mostrar. Solo cambia lo que ve quien oculta. */
window.Normas = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), st = () => Store.state;
  const WHY = ['Es ofensivo', 'Da datos de alguien', 'Se hace pasar por otra persona', 'Otra cosa'];
  let box, why = '', names = [];
  const off = u => (st().ocultos?.[u] || 0) > 0, n = u => off(u) ? 'Oculto' : u, hidden = () => Object.keys(st().ocultos || {}).filter(off);
  const merge = (a = {}, b = {}) => { const o = { ...a }; for (const k in b) if (Math.abs(b[k]) >= Math.abs(o[k] || 0)) o[k] = b[k]; return o; };
  const set = (u, on) => { (st().ocultos ??= {})[u] = on ? Date.now() : -Date.now(); };
  // El enlace va al pie de los rankings. users: los nombres que se ven en ese momento
  const link = users => { names = [...new Set(users)].filter(u => u !== Account.user); return names.length || hidden().length ? '<button class="link" data-a="nmabrir">Denunciar u ocultar un nombre</button>' : ''; };
  function draw(msg = '') {
    const h = hidden(), l = names.filter(u => !off(u)).sort();
    box.innerHTML = `<div class="stack"><h2 id="nm-t">Denunciar u ocultar un nombre</h2>${msg ? `<p role="status"><b>${esc(msg)}</b></p>` : ''}
${l.length ? `<label class="field"><span>¿Qué nombre?</span><select id="nm-u"><option value="">Elige</option>${l.map(u => `<option>${esc(u)}</option>`).join('')}</select></label>
<fieldset class="nmf"><legend>¿Qué le pasa?</legend><div class="opts">${WHY.map((t, i) => `<button class="opt" data-a="nmpor" data-v="${i}" aria-pressed="false">${t}</button>`).join('')}</div></fieldset>
<button class="btn" data-a="nmdenunciar" disabled>Denunciar y ocultar</button><button class="btn alt" data-a="nmocultar" disabled>Solo ocultar</button>` : ''}
${h.length ? `<h3>Ocultos</h3>${h.map(u => `<p class="nmo"><span>${esc(u)}</span><button class="link" data-a="nmver" data-v="${esc(u)}">Volver a mostrar</button></p>`).join('')}` : ''}
<a class="link" href="normas.html">Las normas</a><button class="link" data-a="nmcerrar">Cerrar</button></div>`;
  }
  const ready = () => { const u = box.querySelector('#nm-u')?.value; box.querySelector('[data-a=nmocultar]')?.toggleAttribute('disabled', !u); box.querySelector('[data-a=nmdenunciar]')?.toggleAttribute('disabled', !u || why === ''); };
  function hide(u) { set(u, true); Store.save(); why = ''; }
  const actions = {
    nmabrir() {
      why = ''; if (!box) { box = document.createElement('dialog'); box.className = 'aviso'; box.setAttribute('aria-labelledby', 'nm-t'); document.body.append(box); box.addEventListener('click', e => { if (e.target === box) box.close(); }); box.addEventListener('change', ready); }
      draw(); box.showModal();
    },
    nmpor(v) { why = v; box.querySelectorAll('.opt').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); ready(); },
    nmdenunciar() { const u = box.querySelector('#nm-u').value, w = WHY[why]; if (!u || !w) return; hide(u); Avisos.usuario(u, w); draw(`Denuncia guardada. Ya no verás a ${u}.`); api.refresh(); },
    nmocultar() { const u = box.querySelector('#nm-u').value; if (!u) return; hide(u); draw(`Ya no verás a ${u}.`); api.refresh(); },
    nmver(v) { set(v, false); Store.save(); draw(`Vuelves a ver a ${v}.`); api.refresh(); },
    nmcerrar() { box.close(); }
  };
  let api; const pie = '<p class="legal"><a href="privacidad.html">Privacidad</a><a href="normas.html">Normas</a><a href="privacidad.html#creditos">Créditos</a></p>';
  return { n, link, merge, actions, pie, init(a) { api = a; } };
})();
