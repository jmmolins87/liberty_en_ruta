# Spec Delta

## Purpose

Renders the public landing page at `/` with hero section, featured snapshot, interactive story carousel (4 stories), thumbnail strip, and statistics — all styled with the design system and accessible.

## ADDED Requirements

### Requirement: Hero section displays editorial headline and description
The page SHALL render a hero with badge ("DIARIO DE AUTOCARAVANA"), H1 headline ("Viajar sin prisas, despertar frente al horizonte"), two body paragraphs, primary CTA button ("Explorar el carrusel"), and stats pill (4 historias · 24 fotos · 3.420 km).

#### Scenario: Hero renders all content on desktop
- **WHEN** viewport width ≥ 1024px
- **THEN** layout shows 7/12 grid for copy, 5/12 for featured snapshot side-by-side

#### Scenario: Hero stacks on mobile
- **WHEN** viewport width < 768px
- **THEN** copy stacks above snapshot, single column, 16px horizontal padding

### Requirement: Featured snapshot shows latest story with image and metadata
The page SHALL display a card with aspect-ratio 4/3 image, location badge ("Última salida · Galicia"), title ("Costa da Morte y sus faros"), and coordinates ("43°07'N · 9°13'O").

#### Scenario: Snapshot image loads with correct aspect ratio
- **WHEN** the featured snapshot renders
- **THEN** image container maintains 4/3 aspect ratio, no layout shift

### Requirement: Interactive carousel displays 4 stories with navigation
The page SHALL render a carousel component showing one story slide at a time with: story image (16/10 aspect), region badge, distance/duration, title, description, and "Ver historia completa" button. Navigation via prev/next buttons, dot indicators, and thumbnail strip.

#### Scenario: Carousel shows first story by default
- **WHEN** page loads
- **THEN** slide 1 (Costa da Morte) is visible, dot 1 active, counter reads "Historia 01 / 04"

#### Scenario: Next button advances to next story
- **WHEN** user clicks next button
- **THEN** carousel advances to next slide, counter updates, dot indicator updates

#### Scenario: Previous button goes to previous story
- **WHEN** user clicks prev button on slide 2
- **THEN** carousel returns to slide 1

#### Scenario: Dot indicator jumps to specific story
- **WHEN** user clicks dot 3
- **THEN** carousel shows slide 3 (Algarve), counter reads "Historia 03 / 04"

#### Scenario: Thumbnail strip jumps to specific story
- **WHEN** user clicks thumbnail 4
- **THEN** carousel shows slide 4 (Picos), thumbnail 4 highlighted with primary border

#### Scenario: Carousel keyboard navigation works
- **WHEN** user focuses carousel and presses ArrowRight/ArrowLeft
- **THEN** carousel advances/retreats accordingly

#### Scenario: Carousel respects prefers-reduced-motion
- **WHEN** user has `prefers-reduced-motion: reduce`
- **THEN** slide transitions are instant (0ms duration)

### Requirement: Thumbnail strip provides direct jump to any story
The page SHALL render 4 thumbnail buttons below carousel in 1/2/4 column grid (mobile/tablet/desktop), each showing story image, number/region, and title.

#### Scenario: Thumbnails render in responsive grid
- **WHEN** viewport ≥ 1024px
- **THEN** 4 columns; ≥ 640px: 2 columns; < 640px: 1 column

### Requirement: Page includes sticky header with navigation
The page SHALL render a sticky header with logo, brand name, handle (@Liberty_en_ruta), and 3 nav links (Inicio, Historias, Contacto) with active state styling.

#### Scenario: Header remains visible on scroll
- **WHEN** user scrolls down
- **THEN** header stays at top with border separator

### Requirement: Page includes footer with branding
The page SHALL render a footer with logo, tagline "Liberty en ruta · Historias en autocaravana", and Instagram handle.

#### Scenario: Footer renders at bottom
- **WHEN** page content is short
- **THEN** footer stays at viewport bottom (flex-1 layout)