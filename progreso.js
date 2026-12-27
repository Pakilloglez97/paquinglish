/* Tu progreso: cuánto llevas hecho de cada nivel, en porcentaje y con su café.
   Store.state.hecho apunta los audios, textos y frases habladas que ya has hecho. Gramática y vocabulario salen de los temas y de las palabras que te sabes.
   Store.state.dest guarda, por destreza, n (cuántas veces) y r (lo último): gramática, vocabulario y listening, las últimas notas de 0 a 1; writing y speaking, los días.
   Con eso se sabe qué llevas más flojo. */
window.Progreso = (() => {
  const KEEP = 40, ENOUGH = 10; // cuántas respuestas se miran, y cuántas hacen falta para opinar
  const SK = { grammar: 'Gramática', vocab: 'Vocabulario', reading: 'Reading', listening: 'Listening', writing: 'Writing', speaking: 'Speaking' };
  const SCORED = ['grammar', 'vocab', 'listening'], KIND = { vocab: 'vocab', lectura: 'reading', audios: 'listening', dictation: 'listening', mini: 'writing', email: 'writing', escrito: 'writing', repeat: 'speaking', talk: 'speaking', hablado: 'speaking', gap: 'grammar', fix: 'grammar', transform: 'grammar', translate: 'grammar', combine: 'grammar', order: 'grammar', cloze: 'grammar', kwt: 'grammar' };
  // Lo que cuenta en el porcentaje de cada destreza, además de los líos de Sal a la calle
  const PIECES = { reading: ['lectura'], listening: ['audios', 'dictation'], writing: ['order', 'combine', 'mini', 'email'], speaking: ['repeat', 'talk'] }, LOGGED = Object.values(PIECES).flat();
  let api;
  const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
  const D = k => (Store.state.dest ??= {})[k] ??= { n: 0, r: [] };
  // De qué destreza es un ejercicio. El Reading del examen no es ninguna de las cinco
  const skill = x => x.kind === 'choice' ? (x.scene ? 'vocab' : 'grammar') : x.kind === 'preguntas' ? (x.clips ? 'listening' : '') : KIND[x.kind] || '';
  function add(k, v) { if (!k) return; const d = D(k); d.n++; d.r = [...d.r, SCORED.includes(k) ? Math.round(v * 100) / 100 : today()].slice(-KEEP); }
  const hecho = id => { (Store.state.hecho ??= {})[id] = 1; };
  // Un lío terminado cuenta para lo que hayas hecho en él: escuchar, escribir o hablar
  function lio(v) {
    const id = v.place + '.' + v.what;
    if (v.a0 !== undefined) { add('listening', v.a0 === 0 ? 1 : 0); hecho('listening.' + id); }
    if (v.sent) { add('writing'); hecho('writing.' + id); }
    if (v.model) { add('speaking'); hecho('speaking.' + id); }
  }
  // De 0 a 1, cuánto llevas de una destreza en un nivel
  function share(k, lv) {
    if (k === 'grammar') { const t = api.topics(lv); return t.reduce((n, x) => n + api.done(x), 0) / t.length; }
    if (k === 'vocab') { const w = api.words(lv); return w.filter(x => api.box(x.id) > 0).length / w.length; }
    const h = Store.state.hecho || {}, ids = [...new Set([...PIECES[k].flatMap(p => api.items(p, lv)).map(x => x.id), ...(k === 'reading' ? [] : api.lios()).map(id => k + '.' + id)])];
    return ids.filter(id => h[id] || (k === 'listening' && id in Store.state.ears)).length / ids.length;
  }
  // Nunca 0 si has empezado, ni 100 si falta algo
  const pct = v => v > 0 ? Math.max(1, Math.floor(v * 100 + 1e-9)) : 0;
  // Una respuesta. En writing y speaking basta con haberlo hecho
  function answer(x, v) { if (LOGGED.includes(x.kind)) hecho(x.id); const k = skill(x); if (!SCORED.includes(k) || v !== null) add(k, v); }
  const mean = k => { const r = D(k).r; return r.length < ENOUGH ? null : r.reduce((a, b) => a + b, 0) / r.length; };
  // La más floja y la más fuerte, solo si hay diferencia clara
  function gap() {
    const l = SCORED.map(k => [k, mean(k)]).filter(x => x[1] !== null).sort((a, b) => a[1] - b[1]);
    return l.length > 1 && l[0][1] < .85 && l.at(-1)[1] - l[0][1] >= .1 ? { low: l[0][0], high: l.at(-1)[0] } : null;
  }
  // La ronda de 5 minutos: un ejercicio más de lo flojo y uno menos de lo que mejor llevas. Siempre queda algo de todo
  function lean(plan) {
    const g = gap(); if (!g) return plan;
    const p = Object.fromEntries(Object.entries(plan).map(([b, v]) => [b, { ...v }])), any = a => a[Math.floor(Math.random() * a.length)], low = p[g.low], ks = Object.keys(low || {});
    if (!ks.length) return plan;
    low[any(ks)]++;
    const cut = SCORED.filter(k => k !== g.low && p[k] && Object.values(p[k]).reduce((a, b) => a + b, 0) > 1).sort((a, b) => (mean(b) ?? 0) - (mean(a) ?? 0))[0];
    if (cut) { const k = any(Object.keys(p[cut])); if (!--p[cut][k]) delete p[cut][k]; }
    return p;
  }
  // Entre dos móviles manda el que más ha practicado cada destreza
  const merge = (a = {}, b = {}) => { const o = { ...a }; for (const k in b) if (!o[k] || b[k].n >= o[k].n) o[k] = b[k]; return o; };

  function card(k, lv) {
    const v = share(k, lv);
    return `<li>${api.glass(v)}<span><b>${SK[k]}</b><span class="soft">${v ? api.cafe(v) : 'Vaso vacío'}</span></span><strong>${pct(v)} %</strong></li>`;
  }
  function view() {
    const g = gap(), n = Avisos.count(), lv = api.level(), all = l => Object.keys(SK).reduce((a, k) => a + share(k, l), 0) / Object.keys(SK).length;
    const line = g ? `<b>${SK[g.low]}</b> es lo que más te cuesta ahora. En los 5 minutos te cae un poco más de eso.` : all(lv) ? 'Poco a poco, que el café bueno no se hace con prisa.' : 'Los vasos están vacíos. Se llenan solos conforme vas haciendo cosas.';
    return `${api.head('Tu progreso', 'Cuánto llevas de cada nivel, en cafés.', 'inicio', 'Inicio', Art.motif('progreso'))}<div class="in">
<div class="gap">${api.talk(`<p>${line}</p>`)}</div>
<div class="seg gap" role="group" aria-label="Nivel">${['B1', 'B2', 'C1'].map(l => `<button data-a="vlevel" data-v="${l}" aria-pressed="${l === lv}"><b>${l}</b><small>${pct(all(l))} %</small></button>`).join('')}</div>
<ul class="cafes">${Object.keys(SK).map(k => card(k, lv)).join('')}</ul>
<p class="soft gap">Es lo que llevas hecho, no una nota. En vocabulario cuentan las palabras que ya aciertas. En Writing y Speaking, lo que has escrito y hablado, porque eso la app no lo corrige.</p>
${n ? `<section class="gap"><h2>Avisos</h2><div class="rows"><button class="row theme" data-a="go" data-v="avisos"><span><b>${n} ${n === 1 ? 'guardado' : 'guardados'}</b><span class="soft">Lo que has marcado como «Esto está mal»</span></span>${api.arrow}</button></div></section>` : ''}</div>`;
  }
  return { init(a) { api = a; }, answer, add, lio, share, lean, merge, gap, views: { progreso: view }, hint: () => { const g = gap(); return g ? `Lo que más te cuesta: ${SK[g.low].toLowerCase()}` : 'Tus cafés de cada nivel'; } };
})();
