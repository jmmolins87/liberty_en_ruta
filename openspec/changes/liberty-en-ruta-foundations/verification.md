# Verificación de la aplicación

Cambio activo en la rama spec-01-landing-page. La solicitud posterior amplía la implementación a la app completa con publicaciones reales, acceso privado, edición de ubicaciones y animación. Se ha conservado la especificación inicial para identificar las diferencias. Los diseños de referencia están en resources.

## Trazabilidad de la entrega local

| Requisito | Tareas y evidencia | Pruebas | Verificación |
| --- | --- | --- | --- |
| REQ-LP-01 a REQ-LP-05 | 2.1–2.3, 4.1 parcial, 5.1, 5.5–5.6. Fuente local de iconos, cuatro historias recientes y totales reales | TEST-LP en e2e/landing.spec.ts y components/carousel-navigation.test.ts | PASS funcional en Chromium, Firefox y WebKit, sin afirmar integración Payload |
| REQ-LP-06 a REQ-LP-08 | 5.1 y 5.6. Controles, miniaturas y pie | TEST-LP en e2e/landing.spec.ts | PASS |
| REQ-LP-09 y REQ-LP-11 | 9.2 parcial. Foco y trazabilidad visual de componentes | TEST-LP y components/typography.test.ts | Parcial. Sin verificación manual exhaustiva de los atributos |
| REQ-LP-10 y REQ-LP-12 | 2.2 y 5.1. Movimiento y módulo de navegación | TEST-LP, components/carousel-navigation.test.ts | PASS |
| REQ-GAL | 4.2, 4.3 parcial, 5.2–5.3. StoryGallery, Lightbox, páginas dinámicas y validación HTTP de enlaces | TEST-GAL en e2e/gallery.spec.ts | PASS en Chromium, Firefox y WebKit sobre 12 historias, teclado, recuperación de error y gestos |
| REQ-CONT | 4.4, 5.4, 6.1–6.3. Formulario de contacto y adjuntos privados | TEST-CONT en lib/actions.test.ts, lib/validations.test.ts y e2e/contact.spec.ts | PASS en local. 6.2 queda abierta por la diferencia con Payload |
| REQ-MEMBER | Acceso privado en app/admin y app/api/admin, sesión firmada, publicación, ubicaciones y bandeja privada | TEST-MEMBER en lib/admin-*.test.ts, lib/inbox.test.ts y e2e/admin.spec.ts | PASS en HTTPS local con una cuenta editorial y datos temporales |
| REQ-MEDIA | 7.1–7.2 parciales. Catálogo importado, normalización, revisiones y almacenamiento | TEST-MEDIA en lib/image.test.ts, lib/stories.test.ts y lib/storage.test.ts | PASS para validación y almacenamiento local. API de escritura Blob simulada en las pruebas |
| REQ-A11Y | 8.3, 9.1, 9.4. axe, foco, movimiento reducido y navegación | TEST-A11Y en e2e/a11y.spec.ts, e2e/landing.spec.ts y e2e/gallery.spec.ts | PASS en las rutas auditadas. Pendiente lector de pantalla |

## Evidencias y límites

- EJECUTADO. OpenSpec status y validate, aplicación local, pnpm lint, pnpm typecheck, pnpm build y pnpm test:unit --coverage. Pasan 86 pruebas en 12 ficheros, 91,66 % de sentencias, 84,16 % de ramas, 91,56 % de funciones y 95 % de líneas.
- EJECUTADO. Carga de 68 ficheros distintos y catálogo en el almacén público, comprobados por SHA-256. Se conserva la foto repetida en la secuencia de 69. Instagram permitió acceder a 12 publicaciones en la vista pública. Sin sesión ni operaciones de escritura sobre la cuenta.
- EJECUTADO. Playwright con HTTPS local, 78 de 78 pruebas en Chromium, Firefox y WebKit. En la primera ejecución del caso táctil Firefox no tenía habilitada la emulación de tacto. Se activó en el contexto de la prueba y se repitió la suite íntegra.
- Diferencias respecto al plan. Las galerías tienen de tres a nueve fotos según la publicación. Se sustituyeron las cuatro rutas de ejemplo y sus kilómetros por datos del diario. Las once coordenadas de lugar se pueden editar. La publicación sin ubicación omite el mapa. Las altas y revisiones se leen en tiempo de petición. La administración y la bandeja funcionan directamente con almacenamiento local o Blob. No se configuraron Payload, Postgres ni sus migraciones.
- Las pruebas de servidor usan Node, el carrusel usa jsdom y Playwright usa la compilación local con HTTPS para probar las cookies seguras. Las variables y el almacén privado remotos quedan pendientes. Los intentos de acceso y los envíos se limitan por instancia.
- BLOQUEADO para archivo del cambio inicial. Faltan las tareas de CMS, verificaciones manuales, la ejecución remota de CI y la validación en producción. No se ha desplegado, enviado al repositorio remoto ni autorizado el archivo.

## Revisión independiente y segunda verificación

- HIGH corregido. La primera verificación detectó ficheros de prueba de .data en diez manifiestos. La exclusión de rutas en next.config.ts dejó un manifiesto del proxy con datos locales. Se excluyeron los accesos locales del rastreo de Turbopack y se añadió .vercelignore. El control de e2e/check-traces.mjs falló con el paquete anterior y ahora pasa con los 19 manifiestos de producción. El comando de compilación incluye este control.
- MEDIUM corregido. La portada ahora solo usa getStories, igual que la galería. El adaptador REST opcional no puede introducir enlaces huérfanos en la portada.
- Los 68 archivos de foto y el JSON publicados coinciden con sus huellas SHA-256 tras una nueva lectura. El verificador independiente confirmó también las 69 posiciones del catálogo y sus 12 publicaciones.
- El flujo de CI está definido y se validó la sintaxis YAML. Su ejecución remota sigue pendiente. No se ha ejecutado una publicación ni se han configurado credenciales privadas de producción.

## Resultado final local

- APPROVED para el alcance funcional local en la segunda revisión independiente. El cierre de la especificación inicial sigue BLOCKED por los pendientes del plan original.
- El control de Lighthouse 13.9.1 en la portada de producción local detectó tres objetivos táctiles pequeños y un desplazamiento del pie durante la carga. Los indicadores conservan una marca visual pequeña dentro de un botón de 32 × 32 px. La portada reserva espacio para las fotografías y muestra el texto inicial mientras carga el catálogo.
- Resultado de la última medición móvil de la portada local con fotos reales de Blob, 100/100 en rendimiento y accesibilidad, LCP 0,9 s y CLS 0. Es una medición de laboratorio. No se midió una web desplegada.
- Última compilación verificada con 19 manifiestos limpios y 78/78 pruebas de navegador. Las auditorías axe no detectaron infracciones graves o críticas en las rutas probadas. Los tests de navegador simulan medios externos salvo la captura de portada. La disponibilidad real se verificó aparte por SHA-256 y en navegador.
- Riesgo residual bajo. pnpm peers check indica rangos de pares no satisfechos para @types/node y algunos plugins de ESLint. Los scripts de tipos, lint, pruebas y compilación pasaron con las versiones instaladas.

## Regresión de navegación en la galería

REQ-GAL → TASK-4.2 y TASK-4.3 → TEST-GAL-DEV → VERIFY-PASS local. Se reprodujo el diagnóstico de acceso dinámico de Next.js 16.5.3 en /historias y /historias/[slug] con Next en desarrollo y las peticiones del navegador sin interceptar. El límite de Suspense del layout compartido no cubría todos los cambios entre páginas. Se sustituyó por loading.tsx en cada segmento, manteniendo la lectura por petición, los metadatos de cada historia y el estado de carga accesible.

El comando pnpm test:gallery:dev detectó el fallo al retirar temporalmente el límite de [slug] y pasó al restituirlo. Pasaron también pnpm lint, pnpm typecheck, pnpm test:unit --coverage (86 pruebas) y pnpm build (19 manifiestos limpios). No se desactivó la validación de navegación ni se introdujo caché entre peticiones.

La revisión independiente de esta regresión resultó APPROVED. Pasaron 78/78 pruebas de navegador sobre la compilación local con Chromium, Firefox y WebKit.

## Ajustes de portada y publicación futura

| Requisito | Tarea | Evidencia | Resultado |
| --- | --- | --- | --- |
| REQ-LP-TOTALES | TASK-LP-TOTALES. Usar el catálogo entero para los contadores y las miniaturas | TEST-LP en landing.spec.ts, 12 historias y 69 fotografías en ambos lugares | VERIFY-PASS local |
| REQ-CURSOR | TASK-CURSOR. Unificar el cursor de enlaces y botones habilitados, incluido el visor | TEST-CURSOR en a11y.spec.ts y gallery.spec.ts, comprobación del estilo calculado en las rutas públicas y privadas | VERIFY-PASS local |
| REQ-ICON | TASK-ICON. Convertir el logo de la cabecera a ICO con canal alfa | TEST-ICON en landing.spec.ts y comparación RGBA de 16, 32, 48, 64 y 128 px con el original redimensionado | VERIFY-PASS local |
| REQ-CONT-OFF | TASK-CONT-OFF. Ocultar el enlace, responder 404 y bloquear el envío en servidor con CONTACT_ENABLED | TEST-CONT en contact.spec.ts y actions.test.ts | VERIFY-PASS local |
| REQ-GAL-404 | TASK-GAL-404. Invocar notFound en el destino de la reescritura para enlaces inexistentes | TEST-GAL en gallery.spec.ts comprobó el aviso y el enlace de retorno. El HTTP 200 inicial se corrigió a 404 | VERIFY-PASS local |
| REQ-IG | TASK-IG. Preparar la publicación en el perfil tras guardar la historia en la web | Revisión de código del formulario, la ruta autenticada y el adaptador de Meta. Se exige producción en Vercel, configuración expresa, formulario que anuncie Instagram y cuenta coincidente | APPROVED en segunda revisión estática. Integración real NOT VERIFIED por instrucción expresa |

No se ejecutaron subidas de prueba ni se accedió a la cuenta. Las pruebas de navegador excluyen el flujo de alta y desactivan la integración. Las historias anteriores y las revisiones de ubicación quedan fuera del flujo de publicación. Un fallo de Instagram conserva la historia en la web. Si falla la limpieza de copias JPEG temporales en Blob, queda un aviso en el servidor. El token requiere renovación. No se ha configurado ni desplegado la integración.

## Carrusel de la última historia

La última indicación sustituye el carrusel de cuatro historias. El carrusel grande recorre las fotografías de la primera historia del catálogo ordenado por fecha descendente. El título y el enlace permanecen fijos. Todas las historias tienen enlaces propios debajo, incluida la última. La portada no usa el adaptador opcional de Payload.

REQ-SLIDER → TASK-SLIDER → TEST-SLIDER. La revisión estática independiente resultó APPROVED. La prueba de Carousel.test.tsx cubre el caso de una sola foto sin controles. carousel-navigation.test.ts comprueba la sincronización de contador, indicadores y selector, el cierre del ciclo en ambos sentidos, el foco y la retirada de listeners. Las pruebas de portada verifican la URL original de las fotos que procesa el optimizador, los enlaces del catálogo, el teclado y el gesto táctil.

VERIFY-PASS local para REQ-SLIDER. Tras la última indicación pasaron pnpm lint, pnpm typecheck, pnpm build con 19 manifiestos limpios, 56 pruebas seleccionadas de Vitest en 8 ficheros y 45 pruebas de portada y accesibilidad de Playwright en Chromium, Firefox y WebKit. Las verificaciones anteriores de galería y contacto pasaron junto con la portada previa en 63 casos. No se ejecutó la suite de publicación. La animación de entrada de la galería conserva el desplazamiento y mantiene la opacidad del texto para preservar su contraste.

Comprobación conjunta sobre la última compilación. Pasaron 66 de 66 casos en landing.spec.ts, gallery.spec.ts, contact.spec.ts y a11y.spec.ts con dos trabajadores. Las capturas locales a 375 y 1440 px, con los medios remotos sustituidos, confirmaron el selector en la quinta foto y los doce enlaces de historias en ambos tamaños.

## Última historia con navegación exclusiva por puntos

REQ-PUNTOS → TASK-PUNTOS → TEST-PUNTOS → VERIFY-PASS local. La indicación posterior sustituye los controles anteriores de portada. Solo los puntos permiten cambiar la foto con clic, toque o activación mediante teclado. El visor de los álbumes conserva sus controles. La nueva prueba del componente detectó el deslizador antes del cambio y pasó después de retirarlo. Revisión estática independiente APPROVED.

Pasaron pnpm lint, pnpm typecheck, pnpm build, 57 casos seleccionados de Vitest y 48 de Playwright en landing.spec.ts y gallery.spec.ts con Chromium, Firefox y WebKit. Se seleccionó la foto 3 de 5 en las capturas locales de 375 y 1440 px. No hubo publicaciones ni despliegue.

## Carrusel de tarjetas de Historias en el camino

REQ-TARJETAS → TASK-TARJETAS → TEST-TARJETAS → VERIFY-PASS local. Una fila con cuatro tarjetas a 1440 px, dos a 768 px y una a 375 px mantiene los doce enlaces a los álbumes. Las flechas desplazan un grupo. El teclado permite enfocar los enlaces con las flechas, Inicio y Fin. La foto elegida mediante los puntos de la última historia se conserva al avanzar y retroceder por las tarjetas.

La prueba de distribución detectó las filas de la cuadrícula anterior. Se comprobó la carga diferida de las miniaturas recorriendo los tres grupos de escritorio. Las capturas con imágenes sustituidas permitieron comprobar la distribución a los tres tamaños. Revisión estática independiente APPROVED. Pasaron pnpm build, pnpm lint, pnpm typecheck, 57 casos seleccionados de Vitest y 48 de Playwright en landing.spec.ts y a11y.spec.ts con Chromium, Firefox y WebKit. Sin publicaciones ni despliegue.

## Acceso de demostración en desarrollo

REQ-DEMO → TASK-DEMO → TEST-DEMO → VERIFY-PASS local. La configuración temporal de desarrollo queda fuera de Git y de los despliegues. El mínimo habitual se mantiene en producción y en Vercel. La revisión estática aprobó ese aislamiento y señaló que era necesario limitar también la escucha de red. Se ajustó pnpm dev y se comprobó con lsof que el servidor escucha únicamente en 127.0.0.1:3000.

Pasaron las 10 pruebas de admin-auth, lint, tipos y compilación. Se verificaron entrada, recarga autenticada y salida del panel en el navegador local. Las 6 pruebas de acceso y accesibilidad del panel pasaron con credenciales efímeras en Chromium, Firefox y WebKit. Sin cambios en producción ni envíos de contenido.

## Borrador editable a partir de las fotos

REQ-META → TASK-META → TEST-META → VERIFY-PASS local. En /admin la selección de una a diez fotos genera propuestas editables de título, relato, lugar, región, fecha, coordenadas y descripción individual. Se leen JPEG, PNG y WebP antes de comprimir. El servidor privado solo recibe el punto GPS cuando falta información geográfica y consulta un catálogo local. La localidad más cercana en 15 km puede diferir del municipio real. El usuario puede corregirla o quitar el punto antes de publicar. Sin información suficiente se solicita completar los campos obligatorios.

La revisión detectó una posible mezcla de paradas y la pérdida de descripciones tras una selección inválida. Se corrigieron y se añadieron pruebas en app/admin/photo-metadata.test.ts y e2e/photo-metadata.spec.ts. lib/photo-location.test.ts comprueba la búsqueda y el acceso protegido. En Chromium se detectó una selección antes de que el lector estuviera listo. La prueba que retrasa los scripts falló en la compilación anterior y pasó con el formulario desactivado hasta la hidratación. Se verificó que escribir durante la consulta GPS mantiene las correcciones. Revisión estática independiente final APPROVED.

Pasaron pnpm lint, pnpm typecheck, pnpm build, 80 pruebas de Vitest en 11 archivos, 9 pruebas de Playwright del panel en Chromium, Firefox y WebKit y openspec validate liberty-en-ruta-foundations. Solo se usaron imágenes sintéticas para el borrador. Se excluyeron las pruebas de publicación. Sin envíos de fotos, cambios en Instagram, despliegue ni archivo del cambio.
