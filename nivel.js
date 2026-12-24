/* Test de nivel: qué pregunta toca, qué nivel sale y por qué temas empezar. No depende de la pantalla ni del navegador.
   La nota va de 0 a 4: menos de 1 es A2, de 1 a 2 B1, de 2 a 3 B2 y desde 3 C1. */
(function (root) {
  const LEVELS = ['A2', 'B1', 'B2', 'C1'], num = l => LEVELS.indexOf(l);
  const GUESS = .2, SLOPE = 2, OPENING = ['B1', 'B1', 'B2', 'B2'];
  const GRID = Array.from({ length: 81 }, (_, i) => i / 20);
  // Probabilidad de acertar una pregunta de un nivel según la nota. Es un supuesto: no está ajustado con alumnos reales
  const chance = (g, l) => GUESS + (1 - GUESS) / (1 + Math.exp(-SLOPE * (g - num(l))));
  // Peso de cada nota posible con lo contestado hasta ahora. Se parte de B1-B2 sin darlo por hecho
  function weights(answers) {
    const w = GRID.map(g => answers.reduce((p, a) => p * (a.ok ? chance(g, a.level) : 1 - chance(g, a.level)), Math.exp(-((g - 1.9) ** 2) / 1.62)));
    const sum = w.reduce((a, b) => a + b, 0); return w.map(x => x / sum);
  }
  const grade = w => w.reduce((s, x, i) => s + x * GRID[i], 0);
  const levelOf = g => LEVELS[Math.min(3, Math.floor(g))];

  // answers: [{ id, topic, level, ok }], en orden. used: { id: veces que ha salido }, para no repetir preguntas de otros tests
  function next(bank, answers, used = {}, random = Math.random) {
    if (answers.length >= bank.questions) return null;
    const want = answers.length < OPENING.length ? num(OPENING[answers.length]) : grade(weights(answers));
    const asked = new Set(answers.map(a => a.id)), topics = new Set(answers.map(a => a.topic)), missed = new Set(answers.filter(a => !a.ok).map(a => a.topic));
    const left = bank.items.filter(x => !asked.has(x.id));
    // Temas sin preguntar del nivel que toca; si se acaban, otra pregunta de los fallados, para confirmar; y si no, el nivel más cercano
    const near = [...LEVELS.slice(1)].sort((a, b) => Math.abs(num(a) - want) - Math.abs(num(b) - want));
    let pool = left.filter(x => x.level === near[0] && !topics.has(x.topic));
    if (!pool.length) pool = left.filter(x => x.level === near[0] && missed.has(x.topic) && answers.filter(a => a.topic === x.topic).length < 2);
    for (const l of near.slice(1)) if (!pool.length) pool = left.filter(x => x.level === l && !topics.has(x.topic));
    if (!pool.length) pool = left;
    const least = Math.min(...pool.map(x => used[x.id] || 0)); pool = pool.filter(x => (used[x.id] || 0) === least);
    return pool[Math.floor(random() * pool.length)];
  }
  const answer = (item, ok) => ({ id: item.id, topic: item.topic, level: item.level, ok: !!ok });

  // done: ids de los temas ya completados en la app, para no proponer como nuevo lo que ya está hecho
  function result(bank, answers, done = []) {
    const w = weights(answers), g = grade(w), level = levelOf(g), p = LEVELS.map(l => w.reduce((s, x, i) => s + (levelOf(GRID[i]) === l ? x : 0), 0));
    const i = num(level), other = LEVELS.filter(l => Math.abs(num(l) - i) === 1).sort((a, b) => p[num(b)] - p[num(a)])[0];
    const between = p[num(other)] > .3 ? [level, other].sort((a, b) => num(a) - num(b)) : null;
    const study = LEVELS[Math.min(3, i + 1)], asked = new Set(answers.map(a => a.topic)), missed = new Set(answers.filter(a => !a.ok).map(a => a.topic));
    // Primero lo fallado, de más fácil a más difícil y sin pasar del nivel siguiente. Si es poco, temas nuevos de ese nivel
    const failed = bank.topics.filter(t => missed.has(t.id) && num(t.level) <= num(study)).slice(0, 5).map(t => ({ id: t.id, why: 'fallado' }));
    const fresh = bank.topics.filter(t => t.level === study && !asked.has(t.id) && !done.includes(t.id)).slice(0, Math.max(0, 3 - failed.length)).map(t => ({ id: t.id, why: 'siguiente' }));
    const right = Object.fromEntries(LEVELS.slice(1).map(l => { const a = answers.filter(x => x.level === l); return [l, [a.filter(x => x.ok).length, a.length]]; }));
    return { level, between, grade: Math.round(g * 100) / 100, right, topics: [...failed, ...fresh] };
  }
  root.Nivel = { LEVELS, next, answer, result, chance };
  if (typeof module !== 'undefined') module.exports = root.Nivel;
})(typeof window !== 'undefined' ? window : globalThis);
