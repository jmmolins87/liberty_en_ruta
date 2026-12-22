# Liberty en ruta — Especificación del proyecto

Este documento consolida el alcance, capacidades, requisitos y trazabilidad del cambio OpenSpec `liberty-en-ruta-foundations`. Los artefactos detallados viven en `openspec/changes/liberty-en-ruta-foundations/`.

## Cambio

- **ID:** `liberty-en-ruta-foundations`
- **Esquema:** `spec-driven`
- **Estado:** Planificación completa (proposal, specs, design, tasks creados)
- **Proyecto:** Next.js 16.5.3 + Tailwind v4 + App Router

---

## Objetivo

Convertir los mockups HTML estáticos de Stitch (Landing, Galería de Historias, Contacto) en una aplicación Next.js 16 completa con:

- Design System cohesivo (azul océano `#005284`, verde pradera `#306C00`, ámbar sol `#F4A922`)
- 4 páginas App Router con Server Components por defecto + Client Components selectivos
- Payload CMS auto-hosted para gestión de historias y fotos (admin-only)
- Vercel Blob + Next.js Image Optimization para 24+ fotos
- Formulario de admin para subir historias (Server Action + Zod)
- Cumplimiento WCAG 2.2 AA (axe-core automatizado + revisiones manuales)
- Testing: Vitest + Playwright + axe-core

---

## Capabilities (8)

| Capability | Descripción | Spec |
|------------|-------------|------|
| `design-system` | Tokens CSS (colores, tipografía, spacing, radius, motion) vía Tailwind v4 `@theme` | `openspec/changes/.../specs/design-system/spec.md` |
| `landing-page` | Hero, snapshot, carrusel 4 historias, thumbnails, stats | `specs/landing-page/spec.md` |
| `story-gallery` | Tabs, header stats, grid 6 fotos, lightbox, ruta `/historias/[slug]` | `specs/story-gallery/spec.md` |
| `contact-form` | Formulario admin-only: tipo, campos Zod, archivo, consent, Server Action | `specs/contact-form/spec.md` |
| `payload-cms` | Colección `stories`, upload Vercel Blob, types TS, read API, admin `/admin` | `specs/payload-cms/spec.md` |
| `image-optimization` | Vercel Blob + Next Image, remotePatterns, responsive, CLS < 0.1 | `specs/image-optimization/spec.md` |
| `accessibility` | WCAG 2.2 AA: contraste, focus, ARIA, teclado, alt, motion, CI | `specs/accessibility/spec.md` |
| `testing-infrastructure` | Vitest + Playwright + axe-core, CI pipeline, scripts package.json | `specs/testing-infrastructure/spec.md` |

---

## Requisitos destacados (REQ)

### Design System (REQ-DS)
- REQ-DS-01: Colores de marca como CSS custom properties (primary `#005284`, secondary `#306C00`, etc.)
- REQ-DS-02: Tipografía (Crimson Pro, Merriweather Sans, Spline Sans Mono) con tokens display/headline/title/body/label/mono
- REQ-DS-03: Spacing 8px base (gutter-xs→xl, section 48px, section-lg 64px, page-margin 24px)
- REQ-DS-04: Border-radius sm→full (4px→9999px)
- REQ-DS-05: Motion tokens (state-change 150ms, carousel-slide 300ms, surface-enter 250ms) respetando `prefers-reduced-motion`

### Landing Page (REQ-LP)
- REQ-LP-01: Hero con badge, H1, 2 párrafos, CTA, stats pill
- REQ-LP-02: Featured snapshot (aspect 4/3, región, título, coordenadas)
- REQ-LP-03: Carrusel interactivo 4 historias con prev/next/dots/thumbs/teclado
- REQ-LP-04: Header sticky + footer con branding

### Story Gallery (REQ-SG)
- REQ-SG-01: Tabs 4 historias con pushState y estado activo
- REQ-SG-02: Header con región, título, resumen, stats (mono tabular)
- REQ-SG-03: Grid 6 fotos responsive (1/2/3 columnas)
- REQ-SG-04: Lightbox con navegación (arrows, Escape, focus trap)
- REQ-SG-05: Ruta dinámica `/historias/[slug]` con SSG/SSR + 404

### Contact Form (REQ-CF)
- REQ-CF-01: Radio tipos (Proponer ruta por defecto, Enviar fotos, Consulta)
- REQ-CF-02: Campos requeridos (nombre, email, zona, mensaje) + validación Zod
- REQ-CF-03: Instagram opcional + archivo imagen (JPG/PNG, max 10MB)
- REQ-CF-04: Checkbox consentimiento requerido
- REQ-CF-05: Server Action → Vercel Blob + draft en Payload CMS

### Payload CMS (REQ-PC)
- REQ-PC-01: Colección `stories` (slug, title, summary, region, date, km, days, photos[])
- REQ-PC-02: Upload field → Vercel Blob
- REQ-PC-03: TypeScript types generados (`payload-types.ts`)
- REQ-PC-04: Read API para Server Components (fetch por slug y todos)
- REQ-PC-05: Admin UI en `/admin` con autenticación

### Image Optimization (REQ-IO)
- REQ-IO-01: `remotePatterns` para `lh3.googleusercontent.com` y `*.vercel-storage.com`
- REQ-IO-02: Imágenes responsive con `sizes`, formatos modernos (AVIF/WebP)
- REQ-IO-03: CLS < 0.1 (dimensiones explícitas o `fill`)

### Accesibilidad (REQ-A11y)
- REQ-A11y-01: Contraste ≥ 4.5:1 texto normal
- REQ-A11y-02: Focus visible (2px outline, offset 2px, primary)
- REQ-A11y-03: ARIA landmarks y roles correctos (carousel, lightbox, tabs)
- REQ-A11y-04: Navegación completa por teclado
- REQ-A11y-05: Alt text descriptivo en imágenes de contenido
- REQ-A11y-06: `prefers-reduced-motion` → transiciones 0ms
- REQ-A11y-07: axe-core en CI, 0 violaciones critical/serious

### Testing (REQ-TI)
- REQ-TI-01: Vitest configurado (jsdom, coverage 80/70/70/80)
- REQ-TI-02: Playwright E2E (chromium/firefox/webkit, baseURL localhost:3000)
- REQ-TI-03: axe-core integrado en Playwright
- REQ-TI-04: CI con lint, typecheck, test:unit, test:e2e, test:a11y
- REQ-TI-05: Scripts en package.json (test:unit, test:e2e, test:a11y, test:all)

---

## Matriz de trazabilidad (resumen)

```
REQ-DS-01 → TASK-2.1 → unit: token output → bg-primary = #005284
REQ-DS-02 → TASK-2.1 → unit: font classes → text-display-lg = Crimson Pro 48px
REQ-LP-03 → TASK-5.1 → e2e: landing.spec.ts → carrusel nav funciona
REQ-SG-01 → TASK-5.2 → e2e: gallery.spec.ts → tabs + pushState
REQ-SG-04 → TASK-5.3 → e2e: gallery.spec.ts → lightbox open/nav/close
REQ-CF-05 → TASK-6.2 → e2e: contact.spec.ts → draft en Payload
REQ-PC-01 → TASK-3.1 → manual: admin UI → 4 stories creadas
REQ-A11y-07 → TASK-8.4 → CI: test:a11y → 0 violaciones
```

---

## Arquitectura de carpetas (planeada)

```
app/
  globals.css          # Design System @theme
  layout.tsx           # Fuentes, metadata ES
  page.tsx             # Landing (Server)
  historias/
    page.tsx           # Galería index (Server)
    [slug]/
      page.tsx         # Historia individual (Server)
  contacto/
    page.tsx           # Contacto (Server)
components/
  ui/                  # Primitivas reutilizables
  Carousel.tsx         # Client
  StoryTabs.tsx        # Client
  Lightbox.tsx         # Client
  ContactForm.tsx      # Client
  Header.tsx           # Server
  Footer.tsx           # Server
lib/
  payload.ts           # Payload client (server-only)
  actions.ts           # Server Actions
  validations.ts       # Zod schemas
  image.ts             # Vercel Blob helpers
content/
  story.ts             # TypeScript types (mirror Payload)
e2e/
  landing.spec.ts
  gallery.spec.ts
  contact.spec.ts
  a11y.spec.ts
payload.config.ts
next.config.ts
vitest.config.ts
playwright.config.ts
```

---

## Artefactos OpenSpec

Todos los artefactos están en:

```
/Users/juanmamc/Documentos/liberty-en-ruta/openspec/changes/liberty-en-ruta-foundations/
├── proposal.md
├── design.md
├── tasks.md
└── specs/
    ├── accessibility/spec.md
    ├── contact-form/spec.md
    ├── design-system/spec.md
    ├── image-optimization/spec.md
    ├── landing-page/spec.md
    ├── payload-cms/spec.md
    ├── story-gallery/spec.md
    └── testing-infrastructure/spec.md
```

**Estado:** `isPlanningComplete: true` — listo para pasar a implementación (Build Mode → `/spec-impl`).

---

*Generado por el flujo SDD/OpenSpec. Fecha: 17 Dec 2026.*