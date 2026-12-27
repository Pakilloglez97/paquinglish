/* Pide siempre la última versión y guarda copia por si no hay conexión. Los audios no pasan por aquí: ocupan demasiado. */
const COPIA = 'paquinglish';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/audio/') || u.pathname.endsWith('/version.json')) return;
  const key = u.origin + u.pathname;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(COPIA).then(k => k.put(key, c)).catch(() => {})); }
    return r;
  }).catch(async x => { const r = await caches.match(key); if (r) return r; throw x; }));
});

/* ---------- aviso diario ----------
   El aviso llega vacío y aquí se le pone la frase: una por día, y tardan un mes en repetirse. */
const FRASES = [
  ['¿Un café en inglés?', 'Cinco minutos y sigues con lo tuyo.'],
  ['William ha vuelto a liarla', 'Te ha escrito. Tú sabrás qué le contestas.'],
  ['Loli te ha escrito', 'Su inglés tiene un par de cosillas. ¿Las ves?'],
  ['El reto de hoy ya está puesto', 'Solo cuenta el primer intento. Sin presión.'],
  ['Use it or lose it', 'Lo que no se usa, se olvida. Cinco minutos.'],
  ['Hay un guiri perdido en el Centro', 'Y el único que habla inglés por allí eres tú.'],
  ['Tu inglés pregunta por ti', 'Dice que ayer os lo pasasteis bien.'],
  ['Long time no see!', 'Bueno, un día. Pero ya se te echaba de menos.'],
  ['Una mijita de inglés', 'Con una mijita al día se llega lejos.'],
  ['¿Te suena «to put off»?', 'Es dejarlo para mañana. Justo lo que no vamos a hacer.'],
  ['Hoy, terral de inglés', 'Cinco minutos a la sombra y listo.'],
  ['Una nube, por favor', 'Mucha leche y poco café. Hoy, algo ligerito.'],
  ['Piece of cake!', 'O sea, pan comido. Entra y lo compruebas.'],
  ['El espeto se hace a fuego lento', 'El inglés también. Hoy toca otra vuelta.'],
  ['Better late than never', 'Aún queda día para un ratito de inglés.'],
  ['Hay palabras esperando repaso', 'Cuanto antes las veas, menos se escapan.'],
  ['Vamos a poner la oreja', 'Un audio corto y a ver qué pillas.'],
  ['Hoy, a soltar la lengua', 'Una frase en voz alta ya cuenta.'],
  ['Knock, knock!', '¿Quién es? Tu ratito de inglés.'],
  ['Desde La Farola te hacen señas', 'Dicen que hoy todavía no has pasado por aquí.'],
  ['¿Cinco minutos en la cola del súper?', 'Cabe una ronda entera.'],
  ['Practice makes perfect', 'Y si no perfecto, bastante apañado.'],
  ['El profe no se va a enterar', 'Pero en la próxima clase se va a notar.'],
  ['Hoy no hace falta examen', 'Con una ronda corta te apañas.'],
  ['Let’s have a go!', 'Venga, un intento. Solo uno.'],
  ['Los boquerones ya están fritos', 'Mientras se enfrían, una rondita.'],
  ['Ni la app ni el inglés muerden', 'Pasa un momento y lo compruebas.'],
  ['A little goes a long way', 'Un poquito hoy vale más que mucho el domingo.'],
  ['En la calle ha pasado algo', 'Un guiri, un lío y tú. ¿Sales?'],
  ['Don’t break the chain!', 'Un ratito hoy y la racha sigue viva.'],
  ['Málaga speaks English', 'Y tú, cada día un poco más.']
];
self.addEventListener('push', e => {
  const d = new Date(), [title, body] = FRASES[Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) % FRASES.length];
  e.waitUntil(self.registration.showNotification(title, { body, lang: 'es', tag: 'diario', renotify: true, icon: 'icono/192.png', badge: 'icono/aviso.png' }));
});
// Si la app ya está abierta se vuelve a ella tal como estaba, para no cortar un ejercicio
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const c = l.find(x => x.url.startsWith(self.registration.scope)); return c ? c.focus() : self.clients.openWindow('./'); }));
});
