# Spec Delta

## Purpose

Configures Next.js Image Optimization with Vercel Blob for performant delivery of 24+ story photos, including remotePatterns for legacy Google URLs during migration.

## ADDED Requirements

### Requirement: Next.js Image configured for Vercel Blob domain
The `next.config.ts` SHALL configure `images.remotePatterns` to allow `*.vercel-storage.com` (Vercel Blob) and `lh3.googleusercontent.com` (legacy migration).

#### Scenario: Image component loads from Vercel Blob
- **WHEN** `<Image src="https://xxx.vercel-storage.com/photo.jpg" />` renders
- **THEN** image optimized, served via Next.js Image Optimization API

#### Scenario: Legacy Google URLs still work during migration
- **WHEN** `<Image src="https://lh3.googleusercontent.com/..." />` renders
- **THEN** image loads (no optimization) without config error

### Requirement: Images use responsive sizes and modern formats
The Image components SHALL use `sizes` prop for responsive breakpoints and rely on Next.js automatic format selection (AVIF/WebP).

#### Scenario: Hero snapshot uses priority loading
- **WHEN** landing page hero image renders
- **THEN** `priority={true}`, `sizes="(max-width: 768px) 100vw, 50vw"`

#### Scenario: Carousel images use lazy loading
- **WHEN** carousel slide images render
- **THEN** `loading="lazy"`, `sizes="(max-width: 768px) 100vw, 50vw"`

#### Scenario: Gallery grid images use fill + object-cover
- **WHEN** story gallery photo cards render
- **THEN** `fill`, `sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"`, `className="object-cover"`

### Requirement: CLS prevented via explicit dimensions or fill
All Image components SHALL either provide `width`/`height` or use `fill` with parent `relative` sizing to prevent Cumulative Layout Shift.

#### Scenario: No layout shift on image load
- **WHEN** page loads and images stream in
- **THEN** Lighthouse CLS score < 0.1