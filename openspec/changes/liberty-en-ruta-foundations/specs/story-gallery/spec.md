# Spec Delta

## Purpose

Provides the story gallery at `/historias` (index with tabs) and dynamic route `/historias/[slug]` (individual story with full photo grid and lightbox), fetching content from Payload CMS.

## ADDED Requirements

### Requirement: Gallery index shows story switcher tabs
The `/historias` page SHALL render a tab list with 4 buttons (Costa da Morte, Pirineos Aragoneses, Algarve Atlántico, Picos de Europa) and a "Volver al inicio" button.

#### Scenario: Tabs render with active state
- **WHEN** page loads with default story (Costa da Morte)
- **THEN** first tab has `aria-selected="true"`, primary background; others have outline variant

#### Scenario: Clicking tab switches story content
- **WHEN** user clicks "Pirineos Aragoneses" tab
- **THEN** story header, stats, and photo grid update to show Pirineos content without full page reload

#### Scenario: Tab switch updates URL with story slug
- **WHEN** user clicks a tab
- **THEN** URL updates to `/historias/pirineos-aragoneses` (pushState), browser history updated

#### Scenario: Direct URL loads correct story
- **WHEN** user navigates directly to `/historias/algarve-atlantico`
- **THEN** page renders with Algarve story active, correct tab selected

### Requirement: Story header displays region, title, summary, and stats
The page SHALL show region badge ("GALICIA · OCTUBRE 2025"), H1 title, summary paragraph, and 3 stat cards (Distancia, Duración, Imágenes) in a 3-column grid on desktop.

#### Scenario: Stats render with mono tabular numbers
- **WHEN** story header renders
- **THEN** distance/duration/count use Spline Sans Mono, tabular-nums, primary color

### Requirement: Photo grid displays 6 images in responsive layout
The page SHALL render a grid of 6 photo cards (1/2/3 columns on mobile/tablet/desktop), each with aspect-ratio 4/3 image, stop badge + coordinates in header, title, and caption.

#### Scenario: Grid adapts to viewport
- **WHEN** viewport ≥ 1024px
- **THEN** 3 columns; ≥ 768px: 2 columns; < 768px: 1 column

#### Scenario: Clicking photo opens lightbox
- **WHEN** user clicks a photo card
- **THEN** lightbox modal opens with that image centered, stop/coords as subtitle, title, caption

### Requirement: Lightbox modal enables full-screen photo viewing
The lightbox SHALL show image at max 65vh height (object-contain), header with stop/coords, title, caption, close button, and keyboard navigation (Escape to close, ArrowLeft/Right for prev/next).

#### Scenario: Lightbox opens with correct image and metadata
- **WHEN** user clicks photo card 3
- **THEN** lightbox shows image 3, "Parada 03 · coords", title, caption

#### Scenario: Lightbox keyboard navigation works
- **WHEN** lightbox open and user presses ArrowRight
- **THEN** lightbox shows next photo in story (wraps to first after last)

#### Scenario: Lightbox closes on Escape or backdrop click
- **WHEN** user presses Escape or clicks backdrop
- **THEN** lightbox closes, focus returns to triggering photo card

#### Scenario: Lightbox respects prefers-reduced-motion
- **WHEN** user has `prefers-reduced-motion: reduce`
- **THEN** lightbox open/close transitions are instant

### Requirement: Dynamic route `/historias/[slug]` renders individual story as Server Component
The dynamic route SHALL fetch story data from Payload CMS at build time (SSG) or request time (SSR), render the same header + grid + lightbox, and return 404 for unknown slugs.

#### Scenario: Valid slug renders story page
- **WHEN** user visits `/historias/costa-da-morte`
- **THEN** page renders Costa da Morte story with all 6 photos, correct metadata

#### Scenario: Invalid slug returns 404
- **WHEN** user visits `/historias/inexistente`
- **THEN** Next.js 404 page shown, status 404