# Liberty en ruta

Diario de viajes en autocaravana. Los puntos bajo la última historia permiten elegir qué foto ver en la portada. El carrusel de tarjetas «Historias en el camino» muestra cuatro historias en escritorio, dos en tablet y una en móvil. Las flechas avanzan un grupo y también se puede deslizar la fila o usar el teclado. Debajo están los totales de la [galería completa](http://localhost:3000/historias). Cada álbum importado conserva el orden de las fotos y su enlace de origen. La navegación pública funciona sin conexión a la API de Instagram.

## Desarrollo

Usa Node 24, pnpm 12 y OpenSSL para el servidor HTTPS de pruebas.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

En [el panel privado](http://localhost:3000/admin), entra con el usuario y la contraseña de tu archivo local `.env.local`. Si faltan las variables de acceso, la autenticación queda deshabilitada. En un entorno nuevo hay que generar credenciales distintas de las de desarrollo.

Para una demostración temporal en desarrollo, `.env.development.local` permite sustituir el usuario y la contraseña y activar `ADMIN_LOCAL_DEMO=true`. Solo en desarrollo fuera de Vercel se admiten claves de al menos cuatro caracteres con esta opción. `pnpm dev` limita el servidor a este equipo en `127.0.0.1`. Retira las tres variables de ese archivo y reinicia el servidor para volver a la configuración habitual.

| Variable de servidor | Uso |
| --- | --- |
| `ADMIN_USERNAME` | Identificador de la persona que publica |
| `ADMIN_PASSWORD` | Contraseña inicial aleatoria de al menos 12 caracteres. Sigue siendo necesaria para firmar las sesiones tras un restablecimiento |
| `ADMIN_SESSION_SECRET` | Secreto aleatorio de al menos 32 bytes para firmar las sesiones |
| `ADMIN_RECOVERY_EMAIL` | Buzón fijo del propietario que recibe su usuario y el enlace de recuperación |
| `ADMIN_MAIL_FROM` | Remitente verificado en Resend |
| `RESEND_API_KEY` | Clave de Resend con permiso de envío |
| `ADMIN_SITE_URL` | Origen canónico de la web con HTTPS. En local admite HTTP en localhost o 127.0.0.1 |
| `BLOB_READ_WRITE_TOKEN` | Almacén público para nuevas fotos, historias y cambios de ubicación |
| `INBOX_READ_WRITE_TOKEN` | Almacén Blob **privado** separado para los mensajes y sus adjuntos |
| `INSTAGRAM_PUBLISH_ENABLED` | Activa la publicación automática con el valor `true`. Desactivada por defecto |
| `INSTAGRAM_ACCESS_TOKEN` | Token de usuario de Instagram Login para la cuenta profesional de Liberty en ruta. Solo en el servidor de producción |

Las sesiones duran ocho horas. Cerrar sesión retira la cookie de ese navegador. Cambiar cualquiera de las tres variables de acceso invalida todas las sesiones anteriores. Cada instancia limita los intentos de inicio de sesión y los envíos del formulario. Para un despliegue distribuido, conviene aplicar también límites en el perímetro.

## Recuperar el acceso

En `/admin`, abre «¿Has olvidado tu contraseña?» y pulsa «Enviar enlace». Solo el buzón configurado recibe el usuario y el enlace. Las solicitudes en el mismo bloque de cinco minutos comparten un envío. El enlace caduca en un máximo de 15 minutos. Al guardar la nueva contraseña se invalidan todas las sesiones y todos los enlaces anteriores. Vuelve a iniciar sesión con el usuario del correo.

Para habilitarlo en Vercel, configura las tres variables de acceso, las cuatro de correo y origen, y `INBOX_READ_WRITE_TOKEN` de un almacén **privado** exclusivo de producción. Desactiva el seguimiento de clics de Resend para que conserve el fragmento del enlace. Aplica límites de envío en el perímetro. La recuperación no se ofrece en Preview. Los cambios de configuración en Vercel requieren un nuevo despliegue.

El servidor guarda la sal y el hash scrypt en `auth/` del almacén privado o en `.data/auth/` en local. Cuando existe el registro, la contraseña inicial deja de dar acceso. Cambiar solo `ADMIN_PASSWORD` invalida sesiones, pero conserva la contraseña elegida por correo. Mantén el almacén, el usuario y las variables de acceso al desplegar de nuevo. Si cambias de almacén sin migrar el registro, se vuelve a usar la contraseña inicial. Para desactivar únicamente el envío, retira la clave de Resend.

## Contenido

- La base importada está en `content/instagram-stories.json`. Contiene 12 publicaciones públicas, 69 fotos y 68 archivos distintos alojados en Blob. Las fechas son de publicación en UTC. Los textos se redactaron a partir del contenido disponible. Las coordenadas se obtuvieron de los lugares identificados y cada referencia conserva su fuente. Una publicación carece de ubicación.
- En `/admin` puedes publicar una historia con una a diez fotos JPEG, PNG o WebP. El navegador comprime los archivos si el conjunto supera 4 MB. El servidor valida y normaliza las fotos antes de publicarlas. Se eliminan los metadatos de las nuevas subidas.
- Al elegir las fotos, [ExifReader](https://github.com/mattiasw/ExifReader) lee los originales en el navegador antes de comprimirlos. La primera foto es la portada. El panel propone título, relato, fecha, lugar, provincia o región, coordenadas y descripción de cada foto. Puedes corregir o borrar cualquier propuesta. Tus cambios tienen prioridad aunque la lectura siga en curso. Si faltan datos, revisa los textos sugeridos a partir de los nombres de archivo y completa los campos obligatorios.
- Si la foto de referencia tiene GPS y falta el lugar o la región, el panel envía solo las coordenadas al servidor privado de la web. Busca la localidad más cercana en un radio de 15 km sin consultar servicios externos. Revisa la sugerencia y borra ambas coordenadas si no quieres mostrar el punto en el mapa. Las imágenes se envían al pulsar «Publicar historia».
- El catálogo de localidades procede de [GeoNames](https://www.geonames.org/) mediante [cities.json](https://github.com/lutangar/cities.json) con licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Para España se prioriza la provincia y se eliminan prefijos como «Provincia de».
- En `/admin/ubicaciones` puedes cambiar el lugar, la región y el punto del mapa. Deja ambas coordenadas vacías para retirarlo. Cada edición crea una revisión. Las revisiones anteriores de datos públicos siguen almacenadas. Para deshacer una edición, vuelve a guardar los valores previos.
- Con `CONTACT_ENABLED = false` en `lib/features.ts`, Contacto queda fuera de la navegación, `/contacto` devuelve 404 y se rechazan los envíos. Al reactivarlo y volver a compilar, el formulario recibe propuestas privadas. Solo el miembro puede ver los mensajes en `/admin/mensajes`. Los envíos nunca se publican automáticamente.
- Sin tokens, el servidor local escribe en `.data/`, excluido de Git. En Vercel, configura los dos almacenes por separado y las variables de acceso antes de publicar. No reutilices el almacén público para el buzón. La portada y la galería usan el mismo catálogo. El adaptador de lectura de Payload permanece aislado y no interviene en las rutas públicas.

## Publicar también en Instagram

1. Autoriza la cuenta profesional `@liberty_en_ruta` mediante [Instagram Login de Meta](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started) con los permisos `instagram_business_basic` e `instagram_business_content_publish`.
2. Configura `INSTAGRAM_ACCESS_TOKEN` como secreto de servidor y comprueba que el almacén público dispone de `BLOB_READ_WRITE_TOKEN`. Renueva el token de Meta antes de que caduque.
3. Para activar la [publicación en el perfil](https://developers.facebook.com/documentation/instagram-platform/content-publishing), establece `INSTAGRAM_PUBLISH_ENABLED=true` en producción de Vercel y vuelve a desplegar. Para desactivarla, cambia el valor a `false` y vuelve a desplegar. El panel indica el destino antes del envío. Los formularios abiertos con la integración desactivada solo publican en la web.

Solo se procesan historias nuevas publicadas desde `/admin`. Tras guardar la historia en la web, el servidor comprueba el nombre de la cuenta y prepara una foto o un carrusel de hasta diez fotos en orden. Incluye el título, el lugar, la región y el relato con un máximo de 2200 caracteres. Meta recoge copias JPEG públicas temporales de Blob que el servidor intenta retirar al finalizar. Las ediciones y las historias anteriores quedan fuera de este flujo.

Si Instagram falla, la historia se conserva en la web. Ante una confirmación incierta, comprueba los dos destinos antes de repetir el envío. El servidor no reintenta la publicación automáticamente. La integración está desactivada en desarrollo, pruebas y despliegues de vista previa de Vercel.

## Pruebas

Con `pnpm dev` en el puerto 3000, ejecuta `pnpm test:gallery:dev` en otra terminal para detectar avisos de navegación de Next.js en la galería y el detalle. Esta prueba usa Chromium sin interceptar las peticiones, ya que desactivar la caché del navegador hace que Next.js omita la validación en desarrollo.

```sh
pnpm exec playwright install chromium firefox webkit
pnpm test:all
```

Este comando ejecuta lint, tipos, Vitest con cobertura, compilación y Playwright con axe. Para repetir solo las pruebas de navegador tras compilar, usa `pnpm test:e2e`. Cada ejecución crea un servidor HTTPS de prueba en localhost, puerto 3199, con credenciales aleatorias, un certificado efímero y un directorio aislado en `.data/`. Las pruebas de almacenamiento remoto simulan Blob.
