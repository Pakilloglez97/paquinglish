/* Audios ya grabados y grabadora. No usa las voces del dispositivo ni transcribe nada.
   Cada tema tiene un paquete en audio/ con sus frases en mp3. La clave sale del propio texto y los diálogos usan su id. */
(function () {
  let run = 0, rec = null; const player = new Audio(); player.preservesPitch = true;
  const name = t => { let x = 2166136261; for (let i = 0; i < t.length; i++) x = Math.imul(x ^ (t.charCodeAt(i) & 255), 16777619); return (x >>> 0).toString(16).padStart(8, '0'); };
  function stop() { run++; player.pause(); }
  // Devuelve 'ok' al terminar, 'cancel' si se para antes o 'fail'
  function start(src, rate) {
    stop(); const me = ++run; player.src = src; player.defaultPlaybackRate = player.playbackRate = rate;
    return new Promise(ok => {
      const end = x => { clearInterval(poll); ok(x); }, poll = setInterval(() => me !== run && end('cancel'), 120);
      player.onended = () => me === run && end('ok'); player.onerror = () => me === run && end('fail');
      player.play().catch(() => end(me === run ? 'fail' : 'cancel'));
    });
  }
  const packs = new Map(), clips = new Map();
  // Lo que prepara temas/vista.py: varios paquetes en un archivo, con los mp3 seguidos. Al final van la lista [clave, desde, largo] en JSON y, en 4 bytes, lo que ocupa
  let group = {}, raw = false;
  const open = b => { const n = new DataView(b).getUint32(b.byteLength - 4), list = JSON.parse(new TextDecoder().decode(new Uint8Array(b, b.byteLength - 4 - n, n))); return Object.fromEntries(list.map(([k, i, l]) => [k, new Uint8Array(b, i, l)])); };
  // Se carga al abrir el tema o la práctica, para que al pulsar Escuchar suene al momento
  function load(id) {
    const one = id; id = group[id] || id;
    const plain = () => fetch(`audio/${one}.json`).then(r => r.ok ? r.json() : Promise.reject());
    const joined = () => fetch(`audio/${id}.mp3`).then(r => r.ok ? r.arrayBuffer().then(open) : plain().finally(() => packs.delete(id)));
    if (!packs.has(id)) packs.set(id, (raw ? joined() : plain()).then(p => { for (const k in p) clips.set(k, p[k]); }).catch(() => { packs.delete(id); }));
    return packs.get(id);
  }
  async function say(x, rate = 1) {
    const k = x.lines ? x.id : name(x.text);
    if (!clips.has(k)) { if (x.pack) await load(x.pack); else await Promise.all(packs.values()); }
    const c = clips.get(k); if (!c) return 'fail';
    return play(new Blob([typeof c === 'string' ? Uint8Array.from(atob(c), z => z.charCodeAt(0)) : c], { type: 'audio/mpeg' }), rate);
  }
  async function play(blob, rate = 1) { const url = URL.createObjectURL(blob), r = await start(url, rate); URL.revokeObjectURL(url); return r; }
  async function record() {
    stop(); const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const m = new MediaRecorder(stream), chunks = [];
    m.ondataavailable = e => e.data.size && chunks.push(e.data);
    const result = new Promise(ok => m.onstop = () => { stream.getTracks().forEach(t => t.stop()); rec = null; ok(new Blob(chunks, { type: m.mimeType || 'audio/mp4' })); });
    m.start(); rec = m; return { result, stop: () => m.state !== 'inactive' && m.stop() };
  }
  window.Sound = { get busy() { return !player.paused || rec?.state === 'recording'; }, groups: g => { raw = !!g; group = g || {}; }, say, load, play, record, stop, name, canRecord: !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder), stopRecording: () => rec && rec.state !== 'inactive' && rec.stop() };
})();
