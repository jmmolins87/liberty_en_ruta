# Conexión de Instagram

La persona que activa la cuenta no necesita facilitar sus credenciales a nadie:
tras registrarse, la web le pregunta si acepta conectar `@liberty_en_ruta`.
Si acepta, inicia sesión en Instagram mediante el flujo oficial de Meta y
autoriza `instagram_business_basic` e `instagram_business_content_publish`.

El servidor intercambia el código por un token de larga duración, comprueba
que la cuenta sea exactamente `@liberty_en_ruta` y guarda el token cifrado
(AES-256-GCM) en el Blob privado. No se guarda en el navegador ni en el Blob
público. Cuando el token tiene más de 24 horas, la web lo renueva
automáticamente al usarlo y guarda la nueva versión cifrada, para que la
sincronización siga activa sin copiar tokens manualmente cada 60 días.

Con la cuenta conectada:

- Al publicar una historia en la web, se envía por defecto a las Stories de
  Instagram con fotos, título, lugar, región, fechas, coordenadas y relato.
- Al entrar en el panel, la web revisa Stories y publicaciones nuevas de
  Instagram y pregunta si se quieren añadir a la web antes de importarlas.

Sin la cuenta conectada (o si el token falla), al entrar en el panel la web
comprueba igualmente el perfil público `@liberty_en_ruta` desde el servidor
y pregunta si se quieren importar las publicaciones que no estén en la web;
la demo hace la misma comprobación en lectura y no importa nada. Esta vía
pública no necesita la app de Meta, pero es de mejor esfuerzo: usa el
endpoint web no oficial de Instagram, que limita las consultas con
frecuencia (HTTP 429) y puede responder con una pantalla de acceso, sobre
todo desde IP de centros de datos. La respuesta se cachea 60 segundos
(también el fallo) para no insistir, y si la comprobación no es posible el
panel lo avisa con un enlace al perfil en vez de romperse. Solo se ve la
primera página de publicaciones y no las Stories; conectar la cuenta sigue
siendo la vía completa. La importación pública solo ocurre tras confirmar
la selección y validar el código del correo, revalidando las claves en el
servidor: el navegador nunca aporta URL de descarga.

## Configuración previa única

Meta exige una app propia; una web no puede crearla ni obtener su secreto sin
una cuenta de desarrollador. Mientras falte, el panel muestra
«La sincronización con Instagram está pendiente de configurar» con un botón
**Configurar ahora** que despliega estos mismos pasos:

1. En [Meta for Developers](https://developers.facebook.com/apps/) crear una
   app de tipo Business y añadir Instagram API with Instagram Login.
2. Registrar esta URI de redirección exacta:

   `https://www.libertyenruta.com/api/admin/instagram/connect`

   La autorización pedirá `instagram_business_basic` e
   `instagram_business_content_publish`. Si la app sigue en modo desarrollo,
   añadir `@liberty_en_ruta` como cuenta de prueba de Instagram y aceptar la
   invitación desde esa cuenta.
3. Copiar el Instagram App ID y el Instagram App Secret de la app. El secreto
   no se comparte por chat ni por correo: se pega solo en Vercel.
4. En Vercel, proyecto `liberty-en-ruta`, Environment Variables, crear en
   Production, una sola vez:

   - `INSTAGRAM_APP_ID`: Instagram App ID de la app.
   - `INSTAGRAM_APP_SECRET`: Instagram App Secret de la app.
5. Redesplegar Production: las variables nuevas no entran en vigor hasta el
   redespliegue.
6. Volver al panel y pulsar «Comprobar de nuevo». El aviso cambiará por el
   botón «Aceptar y conectar Instagram»; autorizar exactamente
   `@liberty_en_ruta`. Conectar no publica nada.

No hace falta configurar `INSTAGRAM_ACCESS_TOKEN`: ese valor queda solo como
compatibilidad opcional. El token de la cuenta lo obtiene y renueva la web
tras la autorización de la persona registrada. Tampoco es posible que la
propia web escriba variables de entorno en Vercel sin entregar una credencial
de administración de Vercel a la aplicación, algo que no debe hacerse; el
almacén privado cifrado cumple esa función de forma más segura.

## Variables y valores por defecto

| Variable | Comportamiento |
| --- | --- |
| `INSTAGRAM_APP_ID` e `INSTAGRAM_APP_SECRET` | Par obligatorio para conectar la cuenta desde el panel. Deben configurarse juntos; `pnpm check:production` falla si falta uno de los dos. |
| `INSTAGRAM_PUBLISH_ENABLED` | Sin definir, la publicación saliente está **activa** una vez conectada la cuenta. Solo `false` la desactiva; otro valor es un error de configuración. |
| `INSTAGRAM_PUBLISH_MODE` | Sin definir o `stories`, el destino es **Stories** (por defecto). `feed` cambia Stories por el perfil. Otro valor desactiva la publicación y la comprobación de producción lo señala. |
| `INSTAGRAM_IMPORT_ENABLED` | Sin definir, la revisión entrante al entrar al panel está activa. Solo `false` la desactiva. |
| `INSTAGRAM_ACCESS_TOKEN` | Compatibilidad opcional. Sin la app de Meta el token no se renueva solo y habrá que sustituirlo a mano antes de que caduque. |

Tras cambiar cualquier variable en Vercel hay que redesplegar Production
para que entre en vigor. `pnpm check:production`, en un entorno con las
variables inyectadas, resume el destino resultante sin mostrar valores.
