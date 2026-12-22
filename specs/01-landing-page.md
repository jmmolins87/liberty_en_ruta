# Spec: Landing Page (`/`)

**Capability:** `landing-page`
**Change:** `liberty-en-ruta-foundations`
**Estado:** Aprobado
**Proyecto:** Liberty en ruta — Next.js 16 + Tailwind v4 + App Router

---

## Propósito

Renderizar la página de inicio pública en `/` con sección hero, snapshot destacado, carrusel interactivo de 4 historias, strip de thumbnails y estadísticas — todo estilizado con el Design System y accesible.

---

## Requisitos y escenarios

### REQ-LP-01: Metadatos de página y estructura HTML

La página SHALL renderizar con estructura HTML5 correcta, idioma español, meta viewport y título descriptivo.

#### Scenario: Page has correct head metadata
- **WHEN** page loads
- **THEN** `<html lang="es">`, `<meta charset="UTF-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1.0">`, `<title>Liberty en ruta — Diario de viajes en autocaravana</title>`

#### Scenario: Material Symbols font loaded
- **WHEN** page loads
- **THEN** Material Symbols Outlined font cargado desde Google Fonts con peso variable (100..700) y fill (0..1)

#### Scenario: Body uses design system base classes
- **WHEN** page renders
- **THEN** `<body class="bg-surface text-on-surface antialiased">` con wrapper de altura mínima de viewport

---

### REQ-LP-02: Header sticky con navegación y branding

La página SHALL renderizar un header sticky en la parte superior con logo, nombre de marca, handle de Instagram y 3 enlaces de navegación con estado activo.

#### Scenario: Header structure and styling
- **WHEN** header renders
- **THEN** `sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant`, max-width 1200px centrado, padding responsive (px-gutter-md md:px-page-margin py-gutter-md)

#### Scenario: Logo link con imagen y texto
- **WHEN** logo renders
- **THEN** `<a>` con `href="/"` (home), imagen del logo (w-10 h-10 md:w-11 md:h-11 rounded-full object-cover border border-outline-variant), nombre de marca "Liberty en ruta" (font-headline text-title-md md:text-title-lg text-on-surface group-hover:text-primary transition-colors duration-state-change), handle "@Liberty_en_ruta" (hidden sm:block font-mono text-mono-sm text-on-surface-variant)

#### Scenario: Navigation links con estado activo
- **WHEN** nav renders
- **THEN** 3 enlaces: Inicio (activo: bg-primary text-on-primary), Historias, Contacto — todos px-gutter-sm md:px-gutter-md py-gutter-xs md:py-gutter-sm rounded-full font-body text-label-lg whitespace-nowrap con hover:bg-surface-container-low hover:text-primary transition-colors duration-state-change; el enlace activo usa aria-current="page"

#### Scenario: Header permanece visible al hacer scroll
- **WHEN** el usuario hace scroll hacia abajo
- **THEN** el header se mantiene en la parte superior con separador de borde

---

### REQ-LP-03: Sección Hero con titular editorial y descripción

La página SHALL renderizar un hero con badge ("DIARIO DE AUTOCARAVANA"), H1 titular ("Viajar sin prisas, despertar frente al horizonte"), dos párrafos del cuerpo, botón CTA primario ("Explorar el carrusel") y píldora de estadísticas (4 historias · 24 fotos · 3.420 km).

#### Scenario: Hero renderiza todo el contenido en desktop
- **WHEN** viewport width ≥ 1024px
- **THEN** layout muestra grid 7/12 para la copia, 5/12 para el snapshot destacado lado a lado (grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center)

#### Scenario: Hero se apila en móvil
- **WHEN** viewport width < 768px
- **THEN** la copia se apila arriba del snapshot, columna única, padding horizontal 16px (px-gutter-md md:px-page-margin pt-section pb-section)

#### Scenario: Badge con icono y texto mono
- **WHEN** badge renderiza
- **THEN** `inline-flex items-center self-start gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-secondary-container text-on-secondary-container` con Material Symbol "explore" (text-label-lg, aria-hidden="true") y texto "DIARIO DE AUTOCARAVANA" (font-mono text-mono-sm)

#### Scenario: H1 titular usa token de display con tamaño responsivo
- **WHEN** H1 renderiza
- **THEN** `font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance` con atributos data: `data-component-id="typography-display" data-component-type="typography" data-component-variant="display" data-design-text-token="display-lg"`

#### Scenario: Párrafos del cuerpo usan tokens de body con pretty wrapping
- **WHEN** párrafos renderizan
- **THEN** Primer párrafo: `font-body text-body-lg text-on-surface-variant text-pretty` con `data-component-id="typography-body" data-component-type="typography" data-component-variant="body" data-design-text-token="body-lg"`, texto en negrita en `text-on-surface font-semibold`; Segundo párrafo: `font-body text-body-md text-on-surface-variant text-pretty` con `data-design-text-token="body-md"`

#### Scenario: Botón CTA usa variante primaria con icono
- **WHEN** botón CTA renderiza
- **THEN** `<a href="#carrusel-historias">` con `inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-full bg-primary text-on-primary hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change ease-state-change`, texto "Explorar el carrusel" (font-body text-label-lg), Material Symbol "arrow_downward" (text-title-md, aria-hidden="true"), `data-component-id="button-primary" data-component-type="button" data-component-variant="primary"`

#### Scenario: Píldora de estadísticas muestra 3 métricas con números mono
- **WHEN** píldora renderiza
- **THEN** `flex flex-wrap items-center gap-x-gutter-md gap-y-gutter-xs px-gutter-md py-gutter-sm rounded-xl md:rounded-full bg-surface-container-low border border-outline-variant min-w-0` con 3 ítems: "4 historias", "24 fotografías", "3.420 km" — cada uno con `font-mono text-mono-sm text-primary tabular-nums` para el número y `font-body text-label-sm text-on-surface-variant` para la etiqueta, separados por `·` (text-outline-variant, aria-hidden="true")

---

### REQ-LP-04: Snapshot destacado con última historia

La página SHALL mostrar una tarjeta con imagen de aspecto 4/3, badge de ubicación ("Última salida · Galicia"), título ("Costa da Morte y sus faros") y coordenadas ("43°07'N · 9°13'O").

#### Scenario: Snapshot card estructura y estilo
- **WHEN** snapshot renderiza
- **THEN** `bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-gutter-md` (lg:col-span-5)

#### Scenario: Imagen del snapshot con badge de superposición
- **WHEN** imagen del snapshot renderiza
- **THEN** `relative aspect-[4/3] rounded-lg overflow-hidden bg-surface-container-low` con `` (w-full h-full object-cover, alt descriptivo), badge absoluto abajo-izquierda: `inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-surface-container-lowest border border-outline-variant` conteniendo logo (w-6 h-6 rounded-full object-cover) y texto "Última salida · Galicia" (font-mono text-mono-sm text-on-surface)

#### Scenario: Fila de metadatos del snapshot
- **WHEN** metadatos renderizan
- **THEN** `px-gutter-xs flex items-center justify-between gap-gutter-md` con título "Costa da Morte y sus faros" (font-body text-label-lg text-on-surface) y coordenadas "43°07'N · 9°13'O" (font-mono text-mono-sm text-secondary)

---

### REQ-LP-05: Carrusel interactivo con 4 historias y navegación completa

La página SHALL renderizar un carrusel que muestra una diapositiva a la vez con: imagen de historia (aspecto 16/10), badge de región, distancia/duración, título, descripción y botón "Ver historia completa". Navegación mediante botones prev/next, indicadores de puntos y strip de thumbnails.

#### Scenario: Contenedor del carrusel con roles ARIA
- **WHEN** carrusel renderiza
- **THEN** `section aria-label="Carrusel de historias de viaje" aria-roledescription="carousel" data-component-id="carousel-default" data-component-type="carousel" data-component-variant="default" class="bg-surface-container-lowest rounded-xl border border-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-lg"`, `div aria-live="polite" class="relative overflow-hidden rounded-lg"` interno

#### Scenario: Cada diapositiva tiene ARIA y estructura correctas
- **WHEN** diapositivas renderizan
- **THEN** Cada diapositiva: `div role="group" aria-roledescription="slide" aria-label="X de 4" data-slide-index="N"` (oculta excepto la activa), conteniendo `<a href="/historias/[slug]">` con `group grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`

#### Scenario: Imagen de diapositiva con escala al hover y badge de biblioteca de fotos
- **WHEN** imagen de diapositiva renderiza
- **THEN** `lg:col-span-7 relative aspect-[16/10] rounded-lg overflow-hidden bg-surface-container` con `` (w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-carousel-slide ease-carousel-slide), badge absoluto arriba-izquierda: `inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-surface-container-lowest border border-outline-variant` con Material Symbol "photo_library" (text-label-lg text-primary, aria-hidden="true") y texto "6 fotos · Abrir historia" (font-mono text-mono-sm text-on-surface)

#### Scenario: Contenido de diapositiva con badge de región, título, descripción, CTA
- **WHEN** contenido de diapositiva renderiza
- **THEN** `lg:col-span-5 flex flex-col gap-gutter-md p-gutter-sm md:p-gutter-md` conteniendo: badge de región + distancia/duración (`flex items-center gap-gutter-sm` con región `px-gutter-sm py-gutter-xs rounded bg-secondary-container text-on-secondary-container font-mono text-mono-sm` y distancia `font-mono text-mono-sm text-on-surface-variant tabular-nums`), H3 título (font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface group-hover:text-primary transition-colors duration-state-change, `data-design-text-token="headline-lg"`), párrafo descripción (font-body text-body-md text-on-surface-variant text-pretty, `data-design-text-token="body-md"`), botón CTA (pt-gutter-sm, `inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-primary text-on-primary group-hover:bg-primary-container transition-colors duration-state-change` con texto "Ver historia completa" font-body text-label-lg y Material Symbol "arrow_forward" text-title-md aria-hidden="true")

#### Scenario: Carrusel muestra primera historia por defecto
- **WHEN** page loads
- **THEN** diapositiva 1 (Costa da Morte) visible, punto 1 activo, contador lee "Historia 01 / 04"

#### Scenario: Botón next avanza a siguiente historia
- **WHEN** usuario hace clic en botón next
- **THEN** carrusel avanza a siguiente diapositiva, contador se actualiza, indicador de punto se actualiza

#### Scenario: Botón prev regresa a historia anterior
- **WHEN** usuario hace clic en botón prev en diapositiva 2
- **THEN** carrusel regresa a diapositiva 1

#### Scenario: Punto salta a historia específica
- **WHEN** usuario hace clic en punto 3
- **THEN** carrusel muestra diapositiva 3 (Algarve), contador lee "Historia 03 / 04"

#### Scenario: Strip de thumbnails salta a historia específica
- **WHEN** usuario hace clic en thumbnail 4
- **THEN** carrusel muestra diapositiva 4 (Picos), thumbnail 4 resaltado con borde primario

#### Scenario: Navegación por teclado del carrusel funciona
- **WHEN** usuario enfoca carrusel y presiona ArrowRight/ArrowLeft
- **THEN** carrusel avanza/retrocede en consecuencia

#### Scenario: Carrusel respeta prefers-reduced-motion
- **WHEN** usuario tiene `prefers-reduced-motion: reduce`
- **THEN** transiciones de diapositiva son instantáneas (0ms duración), escala al hover deshabilitada

#### Scenario: Contador del carrusel muestra actual/total
- **WHEN** carrusel renderiza
- **THEN** `span.font-mono text-mono-sm text-primary tabular-nums shrink-0` con id="carousel-counter" mostrando formato "Historia 01 / 04"

---

### REQ-LP-06: Barra de controles del carrusel con puntos y botones prev/next

La página SHALL renderizar una barra de controles debajo del carrusel con indicadores de puntos y botones icono prev/next.

#### Scenario: Indicadores de puntos con ARIA
- **WHEN** puntos renderizan
- **THEN** `div role="group" aria-label="Indicadores de historia" class="flex items-center gap-gutter-sm"` con 4 botones: primero `w-8 h-2 rounded-full bg-primary aria-current="true"`, otros `w-2 h-2 rounded-full bg-outline-variant hover:bg-primary aria-current="false"`, todos `transition-colors duration-state-change`, cada uno con `data-dot="N"` y `aria-label="Historia N"`

#### Scenario: Botones icono prev/next con etiquetas ARIA
- **WHEN** botones prev/next renderizan
- **THEN** Ambos `inline-flex items-center justify-center w-11 h-11 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change`; Prev: `bg-surface-container-low text-primary border border-outline-variant hover:bg-surface-container` con `aria-label="Historia anterior"`, Material Symbol "arrow_back" (text-title-md, aria-hidden="true"), id="prev-slide", `data-component-id="button-icon" data-component-type="button" data-component-variant="icon"`; Next: `bg-primary text-on-primary hover:bg-primary-container` con `aria-label="Siguiente historia"`, Material Symbol "arrow_forward", id="next-slide", mismos atributos data

#### Scenario: Layout de barra de controles
- **WHEN** barra de controles renderiza
- **THEN** `flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-outline-variant`

---

### REQ-LP-07: Strip de thumbnails para saltar directo a cualquier historia

La página SHALL renderizar 4 botones de thumbnail debajo del carrusel en grid 1/2/4 columnas (móvil/tablet/desktop), cada uno mostrando imagen de historia, número/región y título.

#### Scenario: Thumbnails renderizan en grid responsivo
- **WHEN** viewport ≥ 1024px
- **THEN** 4 columnas (lg:grid-cols-4); ≥ 640px: 2 columnas (sm:grid-cols-2); < 640px: 1 columna (grid-cols-1), `gap-gutter-md items-stretch`

#### Scenario: Cada botón de thumbnail tiene estructura correcta
- **WHEN** thumbnail renderiza
- **THEN** `button type="button" h-full text-left bg-surface-container-lowest rounded-lg p-gutter-sm flex items-center gap-gutter-md hover:bg-surface-container transition-colors duration-state-change` con `data-jump="N"`, thumbnail activo tiene `border border-primary`, inactivo tiene `border border-outline-variant hover:border-primary`; imagen `w-16 h-12 rounded object-cover shrink-0`, columna de texto: número/región (font-mono text-mono-sm text-primary para activo, text-on-surface-variant para inactivo, `data-design-text-token="mono-sm"`) y título (font-body text-label-lg text-on-surface, `data-design-text-token="label-lg"`)

---

### REQ-LP-08: Footer con branding

La página SHALL renderizar un footer con logo, tagline "Liberty en ruta · Historias en autocaravana" y handle de Instagram.

#### Scenario: Footer estructura y estilo
- **WHEN** footer renderiza
- **THEN** `bg-surface-container-lowest border-t border-outline-variant`, max-width 1200px centrado, `px-gutter-md md:px-page-margin py-gutter-xl flex flex-col sm:flex-row items-center justify-between gap-gutter-md`

#### Scenario: Logo y tagline del footer
- **WHEN** sección izquierda del footer renderiza
- **THEN** Imagen del logo (w-9 h-9 rounded-full object-cover border border-outline-variant), tagline "Liberty en ruta · Historias en autocaravana" (font-body text-body-md text-on-surface-variant, `data-design-text-token="body-md"`)

#### Scenario: Handle de Instagram del footer
- **WHEN** sección derecha del footer renderiza
- **THEN** `@Liberty_en_ruta` (font-mono text-mono-sm text-primary, `data-design-text-token="mono-sm"`)

#### Scenario: Footer permanece abajo
- **WHEN** contenido de página es corto
- **THEN** footer se mantiene en la parte inferior del viewport (main usa `flex-1`)

---

### REQ-LP-09: Estilos focus-visible en todos los elementos interactivos

La página SHALL asegurar que todos los elementos interactivos (enlaces, botones, controles del carrusel) tengan indicadores de foco visibles usando tokens del Design System.

#### Scenario: Focus-visible en todos los elementos interactivos
- **WHEN** usuario tabula por la página
- **THEN** Todos los elementos interactivos muestran `focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary` (contorno 2px, offset 2px, color primario)

---

### REQ-LP-10: Animaciones usan tokens de motion del Design System

La página SHALL usar transiciones CSS con duraciones y easing de los tokens de motion del Design System (state-change 150ms ease-out, carousel-slide 300ms cubic-bezier(0.2,0,0,1)).

#### Scenario: Transiciones de hover en botones/enlaces
- **WHEN** usuario hace hover en botones/enlaces
- **THEN** `transition-colors duration-state-change ease-state-change` (150ms ease-out)

#### Scenario: Transiciones de diapositiva del carrusel
- **WHEN** carrusel cambia de diapositiva
- **THEN** `transition-transform duration-carousel-slide ease-carousel-slide` (300ms cubic-bezier(0.2,0,0,1))

#### Scenario: Escala al hover en imágenes de diapositiva
- **WHEN** usuario hace hover en imagen de diapositiva
- **THEN** `group-hover:scale-[1.02] transition-transform duration-carousel-slide ease-carousel-slide`

---

### REQ-LP-11: Atributos de data para trazabilidad del Design System

Todos los elementos relevantes del Design System SHALL incluir `data-design-text-token` y `data-component-*` para trazabilidad.

#### Scenario: Elementos de tipografía tienen atributos de data
- **WHEN** tipografía renderiza
- **THEN** Elementos incluyen `data-component-id="typography-display|typography-body"`, `data-component-type="typography"`, `data-component-variant="display|body"`, `data-design-text-token="display-lg|body-lg|body-md|headline-lg|label-lg|label-sm|mono-sm|title-lg"`

#### Scenario: Elementos de botón tienen atributos de data
- **WHEN** botones renderizan
- **THEN** Elementos incluyen `data-component-id="button-primary|button-icon"`, `data-component-type="button"`, `data-component-variant="primary|icon"`

#### Scenario: Carrusel tiene atributos de data
- **WHEN** carrusel renderiza
- **THEN** `data-component-id="carousel-default"`, `data-component-type="carousel"`, `data-component-variant="default"`

---

### REQ-LP-12: Comportamiento JavaScript del carrusel (cliente)

El carrusel SHALL implementarse como Client Component con módulo vanilla JS que maneja cambio de diapositiva, sincronización de puntos/thumbnails, actualización de contador y navegación por teclado.

#### Scenario: Carrusel inicializa con 4 diapositivas
- **WHEN** Client Component monta
- **THEN** Selecciona todos `[data-slide-index]`, `[data-dot]`, `[data-jump]`, `#carousel-counter`, `#prev-slide`, `#next-slide`, establece current=0, total=4

#### Scenario: Función showSlide actualiza toda la UI
- **WHEN** showSlide(index) se llama
- **THEN** Actualiza visibilidad de diapositiva (atributo hidden), puntos aria-current y clases (w-8 h-2 vs w-2 h-2), clases de thumbnails (border-primary vs border-outline-variant), texto del contador ("Historia 0X / 04")

#### Scenario: Event listeners para todos los controles
- **WHEN** componente monta
- **THEN** Listeners de click en prev/next (current ±1), puntos (parseInt data-dot), thumbnails (parseInt data-jump)

#### Scenario: Navegación por teclado (mejora opcional)
- **WHEN** usuario presiona ArrowLeft/ArrowRight en carrusel enfocado
- **THEN** Diapositiva anterior/siguiente (puede añadirse mediante listener keydown)

---

## Notas de implementación

### Arquitectura de componentes

| Componente | Tipo | Responsabilidad |
|------------|------|-----------------|
| `Header` | Server Component | Logo, marca, handle, nav con `aria-current` |
| `Hero` | Server Component | Badge, H1, 2 párrafos, CTA, píldora de stats |
| `FeaturedSnapshot` | Server Component | Imagen 4/3, badge overlay, título, coordenadas |
| `Carousel` | Client Component (`'use client'`) | 4 diapositivas, prev/next, dots, thumbnails, contadores |
| `ThumbnailStrip` | Server Component | 4 botones de salto directo, grid responsivo |
| `Footer` | Server Component | Logo, tagline, Instagram |
| `CarouselControls` | Client Component | Puntos ARIA, botones icono prev/next |

### Fuente de datos

4 historias obtenidas de Payload CMS (slug, title, summary, region, date, km, days, photos[0] para thumbnail).

### Imágenes

- Next.js `<Image>` con URLs de Vercel Blob
- `priority` para snapshot destacado del hero
- `loading="lazy"` para carrusel y thumbnails
- `fill` + `sizes` para responsive

### Fuentes

Cargadas vía `next/font/google` (Crimson Pro 600/700, Merriweather Sans 400/600, Spline Sans Mono 500)

### Iconos

Material Symbols Outlined vía Google Fonts variable font

### Breakpoints responsivos

640px (sm), 768px (md), 1024px (lg) por defecto de Tailwind

### Design tokens

Todos los colores, spacing, tipografía, radius y motion desde `globals.css` `@theme`

---

## Matriz de trazabilidad (resumen)

| Requisito | Tarea | Test | Verificación |
|-----------|-------|------|--------------|
| REQ-LP-01 | TASK-4.1 | e2e: landing.spec.ts | HTML metadata correcto |
| REQ-LP-02 | TASK-5.5 | e2e: landing.spec.ts | Header sticky, nav activa |
| REQ-LP-03 | TASK-4.1 | e2e: landing.spec.ts | Hero con todos los elementos |
| REQ-LP-04 | TASK-4.1 | e2e: landing.spec.ts | Snapshot con imagen 4/3 |
| REQ-LP-05 | TASK-5.1 | e2e: landing.spec.ts | Carrusel nav completa |
| REQ-LP-06 | TASK-5.1 | e2e: landing.spec.ts | Dots y prev/next ARIA |
| REQ-LP-07 | TASK-5.1 | e2e: landing.spec.ts | Thumbnails grid 1/2/4 |
| REQ-LP-08 | TASK-5.6 | e2e: landing.spec.ts | Footer con branding |
| REQ-LP-09 | TASK-9.2 | manual: keyboard | Focus visible en interactivos |
| REQ-LP-10 | TASK-2.1 | e2e: reduced motion | Motion tokens correctos |
| REQ-LP-11 | TASK-4.1 | unit: data attributes | Atributos de trazabilidad |
| REQ-LP-12 | TASK-5.1 | unit: carousel JS | showSlide, listeners, counter |