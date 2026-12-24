# Paquinglish

App web para el móvil. Sin compilar nada: se sube la carpeta tal cual a GitHub Pages.

- `clase.js`: Mi clase, plan de la semana y test de nivel (con `nivel.js` y `content/nivel.json`).
- `examen.js`: pantallas de Reading, Writing, Listening y Speaking del examen. Los dibujos están en `img/`.
- `content/`: teoría, ejercicios, vocabulario, examen y logros. Para añadir un tema, crea otro archivo como `b2-conditionals.json` y apúntalo en `content/index.json`.
- `content/logros.json`: nombres de las categorías y de los logros, y cuántos hacen falta para subir.
- `audio/`: una grabación por frase, hechas con Kokoro-82M (licencia Apache 2.0). El nombre del archivo sale del texto (función `name` de `audio.js`), así que si cambias una frase que se escucha hay que volver a grabarla.
- `app.js`: pantallas. `check.js`: corrección. `store.js`: progreso. `account.js`: cuentas.
- `config.js`: dirección del Apps Script. Vacía, la app funciona sin cuentas.

## Activar las cuentas

1. Entra en https://script.google.com con la cuenta de Google que vaya a guardar los datos y crea un proyecto nuevo.
2. Borra lo que haya, pega todo `apps-script/Code.gs` y guarda.
3. Arriba, elige la función `preparar` y pulsa **Ejecutar**. Acepta los permisos (hojas de cálculo y enviar correo). Como el script es tuyo y no está verificado por Google, saldrá un aviso: entra en la configuración avanzada para continuar. Se crea la hoja «Paquinglish - cuentas» en tu Drive. No la compartas.
4. **Implementar > Nueva implementación > Aplicación web**. Ejecutar como: **Yo**. Quién tiene acceso: **Cualquier usuario** (la opción que no pide cuenta de Google).
5. Copia la dirección que termina en `/exec` y ponla en `config.js`, entre las comillas de `accounts`.

Si más adelante cambias `Code.gs`, usa **Gestionar implementaciones > Editar > Nueva versión**, para que la dirección siga siendo la misma.

Los códigos por correo se envían desde esa cuenta de Google.
