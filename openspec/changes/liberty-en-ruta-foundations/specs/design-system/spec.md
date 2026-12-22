# Spec Delta

## Purpose

Provides a cohesive design token system (colors, typography, spacing, border-radius, motion) as CSS custom properties consumed via Tailwind v4 @theme, ensuring visual consistency across all Liberty en ruta pages and components.

## ADDED Requirements

### Requirement: Color tokens match Liberty brand palette
The system SHALL expose all brand colors as CSS custom properties under a consistent naming scheme (primary, secondary, tertiary, sun-amber, meadow-green, surface variants, semantic colors).

#### Scenario: Primary colors available in CSS
- **WHEN** a component uses `var(--color-primary)` or Tailwind `bg-primary`
- **THEN** the value resolves to `#005284` (ocean blue)

#### Scenario: Secondary colors available in CSS
- **WHEN** a component uses `var(--color-secondary)` or Tailwind `bg-secondary`
- **THEN** the value resolves to `#306C00` (meadow green)

#### Scenario: Semantic colors available for states
- **WHEN** a component uses `var(--color-error)` or `var(--color-error-container)`
- **THEN** values resolve to `#BA1A1A` and `#FFDAD6` respectively

### Requirement: Typography tokens match editorial voice
The system SHALL define font families and size/weight/line-height tokens for display, headline, title, body, label, and mono roles using Crimson Pro, Merriweather Sans, and Spline Sans Mono.

#### Scenario: Display token renders Crimson Pro 48px/700
- **WHEN** a component applies `text-display-lg` (or mobile `text-display-lg-mobile`)
- **THEN** text uses Crimson Pro, 48px (32px mobile), weight 700, line-height 54px (38px mobile)

#### Scenario: Body token renders Merriweather Sans 17px/400
- **WHEN** a component applies `text-body-lg`
- **THEN** text uses Merriweather Sans, 17px, weight 400, line-height 27px

#### Scenario: Mono token renders Spline Sans Mono for coordinates
- **WHEN** a component applies `text-mono-sm`
- **THEN** text uses Spline Sans Mono, 12px, weight 500, tabular-nums

### Requirement: Spacing tokens follow 8px base unit
The system SHALL provide gutter-xs (4px) through gutter-xl (32px), section (48px), section-lg (64px), and page-margin (24px) as CSS custom properties and Tailwind utilities.

#### Scenario: Section spacing applies 48px vertical rhythm
- **WHEN** a section uses `py-section`
- **THEN** vertical padding is 48px

### Requirement: Border-radius tokens echo Liberty circular emblem
The system SHALL provide sm (4px), DEFAULT (8px), md (12px), lg (16px), xl (24px), full (9999px) as CSS custom properties and Tailwind utilities.

#### Scenario: Card uses lg radius (16px)
- **WHEN** a component applies `rounded-lg`
- **THEN** border-radius is 16px

#### Scenario: Button uses full radius (pill)
- **WHEN** a component applies `rounded-full`
- **THEN** border-radius is 9999px

### Requirement: Motion tokens define standardized durations/easings
The system SHALL provide state-change (150ms ease-out), carousel-slide (300ms cubic-bezier(0.2,0,0,1)), surface-enter (250ms cubic-bezier(0.2,0,0,1)) as CSS custom properties for transition-duration, delay, and timing-function.

#### Scenario: Button hover uses state-change token
- **WHEN** a button:hover transition is defined
- **THEN** duration is 150ms, easing ease-out

#### Scenario: Carousel slide uses carousel-slide token
- **WHEN** a carousel slide transition is defined
- **THEN** duration is 300ms, easing cubic-bezier(0.2,0,0,1)

#### Scenario: Animations respect prefers-reduced-motion
- **WHEN** user has `prefers-reduced-motion: reduce`
- **THEN** all motion token durations resolve to 0ms or animations are disabled via media query