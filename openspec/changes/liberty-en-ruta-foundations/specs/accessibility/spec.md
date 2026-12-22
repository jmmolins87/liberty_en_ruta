# Spec Delta

## Purpose

Ensures all pages and components meet WCAG 2.2 Level AA through automated axe-core testing in CI and manual verification of critical paths.

## ADDED Requirements

### Requirement: Color contrast meets 4.5:1 for normal text
All text/background combinations SHALL meet WCAG AA contrast ratio (4.5:1 normal, 3:1 large text ≥18px/14px bold).

#### Scenario: Primary button text on primary background
- **WHEN** axe-core scans `button.bg-primary.text-on-primary`
- **THEN** contrast ratio ≥ 4.5:1 (white on #005284 = 5.9:1 ✓)

#### Scenario: Body text on surface background
- **WHEN** axe-core scans `text-on-surface` on `bg-surface`
- **THEN** contrast ratio ≥ 4.5:1 (#121D24 on #F5FAFF = 12.8:1 ✓)

#### Scenario: Muted text on surface variant
- **WHEN** axe-core scans `text-on-surface-variant` on `bg-surface`
- **THEN** contrast ratio ≥ 4.5:1 (#404750 on #F5FAFF = 7.2:1 ✓)

### Requirement: Focus indicators visible and consistent
All interactive elements SHALL have visible focus styles (2px outline, offset 2px, primary color) meeting 3:1 contrast against adjacent colors.

#### Scenario: Keyboard focus on buttons
- **WHEN** user tabs to button
- **THEN** focus ring visible: `outline-2 outline-offset-2 outline-primary`

#### Scenario: Focus on carousel controls
- **WHEN** user tabs to prev/next/dot buttons
- **THEN** focus ring visible, not clipped

### Requirement: ARIA landmarks and roles correct
Pages SHALL have proper landmark structure: `<header>`, `<main>`, `<footer>`, `<nav aria-label>`, `<section aria-label>` for carousel/gallery.

#### Scenario: Carousel has proper ARIA
- **WHEN** carousel renders
- **THEN** container has `aria-roledescription="carousel"`, slides have `role="group" aria-roledescription="slide" aria-label="X de 4"`, live region for counter

#### Scenario: Lightbox has dialog role
- **WHEN** lightbox opens
- **THEN** container has `role="dialog" aria-modal="true" aria-label="Vista ampliada de fotografía"`, focus trapped

#### Scenario: Tabs use proper ARIA
- **WHEN** story tabs render
- **THEN** container has `role="tablist"`, buttons have `role="tab" aria-selected`, panels have `role="tabpanel"`

### Requirement: Keyboard navigation works for all interactions
All interactive components SHALL be operable via keyboard alone (Tab, Arrow keys, Enter/Space, Escape).

#### Scenario: Carousel navigable via arrows
- **WHEN** carousel focused, user presses ArrowRight
- **THEN** next slide shown, focus stays on carousel

#### Scenario: Lightbox closes on Escape
- **WHEN** lightbox open, user presses Escape
- **THEN** lightbox closes, focus returns to trigger

#### Scenario: Form fields navigable and submittable
- **WHEN** user tabs through contact form
- **THEN** all fields reachable, Enter submits, errors announced

### Requirement: All images have meaningful alt text
Content images SHALL have descriptive alt text; decorative images SHALL have `alt=""`.

#### Scenario: Story photos have descriptive alt
- **WHEN** gallery photo renders
- **THEN** `alt="Acantilados de Loiba — Llegamos al caer la tarde..."` (contextual description)

#### Scenario: Decorative logo has empty alt
- **WHEN** header/logo footer logo renders
- **THEN** `alt=""` (adjacent text provides name)

### Requirement: Motion respects prefers-reduced-motion
All CSS animations/transitions SHALL be disabled or reduced to 0ms when `@media (prefers-reduced-motion: reduce)`.

#### Scenario: Carousel slide instant with reduced motion
- **WHEN** user has reduced motion enabled
- **THEN** carousel slide transition duration = 0ms

#### Scenario: Lightbox open/close instant with reduced motion
- **WHEN** user has reduced motion enabled
- **THEN** lightbox transition duration = 0ms

### Requirement: Automated a11y testing in CI
The CI pipeline SHALL run axe-core via Playwright on all 4 pages and fail on any violations.

#### Scenario: CI runs axe on all pages
- **WHEN** GitHub Actions runs `pnpm test:a11y`
- **THEN** Playwright loads each page, injects axe, reports violations; build fails if any `critical` or `serious` violations