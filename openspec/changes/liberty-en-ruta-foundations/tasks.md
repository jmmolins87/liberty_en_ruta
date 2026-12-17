# Tasks

## 1. Setup & Dependencies

- [ ] 1.1 Install new dependencies: `payload`, `@vercel/blob`, `zod`, `react-hook-form`, `@hookform/resolvers`, `vitest`, `@playwright/test`, `@axe-core/playwright`, `@testing-library/react`, `jsdom`, `@types/react`, `@types/node` — verify `pnpm install` succeeds
- [ ] 1.2 Update `next.config.ts`: add `images.remotePatterns` for `lh3.googleusercontent.com` and `*.vercel-storage.com`; verify `pnpm build` compiles
- [ ] 1.3 Configure `vitest.config.ts` with jsdom, globals, setupFiles, coverage thresholds (80/70/70/80) — verify `pnpm test:unit` runs
- [ ] 1.4 Configure `playwright.config.ts` with chromium/firefox/webkit, baseURL localhost:3000, webServer next dev — verify `pnpm test:e2e` launches
- [ ] 1.5 Add test scripts to `package.json`: `test:unit`, `test:unit:watch`, `test:e2e`, `test:e2e:ui`, `test:a11y`, `test:all` — verify each runs

## 2. Design System (globals.css)

- [ ] 2.1 Replace `app/globals.css` with full Tailwind v4 `@theme` inline: all color tokens (primary, secondary, tertiary, sun-amber, meadow-green, surfaces, semantic), typography tokens (fontFamily, fontSize for display/headline/title/body/label/mono), spacing tokens (gutter-xs to gutter-xl, section, section-lg, page-margin), borderRadius tokens (sm to full), transition tokens (duration, delay, timing-function for state-change/carousel-slide/surface-enter) — verify tokens usable via Tailwind classes (e.g., `bg-primary`, `text-display-lg`, `py-section`, `rounded-lg`, `duration-state-change`)
- [ ] 2.2 Add `@media (prefers-reduced-motion: reduce)` override setting all motion token durations to `0ms` — verify carousel/lightbox transitions instant when OS reduced motion enabled
- [ ] 2.3 Update `app/layout.tsx`: import Google Fonts (Crimson Pro 600/700, Merriweather Sans 400/600, Spline Sans Mono 500) via `next/font`, set `lang="es"`, metadata title/description ES, add font variables to `<html>` className — verify fonts load and render correctly

## 3. Payload CMS Configuration

- [ ] 3.1 Create `payload.config.ts` with: `collections: [stories]` (fields: slug, title, summary, region, date, km, days, photos array with stop/coords/title/caption/image), `typescript: { outputFile: 'content/payload-types.ts' }`, `vercelBlobStorage` adapter, `routes: { admin: '/admin' }`, secret from env — verify `pnpm payload generate:types` produces types
- [ ] 3.2 Create `lib/payload.ts` server-only client using `getPayload()` with config — verify import works in Server Components
- [ ] 3.3 Create `content/story.ts` mirroring Payload types for compile-time safety — verify types match generated payload-types
- [ ] 3.4 Seed Payload with 4 stories from Stitch mockups (Costa da Morte, Pirineos, Algarve, Picos) — verify admin UI at `/admin` shows stories with photos
- [ ] 3.5 Configure Vercel project: add Vercel Postgres, Vercel Blob, env vars (`PAYLOAD_SECRET`, `DATABASE_URI`, `BLOB_READ_WRITE_TOKEN`) — verify production deploy works

## 4. Server Components (Pages)

- [ ] 4.1 Implement `app/page.tsx` (Landing): fetch 4 stories from Payload, render Hero (badge, H1, 2 paragraphs, CTA, stats), Featured Snapshot (latest story), Carousel data (pass to Client Component), Thumbnail strip data — verify page renders with real data, no console errors
- [ ] 4.2 Implement `app/historias/page.tsx` (Gallery index): fetch all published stories, render Header, StoryTabs (Client Component) with story list, initial story data — verify tabs switch correctly
- [ ] 4.3 Implement `app/historias/[slug]/page.tsx` (Individual story): `generateStaticParams` from Payload slugs, fetch single story by slug, render StoryHeader, PhotoGrid (pass to Client Component), Lightbox data — verify each slug renders correct story, 404 for invalid
- [ ] 4.4 Implement `app/contacto/page.tsx` (Contact): render page shell, pass ContactForm (Client Component) — verify page loads

## 5. Client Components

- [ ] 5.1 Create `components/Carousel.tsx` (`'use client'`): props for slides array, implements prev/next/dots/thumbnails navigation, keyboard arrows, `prefers-reduced-motion` respect — verify all interactions work, counter updates, no layout shift
- [ ] 5.2 Create `components/StoryTabs.tsx` (`'use client'`): props for stories array, active slug, `onChange` callback, renders tab list with ARIA roles, pushState URL update — verify tab click updates URL and content, direct URL works
- [ ] 5.3 Create `components/Lightbox.tsx` (`'use client'`): props for photos array, initial index, `onClose`, implements modal with image, metadata, keyboard nav (arrows, Escape), focus trap, `prefers-reduced-motion` — verify open/close/navigate works, focus returns to trigger
- [ ] 5.4 Create `components/ContactForm.tsx` (`'use client'`): React Hook Form + Zod resolver, fields (tipo radio, nombre, email, instagram, ruta, mensaje, file, consent), submit to Server Action, loading/error/success states — verify validation, submission, success banner, reset
- [ ] 5.5 Create `components/Header.tsx` (shared, Server): logo, brand, handle, nav links (Inicio, Historias, Contacto) with active state — verify sticky, responsive, active link highlighted
- [ ] 5.6 Create `components/Footer.tsx` (shared, Server): logo, tagline, Instagram handle — verify renders on all pages

## 6. Form Server Action & Validation

- [ ] 6.1 Create `lib/validations.ts`: Zod schema for contact form (tipo enum, nombre min 2, email, instagram optional, ruta min 3, mensaje min 10, file optional max 10MB image/*, consent boolean) — verify schema validates correctly in unit tests
- [ ] 6.2 Create `lib/actions.ts`: `submitStoryForm` Server Action — uploads file to Vercel Blob (if present), creates draft story in Payload with status 'draft', returns `{ success: true }` or `{ error: string }` — verify action creates draft in Payload admin
- [ ] 6.3 Integrate Server Action in `ContactForm.tsx` — verify end-to-end form submit works, success banner shows, form resets

## 7. Image Optimization & Vercel Blob

- [ ] 7.1 Create `lib/image.ts`: helper `getImageUrl(slug, index)` for Vercel Blob URLs, `getBlurDataURL()` for placeholders — verify images load with correct src
- [ ] 7.2 Replace all `` in Client Components with `<Image>` from `next/image`: priority for hero, lazy for carousel/gallery, `fill` + `sizes` for responsive, `placeholder="blur"` — verify Lighthouse CLS < 0.1, images optimized (AVIF/WebP)

## 8. Testing Implementation

- [ ] 8.1 Write Vitest unit tests: `lib/validations.test.ts` (schema validation), `lib/image.test.ts` (helpers), `lib/actions.test.ts` (Server Action mock) — verify `pnpm test:unit` passes with coverage
- [ ] 8.2 Write Playwright E2E tests: `e2e/landing.spec.ts` (hero, carousel nav, thumbnails), `e2e/gallery.spec.ts` (tabs, photo grid, lightbox nav), `e2e/contact.spec.ts` (form validation, submit), `e2e/a11y.spec.ts` (axe-core on all 4 pages) — verify `pnpm test:e2e` passes
- [ ] 8.3 Configure axe-core in Playwright: `e2e/a11y.spec.ts` runs `AxeBuilder` on `/`, `/historias`, `/historias/costa-da-morte`, `/contacto` — verify zero critical/serious violations
- [ ] 8.4 Create `.github/workflows/ci.yml`: jobs lint (eslint), typecheck (tsc --noEmit), test:unit (vitest --coverage), test:e2e (playwright), test:a11y (playwright a11y) — verify CI passes on push

## 9. Accessibility Polish

- [ ] 9.1 Audit all pages with axe-core (automated) — fix any violations
- [ ] 9.2 Manual keyboard navigation test: Tab through all pages, verify focus order, focus indicators, interactive elements operable — fix any issues
- [ ] 9.3 Screen reader test (NVDA/VoiceOver): verify landmarks, labels, alt text, live regions — fix any issues
- [ ] 9.4 Verify `prefers-reduced-motion`: enable in OS, test carousel, lightbox, button hovers — all transitions instant
- [ ] 9.5 Color contrast verification: run Lighthouse accessibility audit — score ≥ 95

## 10. Integration & Final Polish

- [ ] 10.1 Cross-browser test: Chrome, Firefox, Safari (desktop + mobile) — fix any rendering issues
- [ ] 10.2 Performance audit: Lighthouse performance ≥ 90, CLS < 0.1, LCP < 2.5s — optimize if needed
- [ ] 10.3 Verify all Stitch mockup content matches: 4 stories, 24 photos, all copy, coordinates, stats — content parity check
- [ ] 10.4 Deploy to Vercel production: verify Payload admin accessible, images served from Blob, all pages functional — production smoke test

## Workflow follow-up

- Archive the change after all tasks complete and CI passes.
- Verify archived result with `openspec verify`.
- spec-verifier reviews and approves.
- User final approval to archive.