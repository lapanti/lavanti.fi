# Feature: Goals pages (Tavoitteeni)

## Blueprint

### Context

The campaign's goals are published as a small section of their own: a hub, one page per theme, a costing page, a full-text page, and the same text as Markdown and PDF. The text is written unit by unit in a sibling repository and arrives as files; this site renders whatever units are in `src/content/goals/` and depends on none of their ids. Until the text is approved the whole section is built but kept out of search (issue #1786).

### Content

One unit per directory: `src/content/goals/<unit-id>/{meta.json, fi.md, sv.md, en.md}`. Plain Markdown with YAML frontmatter, not MDX. Finnish is written first; a unit without `fi.md` fails the build.

- `meta.json` (shared by the languages): `kind` (`goal | theme | hub | story | closing | fiscal`), `theme`, `order`, `anchor`, `aliases`, `sources[{n, publisher, title, url, date}]`, `relatedPosts`, `fiscal: null | {mEur, note}`, `reviewFlags`, optional `updatedDate`.
- `goal`: `title` (≤ 80 chars), `summary` (≤ 25 words), `commitments[{id, text}]` (2–4), optional `price`, `proof`. Body 60–120 words, prose only, at least one figure, `[^n]` markers that match `sources`. Unit 150–220 words.
- `theme`: `title`, optional `pillar`, `slug`, `standLine`, `sloganLine` (Finnish opens "Omilla ehdoillamme tarkoittaa, että"), `question`, `answer` (60–90 words), `description` (120–160 chars), `also[]` (≤ 5). Body is the lede. Unit 120–200 words.
- `hub`, `story`, `closing`, `fiscal`: `title`, `description`; `hub` also `storyShort` and `emphasis` (exactly "Teknologiaa omilla ehdoillamme"). Body headings start at `##`; no paragraph over 140 words. A page unit may cite `sources` with `[^n]` markers under the same matching rule as a goal; its sources are listed under the body.
- Every unit's `aliases` render as empty anchors where the unit is shown. A theme page and the costing page also carry the unit's own `anchor`, which their h1 does not.

### Architecture

| Piece | File |
|---|---|
| Collection + zod schema | `src/content.config.ts` (`goals`) |
| Loader: `glob()` plus `meta.json` and path-derived `unit`, `lang` | `src/content/lib/goalsLoader.ts` |
| Rules shared by build and check (pure, no Astro imports) | `src/lib/goalsRules.ts` |
| Paths, segments, `GOALS_INDEXABLE`, header rules | `src/lib/goalsRoutes.ts` |
| Site model per language, alternates, head props, OG and llms.txt entries, HTML helpers | `src/lib/goals.ts` |
| Markdown files | `src/lib/goalsMarkdown.ts` |
| `_headers` noindex rules (Astro integration) | `src/lib/goalsIntegration.ts` |
| Labels FI/SV/EN, hero image | `src/content/goals.ts` |
| Components | `src/components/goals/` (`GoalBlock`, `GoalsBody`, `GoalsTheme`, `GoalsThemeCards`, `GoalsThemeNav`, `GoalsJumpList`, `GoalsDownloads`, `GoalsAliases`, `GoalsSources`) |
| Routes | `src/pages/[lang]/[goals]/index.astro`, `[goals]/[page]/index.astro`, `[goals].md.ts`, `[goals]/[page].md.ts` |
| PDF | `scripts/goals-pdf.ts` (`npm run goals:pdf`, after the build) |
| Content check | `scripts/checks/goals.ts` (`npm run check:goals`, lint-staged, CI) |

### Routes

| Page | fi | sv | en |
|---|---|---|---|
| Hub | `/fi/tavoitteet/` | `/sv/mal/` | `/en/goals/` |
| Theme | `/fi/tavoitteet/<slug>/` | `/sv/mal/<slug>/` | `/en/goals/<slug>/` |
| Costing | `/fi/tavoitteet/laskelma/` | `/sv/mal/kalkyl/` | `/en/goals/costing/` |
| Full text | `/fi/tavoitteet/kaikki/` | `/sv/mal/allt/` | `/en/goals/full-text/` |
| Markdown, all | `/fi/tavoitteet.md` | `/sv/mal.md` | `/en/goals.md` |
| Markdown, theme | `/fi/tavoitteet/<slug>.md` | … | … |
| PDF | `/fi/tavoitteet.pdf` | `/sv/mal.pdf` | `/en/goals.pdf` |

`<slug>` is the theme file's `slug` frontmatter, else the unit id. A slug equal to a fixed segment of its language fails the build.

### Which pages a language gets

- A theme page: the theme file and every goal of the theme exist in the language.
- The costing page: the fiscal unit exists in the language.
- Hub, full text, Markdown-all and PDF: the language is complete, that is the hub exists, at least one theme exists and every hub, story, closing, fiscal, theme and goal unit has the language file.
- hreflang lists only the languages the page exists in (`hreflangLangs`); the header language switch sends a missing language to its front page.
- Theme numbering ("Tavoitteeni 2/6") counts all Finnish themes, translated or not.

### Indexing

`GOALS_INDEXABLE` in `src/lib/goalsRoutes.ts` is the single switch. While `false`: every page carries `noindex`, the sitemap filter drops the section, `dist/_headers` gets `X-Robots-Tag: noindex` for the pages, `.md` and `.pdf` files, no OG cards are generated and llms.txt has no section. Flipping it to `true` reverses all of these. There is no nav entry in either state.

### PDF

`scripts/goals-pdf.ts` serves `dist/` on a local port and prints each built full-text page with the Playwright Chromium (`tagged`, `outline`, A4) into `dist/<lang>/<segment>.pdf`. The print stylesheet lives with the full-text route and the components. The file is tagged but makes no PDF/UA claim. `GOALS_PDF_CHROME` overrides the browser binary. The hub links the PDF as an ordinary link, so `dist-crawl` fails a build whose PDF step was skipped.

## Contract

### Definition of Done

- [ ] `npm run check:goals`, `npm run lint`, `npm run check`, `npm run test:coverage`, `npm run build` pass.
- [ ] `npm run goals:pdf` writes one PDF per complete language; `dist-head` and `dist-crawl` pass on the result.
- [ ] No horizontal scroll at 360 px; tap targets at least 44 px.

### Regression guardrails

- The build must not reference any unit id. Sample units are named `sample-*` and are deleted when the real text lands.
- Anchors, aliases and commitment ids are unique within a language (`structureProblems`), and within a page (`checkGoalsPage`).
- Rules live once in `src/lib/goalsRules.ts`; the build asserts structure, the check adds the editorial budgets.
- `scripts/checks/goals.ts` parses a restricted YAML subset and fails on anything else rather than passing it unexamined.
- A goals unit changed without an `updatedDate` bump in its `meta.json` fails `updated-date`.

### Scenarios

```gherkin
Scenario: Partly translated theme
  Given a theme and all its goals have sv.md, and the hub does not
  Then /sv/mal/<slug>/ and its .md are built
  And /sv/mal/ is not built
  And the page's hreflang set is fi, sv and x-default

Scenario: Unpublished section
  Given GOALS_INDEXABLE is false
  Then every goals page has robots noindex
  And no goals URL is in the sitemap, llms.txt or the OG card list

Scenario: Copy link without JavaScript
  Given a goal block
  Then the copy-link control is a plain link to the goal's anchor
```

### Open items

- Sitemap `lastmod` for goals pages is not wired; do it when the flag is flipped.
- No e2e spec yet.
