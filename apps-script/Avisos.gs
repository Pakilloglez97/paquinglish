/**
 * Paquinglish: aviso diario para practicar. Va en un proyecto de Apps Script aparte del de las cuentas.
 * 1) Ejecuta preparar() una vez: crea las claves y el temporizador, y escribe en el registro la clave pública.
 * 2) Implementa como aplicación web: ejecutar como "Yo", acceso "Cualquier usuario".
 *
 * No sabe quién es nadie: guarda la dirección de avisos de cada móvil, su hora y su zona horaria. Ni usuarios ni correos.
 * El aviso va firmado y vacío (Web Push con VAPID, RFC 8292); la frase la pone el móvil (sw.js).
 */
var WEB = 'https://pakilloglez97.github.io/paquinglish/';
var MAX_MOVILES = 200, VENTANA = 120, PRUEBAS = 5; // VENTANA: minutos que se sigue intentando si algo falla
// Solo los servicios de avisos de los navegadores, para que nadie use esto para llamar a otras webs
var SITIOS = /^https:\/\/(fcm\.googleapis\.com|jmt17\.google\.com|[a-z0-9-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)\/[\x21-\x7e]{10,900}$/;

function preparar() {
  var p = props_();
  if (!p.getProperty('PRIVADA')) { var d = azarN_(''); p.setProperty('PRIVADA', hex_(d)); p.setProperty('PUBLICA', publica_(d)); }
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'enviarAvisos'; })) ScriptApp.newTrigger('enviarAvisos').timeBased().everyMinutes(10).create();
  console.log('Clave pública para config.js: ' + p.getProperty('PUBLICA'));
}

// Para comprobar que está en marcha: enseña la clave pública
function doGet() { return ContentService.createTextOutput(props_().getProperty('PUBLICA') || 'Falta ejecutar preparar()'); }

function doPost(e) {
  var out;
  try {
    var d = JSON.parse(e.postData.contents), f = Object.prototype.hasOwnProperty.call(ACCIONES, d.action) && ACCIONES[d.action];
    if (!f) throw fallo_('Acción desconocida.');
    if (!SITIOS.test(String(d.ep))) throw fallo_('Este navegador no se puede usar para los avisos.');
    out = f(d, id_(d.ep)) || {}; out.ok = true;
  } catch (err) {
    if (!err.visible) console.error(err);
    out = { ok: false, error: err.visible ? err.message : 'Algo ha fallado. Prueba otra vez.', code: err.code || '' };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// Tres apuntes por móvil: s_ (dirección, hora y zona), e_ (último día avisado) y d_ (último día practicado)
var ACCIONES = {
  poner: function (d, id) {
    var p = props_(), h = String(d.h), tz = String(d.tz), a;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(h)) throw fallo_('Esa hora no vale.');
    if (!/^[A-Za-z][A-Za-z0-9_+\-\/]{1,50}$/.test(tz)) tz = 'Europe/Madrid';
    a = ahora_(tz); var ya = p.getProperty('s_' + id);
    if (!ya && p.getKeys().filter(function (k) { return k.slice(0, 2) === 's_'; }).length >= MAX_MOVILES) throw fallo_('No se admiten más móviles.');
    // Si la hora de hoy ya ha pasado, el primero llega mañana. Al revés, si se cambia a una hora que aún no ha llegado, hoy también avisa
    if (!ya || JSON.parse(ya).h !== h) { if (a.min >= minutos_(h)) p.setProperty('e_' + id, a.dia); else p.deleteProperty('e_' + id); }
    p.setProperty('s_' + id, JSON.stringify({ ep: d.ep, h: h, tz: tz }));
  },
  quitar: function (d, id) { fuera_(id); },
  // Hoy ya se ha practicado: hoy no se avisa
  hecho: function (d, id) {
    if (!/^\d{4}-\d\d-\d\d$/.test(String(d.dia))) throw fallo_('Ese día no vale.');
    if (!props_().getProperty('s_' + id)) throw fallo_('Este móvil no tiene avisos.', 'nada');
    props_().setProperty('d_' + id, d.dia);
  },
  probar: function (d, id) {
    var c = CacheService.getScriptCache(), n = Number(c.get('p_' + id)) || 0;
    if (!props_().getProperty('s_' + id)) throw fallo_('Este móvil no tiene avisos.', 'nada');
    if (n >= PRUEBAS) throw fallo_('Ya has probado bastante por hoy.');
    c.put('p_' + id, String(n + 1), 21600);
    var r = mandar_(d.ep, 600); if (r === 404 || r === 410) { fuera_(id); throw fallo_('El móvil ha dejado de aceptar avisos.', 'nada'); }
    if (r < 200 || r > 299) throw fallo_('No ha salido. Prueba dentro de un rato.');
  }
};

/* ---------- el temporizador ---------- */
function enviarAvisos() {
  var p = props_(), todo = p.getProperties();
  Object.keys(todo).forEach(function (k) {
    var id = k.slice(2), tipo = k.slice(0, 2);
    if ((tipo === 'e_' || tipo === 'd_') && !todo['s_' + id]) return p.deleteProperty(k);
    if (tipo !== 's_') return;
    try {
      var s = JSON.parse(todo[k]), a = ahora_(s.tz), pasan = a.min - minutos_(s.h);
      if (pasan < 0 || pasan >= VENTANA || todo['e_' + id] === a.dia || todo['d_' + id] === a.dia) return;
      // Si el móvil está apagado, el aviso espera como mucho cuatro horas y nunca pasa de medianoche
      var r = mandar_(s.ep, Math.max(60, Math.min(14400, (1440 - a.min) * 60)));
      if (r === 404 || r === 410) return fuera_(id); // desinstalada o avisos quitados
      if (r === 429 || r >= 500) return console.warn('Se reintenta: ' + r);
      if (r > 299) console.error('El servicio de avisos ha dicho ' + r);
      p.setProperty('e_' + id, a.dia);
    } catch (err) { console.error(err); } // uno que falle no deja sin aviso a los demás
  });
}
function mandar_(ep, ttl) {
  var r = UrlFetchApp.fetch(ep, { method: 'post', headers: { TTL: String(Math.floor(ttl)), Urgency: 'high', Topic: 'diario', Authorization: 'vapid t=' + pase_(ep.match(/^https:\/\/[^\/]+/)[0]) + ', k=' + props_().getProperty('PUBLICA') }, muteHttpExceptions: true, followRedirects: false });
  var c = r.getResponseCode(); if (c > 299) console.warn(c + ' ' + r.getContentText().slice(0, 200)); return c;
}
// Pase firmado para un servicio de avisos. Vale 12 horas y se reutiliza 5
function pase_(aud) {
  var c = CacheService.getScriptCache(), t = c.get('j_' + aud); if (t) return t;
  var cuerpo = b64_(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + b64_(JSON.stringify({ aud: aud, exp: Math.floor(Date.now() / 1000) + 43200, sub: WEB }));
  t = cuerpo + '.' + firmar_(cuerpo); c.put('j_' + aud, t, 18000); return t;
}

/* ---------- firma ES256 (curva P-256). Apps Script no la trae ---------- */
var B = function (x) { return BigInt(x); }, C0 = B(0), C1 = B(1), C2 = B(2), C3 = B(3), C8 = B(8);
var P = B('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), N = B('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
var G = [B('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), B('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
function mod_(a, m) { var r = a % m; return r < C0 ? r + m : r; }
function inv_(a, m) { var x = mod_(a, m), y = m, u = C1, v = C0, q, t; while (x > C1) { q = y / x; t = y - q * x; y = x; x = t; t = v - q * u; v = u; u = t; } return mod_(u, m); }
function doble_(a) {
  if (!a) return a; var X = a[0], Y = a[1], Z = a[2], d = mod_(Z * Z, P), g = mod_(Y * Y, P), b = mod_(X * g, P), al = mod_(C3 * (X - d) * (X + d), P), x = mod_(al * al - C8 * b, P);
  return [x, mod_(al * (B(4) * b - x) - C8 * g * g, P), mod_(C2 * Y * Z, P)];
}
function suma_(a, b) {
  if (!a) return b; var z1 = mod_(a[2] * a[2], P), z2 = mod_(b[2] * b[2], P), u1 = mod_(a[0] * z2, P), u2 = mod_(b[0] * z1, P), s1 = mod_(a[1] * b[2] * z2, P), s2 = mod_(b[1] * a[2] * z1, P);
  if (u1 === u2) return s1 === s2 ? doble_(a) : null;
  var h = mod_(u2 - u1, P), r = mod_(s2 - s1, P), hh = mod_(h * h, P), h3 = mod_(h * hh, P), v = mod_(u1 * hh, P), x = mod_(r * r - h3 - C2 * v, P);
  return [x, mod_(r * (v - x) - s1 * h3, P), mod_(h * a[2] * b[2], P)];
}
function porG_(k) {
  var g = [G[0], G[1], C1], r = null, bits = k.toString(2);
  for (var i = 0; i < bits.length; i++) { r = doble_(r); if (bits[i] === '1') r = suma_(r, g); }
  var z = inv_(r[2], P), zz = mod_(z * z, P); return [mod_(r[0] * zz, P), mod_(r[1] * zz * z, P)];
}
function hex_(n) { return ('0'.repeat(64) + n.toString(16)).slice(-64); }
function bytes_(h) { return h.match(/../g).map(function (x) { var b = parseInt(x, 16); return b > 127 ? b - 256 : b; }); }
function num_(b) { return B('0x' + b.map(function (x) { return ('0' + ((x + 256) % 256).toString(16)).slice(-2); }).join('')); }
function sha_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8); }
// Número secreto al azar entre 1 y N-1, mezclado con «con» (la clave privada y el mensaje, al firmar)
function azarN_(con) { for (;;) { var s = ''; for (var i = 0; i < 4; i++) s += Utilities.getUuid(); var n = num_(sha_(con + s)); if (n > C0 && n < N) return n; } }
function publica_(d) { var q = porG_(d); return b64_(bytes_('04' + hex_(q[0]) + hex_(q[1]))); }
function firmar_(texto) {
  var priv = props_().getProperty('PRIVADA'); if (!priv) throw new Error('Falta ejecutar preparar()');
  var d = B('0x' + priv), z = num_(sha_(texto));
  for (;;) { var k = azarN_(priv + texto), r = mod_(porG_(k)[0], N), s = mod_(inv_(k, N) * (z + r * d), N); if (r !== C0 && s !== C0) return b64_(bytes_(hex_(r) + hex_(s))); }
}

/* ---------- varios ---------- */
function props_() { return PropertiesService.getScriptProperties(); }
function b64_(x) { return Utilities.base64EncodeWebSafe(x).replace(/=+$/, ''); }
function id_(ep) { return b64_(sha_(String(ep))).slice(0, 22); }
function fuera_(id) { ['s_', 'e_', 'd_'].forEach(function (k) { props_().deleteProperty(k + id); }); }
function minutos_(h) { return Number(h.slice(0, 2)) * 60 + Number(h.slice(3)); }
function ahora_(tz) { var t = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm'); return { dia: t.slice(0, 10), min: minutos_(t.slice(11)) }; }
function fallo_(m, code) { var e = new Error(m); e.visible = true; e.code = code || ''; return e; }
