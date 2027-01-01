/* Borrar la cuenta sin abrir la app. Habla con el mismo servidor que account.js; derive tiene que ser igual que allí. */
(() => {
  const url = window.CONFIG?.accounts || '', f = document.querySelector('#f'), msg = document.querySelector('#msg'), b = f.querySelector('button');
  const say = (t, ok) => { msg.textContent = t; msg.className = ok ? 'ok' : ''; };
  async function call(action, d) {
    let r; try { r = await (await fetch(url, { method: 'POST', body: JSON.stringify({ action, ...d }), signal: AbortSignal.timeout(60000) })).json(); } catch { throw new Error('El servidor no contesta. Prueba otra vez en un rato.'); }
    if (!r.ok) throw new Error(r.error); return r;
  }
  async function derive(user, pass) {
    const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(pass), 'PBKDF2', false, ['deriveBits']);
    return [...new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: e.encode('paquinglish:' + user.trim().toLowerCase()) }, k, 256))].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  f.addEventListener('submit', async e => {
    e.preventDefault(); if (!url) return say('Ahora mismo no se puede desde aquí. Escribe al correo de abajo.');
    b.disabled = true; say('Borrando, puede tardar un poco…', true);
    try {
      const { user, pass } = Object.fromEntries(new FormData(f)), key = await derive(user, pass), { token } = await call('login', { user, key });
      await call('deleteAccount', { token, key });
      try { if (JSON.parse(localStorage.getItem('paquinglish-cuenta'))?.user === user.trim().toLowerCase()) for (const k of ['paquinglish', 'paquinglish-cuenta', 'paquinglish-sesion']) localStorage.removeItem(k); } catch {}
      f.reset(); say('Cuenta borrada.', true);
    } catch (x) { say(x.message); }
    b.disabled = false;
  });
})();
