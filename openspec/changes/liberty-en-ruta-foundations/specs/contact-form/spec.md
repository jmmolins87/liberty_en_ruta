# Spec Delta

## Purpose

Provides an admin-only form at `/contacto` for the site owner to create and publish new stories (with photos) to the Payload CMS. Not a public contact form.

## ADDED Requirements

### Requirement: Form allows selecting participation type (story upload only)
The form SHALL present radio options: "Proponer una ruta" (default), "Enviar mis fotos", "Consulta general" — but only "Proponer una ruta" creates a story draft in CMS.

#### Scenario: Default selection is Proponer una ruta
- **WHEN** form loads
- **THEN** "Proponer una ruta" radio is checked

### Requirement: Form collects required story metadata
The form SHALL require: Nombre (text), Correo electrónico (email, validation), Zona o título de la historia (text), Cuéntanos tu historia o consulta (textarea, required).

#### Scenario: Validation rejects empty required fields
- **WHEN** user submits with empty Nombre
- **THEN** form shows inline error "Nombre es requerido", focus on field

#### Scenario: Email validation rejects invalid format
- **WHEN** user enters "no-es-email" in email field
- **THEN** form shows inline error "Correo electrónico inválido"

### Requirement: Form accepts optional Instagram handle and photo attachment
The form SHALL include optional Instagram input (text, placeholder "@tu_cuenta_camper") and file input for single image (JPG/PNG, max 10MB).

#### Scenario: File input accepts only images
- **WHEN** user selects a PDF file
- **THEN** file input rejects it (accept="image/*"), shows error

#### Scenario: File size limited to 10MB
- **WHEN** user selects 15MB image
- **THEN** form shows error "Máximo 10 MB"

### Requirement: Form requires consent checkbox
The form SHALL include a required checkbox: "Acepto que Liberty en ruta me responda por correo o mencione mi historia en la galería de comunidad."

#### Scenario: Submit disabled without consent
- **WHEN** consent unchecked
- **THEN** submit button disabled or shows error on click

### Requirement: Form submits via Server Action to Payload CMS
On valid submit, the form SHALL call a Server Action that: uploads image to Vercel Blob (if provided), creates story draft in Payload CMS with all fields, returns success/error.

#### Scenario: Successful submit shows confirmation banner
- **WHEN** Server Action returns success
- **THEN** form resets, green banner appears: "¡Historia enviada! La revisaremos y publicaremos pronto."

#### Scenario: Server error shows inline message
- **WHEN** Server Action throws (CMS/Blob error)
- **THEN** form shows red banner: "Error al enviar. Inténtalo de nuevo."

#### Scenario: Form uses progressive enhancement
- **WHEN** JavaScript disabled
- **THEN** form still submits via standard POST to Server Action, page reloads with result

### Requirement: Form follows WCAG 2.2 AA accessibility
The form SHALL have: proper labels linked to inputs, error messages announced via `aria-live`, focus indicators, sufficient contrast, keyboard navigable.

#### Scenario: Screen reader announces errors
- **WHEN** validation error occurs
- **THEN** error message has `role="alert"` or `aria-live="polite"`