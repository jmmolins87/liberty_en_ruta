# Design

## Context

Proyecto Next.js 16.5.3 recién creado (create-next-app) con Tailwind v4 vía `@tailwindcss/turbopack`. Estructura actual: `app/globals.css` (config mínima), `app/layout.tsx` (fuentes Geist), `app/page.tsx` (placeholder). Recursos de referencia en `resources/stitch_visual_storytelling_landing_page/` con 3 HTML completos (Landing, Galería, Contacto) y design system markdown. OpenSpec inicializado en `openspec/`. Decisiones clave ya tomadas en grill-me (ver proposal.md).

## Goals / Non-Goals

**Goals:**
- Design System completo en `globals.css` vía Tailwind v4 `@theme` inline
- 4 páginas App Router (Landing, Historias index, Historia [slug], Contacto) con arquitectura Server/Client Components
- Payload CMS auto-hosted integrado con colección `stories` y types TypeScript
- Vercel Blob + Next Image Optimization para 24+ fotos
- Formulario admin-only con Server Action + Zod
- Testing infra: Vitest + Playwright + axe-core en CI
- WCAG 2.2 AA compliance verificado automatizado + manual

**Non-Goals:**
- Autenticación de usuarios públicos (solo admin Payload)
- i18n completo (solo estructura ready)
- Comentarios/puntuaciones en historias
- Búsqueda full-text
- PWA/offline
- Analytics (se puede añadir después)

## Decisions

### 1. Design System: Tailwind v4 `@theme` inline en `globals.css`
**Rationale:** Single source of truth en CSS, zero build step extra, tree-shaking nativo, compatible Server Components. El design system de Stitch ya mapea 1:1 a tokens CSS (colores, spacing, tipografía, radius, motion).
**Alternatives considered:** Tokens TypeScript + plugin (más complejo, build step), shadcn/ui (overhead para design system custom completo).

### 2. Arquitectura: Server Components por defecto + Client selectivo
**Rationale:** Contenido mayormente estático → mejor SEO, TTI menor, menos JS. Solo 3 zonas necesitan `'use client'`: Carrusel (Landing), Tabs/Lightbox (Galería), Formulario (Contacto).
**Alternatives considered:** Todo Client Components (más JS, peor SEO), Edge/Streaming (complejidad innecesaria para contenido estático).

### 3. CMS: Payload CMS auto-hosted en Vercel
**Rationale:** TypeScript nativo, React Admin UI, zero vendor lock-in, se hostea en Vercel junto a Next.js, genera types automáticos (`payload generate:types`). Colección `stories` con array `photos` embebido (simplifica queries).
**Alternatives considered:** Sanity (SaaS, vendor lock-in, GROQ), Contentful (caro), JSON local (no editable sin código).

### 4. Imágenes: Vercel Blob + Next Image Optimization
**Rationale:** Nativo en Vercel, zero-config, integra con Next Image, gratis 1GB. `remotePatterns` para Google URLs durante migración.
**Alternatives considered:** Cloudinary (transformaciones potentes pero config extra), Cloudflare Images (barato pero más setup), local `/public` (no escala, sin optimización automática).

### 5. Formulario: Server Action + Zod + React Hook Form
**Rationale:** Progressive enhancement nativo, validación servidor + cliente compartida (Zod), menos boilerplate que API Route. Admin-only → sin captcha/rate-limiting complejo.
**Alternatives considered:** API Route + fetch (más control pero manual loading/error), Formspree/Resend (servicio externo).

### 6. Routing: `/historias/[slug]` dinámica + tabs con pushState
**Rationale:** SEO-friendly, deep-linking compartible, SSG/SSR por historia. Tabs en cliente actualizan URL sin recarga para UX fluida.
**Alternatives considered:** Solo tabs cliente (no indexable), Parallel/Intercepting routes (over-engineering).

### 7. Animaciones: CSS nativo + `prefers-reduced-motion`
**Rationale:** Zero deps, performante, respeta prefers-reduced-motion nativamente. Motion tokens del design system mapean directo a `transition-duration`, `transition-timing-function`.
**Alternatives considered:** GSAP (potencia extra pero 50KB, no necesaria), Framer Motion (React-first pero 40KB+).

### 8. Testing: Vitest + Playwright + axe-core
**Rationale:** Stack moderno, rápido, TS nativo. Vitest para utils/hooks/actions; Playwright para flujos críticos E2E; axe-core integrado en Playwright para a11y CI.
**Alternatives considered:** Jest + RTL + Cypress (más lento, config pesada), solo E2E (menos cobertura unitaria).

### 9. Estructura de carpetas
```
app/
  globals.css          # Design System @theme
  layout.tsx           # Fuentes, metadata ES, providers
  page.tsx             # Landing (Server)
  historias/
    page.tsx           # Gallery index (Server)
    [slug]/
      page.tsx         # Individual story (Server)
  contacto/
    page.tsx           # Contact (Server)
  admin/               # (opcional) Payload admin mount
components/
  ui/                  # Primitivas reutilizables (Button, Card, etc.)
  Carousel.tsx         # Client - landing carousel
  StoryTabs.tsx        # Client - gallery tabs
  Lightbox.tsx         # Client - gallery lightbox
  ContactForm.tsx      # Client - contact form
  Header.tsx           # Shared (Server)
  Footer.tsx           # Shared (Server)
lib/
  payload.ts           # Payload client (server-only)
  actions.ts           # Server Actions (form submit)
  validations.ts       # Zod schemas
  image.ts             # Vercel Blob helpers
  utils.ts             # Helpers generales
content/
  story.ts             # TypeScript types (mirror Payload)
e2e/                   # Playwright tests
  landing.spec.ts
  gallery.spec.ts
  contact.spec.ts
  a11y.spec.ts
vitest.config.ts
playwright.config.ts
payload.config.ts      # Payload CMS config
next.config.ts         # remotePatterns, experimental
```

## Risks / Trade-offs

| Risk | Mitigation |
|------|------------|
| Migración 24+ imágenes Google → Vercel Blob | Script de migración batch; `remotePatterns` permite coexistencia temporal |
| Payload CMS setup en Vercel (PostgreSQL + Blob) | Usar Vercel Postgres + Vercel Blob integrados; `payload.config.ts` con `vercelBlobStorage` adapter |
| Sincronización tipos TypeScript desde Payload | `payload generate:types` en `postinstall` o script CI; types en `content/story.ts` como mirror |
| Performance carrusel/lightbox en móvil | Lazy loading imágenes, `will-change: transform` solo en animación, test en device real |
| Payload Admin UI en `/admin` colisiona con Next.js | Montar Payload en subpath `/admin` con `payload.config.ts` `routes: { admin: '/admin' }` |
| Formulario admin sin auth pública | Payload auth protege Admin UI; formulario público crea draft (status: 'draft'), admin revisa y publica |

## Migration Plan

1. **Fase 1 - Foundation**: `globals.css` (design system), `layout.tsx` (fuentes, metadata), `next.config.ts` (remotePatterns), deps install
2. **Fase 2 - Payload CMS**: `payload.config.ts`, `lib/payload.ts`, types generation, Vercel deploy con Postgres/Blob
3. **Fase 3 - Páginas Server**: `app/page.tsx`, `app/historias/page.tsx`, `app/historias/[slug]/page.tsx`, `app/contacto/page.tsx` (contenido estático + data fetching)
4. **Fase 4 - Client Components**: `Carousel`, `StoryTabs`, `Lightbox`, `ContactForm`, `Header`, `Footer`
5. **Fase 5 - Form + Server Action**: `lib/validations.ts`, `lib/actions.ts`, integración formulario
6. **Fase 6 - Testing + CI**: Vitest, Playwright, axe-core, `.github/workflows/ci.yml`
7. **Fase 7 - A11y + Polish**: Auditoría axe-core, prefers-reduced-motion, performance, cross-browser

**Rollback:** Cada fase en branch separada; `main` siempre deployable. Vercel preview deployments para validar antes de merge.

## Open Questions

- ¿Payload collections adicionales? (ej. `pages` para contenido estático, `settings` para config global) — decidir en Fase 2
- ¿Image placeholder/blur para Next Image? — usar `blurDataURL` generado en build o `placeholder="blur"` con tiny base64
- ¿Webhook Payload → revalidate Next.js cache? — implementar `onDocumentAfterChange` hook en Fase 2 si nötig