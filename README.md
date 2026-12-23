[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=lapanti_lavanti.fi&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=lapanti_lavanti.fi) [![Bugs](https://sonarcloud.io/api/project_badges/measure?project=lapanti_lavanti.fi&metric=bugs)](https://sonarcloud.io/summary/new_code?id=lapanti_lavanti.fi) [![Code Smells](https://sonarcloud.io/api/project_badges/measure?project=lapanti_lavanti.fi&metric=code_smells)](https://sonarcloud.io/summary/new_code?id=lapanti_lavanti.fi) [![Reliability Rating](https://sonarcloud.io/api/project_badges/measure?project=lapanti_lavanti.fi&metric=reliability_rating)](https://sonarcloud.io/summary/new_code?id=lapanti_lavanti.fi) [![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=lapanti_lavanti.fi&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=lapanti_lavanti.fi) [![Technical Debt](https://sonarcloud.io/api/project_badges/measure?project=lapanti_lavanti.fi&metric=sqale_index)](https://sonarcloud.io/summary/new_code?id=lapanti_lavanti.fi) [![Maintainability Rating](https://sonarcloud.io/api/project_badges/measure?project=lapanti_lavanti.fi&metric=sqale_rating)](https://sonarcloud.io/summary/new_code?id=lapanti_lavanti.fi)[![Vulnerabilities](https://sonarcloud.io/api/project_badges/measure?project=lapanti_lavanti.fi&metric=vulnerabilities)](https://sonarcloud.io/summary/new_code?id=lapanti_lavanti.fi)

# Homepage of Lauri Lavanti

This is the repository containing the code for my homepage https://lavanti.fi, which I use mainly for politics. At the same time this repository works as a proof-of-concept for different technical things (such as measuring test coverage and maintaining a high pagespeed score) as well as a place for me to test the latest and greatest technologies frontend development has to offer.

## Technologies

The site is built with Astro, TypeScript, MDX, and modern web standards. All content is stored as local MDX files in the repository. The site is hosted on Cloudflare Pages. Quality is checked with Vitest, ESLint, Prettier, Playwright, GitHub Actions, and SonarCloud.

## Architecture

- **Content**: Blog posts and pages are written in MDX (`src/pages/`), organised by locale (`fi/`, `sv/`, `en/`).
- **Images**: Local images live in `src/images/` and are resolved at build time via `import.meta.glob`. Hero images for blog posts are referenced by filename in MDX frontmatter (`localHeroImage`, `localCroppedHeroImage`).
- **Layouts**: Three specialised layouts — `FrontPageLayout.astro`, `PageLayout.astro`, and `PostLayout.astro` — are referenced directly in MDX `layout:` frontmatter.
- **Tags**: Defined locally in `src/content/tags.ts` with Finnish, Swedish, and English names.
- **i18n**: Three locales (fi/sv/en). Language-switching links use a client-side prefix-swap script. Blog posts use `/{lang}/blog/{id}/{slug}/` URLs; bare `/{lang}/blog/{id}/` paths redirect to the canonical slug URL (true HTTP 301 in production via the generated Cloudflare Pages `_redirects` file — see `src/lib/redirectsIntegration.ts`).

## Development

Run `nvm use` to select the Node.js version pinned in `.nvmrc`, then `npm ci` to install dependencies. The bundled npm satisfies the supported range (`>=11.20.0 <13`).

No environment variables are required — all content is local. You can run the following commands right away:

- `npm run dev` - Start the development server
- `npm run build` - Build the site for production
- `npm run preview` - Preview the production build locally
- `npm run test` - Run unit tests
- `npm run test:e2e` - Run end-to-end tests against the automatic local preview, or set `E2E_URL` to test an existing deployment without a local build
- `npm run lint` - Lint the code
- `npm run check` - Check TypeScript types

### Unit coverage

`npm run test:coverage` enforces 80% line and function coverage for `src/lib`. `npm run test:coverage:areas` runs the same suite separately and reports other `src/**/*.ts`, `scripts/**/*.{ts,mjs,mts}` and `functions/**/*.ts` in the CI job summary. It includes files Vitest never executes and writes per-file counts to `coverage/areas/coverage-summary.json`.

The area percentages are informational; test and measurement errors still fail the job. Vitest does not measure Playwright or deployment smoke tests, so zero hits do not imply a feature is untested.

SonarCloud imports `coverage/lcov.info` for `src/lib` and `coverage/areas/lcov.info` for the other three areas.

## Deployment and quality checks

Everything is automated using GitHub Actions:

1. **Build**: Creates a production build of the site
2. **Lint**: Checks code style with ESLint and Prettier
3. **TypeCheck**: Verifies TypeScript types
4. **Knip**: Finds unused files, dependencies, and exports
5. **Unit Tests**: Runs both Vitest coverage commands and checks both LCOV reports for source records before uploading them together
6. **SonarCloud**: Downloads the coverage artifact to `coverage/` before running static analysis
7. **Publish**: Deploys to Cloudflare Pages
8. **Deploy**: Requires both a successful publish and a passing `/api/suosittele` smoke test
9. **Browser checks**: Run Playwright and, on previews, Lighthouse after publishing, independently of the smoke test

The pipeline runs on every push to main branch and on pull requests.

The separate [cross-browser smoke checks](.github/workflows/cross-browser-smoke.yml) run in Firefox and WebKit on Mondays at 07:15 UTC and via **Run workflow** in GitHub Actions. They do not gate pull requests. To run locally:

```sh
npm run test:e2e:setup -- firefox webkit  # once
npm run test:e2e:smoke
```

Playwright builds the site and starts its own preview at `http://127.0.0.1:49317`, ignoring `E2E_URL`. Only `*.smoke.ts` tests run; Chromium snapshots and CDP tests stay in the default suite.

The separate [Sitemap reflow audit](.github/workflows/reflow.yml) runs on Mondays and on demand. It checks every URL in the local production sitemap in Chromium at 320px and 360px. The job summary lists pages that fail to load or overflow the document by more than 1px after fonts settle. Pull requests keep the representative Playwright checks.

To reproduce locally, run `npx playwright install chromium` once, then `npm run build && npm run check:reflow`. The audit starts and stops its own loopback preview and blocks external requests.

### Field Core Web Vitals

[Field Core Web Vitals (CrUX)](.github/workflows/field-web-vitals.yml) runs Mondays at 07:15 UTC or manually from Actions. Its run summary shows the [Chrome UX Report](https://developer.chrome.com/docs/crux/api) 28-day collection period and 75th percentiles for mobile and desktop across `https://lavanti.fi`. Good thresholds are LCP ≤ 2500 ms, INP ≤ 200 ms and CLS ≤ 0.1 (unitless). Missing metrics and insufficient samples count as **unknown**, not a pass.

Enable **Chrome UX Report API** in Google Cloud, [create an API key](https://console.cloud.google.com/apis/credentials) restricted to that API and save it as the repository Actions secret `CRUX_API_KEY`. A missing key skips the queries. Setup or API errors produce warnings in the run. The report uses existing public aggregates, adds no visitor tracking and never gates a PR or deployment.

## Repository Structure

The ASDLC scaffolding for this repository is organized as follows:

| Path | Purpose |
|------|---------|
| `AGENTS.md` | Agent constitution — mission, toolchain, judgment boundaries, context map |
| `.asdlc/` | **Shareable base layer** — templates, personas, and workflow definitions |
| `.asdlc/templates/` | Skeleton files for Specs, PBIs, and ADRs |
| `.asdlc/personas/` | Session-scoped agent role definitions (`@Builder`, `@Critic`, `@Architect`, `@SpecWriter`) |
| `.asdlc/workflows/` | Standard ASDLC process workflows |
| `.agents/specs/` | Living Specs — permanent source of truth per feature |
| `.agents/pbis/` | Active PBIs — transient execution units (closed after merge) |
| `.agents/adrs/` | Architecture Decision Records |

The `.asdlc/` directory is the **shareable base**: it can be copied into any project to bootstrap ASDLC adoption. Each project then creates its own `AGENTS.md` and populates `.agents/` with project-specific artifacts.

## Personas

Agents are invoked with session-scoped personas loaded from `.asdlc/personas/`. Do not load all personas simultaneously.

| Persona | When to use |
|---------|-------------|
| `@Architect` | Planning a new feature, authoring an ADR, decomposing work into PBIs |
| `@SpecWriter` | Authoring or updating a Spec document |
| `@Builder` | Executing a PBI — writing or refactoring content |
| `@Critic` | Adversarial review of a Builder's output before PR |

## Key Practices

- **Spec before PBI**: No PBI should be created without an `Active` Spec backing it.
- **Micro-commits**: Every commit must be independently meaningful and reversible.
- **Adversarial review**: Run `.asdlc/workflows/adversarial-review.md` before opening a PR.
- **Minimal AGENTS.md**: If a rule can be enforced by tooling, it must not live in `AGENTS.md`.
