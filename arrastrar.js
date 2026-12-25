/* Arrastrar las palabras al ordenar una frase. Tocar sigue valiendo: la palabra va al final, y si ya está puesta, se quita.
   La pantalla pone data-frase en la caja de la frase, data-banco en la de las palabras sueltas y data-w en cada palabra.
   Al soltar se avisa con el evento «soltar»: detail { w: palabra, at: sitio en la frase, o null si se quita }. */
(() => {
  const NEAR = 6, LIFT = 40; // cuánto hay que mover para que sea arrastrar, y cuánto se levanta para que el dedo no la tape
  let d = null, ended = 0;
  const box = e => e.getBoundingClientRect(), inBox = (r, x, y, m = 0) => x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m;
  function begin(e) {
    const r = box(d.el); d.on = true; d.ghost = d.el.cloneNode(true); d.ghost.removeAttribute('data-a'); d.ghost.setAttribute('aria-hidden', 'true'); d.ghost.classList.add('vuela');
    d.ghost.style.width = r.width + 'px'; d.dx = d.x - r.left; d.dy = d.y - r.top; d.w = r.width; d.h = r.height; d.lift = e.pointerType === 'mouse' ? 0 : LIFT;
    document.body.append(d.ghost); d.el.classList.add('coge'); d.mark = document.createElement('i'); d.mark.className = 'marca'; d.mark.style.cssText = `width:${r.width}px;height:${r.height}px`; if (d.from !== null) { d.el.before(d.mark); d.el.style.display = 'none'; d.at = d.from; }
    try { document.documentElement.setPointerCapture(d.id); } catch {}
  }
  function move(e) {
    const left = e.clientX - d.dx, top = e.clientY - d.dy - d.lift, x = left + d.w / 2, y = top + d.h / 2, f = box(d.frase), b = d.banco && box(d.banco);
    d.ghost.style.transform = `translate(${left}px,${top}px)`;
    // Dentro de la frase, o cerca. Entre las dos cajas manda la que esté más cerca
    const low = b ? Math.max(f.bottom, (f.bottom + b.top) / 2) : f.bottom + 40, finger = inBox(f, e.clientX, e.clientY);
    if (!(finger || (y >= f.top - 60 && y <= low && x >= f.left - 40 && x <= f.right + 40))) { d.at = null; d.mark.remove(); return; }
    // El hueco se abre donde va a caer. Encima del propio hueco no se mueve, para que no baile
    if (d.mark.isConnected && inBox(box(d.mark), x, y)) return;
    const words = [...d.frase.querySelectorAll('[data-w]')].filter(c => c !== d.el); let at = words.findIndex(c => { const r = box(c); return y < r.top - 4 || (y <= r.bottom + 4 && x < r.left + r.width / 2); }); if (at < 0) at = words.length;
    d.at = at; const next = words[at], last = words.at(-1); if (next) next.before(d.mark); else if (last) last.after(d.mark); else d.frase.prepend(d.mark);
  }
  function finish(ok) {
    const { on, ghost, mark, el, frase, w0, at, from } = d; d = null; if (!on) return;
    ghost.remove(); mark.remove(); el.classList.remove('coge'); el.style.display = ''; ended = Date.now();
    if (ok && frase.isConnected && at !== from && !(at === null && from === null)) frase.dispatchEvent(new CustomEvent('soltar', { bubbles: true, detail: { w: w0, at } }));
  }
  document.addEventListener('pointerdown', e => {
    if (d || !e.isPrimary || e.button) return; const el = e.target.closest?.('[data-w]'); if (!el || el.disabled) return;
    const frase = document.querySelector('[data-frase]'); if (!frase) return;
    const from = [...frase.querySelectorAll('[data-w]')].indexOf(el);
    d = { id: e.pointerId, el, frase, banco: document.querySelector('[data-banco]'), x: e.clientX, y: e.clientY, w0: +el.dataset.w, from: from < 0 ? null : from, at: null };
  });
  document.addEventListener('pointermove', e => { if (!d || e.pointerId !== d.id) return; if (!d.el.isConnected) return finish(false); if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < NEAR) return; begin(e); } e.preventDefault(); move(e); });
  document.addEventListener('pointerup', e => { if (d && e.pointerId === d.id) finish(true); });
  document.addEventListener('pointercancel', e => { if (d && e.pointerId === d.id) finish(false); });
  // Al soltar, el navegador puede mandar también un toque: no cuenta
  document.addEventListener('click', e => { if (Date.now() - ended < 120 && e.target.closest?.('[data-w]')) { e.stopPropagation(); e.preventDefault(); } }, true);
})();
