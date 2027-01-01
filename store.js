/* Progreso, guardado en este dispositivo. Con cuenta, account.js lo copia también a la hoja de Google. */
(function () {
  const KEY = 'paquinglish';
  const local = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  // n: contadores; days: días con práctica; entra: días en que se abre la app; voc: expresiones escritas bien; mem: caja y día de repaso de cada palabra; random: ejercicios al azar hechos por tema; rounds: rondas buenas de versiones anteriores; got: logros; cat: categoría más alta
  // used: veces que ha salido cada ejercicio; review: fallos y cuándo vuelven; last: última nota; fixed: nota de los fijos por tema
  const empty = () => ({ v: 1, t: 0, owner: '', used: {}, review: {}, last: {}, fixed: {}, n: {}, days: {}, entra: {}, voc: {}, mem: {}, stars: {}, ears: {}, leidas: {}, gifts: {}, recent: [], lios: [], clases: [], textos: [], libreta: [], retos: {}, chat: {}, avisos: [], ocultos: {}, dudas: [], correg: [], semana: {}, dest: {}, hecho: {}, liga: {}, uso: {}, dia: {}, deja: {}, votos: {}, voto: 0, perfil: {}, semanal: {}, exams: {}, rounds: {}, random: {}, got: {}, cat: 0 });
  const state = Object.assign(empty(), local.get(KEY));
  const put = s => { for (const k in state) delete state[k]; Object.assign(state, empty(), s); local.set(KEY, state); };
  function merge(a, b) {
    const [o, n] = a.t > b.t ? [b, a] : [a, b], out = { ...o, ...n, used: { ...o.used }, review: { ...o.review }, last: { ...o.last, ...n.last }, fixed: { ...o.fixed, ...n.fixed } };
    for (const k in n.used) out.used[k] = Math.max(out.used[k] || 0, n.used[k]);
    for (const f of ['n', 'days', 'entra', 'voc', 'mem', 'rounds', 'random', 'ears', 'leidas', 'gifts', 'hecho']) { out[f] = { ...o[f] }; for (const k in n[f]) out[f][k] = Math.max(out[f][k] || 0, n[f][k]); }
    // Exámenes completos: el último resultado de cada uno
    out.exams = { ...o.exams }; for (const k in n.exams) if (n.exams[k].at >= (out.exams[k]?.at || 0)) out.exams[k] = n.exams[k];
    // Estrellas: la fecha en que se puso, o en negativo la fecha en que se quitó
    out.stars = { ...o.stars }; for (const k in n.stars) if (Math.abs(n.stars[k]) >= Math.abs(out.stars[k] || 0)) out.stars[k] = n.stars[k];
    // Clases, textos, libreta y avisos: de cada uno, la versión más reciente. Lo borrado deja una marca
    for (const f of ['clases', 'textos', 'libreta', 'avisos', 'dudas', 'correg']) { const by = {}; for (const x of [...(o[f] || []), ...(n[f] || [])]) if (!by[x.id] || x.t >= by[x.id].t) by[x.id] = x; out[f] = Object.values(by); }
    out.dest = Progreso.merge(o.dest, n.dest);
    out.ocultos = Normas.merge(o.ocultos, n.ocultos);
    Uso.join(out, o, n);
    out.liga = Liga.merge(o.liga, n.liga);
    out.semana = Profe.merge(o.semana, n.semana);
    out.retos = Retos.merge(o.retos, n.retos);
    out.chat = Chat.merge(o.chat, n.chat);
    out.lios = [...new Set([...(o.lios || []), ...(n.lios || [])])];
    out.got = { ...n.got, ...o.got }; out.cat = Math.max(o.cat || 0, n.cat || 0);
    for (const k in n.review) if (!out.review[k] || n.review[k].at >= out.review[k].at) out.review[k] = n.review[k];
    return out;
  }
  window.Store = {
    state, local, onSave() {},
    save() { state.t = Date.now(); local.set(KEY, state); this.onSave(); },
    // Apunta que hoy se ha abierto la app. No cuenta como cambio reciente (t casi no se mueve), para que un móvil olvidado no pise lo de otro al juntarse
    visit(day) { if ((state.entra ??= {})[day]) return; state.entra[day] = 1; if (state.t) state.t++; local.set(KEY, state); this.onSave(); },
    // Al entrar en una cuenta: junta lo de este móvil con lo guardado, salvo que lo de aquí sea de otra cuenta
    adopt(user, saved) { const mine = !state.owner || state.owner === user; put({ ...(mine ? merge(state, { ...empty(), ...saved }) : saved), owner: user }); },
    reset() { put({}); local.set('paquinglish-sesion', null); }
  };
})();
