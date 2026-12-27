/* Logros: cuánto llevas de cada uno y la pantalla, por grupos y siempre en el mismo orden.
   content/logros.json tiene las categorías, los grupos y los logros {id, name, desc, stat, goal, group}; pct: se mide en %; friends: necesita a alguien más.
   Store.state.got guarda los conseguidos y Store.state.cat la categoría. Ninguno de los dos baja nunca.
   Casi todo se cuenta con lo que la app ya guarda, así que vale lo hecho antes de que existiera el logro. */
window.Logros = (() => {
  const st = () => Store.state, esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), live = k => (st()[k] || []).filter(x => !x.del), size = o => Object.keys(o || {}).length;
  let api, LOG = { categories: [], groups: [], awards: [] };
  const open = new Set();
  const known = p => Object.keys(st().mem).filter(id => id.startsWith(p) && api.box(id) > 0).length;
  const full = r => r.d && r.marks && !r.marks.includes('0');
  const sets = () => Object.keys(st().exams || {}).reduce((o, k) => { const l = k.split('-')[0]; o[l] = (o[l] || 0) + 1; return o; }, {});
  const dayNo = () => Object.keys(st().days).map(k => { const [y, m, d] = k.split('-'); return Math.round(Date.UTC(y, m - 1, d) / 864e5); }).sort((a, b) => a - b);
  const retos = f => Object.values(st().retos || {}).filter(f).length;
  const been = p => p.what.some(w => st().gifts[w.id] || ['listening', 'writing', 'speaking'].some(k => st().hecho[`${k}.${p.id}.${w.id}`]));
  const least = lv => Math.min(...['grammar', 'vocab', 'listening', 'writing', 'speaking'].map(k => Progreso.share(k, lv) || 0));
  const STATS = {
    pv: () => known('pv-'), co: () => known('co-'), libreta: () => live('libreta').length, oidos: () => size(st().ears),
    modos: () => Object.keys(st().n).filter(k => k.startsWith('modo-') && k !== 'modo-azar').length,
    cafes: () => Math.floor(Math.max(...['B1', 'B2', 'C1'].map(least)) * 100 + 1e-9),
    nivel: () => st().nivel ? 1 : 0, sets: () => size(st().exams), setsNivel: () => size(sets()), setsTodos: () => Math.max(0, ...Object.values(sets())),
    sitios: () => api.places().filter(been).length, recuerdos: () => size(st().gifts),
    sitio: () => Math.floor(Math.max(0, ...api.places().map(p => p.what.filter(w => st().gifts[w.id]).length / p.what.length)) * 100),
    chat: () => size(st().chat?.seen), retos: () => retos(r => r.d), retoPleno: () => retos(full), amigos: () => retos(r => size(r.vs)),
    clases: () => live('clases').length, dudas: () => live('dudas').filter(d => d.done).length, correg: () => live('correg').length,
    vuelve: () => dayNo().some((d, i, a) => i && d - a[i - 1] > 14) ? 1 : 0, avisos: () => (st().avisos || []).length
  };
  const value = a => STATS[a.stat] ? STATS[a.stat]() : api.stat(a.stat);
  const got = a => st().got[a.id], count = () => LOG.awards.filter(got).length;
  // Apunta lo que se haya conseguido y devuelve los logros nuevos y si se sube de categoría
  function check() {
    const won = LOG.awards.filter(a => !got(a) && value(a) >= a.goal); won.forEach(a => st().got[a.id] = Date.now());
    const n = count(), c = LOG.categories.filter(x => x.need <= n).length - 1, up = c > (st().cat || 0); if (up) st().cat = c;
    return { won, up };
  }
  // Lo que se consigue fuera de una sesión sale en un aviso corto
  function tell({ won, up }) {
    if (!won.length && !up) return; Store.save();
    const t = [won.length === 1 ? `Logro conseguido: ${won[0].name}.` : won.length ? `Has conseguido ${won.length} logros.` : '', up ? `Subes a ${LOG.categories[st().cat].name}.` : ''];
    Avisos.toast(t.filter(Boolean).join(' '));
  }
  // Al acabar una ronda de 5 minutos: v son las notas de 0 a 1, sin lo que valora uno mismo
  function five(v) {
    const n = st().n, d = new Date(), m = d.getHours() * 60 + d.getMinutes();
    if (v.length > 2 && v.every(x => x === 1)) n.cincoPleno = 1;
    if (v.length > 2 && v.every(x => x === 0)) n.cincoCero = 1;
    if (m >= 930 && m < 1020) n.siesta = 1;
  }

  // Aciertos seguidos, en cualquier ejercicio que corrige la app. st().seguidas es la racha de ahora y n.seguidas, la mejor
  function hit(ok) { const s = st(); s.seguidas = ok ? (s.seguidas || 0) + 1 : 0; s.n.seguidas = Math.max(s.n.seguidas || 0, s.seguidas); }

  // Todo bien: «¡Gol!» en la pantalla final, y confeti blanquiazul la primera vez que sale ese resultado (key). Con movimiento reducido no hay confeti
  const rnd = (a, b) => (a + Math.random() * (b - a)).toFixed(2);
  const confeti = () => `<div class="confeti" aria-hidden="true">${Array.from({ length: 44 }, (_, i) => `<i class="${i % 2 ? 'b' : ''}" style="left:${rnd(0, 100)}%;--x:${rnd(-50, 50)}px;--g:${rnd(300, 900)}deg;animation-duration:${rnd(1.7, 2.8)}s;animation-delay:${rnd(0, .5)}s"></i>`).join('')}</div>`;
  let gone = '';
  function gol(key) { const now = key && key !== gone; if (now) gone = key; return `<p class="gol">¡Gol!</p>${now ? confeti() : ''}`; }

  /* ---------- pantalla ---------- */
  const secret = a => LOG.groups.find(g => g.id === a.group)?.secret && !got(a);
  function line(a) {
    if (secret(a)) return '<div class="meter lsec"><span><b>Logro secreto</b><br><span class="soft">Sale cuando lo consigas</span></span><b aria-hidden="true">?</b></div>';
    const v = Math.min(value(a), a.goal), ok = got(a);
    return `<div class="meter"><span><b>${esc(a.name)}</b><br><span class="soft">${esc(a.desc)}</span></span><b class="${ok ? 'pill g' : ''}">${ok ? 'Conseguido' : a.pct ? `${v} %` : `${v}/${a.goal}`}</b>${ok ? '' : `<div><i style="width:${v / a.goal * 100}%"></i></div>`}</div>`;
  }
  // Los tres que tienes más a mano, de grupos distintos. Los que necesitan a un amigo no salen aquí
  function near() {
    const out = []; for (const a of LOG.awards.filter(a => !got(a) && !secret(a) && !a.friends).map(a => [a, value(a) / a.goal]).sort((x, y) => y[1] - x[1] || x[0].goal - y[0].goal)) if (out.length < 3 && !out.some(o => o.group === a[0].group)) out.push(a[0]);
    return out;
  }
  // La fila que lleva al ranking, en Inicio y en Logros. Sin cuentas no hay ranking
  const card = () => Account.on ? `<button class="chrow lrk" data-a="go" data-v="ranking">${api.face(LOG.categories.length - 1)}<span><b>Ranking y amigos</b><small>Quién tiene más logros</small></span></button>` : '';
  const ranking = () => `${api.head('Ranking', 'Los que tienen más logros, y tu puesto.', 'inicio', 'Inicio', `<span class="motif face">${api.face(st().cat || 0)}</span>`)}<div class="in"><section class="gap">${Account.on ? Account.ranking(LOG.categories) : '<p>El ranking necesita cuentas, y aquí no están activadas.</p>'}</section>${Amigos.card()}<button class="btn alt gap" data-a="go" data-v="logros">Ver mis logros</button></div>`;
  function view() {
    const n = count(), i = st().cat || 0, C = LOG.categories, nx = C[i + 1], left = nx && Math.max(1, nx.need - n), next = near();
    return `${api.head(esc(C[i].name), `Tienes ${n} ${n === 1 ? 'logro' : 'logros'}. ${nx ? `Te ${left === 1 ? 'falta 1' : `faltan ${left}`} para subir de categoría.` : 'No hay nada más alto.'}`, 'inicio', 'Inicio', `<span class="motif face">${api.face(i)}</span>`)}<div class="in">
${next.length ? `<section class="gap"><h2>Los que tienes más cerca</h2>${next.map(line).join('')}</section>` : ''}
${card()}
<section class="gap"><h2>Categorías</h2><ol class="cats">${C.map((c, k) => `<li class="${k === i ? 'me' : k < i ? 'was' : ''}" ${k === i ? 'aria-current="true"' : ''}>${api.face(k)}<b>${esc(c.name)}<small>${esc(c.line)}</small></b><small>${k === i ? 'Estás aquí' : c.need ? c.need + ' logros' : 'Salida'}</small></li>`).join('')}</ol></section>
<section class="gap lgr"><h2>Todos los logros</h2>${LOG.groups.map(g => { const l = LOG.awards.filter(a => a.group === g.id); return `<details data-g="${g.id}" ${open.has(g.id) ? 'open' : ''}><summary><span>${esc(g.name)}</span><small>${l.filter(got).length} de ${l.length}</small></summary><div>${l.map(line).join('')}</div></details>`; }).join('')}</section></div>`;
  }
  document.addEventListener('toggle', e => { const g = e.target.dataset?.g; if (g) open[e.target.open ? 'add' : 'delete'](g); }, true);
  return { init(a) { api = a; }, load(log) { LOG = log; }, check, tell, five, hit, gol, confeti, value, card, view, ranking };
})();
