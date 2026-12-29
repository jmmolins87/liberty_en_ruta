# Migración de almacenamiento: Vercel Blob → Supabase (gratuito)

El almacén de Vercel Blob llegó al límite del plan gratuito y quedó
pausado (las fotos públicas devolvían 403). Esta migración mueve todo el
almacenamiento a un **proyecto Supabase Free dedicado a Liberty**, sin
tarjeta y sin reutilizar el proyecto del blog (su clave secreta daría
acceso a todo el blog si se filtrara desde Vercel).

## Qué guarda dónde

| Antes (Blob) | Ahora (Supabase) |
| --- | --- |
| Almacén público: `stories/`, `photos/`, `instagram/photos/`, `site/`, `instagram-upload/` | Bucket público `liberty-public`, mismas claves |
| Almacén privado: `messages/`, `replies/`, `analytics/`, `instagram-*/` | Bucket privado `liberty-private`, mismas claves |
| Almacén privado: `auth/` (activación, contraseña, aprobaciones) | Tabla `liberty_auth_records` con compare-and-swap por versión |

Las URL heredadas de Blob del catálogo del repositorio
(`content/instagram-stories.json`) y de los registros ya guardados se
reescriben al leer a la URL pública de Supabase del mismo objeto
(`rewriteLegacyPublicUrl`), así que no hay que tocar el catálogo.

## Puesta en marcha (una vez)

1. Crear en Supabase un proyecto nuevo y dedicado (p. ej.
   `liberty-en-ruta`, región `eu-central-1`, plan Free, sin tarjeta).
   Guardar la contraseña de la base de datos en un gestor de
   contraseñas; nunca en el chat ni en el repositorio.
2. Ejecutar `docs/supabase-liberty.sql` en el SQL Editor de ese
   proyecto: crea los dos buckets y la tabla de acceso, sin políticas
   para la clave publicable.
3. En Vercel (proyecto `liberty-en-ruta`, entornos Production y
   Preview) añadir como variables sensibles:
   - `LIBERTY_SUPABASE_URL` — `https://<ref>.supabase.co`
   - `LIBERTY_SUPABASE_SECRET_KEY` — clave secreta `sb_secret_…` (o la
     `service_role` heredada) del proyecto nuevo. Pegarla solo en
     Vercel; no debe pasar por el chat.
   - Opcionales: `LIBERTY_PUBLIC_BUCKET` / `LIBERTY_PRIVATE_BUCKET`
     si se usan otros nombres de bucket.
   - Admin para gestionar historias (CRUD completo) sin consumir la
     activación del regalo ni quitar la demo: `LIBERTY_ADMIN_USERNAME`
     (p. ej. `admin`) y `LIBERTY_ADMIN_PASSWORD_HASH` con formato
     `<sal-hex>:<hash-hex>` scrypt (N=32768, r=8, p=3), generados en
     local a partir de una contraseña que solo conoce el operador.
     La contraseña en claro nunca va en Vercel, el chat ni el repo.
     Quitar o rotar el hash invalida las sesiones admin al instante.
4. Copiar los datos con el script (abajo) cuando Blob vuelva a
   responder. Si el almacén público sigue pausado (403), las 69 fotos
   del catálogo inicial (68 archivos únicos) son recuperables sin pagar
   desde Instagram: los 12 posts `source` del catálogo contienen los
   mismos hijos en el mismo orden (verificado por conteo, dimensiones
   y SHA-256 en muestras; las 12 fotos de más de 1440 px vuelven
   re-codificadas con las mismas dimensiones, así que hay que verificar
   archivo a archivo y actualizar su `sha256`). Como red de seguridad,
   la caché del optimizador de imágenes de producción servía las 68
   únicas (25 MB, máx. 1920 px) con ventana hasta hacia el 22–24 de
   enero de 2027. Lo que solo existe en Blob y no se puede recuperar
   por esa vía: historias/editadas/revisiones/tombstones web, fotos
   web `photos/*.webp`, portada editable y, en el almacén privado
   (verificar aparte si también está pausado), `auth/`, mensajes y
   adjuntos, token de Instagram cifrado y analítica. Sin migrar eso,
   cortar a un almacenamiento vacío resucitaría historias borradas y
   obligaría a reactivar la cuenta y reconectar Instagram.
5. Fusionar esta PR solo tras aprobación, redesplegar y verificar:
   portada con historias y fotos, `/historias`, `/admin`, modal del
   regalo y demo sin enviar ningún correo de prueba a la dirección
   invitada.
6. Mantener los almacenes Blob intactos un tiempo como respaldo; su
   retirada (y la de `BLOB_READ_WRITE_TOKEN` / `INBOX_READ_WRITE_TOKEN`
   en Vercel) es un paso aparte, tras verificar producción.

## Copia de datos

```bash
BLOB_READ_WRITE_TOKEN=… INBOX_READ_WRITE_TOKEN=… \
LIBERTY_SUPABASE_URL=https://<ref>.supabase.co \
LIBERTY_SUPABASE_SECRET_KEY=sb_secret_… \
node scripts/migrate-blob-to-supabase.mjs            # simulación
# …y con --apply para copiar de verdad
```

El script conserva las claves, salta los temporales de Instagram,
reescribe las URL heredadas en los JSON públicos, mete `auth/` en la
tabla sin sobrescribir filas existentes y verifica cada objeto con
SHA-256. No borra nada en Blob.

## Límites del plan gratuito a vigilar

- 1 GB de almacenamiento y 5 GB de egress + 5 GB en caché al mes por
  organización: las fotos de Liberty (~40 MB) y las miniaturas
  optimizadas caben de sobra.
- Un proyecto Free se pausa tras una semana de baja actividad; la web
  en producción genera actividad, pero conviene vigilarlo y restaurarlo
  desde el panel si alguna vez aparece pausado.
- Sin copias de seguridad automáticas: el respaldo son los almacenes
  Blob intactos y, a futuro, una copia periódica propia.
