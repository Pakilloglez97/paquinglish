/**
 * Paquinglish: cuentas y progreso.
 * 1) Ejecuta preparar() una vez. Crea una hoja privada en tu Drive y una clave secreta que solo vive aquí.
 * 2) Implementa como aplicación web: ejecutar como "Yo", acceso "Cualquier usuario".
 *
 * No se guarda ninguna contraseña ni código: solo su huella (HMAC-SHA256 con sal y clave secreta).
 * La contraseña ni siquiera llega aquí: el móvil envía una clave derivada con PBKDF2.
 */
var MAX_CUENTAS = 60;          // tope, para que nadie llene la hoja
var MAX_FALLOS = 5, BLOQUEO_MIN = 15;
var CODIGO_MIN = 15, CODIGO_INTENTOS = 5, CORREOS_DIA = 5;
var AVISOS_DIA = 100, AVISOS_TOTAL = 3000;
var DEV = 'pakilloglez97'; // la única cuenta que ve el panel. No se puede crear desde la app: tiene que existir ya
var SUG_DIA = 5, SUG_TOTAL = 2000, SUG_LETRAS = 400, SUG_COLS = ['id', 'fecha', 'user', 'texto', 'vista'];
var SESION_DIAS = 180, TROZO = 45000, TROZOS = 12; // una celda no admite más de 50.000 caracteres
var COLS = ['user', 'salt', 'pass', 'rec', 'email', 'fails', 'lock', 'rcode', 'rexp', 'rtries', 'pmail', 'mcode', 'mexp', 'mtries', 'sday', 'sn', 'created', 'logros', 'cat'].concat(Array.apply(null, Array(TROZOS)).map(function (_, i) { return 'p' + (i + 1); }));
var GENERICO = 'Usuario, contraseña o código incorrectos.';

var CARTA = null;

function preparar() {
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('PEPPER')) p.setProperty('PEPPER', azar_() + azar_());
  if (!p.getProperty('HOJA')) {
    var ss = SpreadsheetApp.create('Paquinglish - cuentas');
    var u = ss.getSheets()[0].setName('Usuarios'), s = ss.insertSheet('Sesiones');
    if (u.getMaxColumns() < COLS.length) u.insertColumnsAfter(u.getMaxColumns(), COLS.length - u.getMaxColumns());
    u.getRange(1, 1, u.getMaxRows(), COLS.length).setNumberFormat('@'); u.appendRow(COLS);
    s.getRange(1, 1, s.getMaxRows(), 3).setNumberFormat('@'); s.appendRow(['token', 'user', 'exp']);
    p.setProperty('HOJA', ss.getId());
  }
  MailApp.getRemainingDailyQuota(); // para que Google pida ahora el permiso de correo
}

function doPost(e) {
  var lock = LockService.getScriptLock(), out; CARTA = null;
  try {
    var d = JSON.parse(e.postData.contents);
    // Mirar no espera turno; escribir, sí
    if (['load', 'ranking', 'panel'].indexOf(d.action) < 0 && !(d.action === 'reto' && d.n === undefined) && !lock.tryLock(20000)) throw fallo_('Hay cola en el servidor. Espera un poco y prueba otra vez.', 'cola');
    var f = Object.prototype.hasOwnProperty.call(ACCIONES, d.action) && ACCIONES[d.action];
    if (!f) throw fallo_('Acción desconocida.');
    out = f(d) || {}; out.ok = true;
  } catch (err) {
    if (!err.visible) console.error(err);
    out = { ok: false, error: err.visible ? err.message : 'Algo ha fallado. Prueba otra vez.', code: err.code || '' };
  } finally { try { SpreadsheetApp.flush(); } catch (x) { console.error(x); if (out && out.ok) out = { ok: false, error: 'Algo ha fallado. Prueba otra vez.', code: '' }; } lock.releaseLock(); }
  // El correo sale con el turno ya libre, para que no espere nadie más
  if (out.ok && CARTA) try { MailApp.sendEmail(CARTA.a, CARTA.asunto, CARTA.texto); } catch (x) { console.error(x); if (d.action === 'setEmail') out = { ok: false, error: 'No se ha podido enviar el correo. Prueba más tarde.', code: '' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

var ACCIONES = {
  register: function (d) {
    var user = usuario_(d.user), t = tabla_('Usuarios'), ya = buscar_(t, user);
    if (ya) {
      // Si se acaba de crear y la contraseña es la misma, es un reintento: no se duplica y se da un código nuevo
      if (!(Date.now() - new Date(ya.created).getTime() < 36e5)) throw fallo_('Ese usuario ya existe. Elige otro.');
      try { ya = comprobar_(user, function (r) { return r.pass === huella_(clave_(d.key), r.salt); }); } catch (x) { throw fallo_('Ese usuario ya existe. Elige otro.'); }
      var otro = nuevoRec_(ya); escribir_(ya); return { token: sesion_(user), user: user, recovery: otro };
    }
    if (user === DEV) throw fallo_('Ese usuario ya existe. Elige otro.'); // si se borrara, que no la coja otro
    if (t.rows.length >= MAX_CUENTAS) throw fallo_('No se admiten más cuentas.');
    var r = { user: user, salt: azar_(), created: new Date().toISOString() }, code = nuevoRec_(r);
    r.pass = huella_(clave_(d.key), r.salt);
    t.sheet.appendRow(COLS.map(function (c) { return texto_(r[c]); }));
    return { token: sesion_(user), user: user, recovery: code };
  },
  login: function (d) {
    var r = comprobar_(d.user, function (r) { return r.pass === huella_(clave_(d.key), r.salt); });
    return { token: sesion_(r.user), user: r.user };
  },
  load: function (d) {
    var r = conSesion_(d), out = { progress: COLS.slice(-TROZOS).map(function (c) { return r[c].slice(1); }).join(''), email: oculto_(r.email) };
    var c = siHay_('Contestaciones').filter(function (x) { return x.user === r.user && !x.leido; }).slice(0, 5);
    if (c.length) { var b = siHay_('Sugerencias').concat(siHay_('Avisos')); out.resp = c.map(function (x) { var o = b.filter(function (y) { return y.id === x.id; })[0] || {}; return { id: x.id, texto: x.texto, tuyo: o.texto || o.nota || '', frase: o.frase || '' }; }); }
    if (r.user === DEV) { var m = marcas_(); out.dev = siHay_('Sugerencias').concat(siHay_('Avisos')).filter(function (x) { return !m(x); }).length; }
    return out;
  },
  save: function (d) {
    var r = conSesion_(d), s = String(d.progress || '');
    // base: la fecha de lo último que este móvil sabe que hay guardado. Si otro ha guardado después, se le devuelve para que lo junte
    var hay = COLS.slice(-TROZOS).map(function (c) { return r[c].slice(1); }).join('');
    if (d.base !== undefined && hay && Number(JSON.parse(hay).t) !== Number(d.base)) return { conflict: true, progress: hay };
    var p = JSON.parse(s); if (s.length > TROZO * TROZOS) throw fallo_('El progreso ocupa demasiado.');
    for (var i = 0; i < TROZOS; i++) r['p' + (i + 1)] = '.' + s.slice(i * TROZO, (i + 1) * TROZO); // el punto evita que la hoja quite un apóstrofo inicial
    // Un logro o una categoría no se quitan nunca
    r.logros = Math.max(Number(r.logros) || 0, Math.min(100, Object.keys((p && p.got) || {}).length)); r.cat = Math.max(Number(r.cat) || 0, Math.min(6, Math.floor(Number(p && p.cat)) || 0));
    escribir_(r);
  },
  // Solo usuario, categoría y número de logros. Nunca correos
  ranking: function (d) {
    var yo = conSesion_(d).user, l = tabla_('Usuarios').rows.map(function (r) { return { user: r.user, logros: Number(r.logros) || 0, cat: Number(r.cat) || 0, yo: r.user === yo }; });
    l.sort(function (a, b) { return b.logros - a.logros || (a.user < b.user ? -1 : 1); });
    l.forEach(function (x, i) { x.pos = i && l[i - 1].logros === x.logros ? l[i - 1].pos : i + 1; });
    var liga = liga_(yo), out = { top: l.slice(0, 7), yo: l.filter(function (x) { return x.yo; })[0], total: l.length };
    for (var k in liga) out[k] = liga[k]; return out;
  },
  // «Esto está mal». Van a la pestaña Avisos, que se crea sola con el primero
  report: function (d) {
    var user = conSesion_(d).user, t = avisos_(), hoy = new Date().toISOString().slice(0, 10), ya = {}, n = 0;
    t.rows.forEach(function (r) { ya[r.id] = 1; if (r.user === user && r.fecha.slice(0, 10) === hoy) n++; });
    var list = (Array.isArray(d.items) ? d.items : []).slice(0, 50).filter(function (x) { return x && /^av[a-z0-9]{6,30}$/.test(String(x.id)) && !ya[x.id]; });
    if (n + list.length > AVISOS_DIA || t.rows.length + list.length > AVISOS_TOTAL) throw fallo_('Demasiados avisos por hoy.');
    if (!list.length) return;
    var v = list.map(function (x) { return [x.id, new Date().toISOString(), user, x.item, x.why, x.q, x.a, x.ok, x.note].map(plano_); });
    t.sheet.getRange(t.rows.length + 2, 1, v.length, v[0].length).setNumberFormat('@').setValues(v);
  },
  // Reto del día. Sin aciertos, solo devuelve la lista. Cuenta el primer intento de cada uno
  reto: function (d) {
    var user = conSesion_(d).user, t = retos_(d.n !== undefined), hoy = Math.floor(Date.now() / 864e5), dia = Math.floor(Number(d.day)), lv = String(d.lv);
    if (!(Math.abs(dia - hoy) <= 1) || ['B1', 'B2', 'C1'].indexOf(lv) < 0) throw fallo_('Ese reto ya no está abierto.');
    var l = t.rows.filter(function (r) { return Number(r.dia) === dia && r.nivel === lv; });
    if (d.n !== undefined && !l.some(function (r) { return r.user === user; })) {
      var n = Math.floor(Number(d.n)), hits = Math.floor(Number(d.hits));
      if (!(n >= 1 && n <= 20 && hits >= 0 && hits <= n)) throw fallo_('El resultado no es válido.');
      t.rows.filter(function (r) { return Number(r.dia) < hoy - 30; }).reverse().forEach(function (r) { t.sheet.deleteRow(r.row); });
      t.sheet.appendRow([String(dia), lv, user, String(hits), String(n)]); l.push({ user: user, hits: hits, n: n });
    }
    l = l.map(function (r) { return { user: r.user, hits: Number(r.hits), n: Number(r.n), yo: r.user === user }; });
    l.sort(function (a, b) { return b.hits / b.n - a.hits / a.n || (a.user < b.user ? -1 : 1); });
    l.forEach(function (x, i) { x.pos = i && l[i - 1].hits / l[i - 1].n === x.hits / x.n ? l[i - 1].pos : i + 1; });
    return { list: l.filter(function (x, i) { return i < 20 || x.yo; }) }; // los 20 primeros, y tú aunque vayas detrás
  },
  // Sugerencias, con el usuario. El id evita que un reintento la apunte dos veces
  sugerir: function (d) {
    var user = conSesion_(d).user, id = String(d.id), s = String(d.text || '').trim().slice(0, SUG_LETRAS), hoy = new Date().toISOString().slice(0, 10);
    if (!/^sg[a-z0-9]{6,30}$/.test(id) || s.length < 3) throw fallo_('Escribe primero tu sugerencia.');
    var t = pestana_('Sugerencias', SUG_COLS); if (t.rows.some(function (r) { return r.id === id; })) return;
    if (t.rows.length >= SUG_TOTAL || t.rows.filter(function (r) { return r.user === user && r.fecha.slice(0, 10) === hoy; }).length >= SUG_DIA) throw fallo_('Ya has mandado muchas sugerencias hoy. Prueba mañana.');
    t.sheet.getRange(t.rows.length + 2, 1, 1, SUG_COLS.length).setNumberFormat('@').setValues([[id, new Date().toISOString(), user, plano_(s), '']]);
  },
  // Panel: solo para la cuenta DEV, y se mira en cada petición. Nunca manda correos, claves ni lo que se escribe en los ejercicios
  panel: function (d) {
    soloDev_(d);
    var hoy = Math.floor(Date.now() / 864e5), sem = Math.floor((hoy + 3) / 7);
    var cs = {}; siHay_('Contestaciones').forEach(function (x) { cs['_' + x.id] = { texto: x.texto, leido: x.leido ? 1 : 0 }; });
    var m = marcas_(), l = tabla_('Usuarios').rows.map(function (r) { return { r: r, user: r.user, p: leer_(r) }; });
    return {
      v: 4, users: l.map(function (x) { return resumen_(x.r, x.p, hoy, sem); }), fallos: fallos_(l), horas: horas_(l, hoy, sem), siempre: siempre_(l),
      sug: siHay_('Sugerencias').slice(-300).reverse().map(function (x) { return { id: x.id, fecha: x.fecha, user: x.user, texto: x.texto, resp: cs['_' + x.id], estado: m(x), vista: m(x) ? 1 : 0 }; }),
      avisos: siHay_('Avisos').slice(-300).reverse().map(function (x) { return { id: x.id, resp: cs['_' + x.id], estado: m(x), fecha: x.fecha, user: x.user, ejercicio: x.ejercicio, motivo: x.motivo, frase: x.frase, respuesta: x.respuesta, correcta: x.correcta, nota: x.nota }; })
    };
  },
  // Hecho, descartado o pendiente (''). Sirve para sugerencias y para avisos. No se borra nada
  marcar: function (d) {
    soloDev_(d); var id = String(d.id), e = String(d.estado || ''); if (['', 'hecho', 'descartado'].indexOf(e) < 0) throw fallo_('Esa marca no existe.');
    if (!siHay_('Sugerencias').concat(siHay_('Avisos')).some(function (r) { return r.id === id; })) throw fallo_('Ese mensaje ya no está.');
    var t = pestana_('Marcas', ['id', 'estado']), x = t.rows.filter(function (r) { return r.id === id; })[0];
    t.sheet.getRange(x ? x.row : t.rows.length + 2, 1, 1, 2).setNumberFormat('@').setValues([[id, e]]);
  },
  // Contestar a una sugerencia o a un aviso. Le sale a esa persona en Hoy hasta que la lee. Si se escribe otra vez, sustituye a la anterior
  contestar: function (d) {
    soloDev_(d); var id = String(d.id), s = String(d.texto || '').trim().slice(0, SUG_LETRAS); if (s.length < 2) throw fallo_('Escribe primero la respuesta.');
    var o = siHay_('Sugerencias').concat(siHay_('Avisos')).filter(function (r) { return r.id === id; })[0]; if (!o) throw fallo_('Ese mensaje ya no está.');
    if (!buscar_(tabla_('Usuarios'), o.user)) throw fallo_('Esa persona ya no tiene cuenta.');
    var t = pestana_('Contestaciones', ['id', 'user', 'fecha', 'texto', 'leido']), x = t.rows.filter(function (r) { return r.id === id; })[0];
    t.sheet.getRange(x ? x.row : t.rows.length + 2, 1, 1, 5).setNumberFormat('@').setValues([[id, o.user, new Date().toISOString(), plano_(s), '']]);
    ACCIONES.marcar({ token: d.token, id: id, estado: 'hecho' });
  },
  respLeida: function (d) {
    var user = conSesion_(d).user, x = siHay_('Contestaciones').filter(function (r) { return r.id === String(d.id) && r.user === user; })[0];
    if (x && !x.leido) x.sheet.getRange(x.row, 1, 1, 5).setNumberFormat('@').setValues([[x.id, x.user, x.fecha, plano_(x.texto), new Date().toISOString()]]);
  },
  sugVista: function (d) { ACCIONES.marcar({ token: d.token, id: d.id, estado: Number(d.v) ? 'hecho' : '' }); }, // la usa la web de antes
  // Amigos. Las tres devuelven tu código y tu lista. El código se crea la primera vez que se mira
  amigos: function (d) { return amigosDe_(conSesion_(d).user); },
  amigoNuevo: function (d) {
    var yo = conSesion_(d).user, c = limpio_(d.code).replace(/^AMIGO/, ''), x = codigos_().rows.filter(function (r) { return r.code === c; })[0];
    if (!x) throw fallo_('Ese código no existe o ya no vale. Pide que te manden el de ahora.');
    if (x.user === yo) throw fallo_('Ese es tu código. Mándaselo a otra persona.');
    var t = parejas_(), ya = t.rows.some(function (r) { return (r.a === yo && r.b === x.user) || (r.b === yo && r.a === x.user); });
    if (!ya) t.sheet.appendRow([yo, x.user, new Date().toISOString()]);
    var out = amigosDe_(yo); out.con = x.user; out.ya = ya; return out;
  },
  // Se quita para los dos, y tu código cambia para que no pueda volver con el de antes
  amigoQuitar: function (d) {
    var yo = conSesion_(d).user, otro = usuario_(d.user);
    if (borrar_(parejas_(), function (r) { return (r.a === yo && r.b === otro) || (r.b === yo && r.a === otro); })) borrar_(codigos_(), function (r) { return r.user === yo; });
    return amigosDe_(yo);
  },
  // Código de recuperación nuevo, con la contraseña. El anterior deja de valer
  newCode: function (d) {
    var s = conSesion_(d), r = comprobar_(s.user, function (r) { return r.pass === huella_(clave_(d.key), r.salt); }), code = nuevoRec_(r);
    escribir_(r); return { recovery: code };
  },
  logout: function (d) { cerrar_(function (s) { return s.token === huella_(String(d.token), 'sesion'); }); },

  // Recuperar con el código que se dio al crear la cuenta
  recover: function (d) {
    var r = comprobar_(d.user, function (r) { return r.rec === huella_(limpio_(d.code), r.salt); });
    return cambiarClave_(r, d.key);
  },
  // Pedir un código por correo. Responde igual exista o no la cuenta o el correo
  emailCode: function (d) {
    var r = buscar_(tabla_('Usuarios'), usuario_(d.user));
    if (r && r.email && Number(r.lock) < Date.now() && cupo_(r)) {
      var c = seis_(); r.rcode = huella_(c, r.salt); r.rexp = Date.now() + CODIGO_MIN * 6e4; r.rtries = 0; escribir_(r);
      correo_(r.email, 'Código para recuperar tu cuenta', c);
    }
  },
  recoverEmail: function (d) {
    var r = buscar_(tabla_('Usuarios'), usuario_(d.user));
    if (!r || !gastar_(r, 'r', d.code)) throw fallo_('El código no es correcto o ha caducado.');
    return cambiarClave_(r, d.key);
  },

  // El correo solo sirve para recuperar cuando se confirma con un código
  setEmail: function (d) {
    var s = conSesion_(d), r = comprobar_(s.user, function (r) { return r.pass === huella_(clave_(d.key), r.salt); }), m = String(d.email || '').trim();
    if (!m) { r.email = r.pmail = r.mcode = r.rcode = ''; escribir_(r); return { email: '' }; }
    if (m.length > 120 || !/^[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(m)) throw fallo_('Ese correo no parece válido.');
    if (!cupo_(r)) throw fallo_('Has pedido demasiados códigos hoy. Prueba mañana.');
    var c = seis_(); r.pmail = m; r.mcode = huella_(c, r.salt); r.mexp = Date.now() + CODIGO_MIN * 6e4; r.mtries = 0; escribir_(r);
    correo_(m, 'Confirma tu correo', c);
  },
  confirmEmail: function (d) {
    var r = conSesion_(d);
    if (!gastar_(r, 'm', d.code)) throw fallo_('El código no es correcto o ha caducado.');
    r.email = r.pmail; r.pmail = ''; escribir_(r); return { email: oculto_(r.email) };
  },
  deleteAccount: function (d) {
    var s = conSesion_(d), r = comprobar_(s.user, function (r) { return r.pass === huella_(clave_(d.key), r.salt); });
    cerrar_(function (x) { return x.user === r.user; }); retos_(true).rows.filter(function (x) { return x.user === r.user; }).reverse().forEach(function (x) { x.sheet.deleteRow(x.row); });
    borrar_(parejas_(), function (x) { return x.a === r.user || x.b === r.user; }); borrar_(codigos_(), function (x) { return x.user === r.user; }); siHay_('Sugerencias').concat(siHay_('Contestaciones')).concat(siHay_('Avisos')).filter(function (x) { return x.user === r.user; }).reverse().forEach(function (x) { x.sheet.deleteRow(x.row); }); r.sheet.deleteRow(r.row);
  }
};

/* ---------- seguridad ---------- */
function comprobar_(user, bien) {
  var r = buscar_(tabla_('Usuarios'), usuario_(user));
  if (!r) throw fallo_(GENERICO);
  if (Number(r.lock) > Date.now()) throw fallo_('Demasiados intentos. Espera ' + BLOQUEO_MIN + ' minutos y prueba otra vez.');
  if (!bien(r)) {
    r.fails = Number(r.fails) + 1; if (r.fails >= MAX_FALLOS) { r.fails = 0; r.lock = Date.now() + BLOQUEO_MIN * 6e4; }
    escribir_(r); throw fallo_(GENERICO);
  }
  if (Number(r.fails)) { r.fails = 0; escribir_(r); }
  return r;
}
// Código de 6 cifras: caduca, tiene intentos contados y solo vale una vez. k: 'r' recuperar, 'm' confirmar correo
function gastar_(r, k, code) {
  if (!r[k + 'code'] || Number(r[k + 'exp']) < Date.now()) return false;
  var ok = r[k + 'code'] === huella_(String(code || '').replace(/\D/g, ''), r.salt);
  r[k + 'tries'] = Number(r[k + 'tries']) + 1;
  if (ok || r[k + 'tries'] >= CODIGO_INTENTOS) r[k + 'code'] = '';
  escribir_(r); return ok;
}
function cambiarClave_(r, key) {
  r.pass = huella_(clave_(key), r.salt); r.fails = 0; r.lock = 0; r.rcode = '';
  var code = nuevoRec_(r); escribir_(r);
  cerrar_(function (s) { return s.user === r.user; });
  return { token: sesion_(r.user), user: r.user, recovery: code };
}
function cupo_(r) {
  var hoy = new Date().toISOString().slice(0, 10); if (r.sday !== hoy) { r.sday = hoy; r.sn = 0; }
  if (Number(r.sn) >= CORREOS_DIA) return false; r.sn = Number(r.sn) + 1; return true;
}
function nuevoRec_(r) {
  var c = letras_(16);
  r.rec = huella_(c, r.salt); return c.match(/.{4}/g).join('-');
}
// Hasta 32 letras y números al azar, sin los que se confunden (I, O, 0, 1)
function letras_(n) {
  var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, azar_() + azar_()), c = '';
  for (var i = 0; i < n; i++) c += abc[(b[i] + 256) % 32];
  return c;
}
function seis_() {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, azar_() + azar_()), n = 0;
  for (var i = 0; i < 6; i++) n = n * 256 + (b[i] + 256) % 256;
  return ('00000' + n % 1000000).slice(-6);
}
function azar_() { return Utilities.getUuid().replace(/-/g, ''); }
function huella_(v, salt) {
  var k = PropertiesService.getScriptProperties().getProperty('PEPPER'); if (!k) throw new Error('Falta ejecutar preparar()');
  return Utilities.base64Encode(Utilities.computeHmacSha256Signature(salt + ':' + v, k));
}
function sesion_(user) {
  var t = azar_() + azar_(); cerrar_(function (s) { return Number(s.exp) < Date.now(); });
  tabla_('Sesiones').sheet.appendRow([huella_(t, 'sesion'), user, String(Date.now() + SESION_DIAS * 864e5)]); return t;
}
function conSesion_(d) {
  var h = huella_(String(d.token || ''), 'sesion'), s = tabla_('Sesiones').rows.filter(function (s) { return s.token === h && Number(s.exp) > Date.now(); })[0];
  var r = s && buscar_(tabla_('Usuarios'), s.user);
  if (!r) { var e = fallo_('Tu sesión ha caducado. Entra otra vez.'); e.code = 'sesion'; throw e; }
  return r;
}
function cerrar_(cual) { var t = tabla_('Sesiones'); t.rows.filter(cual).reverse().forEach(function (s) { t.sheet.deleteRow(s.row); }); }

/* ---------- rankings de la semana y de la racha ----------
   Cada semana (número de lunes desde 1970, hora de Madrid) se premia una cosa, en este orden. La app usa la misma cuenta en liga.js.
   Sale todo del progreso guardado: no hay hoja aparte ni nada que cerrar el domingo. Solo se mandan números, nunca qué ha hecho cada uno */
var LIGA = ['currante', 'fino', 'dicc', 'cate', 'oreja'], LIGA_1 = 2974;
function premio_(w) { return LIGA[(((w - LIGA_1) % 5) + 5) % 5]; }
function diaDe_(s) { var x = String(s).split('-'); return Math.floor(Date.UTC(x[0], x[1] - 1, x[2]) / 864e5); }
function cuenta_(p, w, hoy) {
  // Puntos: cada ejercicio vale de 1 a 3.
  var c = function (s, k) { var o = obj_(obj_(obj_(p.liga)[s])[k]), t = 0; if (s === LIGA_1 && k === 'a') return deAntes_(p, o); Object.keys(o).slice(0, 5000).forEach(function (i) { t += Math.max(1, Math.min(3, Math.floor(o[i]) || 1)); }); return t; }, son = {}, racha = 0, a = c(w, 'a');
  Object.keys(obj_(p.days)).forEach(function (k) { var d = diaDe_(k); if (d <= hoy) son[d] = 1; });
  for (var i = son[hoy] ? hoy : hoy - 1; son[i]; i--) racha++;
  var n = { currante: a, oreja: c(w, 'o'), fino: fino_(obj_(obj_(p.liga)[w])), dicc: c(w, 'v'), cate: c(w, 'g') }[premio_(w)];
  return { n: n, a: a, racha: racha };
}
/* Los primeros días de la primera semana, antes de que la app apuntara puntos. Es la misma cuenta que antes() en liga.js, para quien todavía no ha abierto la versión nueva.
   Solo lee. ANTES dice qué ejercicios no valen 1. Se puede borrar todo esto a partir del 11 de enero de 2027 */
var ANTES = 'H4sIAAAAAAAC/+Vd23LbOBL9l+Q1qrJIypPM31AgKCHiBeHFdGZr/31xISURpxuW5Klae+ZhRuXT6AOg0WxcCHb+82W/3eTFTykG9SL7zdcvf/7ny/bpy5/Jty/brf9Jv/yZmp+d+0m8LPGyJPE/qf/JfJG55LP/+cP/fPc/P9xP+uR/tv7Hs6SeJc38j2dJPUvqWVLD8mR+frif7Mn/GJan/35zPZFdq0fZDe2m9l2hREMoqn6Nqso71FkEoNGomqjCoVC2G5Sozrb1Xd76Lm+za9tuf3gzgolTb+L0ZhMn3sSJN3HiTZx6E6fexKk38ZM38ZM38dNsYt/yPWGSPWENkXe5GCQWPgtQo8+J0gaEklXeSyzqUCyraoLWoVC2Faoh+rfgWL6mOuhQoqw2PaefqNQ/UcmHHXXb+i7vqb46HHvbFGpQbZNXn7K3YzPk+0qum+6pttl10z9ozBNjrSviEfFwOFplXqtK4VOy4FB+HMZOfr5xraq8Jh7vGR4AlgeytIPD0nVbrHz9yhjZR7aJzvth3erkQ7f62xfz/2Ruu+wKVeCcu+DhGOkq/41e7lEo20nd9i6G9WQY+NCeblrfy2aIPaJ/9yojodqfUu1/Itu/brgZwtKsP+cOUJH3I7nkj4tL+vab9R1G32tZ6G6/RlkQwWaGidI94ZnbcJ76LEv0TpaVfL1tacT2JH2wJwnVk5TqyRPZk6UL1duLuw+9su+kc6uoT33sIWg1RncHhs9Pn1djAUU9CmWlXcxer2jJTdtHDkom5BQYjjwadndQstbtplL7jlC5FoJml+/znzgbL3hYfuylsXa7tuYnCPEvKv8pcSs0w2Evp7YrNuY/syU8d/TqACX70M+V63bqOvK6qb7mtgOpFy8dtPiewQWDFwwuGbyk8W1+trXpvG/8udC3L34w/Vj+ca22f0xNPKZWPKYmH1MrH1JLbrXkWWF/r4K4V6G4V0Heq1Dep9B5/7+p5P7mkuLmksXNJeXNJctbS97wrJ2L7m8vKm4vWtxeVN5etLy56HPuA/i8LvKx2QdV938/c+2WacJq7O/WEHdrFHdryLs1yjs1evpJOUv3UamISouoVEalZUx6u4f3t3t4H/Xwc6HilkLylkLl24UmPzqXMmd8z+CCwQsGlwxeIp5s8lIJs6wO1lMXfAjwfVvkUNiBYUmR11o1Byi84Fi+OYxdS5T3OJYfe7fnI8/PPu4S1rRcNvmm1cTLjrUMetyKo0QNh2JZ+2qg27RNpRpKaSVG7aaXP9ue0JsFlEZbUR1aBITGQJcfiNKFLEZhN4BwGgjvQz/Wzt40XeWb3P0/7OtFAt01o0I8CzMclpbN0MkX1Q9YxZUItAxYEhoeJkqPpqUdVd4LQo0yf2mxuEeh7PU7jc9y3phsDsa8+HB5dAC0G5vihvOdj+a/B1U3ea/QG8+CsKvHvNjs5TCcd93vOCH9fx5qmZ60g6yg4x6FXo+yOuDzNMNh6Uqd5CbvP7uBzPRxkl3/KeZg3+I670VLRMoFDweqHou8+YsoP+Nh+cbPx20nFLFUWktD3bY75I36K+96jCrXslBP52bSrKocJ+yLBHX6/jOuntwr0/ULqvVp/yeYN5bm28WOasZ27D/d1KePXd6fT+M/2/uWhHrD/Alf4K1GpFO17PKNUER0WwnDUPBrNFFClWoVyD/nfNTZ90XC3puhYuhaOoD0kFctoeRgLF19zvtktum67QZZkHupeZSf/+ZRTqhRTqlRfiJHeWn52JgnVvbEKC2ScKD6dtOP4viZrtnMDR+F7IlN+IKHHTWLUlm2DXrwWQAaSjZmGfJrlD8xZKyEoeZoAka12f+OXc75DPFi7MxuTShi5XSRhH1/kUI1xLgsOJbv9nbK78PTi88XXt1r1k1eqwPV/2shGEGZyTanlDwelp9UfyTn5Q+7KBLbTS6Oub3Gse7ltWAIBY0URQuGWUlCnX3X1oTCDIelhTIblQJKzzCUNpFi+EwzmnFP79bZ/DrEK2S+2sxXm/lqs+/nkRJtDduzCwxW+aQXqh82TvNiYl94u34lQROZCaGSOaWzSEKdwgTMQqHGglPlu004wV0LQg1ZVUr36t8waLJuBbE0WknAPLW9FZkTGh6H8s1mX+WNwBG4SEKdg9mvt9ioGQ5LH2VxsG+H/vnjpcyT1PWKWBP88/pa5/YEqjGBAJdaKB5AbASSUvM4lL/+GGBLfT3y0TY3K3smEXvan8tyozGzlZmSlH0PevYjuOH2j/Cj84cHwn40Yb/fU7qS/4JHZz6m/TfMYFpWSowVTkdnwQACu6kiIspZABptZRZygqhjEYQa/bj/OTZifdPgHzsGg71i3OUV2OcsCO0zVoP9mvNohKB0LQv1XkZZDagyw0Hp8/1X9m6NuNyFfaOMuKFMcUMZeUOZ8oYyB+jpERAFyE9AToBUgNSANIC0gGhAfgHSBUjHjVd4C9ZF9ovW/iEt8ZBW8ZCWfEirfEQrufnWo+NIHEdy1t6/S1u8S7t4l7Z8l3b5Hu30XTZP32Xz9F02T99l8/RdNk/fZfPsfPszdWqpU0udWurUUqeWnhX29yqIexWKexXkvQrlfQr8vV4Rvdcrovd6RfRer4je6xXRe71eelikZ+QIiALkJyAnQKoQ2d7xHYW48SZxoCDuVSjuVZD3KpT3KUxfN3lgOAPtERIIFQhJhEqA8mBtcHXX+YwIQApAJCDlNXLc2AQBT9tN8FxdyZKILI3IsohsF5E9R2R/RGTfI7IfvGz7FJFF7LKN2GXL2SWJ2DqJ2DqJ2DqJ2DqJ2DqJ2DqJ2DqJ2DqJ2DqJ2DqJ2DqJ2DrhbS0ifi0ifi0ifi0ifi0ifi0ifi0ifi0ifi0ifi0ifi0ifi0ifi1Yv243eTUc2/Fw3IxWeoH7Td+2jf0FAQCTrCoUmKfJDOLrV/gOY5YlnCyJ6CURPWm/kZCbtgwbMgtCtGy7EBSRNotImwvZazWEbPJFNhvSvKbqTWnfEUFjD8or5UMgUI3NTyUR9d/7Di1KfJugCtX0g8wLFFRyMP7QNmEltb1PAuPbtBPVzrYRob7prKyg6e3kvosJ26071XYU3L6own7EjVXaK0tdUcm+xz71CtvTO69t2gGrMSKigj4sZso0px7VB/vFSlvbpCJrwdi45gFor0WvwekoOwnGno6qgpJqMMOyeVFyClpyvZhfrgBdMgi8sf52e5XU7czT8zfZEt1e9sI+x34fZCTZty9PRvRsflL/k3lw53+e/Y8h35mf7/7nhytp25j5Nma+jZk/anz2Z/o7f+K48+8y7I9lubTBPLMFRrdFmMSEaUyYxYS7mPA5JvwjJvweE/6ICM2sERHGLLSNWWgbs9A2ZqFtzELbmIW2vIUScLjMO1zmHe6Zcrhn73CZd7jMO9wz5XBZzOHMz/crv0tifpfE/C6J+V0S87sk5ndJzO+SmN8lMb9LYn6XxPwuifldEvO7JOZ3SczvkpjfJTG/S+J+t2UtJLaPOGW2ioLZKgo+U06ZUU6ZXdrAe6OIRUERi4IiFgVFLAqKWBQUsSgoYlFQxKKgiEVBEYuCIhYFRSwKilgUFLEoKGJRUHBR8NZjtOtp3KgdFrXkG3EhMwkTCL59mOlfUZ+vA6qu2+Sd6qVfhTxdQ+FZ6UqmvcIafA3AKT+FxBbiiJ1MExwh8T5g3XOUe+DbE2R5F9LlHUtoRBoJCNIBSAeedCBIByS1eWNDWouxxE6oKRokP6gm5DYQS21lmuBA4qYIeZuCpTUijQRICublrUsYF22rwkYqto0Km6iwhQq6rfhuK6Lbiui22RmGpAM7+lakkQBIKynDplqIo3UyTXAgcTuFvGb3ydEakUYCIDXbrFPAaiGO1sk0wUEQgxm6iBk6ygwdZYbO7JhD4vP1QYLYyjTBgcRtXoi8Dx+FBWYrWOSa4YOKRlWFprEQV4GTaYIDibsw5hiEpe0w4lgMScEkFuJpCVM4EIh/h7S/WdLfSPk7JMSxiwwbNWLUYIl8EMeQdVg+LSJorUwTHEB8bNtwoeAxjtoLNUUD5BU8JA7iqCviIfFgSAxTZmTCpKZLarIULQxcyw9cSwxcSwycCR46YLUQR+tkmuAA4jFs7Mi2dcSmjtDSQubVmtEiDKUTaSQAUhWMvwE4SgVjb6GQsA34Wo6uBbYWyLo8mMsswhFakUYCJJV5HbIaiKW1Mk1wILFqTiGxgVhiK9MEB0H8IoH4RfLEL5IgfoEnCtbL/HKZWC0Ti+UyrwIftQhD6UQaCYAUlgglv0IoiQVCSawPDFYBacWTVgQptlQdjoFFHcTROpkmOJA4XNeW/Lq2JNa1JbGuLRW0lW8p0U5spVmPBowG4SitSCMBksIcVUbmqJKao0pqjiqr3yHtb5b0N1LCwqJsO9jQeIyj9UJN0RDksgfzepCnd1JNMhEVHML9ncd4+gPu8maUIIcYNoMReiKOLXBYgZmC/wr5HcbRe6GmaEJysAtvFMIihDnQFhFDUFagTHAIZt4DN/MeYOY9wMx76CDiOIij7IiY40EgDrenFmFpcXvqsID0mIchwiIMqRNpJEDScJAswpLiIDksJIVzryN/7nUkzr2OxLnXURVhSw3CkVqRRgIkHULOgaUckBGc/tiG21mLcJQtbmYdFpKOXdhMg3CkVqSRICQ9wZbgxO8ITsSG4ETsB04NrDgcxNE2xJrDg0AcjpRFWFocK4cBafiYWoQlxcfUYQFplQczrgEYSivRoA2EMg9cyiIcpRVpJCBIGyBteNKGIG0IUg2kmifVBKkmSDtsahdpa0c1tqNaG8Y+B/HEGP08CMQNDFjDD1hDDFhDDNgQcg4s5YCM4PyVCjuv2K4r7LjCbuO+oIrsCypqX1BR+4IKzoYq/mSoIs6FKuJUqIYXSDX//qgmXh/VxNujGp6qmn+qauKpqomnqpbh0FuEJcXBd1hIqnqMKzPIUc9STTIRFQxoYg/yFQyUoWcYKxibQnZG2GA/LiK+sqsyOsIdVty+yA6P/haUqe4s1jQZVQkuoxY0Ugm1nDrjRCWw3ZrBSBXEdmuBiQrQCxY0UgXlB2ecquQIK+4zHKvmSKy9L4KgIh3O7Jqd2TXO7BpndnuFMbCNgzhSJ9MEBxCHx7KaPZbVeCyr8Vj21xguvyzCUDqRRoKQtIMA1PHRpyNCT0fEnQ62CR2/TeiIbUJHbBPwNVvkLRv1ko16x4Z3IyJXI6ibEdTFiG4MJiADcJQjTD8WCgj70Ol71ul7dPoenR4CDh9siEBDBBkDnYDxxFOeCM4TkoZnvBZhSfGM12FAGs5UPb8w7ImFYU8sDPtwddCzi4Me1wY9Lg16OYWEE0s4ISHEzf4IU4CDONIjEfw9CMQwQ/aR6bGn5saemhj7o2qgxfYfCuCIrUwTHEjctuFwWYgltjJNcBDEE/BOPO1EsBIDhy97PMYSU697ZhTIR7DEyBtiJOyA81QPgbrnA3VPBOqeCNQ9GiFiAsoAVPfDCbVn59Mep9MeZ1OzCg8PdBzEkVbEkY4HgRimVAexxMSk6sGQuMYgW0eibE2F2ZqKs/As8I8C8SQQD4KGm0EO4kg1cTPIg0gcvvZzEE+ML/48iMRgWx2xraZsqynbapzEdGQW09Q0pql5TCtssYq0WFEtVlSLw9uHFuFpG4K1IUgHIB140oEgxUdYV8haRWgrireiiFsFtjUQS2xlmuBAYlzEe4ylphbyM4rkGM51ZOU9CzVFA+R4bBA7LiCPCcjjAfspXWjrgb/D4mWa4EBiJcIgZCGW2Mo0wUEQg5mHiJUHysgDaWOcOYfI1DlQc+dATZ4DbvM8xlJTW70ZJchPBPkpRn4iyYkl64RL1imyZJ2oJetELVknuOfioAjxQBEPBDGsK6bIumKi1hUTta6YcIqaIlPURE1REzVFTaoOeVXN0qoaWVVNkMJDMkUekol6SCbiIcHzscjZGHUuRp2JmfgR3tR0EEfrZJrgIIg74O142o5g7ZA0dISB94OBcIOB8ILhCMHHQRztkQg+HgRiOGuMnTOSZ4zk+aIBx/Dyp8d46hEvgM5oSI4T9RCZpwdqmh6oWdodlIfXMmaQIV+kmmQiKyCm6zeP+Pnzff5w30nwkTzDsaqoh/MiwIrQZhGDUdZCU2m8f+AxjlhTdxBmFMjhqMlBLDVx3OTBgBi/5Yp8ykV9yUV9yIXzbGSapWZZapKd8JXxFHllPFGvjCfqlTHOsZEplpphqQl2CodrYgdrwqGaiIEKN1ITu4+acBs14S5qgvtXE3/9aiJuX03E5SubBQHvVC8oSz6LNU1GVULEpDMcqYaMSBdBWBHugabIFmiidkATtQEyYPjFl4N4Yvzmy4NXxKfzZ8+p/+w59Z89p/6z59R/9pz6z55T/9lz6j97Tv1nz+m3OakEmabiKq3z1b+F4bm2nmv7/ZyJNl0ygiWeK5k/kn0kH2265BXDf8QqjeS7Xv8jVqnPd50u2ckyz5V5rsxzZfPnu28krJ1TYadLjrOd59p5rp3n2nmuXbZ8BbxKs+m+1X1yw3ZcMvvaP6vl0+DMGTBzXc9cozNXXea4Mlc0npb2rZS0b6WjfSsV7VtpaN9KQbtOP7tOPbtOO7tOObtON7tONbtOM7tOMbtOL7tOLbtOK7tOKVt97Vd/Dau/xtVfL6u/ptVfr9d/beeUikSqPCvbR2QiIisiMhmRlRHZISI7cjK5zkfzTOWj2fmQ9OxD0m6VHmTOxLBbpQeZMzE8r/LRPM+ZGJZar5KS7HytO1/r7n217nytu1Wtz3Ot11knbq91R9W6i9S6u9Rax/+99xZTDNydRqC7K7uBU3A+HSYWdpI9KxGspGAlkpWUjKS/stfW/zOG2/kvb76tt9/We/PWU2w9x9YH7q2P3NsfV1ZPPFcyj8QMeq4kiyTFJGcDPtEqn2SVT7DKJ1flE6vySVXXCVXXyVTXiVTXSVTXCVTXyVPvSpx6V9LUuxKm3pUs9a5EqXclSR3ufeCmB/KPnNOIrZOjrhOjrpOirhOirpOhrhOhTom91nB7j1/pNYyT7FmJYCUFK5GspGQlB1ZyZCWKkzycUP314WTqrw8nUn99OIn668MJ1F8fTp7+mhwe1jw+rKke1Xw4zfvrwyneXx9O7/76cGr314fTur8+nNL9NX3YE9KHPSF9zBP++z9jpU49b6EAAA==', antes_ = null;
function deAntes_(p, a) {
  if (!antes_) antes_ = JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(ANTES), 'application/x-gzip')).getDataAsString());
  var vale = function (id) { var m = /^(.*?)(\d+)(\D*)$/.exec(id), v = m ? obj_(antes_[m[1] + '#' + m[3]])[m[2]] : obj_(antes_[id])['']; return v === undefined ? 1 : v; };
  var out = {}, t = 0, z = obj_(obj_(p.liga)[LIGA_1]).z, voc = obj_(p.voc), rev = obj_(p.review), sem = obj_(p.semana), hueco = function (id) { var m = /^(.*)-(\d+)$/.exec(id); return m ? m[1] + '#' + (m[2] - 1) : ''; };
  Object.keys(a).slice(0, 5000).forEach(function (k) { var x = k.split('#'), v = Math.max(1, Math.min(3, Math.floor(a[k]) || 1)); if (!z && v === 1) v = x.length > 1 ? Math.min(2, vale(x[0] + '-' + (Number(x[1]) + 1)) || 1) : voc[k] ? 2 : vale(k) || 1; out[k] = v; });
  Object.keys(sem).forEach(function (id) {
    var x = sem[id], r = rev[id]; if (/^lib-/.test(id) || !Array.isArray(x) || !(x[0] >= 1798412400 && x[0] < 1798540200) || !x[1] || (r && r.step === 0 && Math.abs(r.at / 1e3 - x[0]) < 2)) return;
    var v = /^mc-/.test(id) ? 3 : vale(id); if (v === 1 && voc[id]) v = 2; if (!v || out[hueco(id)]) return;
    for (var i = 0, s = 0; out[id + '#' + i]; i++) { s += out[id + '#' + i]; delete out[id + '#' + i]; } out[id] = Math.max(out[id] || 0, s, v);
  });
  Object.keys(out).forEach(function (k) { t += out[k]; }); return t;
}
// De lo hecho en la semana, qué parte salió bien a la primera, de 0 a 100. Con menos de 50 preguntas no cuenta
function fino_(s) {
  var a = obj_(s.a), f = obj_(s.f), k = Object.keys(a), bien = k.filter(function (x) { return !f[x]; }).length, todo = bien + Object.keys(f).length;
  return todo < 50 ? 0 : Math.round(bien / todo * 100);
}
function liga_(yo) {
  var hoy = diaDe_(Utilities.formatDate(new Date(), 'Europe/Madrid', 'yyyy-MM-dd')), w = Math.floor((hoy + 3) / 7), son = {}, ant = [];
  siHay_('Amigos').forEach(function (r) { if (r.a === yo) son['_' + r.b] = 1; if (r.b === yo) son['_' + r.a] = 1; });
  var gente = tabla_('Usuarios').rows.map(function (r) {
    var p = leer_(r), x = cuenta_(p, w, hoy), y = w > LIGA_1 ? cuenta_(p, w - 1, hoy) : { n: 0 };
    if (y.n > 0) ant.push({ user: r.user, n: y.n, a: y.a });
    return { user: r.user, logros: Number(r.logros) || 0, cat: Number(r.cat) || 0, n: x.n, a: x.a, racha: x.racha, yo: r.user === yo, am: !!son['_' + r.user] };
  });
  ant.sort(function (a, b) { return b.n - a.n || b.a - a.a; });
  return { w: w, gente: gente, antes: { premio: premio_(w - 1), n: ant.length ? ant[0].n : 0, gana: ant.filter(function (x) { return x.n === ant[0].n && x.a === ant[0].a; }).map(function (x) { return x.user; }) } };
}

/* ---------- panel ---------- */
function soloDev_(d) { if (conSesion_(d).user !== DEV) throw fallo_('Esto no es para tu cuenta.'); }
// Cómo está cada mensaje del buzón: '', 'hecho' o 'descartado'. Las sugerencias leídas antes de haber marcas cuentan como hechas
function marcas_() { var o = {}; siHay_('Marcas').forEach(function (r) { o['_' + r.id] = r.estado; }); return function (x) { var e = o['_' + x.id]; return e === undefined ? (x.vista ? 'hecho' : '') : e; }; }
// Filas de una pestaña que quizá no exista todavía. No la crea
function siHay_(name) { var ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('HOJA')); return ss.getSheetByName(name) ? tabla_(name).rows : []; }
// El progreso guardado de una persona, o vacío si no se entiende
function leer_(r) { try { return obj_(JSON.parse(COLS.slice(-TROZOS).map(function (c) { return r[c].slice(1); }).join('') || '{}')); } catch (e) { console.error(e); return {}; } }
function obj_(v) { return v && typeof v === 'object' ? v : {}; }
// De todo el progreso, solo cuentas, votos y lo que se contesta para el panel. Nada de lo escrito en los ejercicios. Lo que llega del móvil se comprueba
function resumen_(r, p, hoy, sem) {
  var n = function (v) { return Math.max(0, Math.min(99999, Math.floor(Number(v)) || 0)); }, ts = function (v) { return Math.min(Date.now(), Math.max(0, Number(v) || 0)); };
  var num = function (o) { return Object.keys(obj_(o)).map(function (k) { var x = k.split('-'); return Math.floor(Date.UTC(x[0], x[1] - 1, x[2]) / 864e5); }).filter(function (x) { return x > 0 && x <= hoy + 1; }); };
  var SEC = /^[a-z]{2,12}(\.(B1|B2|C1)(:[\w-]{1,40})?)?$/, NIV = ['B1', 'B2', 'C1'];
  var cuentas = function (o, desde, hasta) {
    var out = {}; Object.keys(obj_(o)).forEach(function (w) {
      if (!(Number(w) > desde && Number(w) <= hasta)) return; var x = {};
      Object.keys(obj_(o[w])).slice(0, 400).forEach(function (k) { var v = o[w][k]; if ((SEC.test(k) || /^t_[a-z]{2,12}$/.test(k)) && Array.isArray(v)) x[k] = v.slice(0, 2).map(n); }); out[Number(w)] = x;
    }); return out;
  };
  var dias = num(p.days), dest = {}, votos = {}, deja = [], perfil = {}, semanal = {}, pf = obj_(p.perfil), q = obj_(p.semanal), v = obj_(p.votos), d = obj_(p.deja);
  ['grammar', 'vocab', 'reading', 'listening', 'writing', 'speaking'].forEach(function (k) { var x = n(obj_(obj_(p.dest)[k]).n); if (x) dest[k] = x; });
  Object.keys(v).slice(0, 200).forEach(function (k) { var x = v[k]; if (/^[a-z]{2,12}(:[\w-]{1,40})?$/.test(k) && Array.isArray(x) && Math.abs(x[1]) === 1) votos[k] = [ts(x[0]), Number(x[1]), NIV.indexOf(x[2]) < 0 ? '' : x[2]]; });
  Object.keys(d).slice(0, 60).forEach(function (k) { var x = d[k]; if (Array.isArray(x) && x.length === 4 && SEC.test(String(x[1])) && n(x[2]) && n(x[3])) deja.push([ts(x[0]), String(x[1]), n(x[2]), n(x[3])]); });
  [['para', ['trabajo', 'examen', 'viajes', 'gusto']], ['edad', ['a', 'b', 'c', 'd', 'e']], ['por', ['amigo', 'redes', 'otro']]].forEach(function (x) { if (x[1].indexOf(pf[x[0]]) >= 0) perfil[x[0]] = pf[x[0]]; });
  Object.keys(q).forEach(function (w) { var x = q[w]; if (Number(w) > sem - 12 && Number(w) <= sem + 1 && Array.isArray(x) && (typeof x[2] === 'string' || typeof x[2] === 'number')) semanal[Number(w)] = [n(x[1]), typeof x[2] === 'number' ? Math.min(10, n(x[2])) : x[2].slice(0, SUG_LETRAS)]; });
  var lv = [obj_(p.nivel).level, obj_(p.cinco).lv, p.vlevel].filter(function (x) { return ['A2', 'B1', 'B2', 'C1'].indexOf(x) >= 0; })[0] || '', uno = Array.isArray(p.uno) && /^[a-z]{2,12}$/.test(String(p.uno[1])) ? String(p.uno[1]) : '';
  return { user: r.user, alta: new Date(r.created).getTime() || 0, t: ts(p.t), ult: Math.max.apply(null, [0].concat(dias, num(p.entra))), total: dias.length, dias: dias.filter(function (x) { return x > hoy - 84; }), logros: Number(r.logros) || 0, nivel: lv, dest: dest,
    uso: cuentas(p.uso, sem - 12, sem + 1), dia: cuentas(p.dia, hoy - 16, hoy + 1), votos: votos, deja: deja, uno: uno, perfil: perfil, sem: semanal };
}
// Por pregunta: cuánta gente la ha visto y cuánta la ha fallado alguna vez, y aparte la cuenta DEV. Sale de lo que la app ya guardaba para repasar. Sin las palabras propias
function fallos_(l) {
  var q = {}, mal = function (p, id) { var x = Object.prototype.hasOwnProperty.call(obj_(p.review), id) && obj_(p.review[id]); return !!x && !(x.step === 0 && x.due === null); }; // step 0 sin fecha: «la mía también valía»
  l.forEach(function (x) { Object.keys(obj_(x.p.review)).forEach(function (id) { if (/^[\w.-]{2,60}$/.test(id) && !/^lib-|^__/.test(id) && mal(x.p, id)) q[id] = [0, 0, 0, 0]; }); });
  Object.keys(q).forEach(function (id) {
    var base = id.replace(/-(\d+|r)$/, ''); l.forEach(function (x) { var i = x.user === DEV ? 2 : 0, u = obj_(x.p.used), f = mal(x.p, id); if (f || u[id] || u[base]) q[id][i]++; if (f) q[id][i + 1]++; });
    if (q[id][1] + q[id][3] < 2) delete q[id];
  });
  var out = {}; Object.keys(q).sort(function (a, b) { return q[b][1] - q[a][1] || q[b][3] - q[a][3] || q[a][0] - q[b][0]; }).slice(0, 150).forEach(function (id) { out[id] = q[id]; }); return out;
}
// A qué hora se usa la app, en segundos y entre todos: { d7, w4, w12 }, cada uno { hora: [los demás, DEV] }. No se manda la de cada persona
function horas_(l, hoy, sem) {
  var suma = function (campo, desde) {
    var o = {}; l.forEach(function (x) { var c = obj_(x.p[campo]); Object.keys(c).forEach(function (w) {
      if (!(Number(w) > desde)) return; var d = obj_(c[w]);
      for (var h = 0; h < 24; h++) { var v = Array.isArray(d['h_' + h]) ? Math.max(0, Math.min(3600 * 7, Math.floor(Number(d['h_' + h][0])) || 0)) : 0; if (v) { o[h] = o[h] || [0, 0]; o[h][x.user === DEV ? 1 : 0] += v; } }
    }); }); return o;
  };
  return { d7: suma('dia', hoy - 7), w4: suma('uso', sem - 4), w12: suma('uso', sem - 12) };
}
// Lo hecho desde siempre, según lo que cada cuenta tiene guardado: { 'seccion' o 'seccion:cual': [número de orden de cada persona en users] }
function siempre_(l) {
  var out = {}; l.forEach(function (x, i) {
    var p = x.p, k = function (o) { return Object.keys(obj_(o)); }, n = obj_(p.n), s = {}, pon = function (sec, det) { s[sec] = 1; if (det && /^[\w-]{1,40}$/.test(det)) s[sec + ':' + det] = 1; }, d = obj_(p.dest);
    if (Number(n.cinco)) pon('cinco'); if (Number(n.lios)) pon('calle');
    k(p.fixed).concat(k(p.random), k(p.rounds)).forEach(function (id) { pon('gramatica', id); });
    k(p.exams).forEach(function (id) { pon('examen', id); }); k(p.ears).forEach(function (id) { pon('listening', id); }); k(p.leidas).forEach(function (id) { pon('reading', id); });
    k(p.hecho).forEach(function (id) { var m = /^(?:listening|writing|speaking)\.([\w-]+)\./.exec(id); if (m) pon('calle', m[1]); });
    k(obj_(p.chat).seen).forEach(function (id) { pon('chat', id); }); k(p.retos).forEach(function (id) { pon(/^d\d/.test(id) ? 'retos' : 'amigo'); });
    k(p.mem).forEach(function (id) { if (/^pv-/.test(id)) pon('phrasal'); else if (/^co-/.test(id)) pon('conectores'); else if (/^lib-/.test(id)) pon('libreta'); else pon('vocabulario', id.replace(/-\d+$/, '')); });
    if (k(p.used).some(function (id) { return /^irr-/.test(id); })) pon('irregulares');
    ['writing', 'speaking'].forEach(function (c) { if (Number(obj_(d[c]).n)) pon(c); }); if (obj_(p.nivel).level) pon('nivel');
    Object.keys(s).forEach(function (c) { (out[c] = out[c] || []).push(i); });
  }); return out;
}

/* ---------- datos ---------- */
function tabla_(name) {
  var id = PropertiesService.getScriptProperties().getProperty('HOJA'); if (!id) throw new Error('Falta ejecutar preparar()');
  var sheet = SpreadsheetApp.openById(id).getSheetByName(name), v = sheet.getDataRange().getValues(), h = v[0];
  return { sheet: sheet, rows: v.slice(1).map(function (x, i) { var o = { row: i + 2, sheet: sheet }; h.forEach(function (c, j) { o[c] = String(x[j]); }); return o; }) };
}
function avisos_() {
  var ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('HOJA'));
  if (!ss.getSheetByName('Avisos')) ss.insertSheet('Avisos').appendRow(['id', 'fecha', 'user', 'ejercicio', 'motivo', 'frase', 'respuesta', 'correcta', 'nota']);
  return tabla_('Avisos');
}
// Texto corto que la hoja nunca toma por una fórmula
function plano_(v) { v = texto_(v).slice(0, 400); return /^[=+\-@\t\r]/.test(v) ? "'" + v : v; }
function retos_(crear) {
  var ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('HOJA'));
  if (!ss.getSheetByName('Retos') && !crear) return { rows: [] };
  if (!ss.getSheetByName('Retos')) { var s = ss.insertSheet('Retos'); s.getRange(1, 1, s.getMaxRows(), 5).setNumberFormat('@'); s.appendRow(['dia', 'nivel', 'user', 'hits', 'n']); }
  return tabla_('Retos');
}
// Pestañas «Codigos» (uno por usuario) y «Amigos» (una fila por pareja). Se crean solas
function codigos_() { return pestana_('Codigos', ['user', 'code']); }
function parejas_() { return pestana_('Amigos', ['a', 'b', 'desde']); }
function pestana_(name, cols) {
  var ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('HOJA'));
  if (!ss.getSheetByName(name)) { var s = ss.insertSheet(name); s.getRange(1, 1, s.getMaxRows(), cols.length).setNumberFormat('@'); s.appendRow(cols); }
  return tabla_(name);
}
function borrar_(t, cual) { var l = t.rows.filter(cual); l.reverse().forEach(function (r) { t.sheet.deleteRow(r.row); }); return l.length; }
function amigosDe_(user) {
  var t = codigos_(), c = t.rows.filter(function (r) { return r.user === user; })[0], code = c && c.code, son = {};
  if (!code) { do code = letras_(6); while (t.rows.some(function (r) { return r.code === code; })); t.sheet.appendRow([user, code]); }
  parejas_().rows.forEach(function (r) { if (r.a === user) son[r.b] = 1; if (r.b === user) son[r.a] = 1; });
  var l = tabla_('Usuarios').rows.filter(function (r) { return son[r.user] === 1; }).map(function (r) { return { user: r.user, logros: Number(r.logros) || 0, cat: Number(r.cat) || 0 }; });
  l.sort(function (a, b) { return a.user < b.user ? -1 : 1; });
  return { code: code, list: l };
}
function buscar_(t, user) { return t.rows.filter(function (r) { return r.user === user; })[0]; }
function escribir_(r) { r.sheet.getRange(r.row, 1, 1, COLS.length).setNumberFormat('@').setValues([COLS.map(function (c) { return texto_(r[c]); })]); }
function texto_(v) { return v === undefined || v === null ? '' : String(v); }
function usuario_(u) { u = String(u || '').trim().toLowerCase(); if (!/^[a-z][a-z0-9._-]{2,19}$/.test(u)) throw fallo_('El usuario debe tener de 3 a 20 letras o números, y empezar por letra.'); return u; }
function clave_(k) { k = String(k || ''); if (!/^[0-9a-f]{64}$/.test(k)) throw fallo_(GENERICO); return k; }
function limpio_(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function oculto_(m) { return m ? m.replace(/^(.).*(@.*)$/, '$1•••$2') : ''; }
function correo_(a, asunto, c) { CARTA = { a: a, asunto: 'Paquinglish: ' + asunto.toLowerCase(), texto: 'Tu código es ' + c + '\n\nCaduca en ' + CODIGO_MIN + ' minutos y solo vale una vez. Si no lo has pedido tú, no hagas nada.' }; }
function fallo_(m, code) { var e = new Error(m); e.visible = true; e.code = code || ''; return e; }
