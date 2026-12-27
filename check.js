/* Corrección de respuestas sin IA. No depende de la pantalla ni del navegador. */
(function (root) {
  // "If I {had|have} it" -> todas las variantes escritas
  function expand(p) {
    const m = /\{([^{}]*)\}/.exec(p);
    if (!m) return [p.replace(/\s+/g, ' ').replace(/\s+([.,?!])/g, '$1').trim()];
    return m[1].split('|').flatMap(o => expand(p.slice(0, m.index) + o + p.slice(m.index + m[0].length)));
  }
  // Grafía americana, también válida
  const UK = { learned: 'learnt', burned: 'burnt', dreamed: 'dreamt', spelled: 'spelt', traveled: 'travelled', traveling: 'travelling', canceled: 'cancelled', color: 'colour', favorite: 'favourite', neighbor: 'neighbour', neighbors: 'neighbours', center: 'centre', theater: 'theatre', gray: 'grey', gotten: 'got', program: 'programme', practice: 'practize', practicing: 'practizing', practiced: 'practized' }, US = new RegExp('\\b(' + Object.keys(UK).join('|') + ')\\b', 'g');
  // Quita puntuación y deshace contracciones, para comparar solo las palabras
  function norm(s) {
    return String(s).toLowerCase().replace(/[’‘`´]/g, "'")
      .replace(/\bcan't\b|\bcannot\b/g, 'can not').replace(/\bwon't\b/g, 'will not')
      .replace(/n't/g, ' not').replace(/'ve\b/g, ' have').replace(/'re\b/g, ' are').replace(/'ll\b/g, ' will').replace(/\bi'm\b/g, 'i am')
      .replace(/[^a-z0-9' ]+/g, ' ').replace(/(\w)is(e|ed|ing)\b/g, '$1iz$2').replace(US, w => UK[w])
      .replace(/\s+/g, ' ').trim();
  }
  // 'd puede ser had o would, y 's puede ser is, has o posesivo: se prueban todas
  function isHas(n, from = 0) {
    const i = n.indexOf("'s", from); if (i < 0) return [n];
    return [...isHas(n, i + 2), ...['is', 'has'].flatMap(w => isHas(n.slice(0, i) + ' ' + w + n.slice(i + 2), i))];
  }
  function variants(s) {
    const n = norm(s), i = n.search(/'d\b/);
    if (i < 0) return isHas(n);
    return ['had', 'would'].flatMap(w => variants(n.slice(0, i) + ' ' + w + n.slice(i + 2)));
  }
  // "If A, B" también vale como "B if A"
  function accepted(list) {
    return list.flatMap(expand).flatMap(a => {
      const m = /^if (.+?), (.+?)[.?!]*$/i.exec(a);
      return m ? [a, m[2] + ' if ' + m[1]] : [a];
    }).map(norm);
  }
  function matches(user, list, stem) {
    if (!String(user || '').trim()) return false;
    const ok = new Set(accepted(list));
    const tries = variants(user).concat(stem ? variants(stem + ' ' + user) : []);
    return tries.some(t => ok.has(t));
  }
  // Hueco en el que se han repetido palabras de al lado: "We ___ TV" y "we aren't watching". Vale si, al quitar justo
  // lo que ya estaba escrito antes o después del hueco (en la misma frase), lo que queda es una respuesta buena
  function repeats(user, list, q) {
    const parts = String(q || '').split(/_{3,}/);
    if (parts.length !== 2 || !String(user || '').trim() || matches(user, list)) return false;
    const before = variants(parts[0].split(/[.?!:;\n]/).pop()), after = variants(parts[1].replace(/^\s*\([^)]*\)/, '').split(/[.?!:;(\n]/)[0]);
    const ok = new Set(accepted(list)), words = s => s.split(' ').filter(Boolean);
    return variants(user).map(words).some(u => before.map(words).some(b => after.map(words).some(a => {
      for (let i = 0; i <= b.length && i < u.length; i++) {
        if (i && b.slice(-i).join(' ') !== u.slice(0, i).join(' ')) continue;
        for (let j = 0; j <= a.length && i + j < u.length; j++) {
          if (!(i + j) || j && a.slice(0, j).join(' ') !== u.slice(-j).join(' ')) continue;
          if (ok.has(u.slice(i, u.length - j).join(' '))) return true;
        }
      }
      return false;
    })));
  }
  const gap = (user, list, q, stem) => matches(user, list, stem) || repeats(user, list, q);
  // Qué se pide en un hueco. Con una pista pegada, "___ (interesting)", puede hacer falta algo más: most interesting
  const ask = q => /_{3,}\s*\(/.test(q) ? 'Pon lo que hay entre paréntesis en la forma que toque. A veces hay que añadir alguna palabra más.' : 'Escribe solo lo que va en el hueco.';
  const tokens = s => String(s).replace(/[’‘`´]/g, "'").split(/\s+/).filter(Boolean);
  const key = w => w.toLowerCase().replace(/[^a-z0-9']/g, '');
  // Compara palabra a palabra: qué palabras del original has puesto y en orden
  function diff(target, user) {
    const T = tokens(target), U = tokens(user || '').map(key), n = T.length, m = U.length;
    if (variants(user || '').includes(norm(target))) return { score: 1, words: T.map(w => ({ w, ok: true })) };
    const L = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      L[i][j] = key(T[i]) === U[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const words = []; let i = 0, j = 0;
    while (i < n) {
      if (j < m && key(T[i]) === U[j]) { words.push({ w: T[i], ok: true }); i++; j++; }
      else if (j < m && L[i][j + 1] > L[i + 1][j]) j++;
      else { words.push({ w: T[i], ok: false }); i++; }
    }
    return { score: L[0][0] / Math.max(n, m), words };
  }
  const wordCount = s => (String(s || '').match(/[A-Za-z0-9'’-]+/g) || []).length;
  // Avisos por patrones: solo cazan errores típicos, no sustituyen a una corrección
  function review(text) {
    const s = ' ' + String(text || '').replace(/[’‘`´]/g, "'") + ' ', out = [];
    const find = (re, msg) => { const m = re.exec(s); if (m) out.push({ found: m[0].trim(), msg }); };
    find(/\bif (?:\w+ ){1,2}(?:would|wouldn't)\b|\bif \w+'d have\b/i, 'Detrás de if no va would. Prueba con had + participio.');
    find(/\b(?:would|could|might|should)(?:n't| not)? (?:had|has|of)\b/i, 'Después de would, could o might va have.');
    find(/\b(?:would|could|might|should)(?:n't| not)? have (?:went|saw|did|took|ate|wrote|was|were|gave|knew|began|broke|chose|drove|spoke|forgot|fell|flew)\b/i, 'Después de have va el participio (gone, seen, done, taken…).');
    find(/\b(?:didn't|did not) (?:went|saw|had|did|took|came|got|knew|told|said|made|was|were)\b/i, "Después de didn't va el infinitivo.");
    find(/(?:^|\s)i(?=[\s'])/, 'El pronombre I siempre va en mayúscula.');
    const cond = String(text || '').split(/[.!?\n]+/).filter(x => /\bif\b/i.test(x) && /\b(would|could|might)|'d\b/i.test(x)).length;
    return { warnings: out, conditionals: cond, words: wordCount(text) };
  }
  root.Check = { expand, norm, matches, gap, repeats, ask, diff, review, wordCount };
  if (typeof module !== 'undefined') module.exports = root.Check;
})(typeof window !== 'undefined' ? window : globalThis);
