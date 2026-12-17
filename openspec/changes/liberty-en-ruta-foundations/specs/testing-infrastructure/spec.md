# Spec Delta

## Purpose

Establishes testing infrastructure with Vitest (unit/integration), Playwright (E2E), and axe-core (a11y) configured for CI with coverage thresholds.

## ADDED Requirements

### Requirement: Vitest configured for unit/integration tests
The project SHALL have `vitest.config.ts` with: `environment: 'jsdom'`, `globals: true`, `setupFiles: ['./vitest.setup.ts']`, coverage provider `v8`, thresholds (statements: 80%, branches: 70%, functions: 70%, lines: 80%).

#### Scenario: Running unit tests passes
- **WHEN** `pnpm test:unit` executes
- **THEN** all tests in `**/*.test.ts(x)` pass, coverage meets thresholds

#### Scenario: Testing Library renders React components
- **WHEN** test renders `<Button />` with `@testing-library/react`
- **THEN** `screen.getByRole('button')` finds element

### Requirement: Playwright configured for E2E tests
The project SHALL have `playwright.config.ts` with: `testDir: './e2e'`, projects for chromium/firefox/webkit, `baseURL: 'http://localhost:3000'`, `webServer` command to start `next dev`, retries: 2 on CI.

#### Scenario: E2E test navigates landing page
- **WHEN** `pnpm test:e2e` runs `landing.spec.ts`
- **THEN** page loads, hero visible, carousel interactive, no console errors

#### Scenario: E2E test verifies story gallery flow
- **WHEN** test visits `/historias`, clicks tabs, opens lightbox
- **THEN** all interactions work, photos load, lightbox navigable

#### Scenario: E2E test submits contact form
- **WHEN** test fills and submits `/contacto` form
- **THEN** Server Action called, success banner shown

### Requirement: axe-core integrated in Playwright for a11y
E2E tests SHALL import `@axe-core/playwright` and run `await new AxeBuilder({ page }).analyze()` on each page, failing on `critical`/`serious` violations.

#### Scenario: A11y test passes on landing page
- **WHEN** `a11y.spec.ts` runs on `/`
- **THEN** zero critical/serious violations reported

### Requirement: CI pipeline runs lint, typecheck, unit, e2e, a11y
The `.github/workflows/ci.yml` SHALL define jobs: `lint` (eslint), `typecheck` (tsc --noEmit), `test:unit` (vitest --coverage), `test:e2e` (playwright), `test:a11y` (playwright a11y suite), all required to pass.

#### Scenario: PR merge blocked if any job fails
- **WHEN** PR opened with failing test
- **THEN** GitHub Actions shows red status, merge blocked

### Requirement: Test scripts in package.json
The `package.json` SHALL include: `test:unit`, `test:unit:watch`, `test:e2e`, `test:e2e:ui`, `test:a11y`, `test:all` (runs all).

#### Scenario: Running all tests locally works
- **WHEN** developer runs `pnpm test:all`
- **THEN** all test suites execute sequentially, summary reported