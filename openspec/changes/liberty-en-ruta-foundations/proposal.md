# Proposal

## Why

Liberty en ruta es un diario de viajes en autocaravana y archivo visual de historias que actualmente existe solo como mockups HTML estáticos (generados con Stitch). El proyecto necesita convertirse en una aplicación Next.js 16 completa con App Router, incluyendo un Design System cohesivo basado en la identidad visual de Liberty (azul océano, verde pradera, ámbar sol), tres páginas funcionales (Landing, Galería de Historias, Contacto), gestión de contenido vía Payload CMS, optimización de imágenes con Vercel Blob, y cumplimiento WCAG 2.2 AA.

## What Changes

- **Design System completo** como CSS custom properties en `globals.css` usando Tailwind v4 `@theme` inline: colores (primario, secundario, terciario, superficies, semánticos), tipografía (Crimson Pro, Merriweather Sans, Spline Sans Mono), spacing (gutter-xs a gutter-xl, section, section-lg, page-margin), border-radius (sm a full), motion tokens (state-change 150ms, carousel-slide 300ms, surface-enter 250ms)
- **Cuatro páginas App Router** con arquitectura Server Components por defecto + Client Components selectivos:
  - `/` (Landing) — Server Component + Carousel Client Component
  - `/historias` (Galería index) — Server Component + Tabs Client Component
  - `/historias/[slug]` (Historia individual) — Server Component dinámico + Lightbox Client Component
  - `/contacto` — Server Component + Form Client Component con Server Action
- **Payload CMS** auto-hosted (TypeScript nativo) para gestión de historias, paradas, fotos y metadatos; colección `stories` con campos: slug, title, summary, region, date, km, days, photos[] (stop, coords, title, caption, image)
- **Vercel Blob** para almacenamiento y entrega de imágenes (24+ fotos) con Next.js Image Optimization (`remotePatterns` configurado)
- **Formulario de contacto** con Server Action + validación Zod (nombre, email, instagram opcional, zona/título, mensaje, adjunto foto opcional, consentimiento). Este formulario es solo para el administrador para subir sus propias historias; no es un formulario de participación pública.
- **Accesibilidad WCAG 2.2 AA**: testing automatizado axe-core (CI) + revisiones manuales (contraste, focus visible, ARIA landmarks, keyboard nav, alt texts, prefers-reduced-motion)
- **Testing**: Vitest (unit/integration para utils, hooks, Server Actions), Playwright (E2E para flujos críticos: navegación, carrusel, tabs, lightbox, formulario), axe-core integrado en Playwright
- **Routing dinámico** `/historias/[slug]` para deep-linking SEO-friendly y compartible
- **Estructura i18n-ready**: keys de traducción en archivos, router preparado para `/es/`, `/en/` futuro, pero solo español implementado
- **Animaciones CSS nativo**: transitions + @keyframes usando motion tokens del design system, respetando `prefers-reduced-motion`

## Capabilities

### New Capabilities

- `design-system`: Tokens de diseño (colores, tipografía, spacing, radius, motion) como CSS custom properties consumibles vía Tailwind v4 `@theme`; base para todos los componentes visuales
- `landing-page`: Página de inicio con hero descriptivo, snapshot destacado, carrusel interactivo de 4 historias, strip de thumbnails, estadísticas (4 historias, 24 fotos, 3.420 km)
- `story-gallery`: Galería de historias con tabs para selección, cabecera dinámica (región, título, resumen, stats), grid de 6 fotos por historia, lightbox modal con navegación, ruta dinámica `/historias/[slug]`
- `contact-form`: Formulario de participación con tipos (proponer ruta, enviar fotos, consulta), campos validados (Zod), adjunto opcional, consentimiento, Server Action para envío, banner de confirmación. Solo uso del administrador para subir sus propias historias.
- `payload-cms`: Integración Payload CMS auto-hosted para CRUD de historias y fotos; tipos TypeScript generados; API de lectura para Server Components
- `image-optimization`: Vercel Blob + Next.js Image Optimization para entrega performante de 24+ fotos (formato moderno, responsive, CLS protection)
- `accessibility`: Cumplimiento WCAG 2.2 AA verificado con axe-core (automatizado en CI) + checklist manual; tokens de motion respetan `prefers-reduced-motion`
- `testing-infrastructure`: Vitest + Playwright + axe-core configurados; scripts CI; coverage thresholds

### Modified Capabilities

- (ninguna — proyecto nuevo sin specs previas)

## Impact

**Archivos a crear/modificar:**

- `app/globals.css` — Design System completo (reemplaza contenido actual)
- `app/layout.tsx` — Fuentes Google (Crimson Pro, Merriweather Sans, Spline Sans Mono), metadata ES, estructura HTML
- `app/page.tsx` — Landing page (Server Component)
- `app/historias/page.tsx` — Galería index (Server Component)
- `app/historias/[slug]/page.tsx` — Historia individual (Server Component dinámico)
- `app/contacto/page.tsx` — Contacto (Server Component)
- `components/` — Client Components: `Carousel`, `StoryTabs`, `Lightbox`, `ContactForm`, `Header`, `Footer`
- `lib/` — Utilidades: `payload.ts` (cliente CMS), `actions.ts` (Server Actions), `validations.ts` (Zod schemas), `image.ts` (helpers Vercel Blob), `utils.ts` (helpers generales)
- `content/` — Types TypeScript para historias (`story.ts`)
- `payload.config.ts` — Configuración Payload CMS (colecciones, campos, upload)
- `next.config.ts` — `remotePatterns` para lh3.googleusercontent.com (migración) + Vercel Blob
- `package.json` — Dependencias: payload, @vercel/blob, zod, @hookform/resolvers, react-hook-form, vitest, @playwright/test, @axe-core/playwright, @testing-library/react, jsdom
- `vitest.config.ts`, `playwright.config.ts` — Config testing
- `.github/workflows/ci.yml` — Pipeline CI con lint, typecheck, test, a11y
- `openspec/specs/design-system/spec.md`, `openspec/specs/landing-page/spec.md`, `openspec/specs/story-gallery/spec.md`, `openspec/specs/contact-form/spec.md`, `openspec/specs/payload-cms/spec.md`, `openspec/specs/image-optimization/spec.md`, `openspec/specs/accessibility/spec.md`, `openspec/specs/testing-infrastructure/spec.md`

**Dependencias nuevas:** payload, @vercel/blob, zod, react-hook-form, @hookform/resolvers, vitest, @playwright/test, @axe-core/playwright, @testing-library/react, jsdom, @types/react, @types/node

**Riesgos:** Migración de 24+ imágenes de URLs externas a Vercel Blob (coordinar subida); setup Payload CMS en Vercel (configurar PostgreSQL/Blob storage); sincronización tipos TypeScript desde Payload; performance carrusel/lightbox en móvil.