/* Conectores: se miran por lo que hacen (contraste, causa…) y se practican como el resto del vocabulario.
   Además tienen tres ejercicios propios: unir frases, pasar a formal y textos con huecos. El contenido está en content/conectores.json. */
window.Conectores = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const REG = { hablado: 'Hablando', neutro: 'Para todo', formal: 'Formal' };
  const KINDS = { unir: ['Unir dos frases', 'Las juntas con el conector que toca'], formal: ['De informal a formal', 'Cambias el de hablar por el de escribir'], textos: ['Textos con huecos', 'Eliges el que encaja en cada sitio'] };
  let api, D = { groups: [], themes: [], links: [] }, all = [], open = '', level = '';
  const load = d => { D = d; };
  function register(byId) {
    for (const t of D.themes) {
      for (const x of t.items) {
        x.level = t.level;
        if (x.join) byId[x.join.id] = Object.assign(x.join, { kind: 'transform', pack: 'v-' + t.id, level: t.level, own1: 'Une las dos frases' });
        if (x.formal) { const f = x.formal; byId[f.id] = Object.assign(f, { kind: 'choice', informal: f.q, q: f.gap, a: 0, pack: 'v-' + t.id, level: t.level, own1: 'Dilo más formal' }); }
      }
      for (const x of t.texts) { Object.assign(x, { kind: 'cloze', pack: 'v-' + t.id, level: t.level }); byId[x.id] = x; api.split(x); }
    }
    all = [...D.themes.flatMap(t => t.items), ...D.links.filter(l => byId[l.item]).map(l => ({ link: byId[l.item], group: l.group, level: LV(byId[l.item]) }))];
  }
  const LV = x => x.theme.slice(0, 2).toUpperCase(), item = x => x.link || x;
  const shown = () => all.filter(x => !level || x.level === level), here = () => shown().filter(x => !open || x.group === open);
  const topic = () => ({ id: 'co', items: here().map(item) });
  // Los ejercicios propios que hay de un tipo, en el nivel elegido
  const bank = k => k === 'textos' ? D.themes.filter(t => !level || t.level === level).flatMap(t => t.texts) : shown().map(x => x[k === 'unir' ? 'join' : 'formal']).filter(Boolean);
  const pack = x => x.pack || 'v-' + x.theme;
  const card = x => { const y = item(x), s = y.q.replace('___', y.a[0]); return `<article class="card"><div><h3 lang="en">${esc(y.term)}</h3><p>${esc(y.es)}</p></div><small class="lvl">${x.level}</small><div class="ex"><p lang="en">${esc(s)}</p>${api.sayBtn(s, pack(y))}</div>${y.reg ? `<p class="tip soft"><b>${REG[y.reg]}.</b> Detrás va: ${esc(y.after)}. ${esc(y.pos)}</p><p class="tip soft">${esc(y.why)}</p>` : ''}</article>`; };
  function view() {
    const g = D.groups.find(x => x.id === open), n = l => l.length === 1 ? '1 conector' : l.length + ' conectores';
    if (g) {
      const l = here(), own = l.filter(x => !x.link), old = l.filter(x => x.link), ts = g.topics.map(api.topicOf).filter(Boolean);
      return `${api.head(`<small>${esc(g.title)}</small>`, esc(g.desc), 'conectores', 'Conectores')}<div class="in"><div class="act"><button class="btn" data-a="words" data-v="co" ${l.length ? '' : 'disabled'}>Practicar estos</button></div>
${l.length ? '' : `<p class="gap">En ${level} no hay ninguno de estos.</p>`}<div class="cards gap">${own.map(card).join('')}</div>
${old.length ? `<section class="gap"><h2>También en las situaciones</h2><div class="cards">${old.map(card).join('')}</div></section>` : ''}
${ts.length ? `<section class="gap"><h2>La gramática que va con esto</h2><div class="rows">${ts.map(t => api.row('go', t.id, `<span lang="en">${esc(t.title)}</span>`, esc(t.intro))).join('')}</div></section>` : ''}</div>`;
    }
    const lv = [['', 'Todos'], ...api.levels.filter(v => all.some(x => x.level === v)).map(v => [v, v])];
    return `${api.head('Conectores', 'Para unir ideas y que no suene a telegrama.', 'vocabulario', 'Vocabulario')}<div class="in">
<div class="seg gap" role="group" aria-label="Nivel" style="grid-template-columns:repeat(${lv.length},1fr)">${lv.map(([v, t]) => `<button data-a="lazonivel" data-v="${v}" aria-pressed="${v === level}"><b>${t}</b><small>${all.filter(x => !v || x.level === v).length}</small></button>`).join('')}</div>
<div class="act"><button class="btn" data-a="words" data-v="co">Practicar 10 al azar</button><button class="btn alt" data-a="prac" data-v="co">Tarjetas, parejas y más</button></div>
<div class="kinds">${Object.entries(KINDS).map(([k, [t, d]]) => `<button class="kind" data-a="lazos" data-v="${k}" ${bank(k).length ? '' : 'disabled'}><b>${t}</b><small>${bank(k).length ? d : 'No hay de este nivel'}</small></button>`).join('')}</div>
<section class="gap"><h2>Qué quieres decir</h2><div class="rows">${D.groups.map(x => { const l = shown().filter(y => y.group === x.id); return `<button class="row theme" data-a="lazogrupo" data-v="${x.id}"><span><b>${esc(x.title)}</b><span class="soft">${n(l)}. ${esc(x.desc)}</span></span>${api.arrow}</button>`; }).join('')}</div></section></div>`;
  }
  const actions = {
    lazonivel(v) { level = v; api.refresh(); }, lazos(v) { api.start(v, bank(v)); },
    lazogrupo(v) { open = v; new Set(here().map(x => pack(item(x)))).forEach(Sound.load); history.pushState(null, '', '#conectores-' + v); api.route(); }
  };
  // #conectores es la lista y #conectores-causa, un grupo
  const match = h => { if (h === 'conectores') { open = ''; return true; } if (!h.startsWith('conectores-') || !D.groups.some(g => g.id === h.slice(11))) return false; open = h.slice(11); return true; };
  return { init: a => { api = a; }, load, register, view, actions, topic, match, KINDS, count: () => all.length, items: () => D.themes.flatMap(t => t.items), themes: () => D.themes };
})();
