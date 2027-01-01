/* Novedades en Hoy: una línea con un balón por cada cosa nueva. Al tocarla se abre la lista; cada una lleva a su sitio y su balón entra en la portería. Con la última, «¡Gol!», y la línea se quita.
   Para anunciar algo: una entrada más en LISTA, arriba del todo. d: el día que se publicó (UTC); ir: la pantalla; nuevos: los sitios, audios o textos que llevan la marca «Nuevo» hasta que se hacen o pasa un día desde que se vio; si: cuándo se puede enseñar.
   No se cambia el id de una que ya está en la web: lo visto se guarda en Store.state.n como nov-<id>, con el día en que se vio.
   Solo salen a quien ya usaba la app antes de ese día (para los demás todo es nuevo) y durante 30 días. */
window.Novedades = (() => {
  const LISTA = [
    { id: 'guardar', d: '2027-01-01', t: 'Guarda lo que fallas', p: 'Si fallas una palabra, llévala a Mi libreta', ir: 'practicar' },
    { id: 'ranking', d: '2026-12-29', t: 'Ranking de la semana', p: 'Suma puntos y mira cómo vas', ir: 'ranking', a: ['lgver', 'semana'], si: () => Account.on },
    { id: 'sitios', d: '2026-12-28', t: 'Tres sitios en el mapa', p: 'Los pueblos, Teatinos y la Universidad', ir: 'bloques', nuevos: /^(teatinos|universidad|pueblos)$/ },
    { id: 'charlas', d: '2026-12-28', t: 'Charlas largas con William', p: 'Con cuatro finales distintos', ir: 'chat', si: () => !!Chat.test.now()?.long }, // solo el día que toca una
    { id: 'audios', d: '2026-12-28', t: '12 audios de Listening', p: 'Para los tres niveles', ir: 'oir', nuevos: /^esc-(b1-1[4-7]|b2-1[5-8]|c1-1[4-7])$/ },
    { id: 'textos', d: '2026-12-28', t: '15 textos de Reading', p: 'Para los tres niveles', ir: 'lecturas', nuevos: /^lec-\w\w-1[1-5]$/ }
  ];
  const DIAS = 30, $ = s => document.querySelector(s), st = () => Store.state, hoy = () => Math.floor(Date.now() / 864e5), dia = d => Date.parse(d) / 864e5;
  let api, open = false, last = '', metidos = 0, fiesta = false, busca = '';
  // El primer día que se usó la app
  const primero = () => Math.min(...[st().entra, st().days].flatMap(o => Object.keys(o || {})).map(k => { const [y, m, d] = k.split('-'); return Date.UTC(y, m - 1, d) / 864e5; }));
  const vivas = () => { const p = primero(); return LISTA.filter(x => p < dia(x.d) && hoy() < dia(x.d) + DIAS); };
  const visto = x => st().n['nov-' + x.id] || 0, puede = x => !x.si || x.si(), quedan = () => vivas().filter(x => !visto(x) && puede(x));
  function ver(x) { if (visto(x) || !vivas().includes(x)) return; st().n['nov-' + x.id] = hoy(); metidos++; fiesta = true; Store.save(); }

  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const balon = (x, y, s, r = 0) => `<g transform="translate(${x} ${y}) scale(${s}) rotate(${r})"><circle r="10" fill="#fff" stroke="#10202f" stroke-width="1.6"/><path d="M0-4.4 4.2-1.4 2.6 3.6H-2.6L-4.2-1.4z" fill="#1f78c8"/><path d="M0-4.4V-9.4M4.2-1.4 8.9-3M2.6 3.6 5.6 7.700M-2.6 3.6-5.6 7.700M-4.2-1.4-8.9-3" stroke="#10202f" stroke-width="1.3"/><path d="M-3.2-9.200Q0-7 3.2-9.200M8.3-5Q7.5 0 9.3 2.500M-8.3-5Q-7.5 0-9.3 2.500M3.5 9Q0 6.5-3.5 9" stroke="#1f78c8" stroke-width="1.6" fill="none"/></g>`;
  const suelo = n => { const k = Math.min(n, 5), w = k > 3 ? 13.5 : 18; return `<svg class="nvb" width="${18 + (k - 1) * w}" height="60" viewBox="0 0 ${18 + (k - 1) * w} 60" aria-hidden="true">${many(k, i => balon(9 + i * w, 46, .8, i * 37))}</svg>`; };
  // Los que acaban de entrar (now) llegan volando
  const porteria = (n, now) => { const k = Math.min(n, 5), w = k > 3 ? 13 : 18; return `<svg class="nvp" preserveAspectRatio="xMidYMax" width="82" height="60" viewBox="0 0 82 60" aria-hidden="true"><path d="M3 60V8h76v52" fill="#0f4d2a55"/><path d="${many(6, i => `M${14 + i * 11} 9V60`)}${many(4, i => `M4 ${19 + i * 11}H78`)}" stroke="#ffffff8c"/><path d="M3 60V8h76v52" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>${many(k, i => `<g class="${i >= k - now ? 'nvt' : ''}">${balon(15 + i * w, 48, .85, i * 50)}</g>`)}</svg>`; };

  function card() {
    const q = quedan(), dentro = vivas().filter(x => visto(x) > hoy() - 7).length, now = Math.min(metidos, dentro);
    if (!q.length) {
      if (!now) return '';
      const c = fiesta ? Logros.confeti() : ''; fiesta = false;
      return `<div class="nv nvfin" role="status"><b class="gol">¡Gol!</b>${porteria(dentro, now)}</div>${c}`;
    }
    return `<details class="nv" ${open ? 'open' : ''}><summary>${suelo(q.length)}<b>${q.length} ${q.length === 1 ? 'novedad' : 'novedades'}</b>${porteria(dentro, now)}${api.arrow}</summary><div>${q.map(x => `<button data-a="nvgo" data-v="${x.id}"><svg class="nvi" viewBox="-12 -12 24 24" aria-hidden="true">${balon(0, 0, 1.05)}</svg><span><b>${x.t}</b><small>${x.p}</small></span>${api.arrow}</button>`).join('')}</div></details>`;
  }
  // Antes de pintar una pantalla. Llegar por otro camino también cuenta como verla
  function enter(v) {
    if (v === last) return;
    if (last === 'inicio') metidos = 0;
    last = v; if (v !== 'inicio') for (const x of LISTA) if (x.ir === v && puede(x)) ver(x);
  }
  // La marca dura un día desde la primera vez que se ve. La hora se guarda en n como nvm-<id>-<nivel>, porque los audios y textos de otro nivel están en otra lista
  const DIA = 864e5;
  function dura(x, id) { const k = `nvm-${x.id}-${/^\w+-(b1|b2|c1)-/.exec(id)?.[1] || ''}`; if (!st().n[k]) { st().n[k] = Date.now(); Store.save(); } return Date.now() - st().n[k] < DIA; }
  // Después de pintarla: la marca «Nuevo» en lo que todavía no se ha hecho
  function paint(v) {
    const x = vivas().find(x => x.ir === v && x.nuevos), hecho = id => id in st().ears || id in st().leidas || (st().lios || []).some(k => k.startsWith(id + '.'));
    if (x) for (const b of document.querySelectorAll('.pin[data-v],.row[data-v]')) if (x.nuevos.test(b.dataset.v) && !hecho(b.dataset.v) && dura(x, b.dataset.v)) (b.querySelector('.placa') || b.querySelector('b')).insertAdjacentHTML('beforeend', '<em class="nvn" lang="es">Nuevo</em>');
    if (x && busca === v) setTimeout(() => { if (api.view() === v) $('.row .nvn')?.closest('.row').scrollIntoView({ block: 'center' }); });
    busca = '';
  }
  const actions = { nvgo(id) { const x = LISTA.find(x => x.id === id); metidos = 0; ver(x); last = x.ir; busca = x.ir; x.a ? api.act(...x.a) : api.go(x.ir); } };
  document.addEventListener('toggle', e => { if (e.target.matches?.('.nv')) open = e.target.open; }, true);
  return { init(a) { api = a; }, card, enter, paint, actions, test: { LISTA, quedan } };
})();
