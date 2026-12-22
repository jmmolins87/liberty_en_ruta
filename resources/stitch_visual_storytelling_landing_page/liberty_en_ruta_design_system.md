---
name: "Liberty en ruta"
description: "Editorial travel journal and motorhome route gallery anchored in Liberty's ocean blue, meadow green, and sunlit amber."
---

## Overview

Liberty en ruta is a personal campervan travel journal and visual story archive. The design system balances the open-air warmth of road trips with crisp editorial structure: generous sunlit whitespace, clean typography that lets travel photography breathe, and tactile, rounded containers inspired by the Liberty circular emblem.

The primary audience is fellow motorhome travelers, road-trip enthusiasts, and followers of `@Liberty_en_ruta` looking for route inspiration and authentic photo stories.

## Colors

The palette is derived directly from the Liberty emblem: deep ocean blue (`#005284` / `#0E6BA8`) for primary navigation and actions, meadow green (`#306C00`) for route and nature tags, and warm sun amber (`#F4A922`) for subtle highlights. Surfaces use cool, airy sky-tinted whites (`#F5FAFF` and `#FFFFFF`) so landscape photography stands out naturally.

```yaml
colors:
  primary: "#005284"
  on-primary: "#FFFFFF"
  primary-container: "#0E6BA8"
  on-primary-container: "#D5E8FF"
  secondary: "#306C00"
  on-secondary: "#FFFFFF"
  secondary-container: "#ADF67D"
  on-secondary-container: "#337201"
  tertiary: "#6C4700"
  on-tertiary: "#FFFFFF"
  tertiary-container: "#8C5D00"
  on-tertiary-container: "#FFE1BB"
  sun-amber: "#F4A922"
  meadow-green: "#5C9E31"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFDAD6"
  on-error-container: "#93000A"
  background: "#F5FAFF"
  on-background: "#121D24"
  surface: "#F5FAFF"
  surface-dim: "#D0DBE5"
  surface-bright: "#F5FAFF"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#EAF5FF"
  surface-container: "#E4EFF9"
  surface-container-high: "#DEEAF3"
  surface-container-highest: "#D9E4ED"
  on-surface: "#121D24"
  surface-variant: "#DCE3EE"
  on-surface-variant: "#404750"
  outline: "#717881"
  outline-variant: "#C0C7D1"
  inverse-surface: "#273239"
  inverse-on-surface: "#E7F2FC"
  inverse-primary: "#99CBFF"
  shadow: "#000000"
  scrim: "#000000"
```

## Typography

**Crimson Pro** brings an editorial travel-journal voice to story titles and hero headlines. **Merriweather Sans** handles body narratives, navigation, and controls with high legibility across viewports. **Spline Sans Mono** is reserved for route coordinates, distances, and dates.

```yaml
typography:
  display-lg:
    fontFamily: "Crimson Pro"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 54px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Crimson Pro"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Crimson Pro"
    fontSize: 36px
    fontWeight: 600
    lineHeight: 44px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Crimson Pro"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Crimson Pro"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Merriweather Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Merriweather Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0.1px
  body-lg:
    fontFamily: "Merriweather Sans"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 27px
    letterSpacing: 0px
  body-md:
    fontFamily: "Merriweather Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Merriweather Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Merriweather Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.3px
```

## Layout & Spacing

Desktop layouts use a centered max-width container (`1200px`) on a 12-column grid with `24px` gutters and generous `48px`–`64px` vertical section rhythm. Mobile collapses to a single-column flow with `16px`–`24px` horizontal page padding. An `8px` base unit governs all component and section spacing.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  section-lg: 64px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on tonal surface stepping (`surface` `#F5FAFF` -> `surface-container-low` `#EAF5FF` -> `surface-container-lowest` `#FFFFFF`) and subtle `1px` `outline-variant` borders (`#C0C7D1`) rather than heavy drop shadows. Elevated interactive cards and carousel controls use a soft ambient tint (`0 8px 24px rgba(0, 82, 132, 0.08)`).

## Shapes

Rounded corners echo the friendly geometry of the circular Liberty badge. Cards and photo frames use `16px` (`lg`) or `24px` (`xl`), buttons and pills use `9999px` (`full`), and badges/chips use `8px` (`DEFAULT`) or `full`.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Transitions feel smooth and unhurried, like cruising along a coastal road. Button and link hovers settle in `150ms`, while carousel slides and lightbox/gallery transitions ease smoothly over `300ms`. Only `transform`, `opacity`, and color properties animate.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  carousel-slide:
    duration: 300ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-enter:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Warm, authentic, and first-person plural ("nosotros"), written in natural Spanish. Avoids corporate travel-agency clichés.
- **Capitalisation:** Sentence case across all headings, buttons, and route tags.
- **Terminology:** Use "historia" for a trip gallery, "ruta" for a journey, and "parada" for individual photo locations.
- **Button and action labels:** Action-oriented Spanish verbs ("Ver historia completa", "Volver al inicio", "Siguiente parada").
- **Numbers, dates, and units:** Metric units (`km`, `días`) and Spanish date format (`12 Oct 2025`), rendered in `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Carousel** → `@components/carousel.html` — `carousel-default`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
