/* Phrasal verbs: se miran por partícula o por verbo, y se practican al azar como el resto del vocabulario.
   El contenido está en content/phrasal.json. links son los que ya salen en las situaciones. */
window.Phrasal = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const SEP = { sep: 'Se puede separar', insep: 'No se separa', intr: 'Va sin complemento', siempre: 'Siempre separado', tres: 'Tres piezas, no se separan' };
  let api, D = { senses: [], themes: [], links: [] }, all = [], F = { by: 'part', level: '', open: '' };
  const load = d => { D = d; };
  // Una lista con todos: los de esta sección y los que ya estaban en las situaciones
  function register(byId) {
    const own = D.themes.flatMap(t => t.items.map(x => Object.assign(x, { level: t.level })));
    all = [...own, ...D.links.filter(l => byId[l.item]).map(l => ({ id: l.item, link: byId[l.item], term: l.pv, es: byId[l.item].es, verb: l.verb, part: l.part, level: l.level, pack: byId[l.item].pack }))];
  }
  const shown = () => all.filter(x => !F.level || x.level === F.level), item = x => x.link || x;
  const inOpen = x => !F.open || x[F.by] === F.open, group = l => { const g = new Map(); l.forEach(x => g.set(x[F.by], [...(g.get(x[F.by]) || []), x])); return g; };
  const verbs = l => new Set(l.map(x => x.term)).size;
  const topic = () => { const items = shown().filter(inOpen).map(item); return { id: 'pv', items: [...new Set(items)] }; };
  const card = x => { const y = item(x), s = y.q.replace('___', y.a[0]); return `<article class="card"><div><h3 lang="en">${esc(x.term)}</h3><p>${esc(x.es)}</p></div><small class="lvl">${x.level}</small><div class="ex"><p lang="en">${esc(s)}</p>${api.sayBtn(s, y.pack)}</div>${y.sep ? `<p class="tip soft">${SEP[y.sep] || ''}. ${esc(y.why)}</p>` : ''}</article>`; };
  function view() {
    const l = shown(), g = group(l), open = F.open && g.get(F.open), seg = (k, list) => `<div class="seg gap" role="group" style="grid-template-columns:repeat(${list.length},1fr)">${list.map(([v, t, s]) => `<button data-a="${k}" data-v="${v}" aria-pressed="${F[k === 'pvby' ? 'by' : 'level'] === v}"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;
    if (open) {
      const ids = [...new Set(open.map(x => x.sense || ''))].sort((a, b) => !a - !b), S = id => D.senses.find(s => s.id === id);
      const body = F.by === 'part' ? ids.map(id => `<section class="gap"><h2>${id ? esc(S(id).title) : 'También en las situaciones'}</h2>${id ? `<p class="soft">${esc(S(id).desc)}</p>` : ''}<div class="cards">${open.filter(x => (x.sense || '') === id).map(card).join('')}</div></section>`).join('') : `<div class="cards gap">${open.map(card).join('')}</div>`;
      return `${api.head(`<span lang="en">${esc(F.open)}</span>`, `${verbs(open)} ${verbs(open) === 1 ? 'phrasal verb' : 'phrasal verbs'}${F.level ? ' de ' + F.level : ''}`, 'phrasal', 'Phrasal verbs')}<div class="in"><div class="act"><button class="btn" data-a="words" data-v="pv">Practicar estos</button></div>${body}</div>`;
    }
    const keys = [...g].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    return `${api.head('Phrasal verbs', 'La partícula suele dar la pista. Míralos por ahí o por verbo.', 'vocabulario', 'Vocabulario')}<div class="in">
${seg('pvlevel', [['', 'Todos', verbs(all)], ...api.levels.filter(v => all.some(x => x.level === v)).map(v => [v, v, verbs(all.filter(x => x.level === v))])])}
<div class="act"><button class="btn" data-a="words" data-v="pv">Practicar 10 al azar</button><button class="btn alt" data-a="prac" data-v="pv">Tarjetas, parejas y más</button></div>
${seg('pvby', [['part', 'Por partícula'], ['verb', 'Por verbo']])}
<div class="pvs">${keys.map(([k, v]) => `<button data-a="pvopen" data-v="${esc(k)}"><b lang="en">${esc(k)}</b><small>${verbs(v)}</small></button>`).join('')}</div></div>`;
  }
  const actions = {
    pvby(v) { F.by = v; api.refresh(); }, pvlevel(v) { F.level = v; api.refresh(); },
    pvopen(v) { F.open = v; new Set(shown().filter(inOpen).map(x => item(x).pack)).forEach(Sound.load); history.pushState(null, '', '#phrasal-' + encodeURIComponent(v)); api.route(); }
  };
  // #phrasal es la lista y #phrasal-up, una partícula o un verbo
  const match = h => { if (h === 'phrasal') { F.open = ''; return true; } if (!h.startsWith('phrasal-')) return false; const k = h.slice(8); if (!all.some(x => x[F.by] === k)) { if (!all.some(x => x.verb === k || x.part === k)) return false; F.by = all.some(x => x.part === k) ? 'part' : 'verb'; } F.open = k; return true; };
  return { init: a => { api = a; }, load, register, view, actions, topic, match, count: () => verbs(all), items: () => D.themes.flatMap(t => t.items), themes: () => D.themes };
})();
