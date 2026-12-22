# Spec Delta

## Purpose

Configures Payload CMS (auto-hosted on Vercel/Node) with a `stories` collection for managing travel stories, their photos, and metadata. Provides TypeScript types and read API for Next.js Server Components.

## ADDED Requirements

### Requirement: Stories collection defines all story fields
The Payload config SHALL define a `stories` collection with fields: slug (unique, required), title (required), summary (required), region (required), date (date, required), km (text, required), days (text, required), photos (array of sub-fields: stop, coords, title, caption, image).

#### Scenario: Creating story requires all fields
- **WHEN** admin creates story in Payload Admin UI
- **THEN** validation prevents save if any required field empty

#### Scenario: Slug auto-generates from title
- **WHEN** admin enters title "Costa da Morte y sus faros"
- **THEN** slug field suggests "costa-da-morte-y-sus-faros", editable

### Requirement: Photos array uses upload field for Vercel Blob
Each photo in the photos array SHALL have an `image` field configured as Payload upload field pointing to Vercel Blob storage adapter.

#### Scenario: Uploading image stores in Vercel Blob
- **WHEN** admin uploads photo in Payload Admin
- **THEN** file stored in Vercel Blob, URL returned and saved in document

### Requirement: Payload generates TypeScript types
The config SHALL enable `typescript: { outputFile: 'payload-types.ts' }` to generate types for stories collection consumed by Next.js.

#### Scenario: Types match collection schema
- **WHEN** running `payload generate:types`
- **THEN** `payload-types.ts` exports `Story` type with all fields typed correctly

### Requirement: Read API accessible to Next.js Server Components
The Payload local API SHALL be callable from Next.js Server Components (via `getPayload()` or REST) to fetch published stories at build/request time.

#### Scenario: Server Component fetches all stories
- **WHEN** `app/historias/page.tsx` calls `payload.find({ collection: 'stories', where: { status: { equals: 'published' } } })`
- **THEN** returns array of 4 published stories with photos populated

#### Scenario: Server Component fetches single story by slug
- **WHEN** `app/historias/[slug]/page.tsx` calls `payload.find({ collection: 'stories', where: { slug: { equals: params.slug } } })`
- **THEN** returns single story document or null

### Requirement: Payload Admin UI accessible at `/admin`
The CMS SHALL mount admin panel at `/admin` with authentication (email/password or OAuth).

#### Scenario: Admin login works
- **WHEN** user visits `/admin` and enters credentials
- **THEN** accesses Payload dashboard with Stories collection