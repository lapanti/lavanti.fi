# Architecture

Personal homepage of Lauri Lavanti (https://lavanti.fi).
Built with **Astro + TypeScript + MDX**. Astro generates static pages from content in the repository, without a CMS or SSR. **Cloudflare Pages** serves the build and runs separate request handlers.

Feature-specific specs (blueprint, contracts, scenarios) live at `.agents/specs/{feature}/spec.md`. Current specs:

- [`.agents/specs/posts/spec.md`](./.agents/specs/posts/spec.md) — blog posts
- [`.agents/specs/pages/spec.md`](./.agents/specs/pages/spec.md) — pages (home, about, contact, blog index, category, 404)
- [`.agents/specs/navigation/spec.md`](./.agents/specs/navigation/spec.md) — header nav, mobile/desktop split, language links, skip links
- [`.agents/specs/seo/spec.md`](./.agents/specs/seo/spec.md) — JSON-LD, Open Graph, hreflang, canonical URLs, Twitter cards
- [`.agents/specs/images/spec.md`](./.agents/specs/images/spec.md) — Cloudflare Images URL builder, crop variants, alt text rules
- [`.agents/specs/cv/spec.md`](./.agents/specs/cv/spec.md) — curriculum vitae data files, CvRow type, component hierarchy
- [`.agents/specs/tags/spec.md`](./.agents/specs/tags/spec.md) — tag taxonomy, category page generation, silent failure on unknown ids
- [`.agents/specs/rss/spec.md`](./.agents/specs/rss/spec.md) — RSS feed endpoints, item structure, locale filtering
- [`.agents/specs/design-system/spec.md`](./.agents/specs/design-system/spec.md) — design tokens, define:vars pattern, spacing/colour/typography constants
- [`.agents/specs/recommendations/spec.md`](./.agents/specs/recommendations/spec.md) — recommendations page, Recommendation data type, single Finnish-only data file shared across locales
- [`.agents/specs/newsletter/spec.md`](./.agents/specs/newsletter/spec.md) — newsletter landing pages, NewsletterSubscribe component, content data file
- [`.agents/specs/newsletter/archive.md`](./.agents/specs/newsletter/archive.md) — public newsletter archive: `newsletters` collection, localized issue/archive routes, 42-day embargo
- [`.agents/specs/cv-descriptions/spec.md`](./.agents/specs/cv-descriptions/spec.md) — CV description fields (string arrays per locale) for CurriculumVitae component

---

## Stack

| Layer      | Technology                                                                     |
| ---------- | ------------------------------------------------------------------------------ |
| Framework  | Astro (static output)                                                          |
| Content    | Local MDX pages and collections, JSON and TypeScript data                      |
| Language   | TypeScript                                                                     |
| Styling    | CSS (scoped in components)                                                     |
| Images     | Cloudflare Images (flexible resizing via CF rewrite rule, `src/lib/images.ts`) |
| Icons      | `astro-icon` + `@iconify-json/fa7-brands`                                      |
| Hosting    | Cloudflare Pages                                                               |
| Functions  | Cloudflare Pages Functions (`functions/`), D1 and R2                           |
| Unit tests | Vitest in Node.js, with happy-dom for DOM tests                                |
| E2E tests  | Playwright                                                                     |
| Linting    | ESLint + Prettier                                                              |

---

## Pages Functions and D1

The files in [`functions/`](functions/) map requests to handlers in `src/lib/`. Astro dev and preview serve the site without these handlers. D1 stores form submissions and donation clicks; R2 stores submitted recommendation photos, not the site's published images.

| Request                                                        | Behavior                                                                                                                  | Handler in `src/lib/`          |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `/` (all methods)                                              | Redirect to `/sv/` or `/fi/` based on `Accept-Language` (302).                                                            | `rootRedirect.ts`              |
| `GET /signal`                                                  | Redirect to the Signal invite (302, `no-store`).                                                                          | `signal.ts`                    |
| `GET /lahjoita`, `GET /mp`                                     | Count visits from a browser when possible, then redirect to the donation page or MobilePay (302).                         | `volunteers.ts`                |
| `POST /api/liity`                                              | Validate a volunteer signup, store it and redirect to the localized thank-you page (303).                                 | `volunteers.ts`                |
| `GET /api/liity/stats`                                         | Aggregate signups and donation clicks. `?since=YYYY-MM-DD` limits the per-link breakdowns and adds counts for the period. | `volunteers.ts`                |
| `POST /api/suosittele`                                         | Accept a recommendation and its required photo for moderation.                                                            | `recommendationSubmissions.ts` |
| `GET /api/suosittele/pending`, `GET /api/suosittele/photo/:id` | List pending recommendations or fetch a submitted photo.                                                                  | `recommendationSubmissions.ts` |
| `DELETE /api/suosittele/:id`, `POST /api/suosittele/cleanup`   | Remove a submission or retry interrupted storage operations.                                                              | `recommendationSubmissions.ts` |
| `GET /api/suosittele/stats`                                    | Return recommendation counts.                                                                                             | `recommendationSubmissions.ts` |
| `POST /api/adoptoi`, `GET /api/adoptoi/seina`                  | Submit a sign adoption or read the public adopters' wall.                                                                 | `signAdoptions.ts`             |
| `GET /api/adoptoi/pending`, `GET /api/adoptoi/stats`           | Read the moderation inbox or adoption counts.                                                                             | `signAdoptions.ts`             |
| `POST /api/adoptoi/:id`, `DELETE /api/adoptoi/:id`             | Moderate an adoption or message, record printing, or revoke an adoption.                                                  | `signAdoptions.ts`             |
| `GET /api/adoptoi/maksu`, `POST /api/adoptoi/maksu`            | Check online payment availability or status, or start a MobilePay payment when configured.                                | `signAdoptions.ts`             |
| `POST /api/adoptoi/mobilepay`                                  | Handle the signed MobilePay webhook.                                                                                      | `signAdoptions.ts`             |

The three submission forms use a honeypot and Turnstile. Statistics and moderation endpoints require bearer tokens. Volunteer statistics group counts below three under `muu` and omit that group if it still has fewer than three entries.

- **Configuration:** no `wrangler.toml` (one would take over the dashboard settings). In the `laurilavanti` Pages project: D1 binding `DB` → database `lavanti-fi` (EU jurisdiction), R2 binding `RECOMMENDATION_PHOTOS` → bucket `recommendation-photos` (EU jurisdiction), secrets `TURNSTILE_SECRET`, `LIITY_STATS_TOKEN`, `RECOMMENDATIONS_TOKEN` and `ADOPTIONS_TOKEN`. The Turnstile site key is public and lives in `src/content/volunteer.ts`. The preview environment has only the R2 binding and `RECOMMENDATIONS_TOKEN`, so preview functions that need `DB` fail closed.
- **Runtime compatibility:** both environments run compatibility date `2021-11-02` with flag `formdata_parser_supports_files`. Without the flag (a date before 2021-11-03), Workers parses multipart file fields as strings and `/api/suosittele` rejects every photo with `virhe=photo`. This happened until 10.12.2026. `handleSubmit` logs the case. Recreating the project or moving to a wrangler file must keep the flag or a later date.
- **Recommendation photos:** the form waits for the browser to decode the selected photo. Direct clients can skip this check: `/api/suosittele` checks photo size and signature, not decodability. If sharp cannot read the photo, `npm run recommendations -- approve <id>` leaves the submission pending. Ask the sender to resubmit with another photo. To discard the original, run `npm run recommendations -- reject <id>` with the original ID.
- **Deployment smoke test:** after publishing, `main.yml` runs `scripts/ci/smoke-suosittele.ts` against the unique deployment URL in parallel with browser checks. The JPEG probe omits the Turnstile token so it cannot store a submission. It retries transient failures (including a fresh 404) up to four times, but fails immediately on an unexpected redirect or `virhe=photo`. The required `Deploy` check passes only when publishing and the smoke test both succeed.
- **Schema:** `migrations/*.sql`, applied by hand with `npx wrangler d1 execute lavanti-fi --remote --file=<file>`.
- **Retention:** Volunteer sign-ups (`POST /api/liity`) close at 00:00 Europe/Helsinki on 2027-07-31 and sign adoptions (`POST /api/adoptoi`) and MobilePay online donations (`/api/lahjoita`, `/lahjoita?summa=N`) at 00:00 on 2027-08-30. The handlers enforce these deadlines even for direct posts and stale pages. The [daily purge](.github/workflows/volunteer-purge.yml) deletes all rows of each kind at the scheduled 03:17 UTC run on its closing date and repeats on later runs. A donation started before closing is still captured afterwards, but gets no row. Donation clicks expire after 13 months; recommendation submissions and pending or rejected adoptions expire after 50 days. The purge uses `CLOUDFLARE_D1_TOKEN` (Account · D1 · Edit only, expires 2027-09-01), separate from the deploy token.
- **Deleting one person on request:** `npx wrangler d1 execute lavanti-fi --remote --command "DELETE FROM volunteers WHERE email = '<address>'"`, then reply to confirm. D1 Time Travel keeps a restorable history for 30 days; the row is gone from it after that, which the privacy notice states.
- **Volunteer records:** Only the site owner, campaign manager and volunteer coordinator have access to individual records. The statistics endpoint returns aggregates only.

### Recommendation storage rollout and recovery

1. **Before deploying** the new `/api/suosittele` Functions, a database operator must apply `migrations/0007_recommendation_submission_status.sql` once after 0006, using the manual D1 procedure above. Check `PRAGMA table_info(recommendation_submissions)` for `status` (`NOT NULL`, default `pending`). Existing rows and inserts from the previous release stay pending. The new code fails closed without the column.
2. Switch the handlers together. Do not keep old readers running once new writes start: they cannot distinguish `uploading` and `deleting` from `pending`. The existing 50-day D1 purge and 55-day R2 expiry still apply.
3. **On storage errors**, fix the unavailable store, then run `npm run recommendations -- cleanup` with `RECOMMENDATIONS_TOKEN` against the intended `RECOMMENDATIONS_URL` (defaults to production). Each call retries up to ten deletions or abandoned uploads older than one hour. Repeat until `cleaned` is zero. A failed batch returns 503 and leaves unfinished work for retry. Check again after an hour for recent interrupted uploads. Cleanup never approves, rejects or republishes pending submissions.

If a moderation DELETE failed **before** D1 could hide the submission, it is still pending. Retry `npm run recommendations -- reject <id>` to finish removing it, not `approve` again after a PR was opened. If it is no longer pending, use `cleanup`. Do not purge rows by hand: they identify the photos to remove.

For rollback, pause new submissions and moderation, wait out the upload grace period, drain cleanup and verify `SELECT COUNT(*) FROM recommendation_submissions WHERE status <> 'pending'` is zero before restoring the old handlers. Leave the additive column in place.

---

## Content structure

Standalone pages are organized by locale (`fi`, `sv`, `en`). Posts and newsletter issues are organized by numeric ID, with one shared metadata file and one MDX file per locale.

```
src/pages/{lang}/index.mdx                                     # Home
src/pages/{lang}/{path}/index.mdx                              # Standalone pages, including indexes and signup pages
src/content/posts/{id}/{meta.json,fi.mdx,sv.mdx,en.mdx}        # Blog post
src/content/newsletters/{id}/{meta.json,fi.mdx,sv.mdx,en.mdx}  # Newsletter issue
```

Both collections in [`src/content.config.ts`](src/content.config.ts) use `localizedCollectionLoader` in [`src/content/lib/postsLoader.ts`](src/content/lib/postsLoader.ts). It merges `meta.json` with each translation's frontmatter before schema validation. The `.astro` routes use `getStaticPaths()` to select entries and `render()` to render their MDX.

The last two segments of a blog URL are a stable numeric `id` and a human-readable `slug`. The `id` never changes; the `slug` can.

**Translation and sitemap checks.** After `npm run build`, run `node --experimental-strip-types scripts/checks/dist-sitemap.ts dist`. CI runs this check without installing dependencies. Each translation must list the same fi/sv/en URLs, including itself, with `x-default` pointing to Finnish. Post and newsletter translations must retain their collection and ID. Across the child sitemaps listed in `sitemap-index.xml`, URLs and alternates must match the canonical, indexable HTML pages. Checking built pages rather than source files keeps scheduled content out until publication.

---

## Layouts

MDX pages under `src/pages/` declare `layout:` in frontmatter. Collection entries do not: their routes wrap the rendered content in a layout.

| Layout                   | Used by                                                  | Props source                    |
| ------------------------ | -------------------------------------------------------- | ------------------------------- |
| `FrontPageLayout.astro`  | `src/pages/{lang}/index.mdx`                             | MDX frontmatter                 |
| `PageLayout.astro`       | Other standalone pages, category pages and 404s          | MDX frontmatter or direct props |
| `PostLayout.astro`       | `src/pages/[lang]/blog/[id]/[slug]/index.astro`          | `post` and `langAlternates`     |
| `NewsletterLayout.astro` | `src/pages/[lang]/[newsletters]/[id]/[slug]/index.astro` | `issue` and `langAlternates`    |
| `BaseLayout.astro`       | All four layouts above                                   | Direct props                    |

**Why dual-mode for PageLayout?** It is called both from MDX (where Astro injects props under `frontmatter`) and directly from `.astro` files (where props are at the top level). The pattern `(Astro.props.frontmatter as Props | undefined) ?? Astro.props` handles both cases.

**Visible FAQ plate.** `src/components/Faq.astro` renders a locale's `faq` frontmatter as a gray plate. `PostLayout` and `NewsletterLayout` mount it automatically between the prose sheet and the other-writings plate; `PageLayout` mounts it below the page body only when the page passes `faqSection: true`, because a `PageLayout` body is composed by the page itself — pages that want the plate somewhere specific (the election pages, the newsletter-archive landing pages) mount `<Faq>` in their own body instead, which is why the opt-in defaults to off. All three layouts, and the `FAQPage` JSON-LD in `Head.astro`, gate on `hasFaqSection()` in `src/lib/faq.ts` (two entries or more — a FAQPage rich-result requirement), with the plate's trilingual labels in `faqSectionLabels` beside it. On indexable pages, `scripts/checks/dist-head.ts` matches each `FAQPage` question and its answer one-to-one with the rendered `.faq` entries. It ignores order, formatting, HTML escapes and whitespace differences, but rejects missing, extra or swapped answers.

---

## Images

Hero and article photos use **Cloudflare Images** IDs, not local filenames. `getImage()` and `getImageSrcset()` in [`src/lib/images.ts`](src/lib/images.ts) build `https://lavanti.fi/images/{id}/…` URLs. Cloudflare handles resizing, cropping and format selection at request time.

- **Posts:** `meta.json` holds `heroImage` and, when needed, `heroImageCredit`. Each translation supplies its own `alt`. Newsletter issues have no hero.
- **Pages:** MDX frontmatter can specify `heroImage`, `mobileHeroImage` for a separate mobile crop, and `alt`.
- **Local assets:** `public/` contains assets such as logos and icons. The build generates `/og/{id}.jpg` cards from committed portraits and a font in `src/lib/og/assets/`.
- **Upload photos (authors only):** put originals in `src/images/originals/` (gitignored). With `CF_ACCOUNT_ID` and `CF_IMAGES_API_TOKEN` set in the environment, run `node scripts/upload-to-cf-images.mts`. It uploads JPEG, PNG and WebP files from that directory using each filename without its extension as the image ID. Neither the originals nor upload credentials are needed for the build.
- Background/decorative images: `alt=""`. Hero/portrait images: require descriptive `alt` text.
- **Critical:** use `fit=crop`, not `fit=scale-crop` — `scale-crop` is invalid and causes CF to return the unresized original.

---

## Tags

One file per tag in `src/content/tags/<id>.ts` (`LocalTag` in `types.ts`), aggregated into the `tags` array in `src/content/tags.ts`. Each tag has an English `id` plus per-locale `slugs`, `names`, and page copy.

- **Never add tags anywhere else** — a tag file plus its `tags` array entry is the single source of truth.
- Link category pages with `getCategoryPath(id, lang)`; display names via `getTagName(id, lang)`.
- Full contract: `.agents/specs/tags/spec.md`.

---

## Blog posts content collection

For each `posts` entry, `meta.json` supplies the ID, dates, tags, hero image and any authors or external publications. The MDX files supply the language, slug, titles, description, alt text, optional FAQ and body. The canonical URL is `/{lang}/blog/{id}/{slug}/`.

The post and newsletter schemas use `isCalendarDay` to validate `publishDate` and `updatedDate` as real `YYYY-MM-DD` dates. Newsletters also validate `sent` before calculating the 42-day embargo. Future dates are valid; the build filter controls visibility.

`src/lib/posts.ts` wraps `getCollection('posts')` and exports `getAllPosts()` sorted newest-first, plus `getExcerptPosts()`, `getPostAlternates()`, and `getPostHtml()`. Use these whenever you need to list, filter, or link posts at build time. `getCollection()` cannot be exercised directly in Vitest (no prior `astro build`/`sync` in-process), so the filtering/sorting logic is kept in pure, fixture-tested functions (`filterExcerptPosts`, `sortByRelatedTags`, `buildAlternatesMap`) separate from the thin `astro:content`-touching wrappers.

**Scheduled publishing**: `getAllPosts()` excludes future-dated posts outside `astro dev`. This keeps them out of routes, RSS, the sitemap, `llms.txt`, OG cards and `dist/_redirects`. `siteToday()` in `src/lib/siteToday.ts` uses the Helsinki date unless `SITE_TODAY` overrides it, as in the [publish rehearsal](.github/workflows/publish-rehearsal.yml) for tomorrow's site.

At 22:00 UTC, [scheduled publishing](.github/workflows/scheduled-publish.yml) compares due posts and newsletter issues against the live sitemap. When publication is due, it regenerates snapshot baselines and opens an auto-merge PR if they changed. If they did not, it dispatches the main pipeline directly.

---

## Newsletters content collection (public archive)

Sent newsletter issues live at `src/content/newsletters/{id}/{meta.json,fi.mdx,sv.mdx,en.mdx}` — the same layout as posts, loaded by the same `localizedCollectionLoader` (`src/content/lib/postsLoader.ts`), but with no hero image and no tags. `meta.json` carries `id`, `sent`, `publishDate` and `updatedDate`; the schema refines `publishDate === sent + 42 days` (`embargoLiftDate` in `src/lib/publishing.ts`), which is the subscribers' lead over the public archive. The same build filter as posts keeps an embargoed issue out of every non-dev build, and `scripts/checks/publish-due.ts` lists it for the nightly job once its date arrives.

Routes are localized and nested under the subscribe landing page: `/fi/uutiskirje/{id}/{slug}/`, `/en/newsletter/{id}/{slug}/`, `/sv/nyhetsbrev/{id}/{slug}/` (`src/pages/[lang]/[newsletters]/[id]/[slug]/index.astro`, segments from `src/lib/newsletterRoutes.ts`) and archive lists at `/fi/uutiskirje/arkisto/`, `/en/newsletter/archive/`, `/sv/nyhetsbrev/arkiv/` (`index.mdx` on `PageLayout`). There is **no bare-id redirect route** — slugs are immutable after publish. `src/lib/newsletters.ts` mirrors `src/lib/posts.ts`; `NewsletterLayout.astro` renders the page with a provenance line ("Lähetetty tilaajille 14.3.2026.") because the visible date and JSON-LD `datePublished` are the embargo-lift date. Spec: `.agents/specs/newsletter/archive.md`.

---

## Goals content collection (Tavoitteeni)

The campaign goals live at `src/content/goals/<unit-id>/{meta.json,fi.md,sv.md,en.md}`: plain Markdown, one unit per directory, `meta.json` naming its `kind` (`goal`, `theme`, `hub`, `story`, `closing`, `fiscal`). `src/content/lib/goalsLoader.ts` wraps `glob()` and merges `meta.json` plus the path-derived `unit` and `lang` into each entry; `src/lib/goals.ts` builds one site model per language and decides which pages that language gets (a theme page needs the theme and all its goals translated; hub, full text, Markdown and PDF need every unit). The build references no unit id and no fixed number of themes.

Every theme has a `tier` in `meta.json`: `foundation`, `pillar` (with `pillar` 1–3) or `goal`. The tier gives the theme its label ("Perusta", "Pilari yksi", "Tavoite"), its band on the hub, the ground of its page (a pillar takes the tone of its block on the home page, `src/components/goals/tones.ts`) and the line under its title (`sloganLine` for the goal, `linkLine` for the others). A theme may split its goals into `groups`, rendered as in-page sections. The home and election pages point into the section: a `Pillar` block with `goalsPillar` and the home page's `Synthesis` block list the goals of their theme once the language builds that theme's page.

Routes use localized segments from `src/lib/goalsRoutes.ts`: hub `/fi/tavoitteet/` (`/sv/mal/`, `/en/goals/`), theme pages under it, plus `laskelma` (costing) and `kaikki` (full text), and raw Markdown at `/fi/tavoitteet.md` and `/fi/tavoitteet/<slug>.md`. `npm run goals:pdf` (`scripts/goals-pdf.ts`) prints the built full-text page to `dist/fi/tavoitteet.pdf` after the build. `GOALS_INDEXABLE` in `goalsRoutes.ts` is the one switch for noindex meta, the sitemap filter, the `_headers` rules, OG cards and llms.txt. Rules shared by the build and `npm run check:goals` are in `src/lib/goalsRules.ts`. Spec: `.agents/specs/goals/spec.md`.

---

## Jev decision pipeline (author-run tooling)

`scripts/jev/` talks to TypeSafe AI's Jev decision model, which returns typed decisions (choice, score, yes/no) with probabilities and cannot generate text. `client.ts` is a dependency-free `fetch` wrapper; `corpus.ts` turns every post and newsletter into one locale-invariant `Document` with a sha256 over `meta.json` and all three locale files; `eval.ts` (`npm run jev:eval`) scores Jev's tag and link-target decisions against the tags in `meta.json` and the internal links already in post bodies.

- **Keys**: `TYPESAFE_API_KEY` (direct, model `jev-1.13.0`) or `OPENROUTER_API_KEY` (OpenRouter route, `jev-1.13`) in `.env`; the direct key wins when both are set. The scripts load `.env` with `--env-file-if-exists` and exit 0 with a notice when neither key is set — except `generate:related`, which exits 1 because it was asked to produce committed data.
- **Never at build time**: the build, pre-commit and CI do not call Jev. Its output reaches the site only as committed data.
- **Related posts** (`src/content/related.json`, spec `.agents/specs/jev/related.md`): `npm run generate:related` asks Jev once per post and newsletter which other document of the same kind is the best next read and stores the top 10 with probabilities (incremental by content hash; a changed candidate set or `--force` rewrites everything). `src/lib/related.ts` reads the file at build; `filterExcerptPosts` and `filterNewsletters` put the ranked ids first and fall back to tag overlap or recency for the rest. Regenerate after changing a post or issue, including a `meta.json`-only edit. `npm run check:related` checks the committed data without a key; regeneration requires one.
- **One-way dependency**: the scripts import pure helpers from `src/` (`newsletterRoutes.ts`, the per-tag files) and read the content directories with `fs`, because Astro's content layer is unavailable in a plain Node process. Nothing under `src/` imports `scripts/jev/`.

- **Link suggestions** (`npm run suggest:links`, spec `.agents/specs/jev/links.md`): advisory. Per document, one choice question per paragraph over every other post and issue plus "none", printed as a Markdown table with canonical URLs, the none probability, a ★ above the provisional 0.5 threshold, doubtful existing links and the `content.sh` link count. `--backlinks newsletter <id>` sends the issue as state with one yes/no question per post paragraph and lists the paragraphs that should link to it. `--changed-since <ref>` runs per-document mode for the documents a branch touched. Every completed run writes a receipt (hash of the three locale files, so an `updatedDate` bump does not invalidate it) to `src/content/suggestions.json`; `npm run check:suggestions` (lint-staged on changed post and newsletter files, CI Validate content with `--base`) fails when a changed document has no matching receipt, or a newsletter no backlinks receipt. CI never calls Jev and holds no key. `/write` and `/review-content` run the script; anchor text stays human-written.
- **Tag suggestions** (`npm run suggest:tags`, spec `.agents/specs/jev/tags.md`): advisory, never writes `meta.json` (eval F1 0.46 en). `post <id>` sends one request with a yes/no question per tag file in `src/content/tags/` (English name and description as the label, `--lang` picks the state) and prints the assigned tags, a "consider" table (unassigned, p ≥ 0.7), a "doubtful" table (assigned, p < 0.2) and the five pillar tags with their scores; editorial tags (election cycles, motions, party networks) are listed once as not suggested. `--tag <id>` retro-scans every post lacking the tag with the single question and lists candidates newest first, then writes a `tags` receipt (hash of the label Jev sees: id, `names.en`, `descriptions.en[0]`) to `src/content/suggestions.json`; `check:suggestions` requires it for every changed tag file (lint-staged on `src/content/tags/*.ts`, CI with `--base`), so a new or reworded category is always scanned against the existing posts, while an edit outside the label (FAQ, featured posts, later paragraphs, other locales) needs no rescan. `--intro <id>` scores every post carrying the tag as a first read on the topic (a five-level score shown as its 0–4 expected index; Jev keys score levels by index) and marks the tag's current `featured`. It writes an `intro` receipt for the tag's set of post IDs. `check:suggestions` checks this receipt for featured tags on changed posts. A tag file that `src/content/tags.ts` does not import is refused. Shared helpers live in `scripts/jev/tags.ts`; the eval imports them.
- **FAQ candidates** (`npm run suggest:faq`, spec `.agents/specs/jev/faq.md`): advisory, no receipt, never writes frontmatter. For a post or issue it harvests the question-form headings (the `aeo.sh` rule, H2 and H3) of the document and of its top-10 neighbours in `related.json`, drops questions already in the locale's `faq`, and sends the prose as state with a yes/no "answers this directly" and a 1–5 "a voter would ask this" per candidate, plus the yes/no per existing `faq` question, in chunks of 40 questions. Prints candidates above 0.7 by usefulness, existing entries answered below 0.3 as doubtful, and the entry count against the two-entry `FAQPage` threshold in `Head.astro`. `tag <id>` does the same for a category page: it harvests the `faq` questions and question headings of every post carrying the tag and asks, against the tag's name, description and post titles, whether each is about the topic as a whole and whether a voter on the category page would ask it; the source post is listed so the answer written into the tag file's `faq` can be grounded in it. `/write`, `/review-content` and `/aeo-check` run it; answers stay human-written. Helpers in `scripts/jev/faq.ts`; `corpus.ts` exposes `faq`, `h3s` and `bodyStateFor`.

Spec: `.agents/specs/jev/spec.md`.

---

## i18n / language switching

`BaseLayout.astro` calls [`languageSwitchHrefs()`](src/lib/languageSwitch.ts) at build time. `Header.astro` uses the result for the `switchToLang` links from `src/content/nav.ts`, so the HTML already contains the target URLs.

1. Explicit `langAlternates` take precedence. Posts and newsletter issues match translations by ID. Pages with different paths can declare them in frontmatter, for example `/fi/laurista/`, `/sv/om-lauri/` and `/en/about/`.
2. Otherwise, on indexable paths with a locale prefix, the helper replaces only the prefix (`fi`, `sv` or `en`).
3. Without alternates, `noindex` pages and paths without a locale prefix keep the links to each language's home page.

---

## Blog URL redirects

| From                              | To                          | Mechanism                                                                                                                                                                                                                                                            |
| --------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/{lang}/blog/{id}/`              | `/{lang}/blog/{id}/{slug}/` | True HTTP 301 in production via the generated Cloudflare Pages `_redirects` file (`src/lib/redirectsIntegration.ts`). Under `output: 'static'`, `src/pages/[lang]/blog/[id]/index.astro` also emits a meta-refresh stub that serves as the `astro preview` fallback. |
| `/`                               | `/fi/` or `/sv/`            | Pages Function `functions/index.ts` (`src/lib/rootRedirect.ts`): 302 to `/sv/` if `sv` wins `Accept-Language` (highest valid `q > 0`, first on ties), else `/fi/`; `Vary: Accept-Language`. `src/pages/index.astro` is the noindex JS fallback for `astro preview`.  |
| `/{lang}/blog/{id}/{wrong-slug}/` | correct canonical URL       | Client-side JS on 404 page using `window.__postIndex` lookup table                                                                                                                                                                                                   |

**Redirect mechanism**: The static redirect map (`src/lib/redirects.ts`) and the bare-id
redirects above are both compiled by Astro into meta-refresh HTML stubs (HTTP 200) under
`output: 'static'`. The `redirects-file` integration (`src/lib/redirectsIntegration.ts`) writes
a `dist/_redirects` file covering the same paths, so Cloudflare Pages serves them as true 301s —
Pages always follows a `_redirects` rule even when a static asset exists at the same path, so the
stubs are bypassed in production and remain only as a local `astro preview` fallback.

---

## ExcerptList

`src/components/ExcerptList.astro` calls `getExcerptPosts()` in `src/lib/posts.ts` and renders one `Excerpt` per result. It filters the local `posts` collection by language, optional tag and ID lists, omits `currentSlug`, and applies any related-tag or ID ranking before `limit`.

---

## Inline scripts in `.astro` files

Prettier parses `<script>` blocks as plain JavaScript — **TypeScript syntax causes parse errors**.

Use this pattern for scripts with complex logic:

```astro
<script
    is:inline
    set:html={`
    // plain JS only — no TypeScript
    var foo = 'bar'
    document.querySelectorAll('a').forEach(function(el) { ... })
`}
/>
```

For passing server-side data to a script:

```astro
---
const dataJson = JSON.stringify(someData)
---

<script is:inline set:html={'window.__data=' + dataJson + ';'} />
<script is:inline set:html={`(function() { var d = window.__data; ... })()`} />
```

---

## Code style constraints

| Rule                       | Detail                                                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Linter                     | ESLint + Prettier — enforced by lint-staged on commit and CI                                                          |
| Import order               | `simple-import-sort` — fix with `npx eslint --fix`                                                                    |
| Blank line before `return` | Required by `@stylistic/padding-line-between-statements`                                                              |
| Attribute order            | `astro/sort-attributes` — attributes must be alphabetically sorted                                                    |
| No `var`                   | Use `let`/`const` in normal code; `var` is acceptable only inside `is:inline set:html` strings (not parsed by ESLint) |
| No `_` to silence errors   | Use proper error handling instead                                                                                     |
| No secrets in commits      | `.env` files, tokens, credentials — never commit                                                                      |

---

## Testing

### Unit tests (Vitest)

- `npm run test -- --run` runs Vitest once. Specs live alongside code in `src/` and `scripts/` (`*.spec.ts` and `*.spec.mjs`) and in `tests/` for configuration. `tests/e2e/` is excluded.
- [`vitest.config.ts`](vitest.config.ts) uses Node.js. DOM tests create happy-dom windows as needed, including the Astro component renderer in `tests/helpers.ts`. Handler tests exercise `src/lib/` without starting Cloudflare Pages.
- `npm run test:coverage` enforces 80% line and function coverage for `src/lib/` (excluding tests and `og/assets/`). `npm run test:coverage:areas` [reports other TypeScript, scripts and Pages Functions](README.md#unit-coverage) separately, without percentage thresholds. Neither report includes Playwright or deployment smoke tests.

### E2E tests (Playwright)

- **Setup**: Run `npm run test:e2e:setup` for Playwright browsers and dependencies. `npm run test:e2e` runs Mobile Chrome (Galaxy S24 emulation) and Google Chrome (installed `chrome` channel).
- Files: `tests/e2e/`.
- Pattern: **Page Object Model** — base class `AnyPage`, extended per page.
- `isMobile` flag: selects `nth(0)` (mobile nav) vs `nth(1)` (desktop nav) elements.
- **Accessibility**: `npm run test:e2e:axe` selects `should pass accessibility test`, including the open mobile menu and a form validation error. `tests/e2e/helpers/axe.ts` runs all default axe rules on the full page. Violations fail the test. Incomplete `color-contrast` results get a **Manual review** annotation and a `color-contrast-review` JSON attachment with the affected selectors and reasons in the Playwright report.
- **Target**: `playwright.config.ts` selects the server from `E2E_URL` both locally and in CI.
    - **Existing deployment**: Set `E2E_URL` to the deployment URL. Playwright uses it directly without building the site or starting a local server.
    - **Local preview**: Leave `E2E_URL` unset or empty. Playwright runs `npm run build && npm run preview` automatically at `http://localhost:4321` with a 180-second startup timeout. It reuses an existing server locally but requires a free port in CI.
- **CI**: The [pipeline](.github/workflows/main.yml) targets the unique preview deployment for pull requests and the production site for `main`. It splits ARIA snapshots, screenshots, axe, Siteimprove, horizontal scrolling and other browser checks into separate jobs. The multipart upload smoke test for `POST /api/suosittele` runs separately from Playwright.
- **Snapshots**: Use `npm run test:e2e:update` for local iteration. For changes to committed screenshots or ARIA snapshots, run [Update baselines](.github/workflows/update-screenshots.yml) on the feature branch and review the `ci-screenshot-baselines` artifact before committing it. Local rendering can differ from CI.
