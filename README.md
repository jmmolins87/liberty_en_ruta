# Liberty en ruta

Diario de viajes en autocaravana. Puedes deslizar la foto de la última historia o usar los puntos para cambiarla. El carrusel de tarjetas «Historias en el camino» muestra cuatro historias en escritorio, dos en tablet y una en móvil. Las flechas avanzan un grupo y también se puede deslizar la fila o usar el teclado. Al final, la flecha siguiente vuelve al primer grupo. Debajo están los totales de la [galería completa](http://localhost:3000/historias). Cada álbum importado conserva el orden de las fotos y su enlace de origen. La navegación pública funciona sin conexión a la API de Instagram.

## Desarrollo

Usa Node 24 y pnpm 12.18.0 (fijados en `packageManager` y `engines` de `package.json`, igual que en la CI) y OpenSSL para el servidor HTTPS de pruebas. Dependabot propone cada semana actualizaciones de npm/pnpm y de GitHub Actions (`.github/dependabot.yml`); cada propuesta llega como PR y necesita CI en verde y aprobación antes de fusionarse.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

## Privacidad y cookies

El pie enlaza a `/aviso-legal`, `/privacidad` y `/cookies`. Antes de publicar, configura `LEGAL_OWNER` con el nombre público del titular: es obligatorio y `pnpm check:production` falla sin él, porque el aviso legal lo muestra desde esa variable. Cuando corresponda, configura también `LEGAL_ADDRESS`, `LEGAL_TAX_ID` y `LEGAL_REGISTRY`, que solo se muestran si están definidos. Se incluyen en el HTML al compilar. Nunca uses las credenciales de administración como datos del titular. Revisa las bases jurídicas, los plazos, los contratos de los proveedores y las transferencias aplicables al despliegue. El buzón no realiza borrado automático.

Los mapas incrustados de OpenStreetMap requieren autorización. La cookie propia `liberty-consent` conserva la elección 180 días. El pie permite cambiarla. Si añades finalidades o servicios, revisa los textos y cambia la versión de las opciones en `components/CookiePreferences.tsx` para volver a solicitar permiso.

## reCAPTCHA para acceso y contacto

Antes de compilar para producción crea una clave web basada en puntuación en [Google Cloud](https://docs.cloud.google.com/recaptcha/docs/create-key-website) para el dominio de la web. Activa la API reCAPTCHA Enterprise y limita la clave de API a ese servicio. Define las siguientes variables en el entorno de compilación y ejecución.

- `RECAPTCHA_SITE_KEY` contiene la clave pública web. Vuelve a compilar al cambiarla.
- `RECAPTCHA_PROJECT_ID` identifica el proyecto de Google Cloud.
- `RECAPTCHA_API_KEY` es privada y solo se usa en el servidor.
- `ADMIN_SITE_URL` debe coincidir con el origen canónico, por ejemplo `https://www.libertyenruta.com`.

La web carga el script de recaptcha.net al enviar y pide un token nuevo por intento. El servidor comprueba validez, dominio, acción y puntuación mínima de 0,5. Revisa el umbral con los datos del sitio. En producción pública, si faltan claves o falla la verificación, se rechazan ambos envíos. En desarrollo y pruebas locales sin claves se puede trabajar sin contactar con Google. Comprueba las condiciones de tratamiento y las transferencias aplicables antes de publicar.

## Activar la cuenta

El único usuario de la membresía es `admin@libertyenruta.com`. Los antiguos valores de `ADMIN_USERNAME` y `ADMIN_PASSWORD` ya no dan acceso. El despliegue no borra registros antiguos.

1. Pulsa «Acceder» en la cabecera. Mientras la cuenta no esté activa, se abre una bienvenida con el campo del correo personal.
2. Escribe la dirección invitada y pulsa «Enviar código». El servidor compara el correo con la única dirección privada configurada en `ADMIN_ACTIVATION_EMAIL`. Para otras direcciones válidas muestra el mismo aviso, sin enviar nada.
3. En el mismo navegador, escribe el código de seis cifras y dos veces la contraseña elegida, de 12 a 128 caracteres. Pulsa «Activar mi cuenta». El código caduca en 10 minutos o tras cinco fallos. Se puede solicitar otro pasado un minuto.
4. Entra con `admin@libertyenruta.com` y la contraseña elegida. La dirección invitada deja de servir para la activación y nunca permite iniciar sesión. La demo y sus sesiones quedan invalidadas al crear la cuenta. Las recuperaciones y aprobaciones de subidas solo se envían a la dirección de Liberty.

Para probar la interfaz en desarrollo, activa `ADMIN_LOCAL_DEMO=true` en `.env.development.local` y configura la firma de las sesiones. `pnpm dev` limita el servidor a `127.0.0.1`. La demo muestra los formularios del panel, el catálogo público, las ubicaciones y ejemplos de mensajes y novedades de Instagram. Permite buscar localidades y preparar borradores, sin publicar, guardar cambios ni consultar el buzón real.

| Variable de servidor | Uso |
| --- | --- |
| `ADMIN_DEMO_ENABLED` | `true` permite la demostración temporal antes de activar la cuenta, también en producción |
| `LIBERTY_ADMIN_USERNAME` / `LIBERTY_ADMIN_PASSWORD_HASH` | Admin opcional para gestionar historias (CRUD) sin consumir la activación del regalo: usuario y hash scrypt `<sal-hex>:<hash-hex>`; la contraseña en claro nunca va en el entorno |
| `ADMIN_SESSION_SECRET` | Secreto aleatorio de al menos 32 bytes para firmar las sesiones |
| `ADMIN_ACTIVATION_EMAIL` | Una única dirección personal autorizada para activar la cuenta. Solo en el servidor. Se puede retirar tras la activación |
| `ADMIN_RECOVERY_EMAIL` | Debe ser `admin@libertyenruta.com` para recuperar y aprobar subidas |
| `ADMIN_MAIL_FROM` | Remitente verificado en Resend |
| `RESEND_API_KEY` | Clave de Resend con permiso de envío |
| `ADMIN_SITE_URL` | `https://www.libertyenruta.com` en producción. En local admite HTTP en localhost o 127.0.0.1 |
| `RESEND_RECEIVING_API_KEY` | Clave de lectura del correo entrante en Resend para consultar el buzón en producción |
| `LIBERTY_SUPABASE_URL` | URL https del proyecto Supabase dedicado a Liberty (plan gratuito) |
| `LIBERTY_SUPABASE_SECRET_KEY` | Clave secreta de servidor de ese proyecto (`sb_secret_…` o `service_role`); solo en variables de Vercel, nunca en el repositorio ni en el navegador |
| `LIBERTY_PUBLIC_BUCKET` / `LIBERTY_PRIVATE_BUCKET` | Opcionales: nombres de bucket si no son `liberty-public` (fotos, historias, portada) y `liberty-private` (**privado**: mensajes, adjuntos y registros de Instagram); los registros de acceso van a la tabla `liberty_auth_records` |
| `INSTAGRAM_PUBLISH_ENABLED` | Publicación automática activa por defecto una vez conectada la cuenta. Solo `false` la desactiva |
| `INSTAGRAM_IMPORT_ENABLED` | `false` desactiva la revisión al entrar al panel aunque haya una cuenta de Instagram conectada |
| `INSTAGRAM_PUBLISH_MODE` | Sin definir o `stories` publica una secuencia de Stories (destino por defecto). `feed` publica en el perfil. Otro valor desactiva la publicación |
| `INSTAGRAM_APP_ID` e `INSTAGRAM_APP_SECRET` | Par de la app de Meta para conectar `@liberty_en_ruta` (ver `docs/instagram.md`). Deben configurarse juntos, solo en el servidor de producción |
| `INSTAGRAM_ACCESS_TOKEN` | Compatibilidad opcional: token manual si no se usa la conexión de la app. El camino normal es el token que la web guarda cifrado tras la autorización y renueva sola |

Las sesiones duran ocho horas. Con la sesión iniciada, la inicial del usuario sustituye a «Acceder» y abre el panel. «Cerrar sesión» retira la cookie de ese navegador y vuelve a la portada. Cambiar la contraseña o el secreto de sesión invalida todas las sesiones anteriores. Cada instancia limita los intentos de inicio de sesión y los envíos del formulario. Para un despliegue distribuido, conviene aplicar también límites en el perímetro.

## Recuperar el acceso

En `/admin`, abre «¿Has olvidado tu contraseña?» y pulsa «Enviar enlace». Solo el buzón configurado recibe el usuario y el enlace. Las solicitudes en el mismo bloque de cinco minutos comparten un envío. El enlace caduca en un máximo de 15 minutos. Al guardar la nueva contraseña se invalidan todas las sesiones y todos los enlaces anteriores. Vuelve a iniciar sesión con el usuario del correo.

En Vercel, configura el dominio, el secreto de sesión, el correo de activación, el correo de la cuenta, el remitente, el origen, la clave de envío y un almacén privado exclusivo de producción. Desactiva el seguimiento de clics de Resend para conservar el fragmento del enlace. La membresía no se ofrece en Preview. Los cambios de configuración en Vercel requieren un nuevo despliegue.

El servidor guarda la sal y el hash scrypt en la tabla `liberty_auth_records` de Supabase (clave `auth/…`, con compare-and-swap por versión) o en `.data/auth/` en local. Conserva el almacén al desplegar de nuevo. Si cambias de almacén sin migrar el registro, la cuenta necesitará activarse de nuevo. Retirar la clave de envío bloquea la activación, la recuperación, las respuestas y las nuevas subidas.

## Contacto y buzón

`/contacto` contiene un formulario sin adjuntos. Los mensajes se guardan directamente en el buzón privado de la web. En `/admin/mensajes`, el miembro puede leer las consultas del formulario y, en otra pestaña, los correos dirigidos a `hola@libertyenruta.com`. Las respuestas se envían desde esa dirección al remitente original y se conserva una copia privada. Al guardarse un mensaje, la web avisa por correo a `hola@libertyenruta.com` (remitente `ADMIN_MAIL_FROM`, con el correo del visitante solo en `reply_to`, para que el aviso no sirva para enviar spam a terceros). El aviso es de mejor esfuerzo y solo sale en producción: si Resend falla, el mensaje sigue guardado en el buzón privado y no se pide al visitante que lo reenvíe. Se apaga con `CONTACT_NOTIFY_ENABLED=false`. El formulario exige reCAPTCHA y limita cada instancia a 3 envíos por IP cada 10 minutos y 3 por correo del remitente cada hora; al superar el límite se pide esperar unos minutos.

Verifica el dominio de envío y configura [la recepción de Resend](https://resend.com/docs/dashboard/receiving/introduction) para el correo de contacto. Antes de cambiar los registros MX, asegúrate de mantener la entrega y el acceso independiente al correo de administración. La recuperación y los códigos de subida requieren poder leer el correo de administración fuera del panel.

## Aprobar una subida

El panel solicita un código al crear una historia o añadir fotos al editarla. La cuenta autenticada recibe el código en `ADMIN_RECOVERY_EMAIL`. El navegador no elige el destinatario. Se requiere la misma configuración que para recuperar el acceso, incluido el almacén privado en Vercel. Si falta o el correo falla, la subida queda bloqueada. Para editar texto o reordenar fotos guardadas basta con iniciar sesión.

1. El navegador prepara las fotos y envía a `POST /api/admin/upload-approval` la operación, la cantidad y una huella SHA-256 del formulario con `action=send`. Los archivos permanecen en el dispositivo.
2. Introduce las seis cifras en el diálogo. Caducan a los 10 minutos o tras cinco intentos fallidos. Puedes pedir otro código pasado un minuto. Solo es válida la última solicitud de la cuenta.
3. El servidor comprueba la sesión y el código con `action=verify`. El navegador envía automáticamente los archivos con la autorización de un solo uso en `x-upload-approval`. Dura dos minutos. El servidor coteja los datos y consume la autorización antes de guardar. Si el envío falla, solicita otra aprobación.

## Contenido

- La base importada está en `content/instagram-stories.json`. Contiene 12 publicaciones públicas, 69 fotos y 68 archivos distintos; las URL heredadas de Vercel Blob se reescriben al leer a Supabase Storage conservando la misma clave (ver `docs/migracion-supabase.md`). Las fechas son de publicación en UTC. Los textos se redactaron a partir del contenido disponible. Las coordenadas se obtuvieron de los lugares identificados y cada referencia conserva su fuente. El mapa de «Un paseo entre murallas y soportales» toma como referencia el Parador de Sigüenza, visible en la cuarta foto.
- En `/admin` puedes publicar una historia con una o más fotos JPEG, PNG o WebP. No hay un máximo de fotos por álbum. El navegador comprime las fotos nuevas si superan 4 MB por envío. Para conservar más detalle en álbumes grandes, puedes añadir fotos en varios envíos desde «Editar historias». El servidor valida y normaliza las fotos antes de publicarlas. Se eliminan los metadatos de las nuevas subidas.
- En «Editar historias», arrastra una miniatura o usa «Subir» y «Bajar» para moverla con su descripción. El borde verde indica la portada. Confirma «Quitar» para retirar una foto del borrador y «Guardar cambios» para aplicar la edición a la web.
- Al elegir las fotos, [ExifReader](https://github.com/mattiasw/ExifReader) lee los originales en el navegador antes de comprimirlos. La primera foto es la portada. Las coordenadas de cada fotografía se pueden revisar, modificar o borrar antes de publicar. El mapa reúne el punto de la historia y los de las fotos. Leaflet agrupa las fotos con coordenadas idénticas y muestra las distintas ubicaciones sobre teselas de OpenStreetMap tras obtener permiso. El panel propone título, relato, fecha, lugar, provincia o región, coordenadas y descripción de cada foto. Puedes corregir o borrar cualquier propuesta. Tus cambios tienen prioridad aunque la lectura siga en curso. Si faltan datos, revisa los textos sugeridos a partir de los nombres de archivo y completa los campos obligatorios.
- Si la foto de referencia tiene GPS y falta el lugar o la región, el panel envía solo las coordenadas al servidor privado de la web. Busca la localidad más cercana en un radio de 15 km sin consultar servicios externos. Revisa la sugerencia y borra ambas coordenadas si no quieres mostrar el punto en el mapa. «Ver en el mapa» abre OpenStreetMap dentro de un diálogo. Solo se carga al abrirlo.
- Con «Vincular los campos» activo, escribe dos o más caracteres en Título o Lugar para ver las coincidencias por páginas. Un nombre exacto único completa la ubicación. Si hay homónimos, elige una opción. Escribir las dos coordenadas conserva el punto preciso y propone la población cercana. Un título personalizado se respeta. Desmarca la casilla para usar las sugerencias por separado.
- El catálogo de localidades procede de [GeoNames](https://www.geonames.org/) mediante [cities.json](https://github.com/lutangar/cities.json) con licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Para España se prioriza la provincia y se eliminan prefijos como «Provincia de».
- En `/admin/ubicaciones` puedes cambiar el lugar, la región y el punto del mapa. Deja ambas coordenadas vacías para retirarlo. Cada edición crea una revisión. Para que desaparezca el mapa, elimina también los puntos individuales en «Editar historia completa». Las revisiones anteriores de datos públicos siguen almacenadas. Para deshacer una edición, vuelve a guardar los valores previos.
- Sin las variables de Supabase, el servidor local escribe en `.data/`, excluido de Git. En Vercel, configura el proyecto Supabase dedicado (buckets público y privado y tabla de acceso, ver `docs/supabase-liberty.sql`) y las variables de acceso antes de publicar. No reutilices el bucket público para el buzón ni el proyecto Supabase del blog. La portada y la galería usan el mismo catálogo. La dependencia `payload` no se importa en el código actual; retirarla exige regenerar `pnpm-lock.yaml` con `pnpm install` y verificar la instalación congelada, así que no debe quitarse solo del `package.json`.

## Contenido portada

En «Contenido portada» (`/admin/portada`) se cambia la foto principal del inicio (subiendo una nueva o eligiendo una ya publicada) y su texto: título, texto principal, texto secundario, pie de foto y descripción. La foto se muestra completa, sin recorte, con sus metadatos automáticos; si el archivo trae localización o coordenadas GPS se guardan y se muestran, y si no constan no se inventan (las coordenadas 0,0 se tratan como sin fijación GPS). Una foto de portada subida en la web se ofrece para sincronizar con Instagram en la revisión al entrar en la parte privada, siempre preguntando antes.

## Revisar novedades de Instagram

Al entrar en cualquier página privada (`/admin` y sus subpáginas) con sesión (miembro o demo), y en cada cambio de ruta privada, el navegador consulta `GET /api/admin/instagram` y el panel muestra el estado «Revisando la sincronización con Instagram…». La revisión es en los dos sentidos y siempre pregunta antes de importar o publicar. Con la cuenta `@liberty_en_ruta` conectada mediante la app de Meta (`INSTAGRAM_APP_ID` e `INSTAGRAM_APP_SECRET`, ver `docs/instagram.md`) —o, como compatibilidad, un token manual en `INSTAGRAM_ACCESS_TOKEN`— se comprueba primero por la vía oficial, incluidas las Stories. Sin token, o si esa comprobación falla, el servidor comprueba el perfil público y ofrece importar las publicaciones nuevas que no estén en la web; la demo solo lee. La vía pública es de mejor esfuerzo: Instagram limita ese endpoint (HTTP 429) y puede bloquearlo, la respuesta se cachea 60 segundos y, si no es posible, el panel avisa con un enlace al perfil sin romperse. La lectura funciona con la publicación automática desactivada. La cuenta y los permisos se verifican en el servidor.

- La revisión incluye las [Stories activas durante 24 horas](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/stories) y las publicaciones posteriores a la última del catálogo inicial. Se recorren hasta cinco páginas de 50 elementos por tipo. Se excluyen las ya importadas y los identificadores registrados tras publicar desde la web.
- La vista previa muestra la fecha, los textos disponibles y las imágenes. «Ahora no» descarta la selección sin guardar nada. «Comprobar de nuevo» actualiza las opciones. Las entradas con vídeos, fotos inaccesibles o álbumes incompletos se omiten.
- Al confirmar hasta diez historias y validar el código del correo, `POST /api/admin/instagram` vuelve a consultar a Meta. Si cambia la selección, hay que revisarla de nuevo. El servidor descarga las imágenes desde la red de distribución de Instagram, con un límite de 4 MB y 40 megapíxeles por imagen. Se guardan únicamente álbumes completos. El panel indica cuántas historias se han guardado.
- Cada Story importada queda publicada en la web aunque caduque en Instagram. Si falta texto se propone un título con la fecha. Las publicaciones del perfil conservan su enlace si está disponible. Se puede completar el título, el relato o la ubicación desde «Editar historias». Las importaciones no se reenvían a Instagram.
- En el sentido contrario, la revisión señala las historias creadas en la web sin publicación confirmada en Instagram (excluye el catálogo inicial, las importadas y las ya enviadas, registradas en privado en `instagram-sent/`), las historias editadas con fotos nuevas subidas en la web y la foto de portada subida en la web. Al crear una historia, publicar también en Instagram es una casilla explícita sin marcar por defecto. Solo con la cuenta conectada ofrece publicar, hasta tres por envío y tras pulsar el botón de confirmación; el servidor revalida que siguen pendientes antes de publicar. Sin conectar, muestra el aviso de configuración sin bloquear el panel. La demo muestra la pregunta pero no publica nada.
- El lugar y las coordenadas se completan automáticamente desde los metadatos de las fotos (GPS EXIF/XMP redondeado a unos 100 metros y nombres de lugar XMP/IPTC, con la localidad más cercana al punto GPS si falta el nombre), tanto al subir en la web como al importar de Instagram o añadir fotos al editar. Si los metadatos no traen localización, no se inventa: en la historia se lee «No consta»/«No constan» y las coordenadas 0,0 nunca se muestran como un lugar.
- Desde «Editar historias» se puede borrar una historia de la web con confirmación. El diálogo pregunta explícitamente si se quiere borrar también en Instagram (por defecto, no): la API de Instagram Login no permite borrar publicaciones, así que si se elige sí, tras borrar en la web se ofrece el enlace para borrarla a mano en la app. Sin esa elección, Instagram no se toca.

## Publicar también en Instagram

1. Configura una sola vez la app de Meta (`INSTAGRAM_APP_ID` e `INSTAGRAM_APP_SECRET` en producción de Vercel) y redespliega, siguiendo `docs/instagram.md`.
2. La persona registrada autoriza la cuenta profesional `@liberty_en_ruta` desde el panel mediante [Instagram Login de Meta](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started) con los permisos `instagram_business_basic` e `instagram_business_content_publish`. La web guarda el token cifrado en el almacén privado y lo renueva sola; `INSTAGRAM_ACCESS_TOKEN` queda solo como compatibilidad manual. Comprueba que el almacenamiento Supabase está configurado (`LIBERTY_SUPABASE_URL` y `LIBERTY_SUPABASE_SECRET_KEY`).
3. Con la cuenta conectada, la [publicación automática](https://developers.facebook.com/documentation/instagram-platform/content-publishing) está activa por defecto y el destino por defecto es Stories. Para desactivarla, establece `INSTAGRAM_PUBLISH_ENABLED=false` en producción de Vercel y vuelve a desplegar; para publicar en el perfil en vez de Stories, `INSTAGRAM_PUBLISH_MODE=feed`. El panel indica el destino antes del envío. Los formularios abiertos con la integración desactivada solo publican en la web.

Al publicar una historia nueva desde `/admin`, tras guardarla en la web el servidor comprueba el nombre de la cuenta y el destino indicado en el formulario. Las historias web anteriores que falten en Instagram se ofrecen en la revisión de sincronización al entrar en la parte privada y solo se publican si la persona registrada lo confirma allí. Meta recoge copias JPEG públicas temporales del bucket público que el servidor intenta retirar al finalizar. Las ediciones quedan fuera de este flujo.

- En modo `stories` (el de por defecto si `INSTAGRAM_PUBLISH_MODE` no está definido), las fotos se envían en orden como diapositivas verticales de 1080 × 1920. Se incluyen el título, el lugar, la región, las fechas de viaje disponibles, las coordenadas públicas y el relato. El texto se integra en las imágenes y puede ocupar diapositivas adicionales. La [API de Meta](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media) no ofrece un adhesivo de ubicación interactivo. Las Stories caducan a las 24 horas. Verifica que la cuenta admite publicar Stories antes de activar este modo.
- En modo `feed`, se intenta enviar el álbum completo como una foto o un carrusel con el título, el lugar, la región y el relato hasta 2200 caracteres. Las coordenadas quedan fuera del pie de foto.

Si Instagram falla, la historia se conserva en la web. Ante una confirmación incierta, comprueba los dos destinos antes de repetir el envío. El servidor no reintenta la publicación automáticamente. La integración está desactivada en desarrollo, pruebas y despliegues de vista previa de Vercel.

## Preparar el despliegue

1. Ejecuta las pruebas completas con el mismo código que se vaya a publicar. Comprueba los cambios del esquema de fotos y que los álbumes antiguos se leen sin tener que migrarlos.
2. En un entorno con las variables de producción ya inyectadas, ejecuta `pnpm check:production`. La comprobación no muestra los valores ni contacta con terceros. Los errores señalan configuración ausente o incompatible. Comprueba, entre otros, el titular del aviso legal (`LEGAL_OWNER`, obligatorio), que la recuperación sea el buzón de la membresía, que el remitente sea del dominio verificado, la presencia y formato de las tres variables de reCAPTCHA y el par de la app de Instagram con su destino por defecto en Stories. Los avisos dependen del estado de activación, los datos legales complementarios y las opciones de Instagram. En la CI, sin secretos, corre `node scripts/check-production.mjs --ci` (también `pnpm check:production:ci`): no exige las variables de producción, pero falla si algún valor presente es incompatible o si se pierden las versiones fijadas o Dependabot.
3. Revisa los datos públicos de `/aviso-legal` y `/privacidad` antes de compilar. Comprueba si hay actividad económica y qué datos del titular corresponden. Valida el dominio para reCAPTCHA y la recepción del buzón de la cuenta antes de abrir el acceso.
4. Tras autorizar el despliegue, comprueba los enlaces, la sesión, el envío de prueba a un buzón controlado y los mapas con y sin permiso. No publiques una historia real en Instagram para probar el panel sin autorización.
5. Para volver a una versión anterior, conserva ambos almacenes y sus registros. Una versión que solo admite diez fotos no puede leer los álbumes más grandes. Antes de volver atrás, comprueba la compatibilidad con los datos ya guardados.

## Pruebas

Con `pnpm dev` en el puerto 3000, ejecuta `pnpm test:gallery:dev` en otra terminal para detectar avisos de navegación de Next.js en la galería y el detalle. Esta prueba usa Chromium sin interceptar las peticiones, ya que desactivar la caché del navegador hace que Next.js omita la validación en desarrollo.

```sh
pnpm exec playwright install chromium firefox webkit
pnpm test:all
```

Este comando ejecuta lint, tipos, Vitest con cobertura, compilación y Playwright con axe. Para repetir solo las pruebas de navegador tras compilar, usa `pnpm test:e2e`. Cada ejecución crea un servidor HTTPS de prueba en localhost, puerto 3299 (3300 para la activación), con credenciales aleatorias, un certificado efímero y un directorio aislado en `.data/`. Las pruebas de almacenamiento remoto simulan Supabase Storage en memoria.
