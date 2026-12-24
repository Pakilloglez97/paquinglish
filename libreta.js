/* Mi libreta: palabras que apunta cada uno, con su significado y, si quiere, una frase.
   Se guardan en Store.state.libreta como {id, t, at, term, es, ex}; al borrar queda {id, t, del}, para que no vuelva desde otra sesión.
   No tienen audio grabado: solo suenan si el dispositivo tiene una voz inglesa, nunca con la española. */
window.Libreta = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const $ = s => document.querySelector(s), uid = () => 'lib-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const flat = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^to /, '').replace(/\s+/g, ' ').trim();
  const clean = t => String(t || '').replace(/[{}|]/g, '').replace(/\s+/g, ' ').trim(); // las llaves tienen otro uso en las respuestas
  let api, F = null, many = null, sure = '', q = '', last = '';
  const live = () => (Store.state.libreta || []).filter(x => !x.del).sort((a, b) => b.at - a.at);
  // Cada palabra es también un ejercicio normal, para que salga en los repasos y en Mis fallos
  const item = w => ({ id: w.id, own: true, kind: 'translate', term: w.term, es: w.es, ex: w.ex, a: [w.term], q: `¿Cómo se dice «${w.es}»?`, why: '' });
  const items = () => live().map(w => { const x = item(w); api.add(x); return x; });
  const inApp = t => { const k = flat(t); return k ? api.themes().flatMap(t => t.items).filter(x => flat(x.term) === k) : []; };

  /* ---------- voz inglesa del dispositivo ---------- */
  const voice = () => { const v = window.speechSynthesis?.getVoices().filter(v => /^en\b/i.test(v.lang.replace('_', '-'))) || []; return v.find(v => /GB/i.test(v.lang)) || v[0]; };
  const spk = t => voice() ? `<button class="spk" data-a="lsay" data-v="${esc(t)}" aria-label="Escuchar: ${esc(t)}">${api.spk}</button>` : '';
  function speak(t) { const v = voice(); if (!v) return; Sound.stop(); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.voice = v; u.lang = v.lang; speechSynthesis.speak(u); }

  /* ---------- pantallas ---------- */
  const star = x => `<button class="star" data-a="lstar" data-v="${x.id}" aria-pressed="${api.starred(x)}" aria-label="${api.starred(x) ? 'Quitar la estrella a' : 'Guardar'} ${esc(x.term)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg></button>`;
  const known = () => { const xs = inApp(F?.term); return xs.map(x => `<div class="have"><p class="soft">Esta ya está en la app:</p><article class="card"><div><h3 lang="en">${esc(x.term)}</h3><p>${esc(x.es)}</p></div>${star(x)}<div class="ex"><p class="soft" lang="en">${esc(x.q).replace('___', `<b>${esc(x.a[0])}</b>`)}</p>${api.sayBtn(x.q.replace('___', x.a[0]), x.pack)}</div></article><p class="soft">Con la estrella la guardas para practicarla. Si quieres otro significado, apúntala también aquí.</p></div>`).join(''); };
  const input = (k, label, lang, ph) => `<label class="field"><span>${label}</span><input type="text" id="l-${k}" data-l="${k}" value="${esc(F[k])}" lang="${lang}" placeholder="${ph}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label>`;
  const form = () => `<section class="panel stack gap"><h2>${F.id ? 'Cambiar la palabra' : 'Palabra nueva'}</h2>${input('term', 'En inglés', 'en', 'to pop in')}<div id="l-known">${known()}</div>${input('es', 'Qué significa', 'es', 'pasarse un momento')}${input('ex', 'Una frase tuya, si quieres', 'en', 'I popped in to say hello.')}<button class="btn" data-a="lsave">Guardar</button><button class="link" data-a="lcancel">${F.added ? 'He terminado' : 'Cancelar'}</button></section>`;
  const bulk = () => `<section class="panel stack gap"><h2>Añadir varias</h2><p class="soft">Una por línea, con el igual en medio. La frase es opcional, detrás de una barra. Lo que copies de aquí se puede volver a pegar.</p><label class="field"><span>Tus palabras</span><textarea id="l-many" class="long" data-l="many" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="pop in = pasarse un momento | I popped in to say hello.">${esc(many)}</textarea></label><button class="btn" data-a="laddmany">Añadirlas</button><button class="link" data-a="lcancel">Cancelar</button></section>`;
  const list = () => { const k = flat(q), ws = live().filter(w => !k || flat(w.term + ' ' + w.es).includes(k)); return ws.map(w => `<article class="card"><div><h3 lang="en">${esc(w.term)}</h3><p>${esc(w.es)}</p></div>${spk(w.ex || w.term) || '<span></span>'}${w.ex ? `<div class="ex"><p class="soft" lang="en">${esc(w.ex)}</p></div>` : ''}<div class="edit"><button class="link" data-a="ledit" data-v="${w.id}" aria-label="Cambiar ${esc(w.term)}">Cambiar</button><button class="link" data-a="ldel" data-v="${w.id}">${sure === w.id ? 'Sí, borrar' : 'Borrar'}</button></div></article>`).join('') || '<p>No encuentro ninguna.</p>'; };
  function view() {
    const ws = live(), n = ws.length;
    return `${api.head('Mi libreta', 'Tus palabras, con lo que significan. Salen también en los repasos.', 'vocabulario', 'Vocabulario')}<div class="in">
${F ? form() : many !== null ? bulk() : `<div class="act">${n ? '<button class="btn" data-a="prac" data-v="libreta">Practicar mi libreta</button>' : ''}<button class="btn ${n ? 'alt' : ''}" data-a="lnew">Apuntar una palabra</button></div>
${n ? `<section class="gap"><h2>${n} ${n === 1 ? 'palabra' : 'palabras'}</h2>${n > 8 ? `<label class="field lq"><span>Buscar</span><input type="search" id="l-q" data-l="q" value="${esc(q)}" placeholder="En inglés o en español" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label>` : ''}<div class="cards" id="l-list">${list()}</div>${voice() ? '' : '<p class="soft lq">Van sin sonido porque aquí no hay voz inglesa, y con la española sonarían mal.</p>'}</section>` : `<div class="vacio">${Escenas.bit('biznaga')}<p>Aún está vacía. Apunta la primera palabra.</p></div>`}
<section class="gap stack"><p class="soft">Se guardan en este navegador. Copia la lista de vez en cuando para no perderla.</p>${n ? '<button class="btn alt" data-a="lcopy">Copiar mi lista</button>' : ''}<button class="link" data-a="lmany">Añadir varias de golpe</button></section>`}</div>${api.note()}`;
  }

  /* ---------- acciones ---------- */
  const save = () => { Store.save(); items(); };
  const put = w => { const L = Store.state.libreta ??= [], i = L.findIndex(x => x.id === w.id); i < 0 ? L.push(w) : L[i] = w; };
  const same = (term, es, not) => live().find(w => w.id !== not && flat(w.term) === flat(term) && (es === undefined || flat(w.es) === flat(es)));
  const line = w => `${w.term} = ${w.es}${w.ex ? ' | ' + w.ex : ''}`;
  const actions = {
    lnew() { F = { term: '', es: '', ex: '' }; api.render(true); $('#l-term').focus(); },
    ledit(v) { F = { ...live().find(w => w.id === v) }; api.render(true); },
    lcancel() { F = null; many = null; api.render(true); },
    lsave() {
      const w = { term: clean(F.term), es: clean(F.es), ex: clean(F.ex) };
      if (!w.term || !w.es) { api.say('Faltan la palabra o su significado.'); return; }
      if (same(w.term, w.es, F.id)) { api.say('Esa ya la tienes en la libreta.'); return; }
      const old = F.id && live().find(x => x.id === F.id), id = old ? old.id : uid(); if (!old) api.fresh(id); put({ id, at: old ? old.at : Date.now(), t: Date.now(), ...w }); save();
      // Tras apuntar una se queda abierto, para seguir con la siguiente
      if (old) F = null; else F = { term: '', es: '', ex: '', added: true };
      api.say(old ? 'Cambiada.' : `Apuntada: ${w.term}.`); if (F) $('#l-term').focus();
    },
    ldel(v) { if (sure !== v) { sure = v; return api.refresh(); } sure = ''; put({ id: v, t: Date.now(), del: 1 }); api.drop(v); Store.save(); api.say('Borrada.'); },
    async lcopy() { try { await navigator.clipboard.writeText(live().reverse().map(line).join('\n')); api.say('Lista copiada. Pégala en una nota o en un correo.'); } catch { many = live().reverse().map(line).join('\n'); api.say('No he podido copiarla. Aquí la tienes para copiarla a mano.'); $('#l-many')?.select(); } },
    lmany() { many = ''; api.render(true); $('#l-many').focus(); },
    laddmany() {
      let n = 0, had = 0; const bad = [];
      many.split('\n').filter(l => l.trim()).forEach((l, i) => {
        const m = /^(.+?)(?:\s*[=\t]\s*|\s+[-–—]\s+|\s*:\s+)(.+)$/.exec(l.trim()), [es, ...ex] = (m?.[2] || '').split('|'), w = { term: clean(m?.[1]), es: clean(es), ex: clean(ex.join(' ')) };
        if (!w.term || !w.es) return bad.push(l); if (same(w.term, w.es)) return had++;
        const id = uid(); api.fresh(id); put({ id, at: Date.now() + i, t: Date.now(), ...w }); n++;
      });
      if (n) save(); many = bad.length ? bad.join('\n') : null;
      api.say([n ? `${n} ${n === 1 ? 'añadida' : 'añadidas'}.` : '', had ? `${had} ya ${had === 1 ? 'estaba' : 'estaban'}.` : '', bad.length ? 'A estas les falta el igual.' : ''].filter(Boolean).join(' ') || 'No has escrito ninguna.');
    },
    lstar(v) { const S = Store.state.stars; S[v] = S[v] > 0 ? -Date.now() : Date.now(); Store.save(); $('#l-known').innerHTML = last = known(); $(`[data-a=lstar][data-v="${v}"]`).focus({ preventScroll: true }); },
    lsay: speak
  };
  function leave(v) { if (v === 'libreta') return; F = null; many = null; sure = ''; q = ''; window.speechSynthesis?.cancel(); }
  function init(a) {
    api = a;
    document.addEventListener('input', e => {
      const k = e.target.dataset.l, v = e.target.value; if (!k) return;
      if (k === 'q') { q = v; $('#l-list').innerHTML = list(); } else if (k === 'many') many = v;
      else if (F) { F[k] = v; if (k === 'term') { const h = known(); if (h !== last) { last = h; $('#l-known').innerHTML = h; } } }
    });
    // Las voces del dispositivo pueden llegar tarde
    window.speechSynthesis?.addEventListener?.('voiceschanged', () => { if (api.view() === 'libreta' && !F && many === null) api.refresh(); });
  }
  return { init, leave, items, register: items, spk, actions, views: { libreta: view } };
})();
