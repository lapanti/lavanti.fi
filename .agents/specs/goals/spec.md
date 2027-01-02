# Feature: Goals pages (Tavoitteeni)

## Blueprint

### Context

The campaign's goals are published as a small section of their own: a hub that lists every goal, one short page per goal, a costing page, a full-text page, and the same text as Markdown and PDF. The text is written unit by unit in a sibling repository and arrives as files; this site renders whatever units are in `src/content/goals/` and depends on none of their ids. Until the text is approved the whole section is built but kept out of search (issue #1786).

The section follows the campaign story: in the age of AI the economy, education and freedom (the three pillars) carry a digitally independent Finland (the goal), so that technology is used on our own terms. Climate and nature is the foundation: the precondition for the rest, and deliberately not a link in that chain. Every theme has one of these three tiers. The tiers tie the themes to the Pillar blocks of the home and election pages; inside the section a theme is only a group of goals with a plain heading, in `order`.

The section is read on a phone. Three layers and no more: the hub (one sentence, at most three featured goals, then every goal as a title link under its theme), the goal page, and the full text for print. A theme has no page of its own, and the story and the closing vision are not part of the section.

### Content

One unit per directory: `src/content/goals/<unit-id>/{meta.json, fi.md, sv.md, en.md}`. Plain Markdown with YAML frontmatter, not MDX. Finnish is written first; a unit without `fi.md` fails the build.

- `meta.json` (shared by the languages): `kind` (`goal | theme | hub | fiscal`), `theme`, `order`, `anchor`, `aliases`, `sources[{n, publisher, title, url, date}]`, `relatedPosts`, `fiscal: null | {mEur, note}`, `reviewFlags`, optional `updatedDate`. A theme adds `tier` (`foundation | pillar | goal`) and `pillar` (`1 | 2 | 3` for tier `pillar`, else `null`). A goal adds `ai` (the goal is about AI), optional `featured: true` (at most three goals; the hub shows them as cards ahead of the list) and optional `noFigure: true`.
- `goal`: `title` (≤ 80 chars; the promise, and the page's h1), `summary` (≤ 25 words; also the page's meta description), optional `slug`, `commitments[{id, text}]` (2–4), optional `price`, `proof`. Body 40–120 words, prose only, at least one figure unless `noFigure` waives it, `[^n]` markers that match `sources`. Unit 110–220 words; the target is a body of at most 90 words and a unit of at most 170.
    - `relatedPosts` of a goal: at most 3 blog post ids, none twice, each with a Finnish post. A goal block lists them under "Lue lisää" ("Läs mer", "Read more") after the track record and ahead of the sources, on the goal page, the full-text page and so the PDF, and in the Markdown files with absolute addresses. Ids, not slugs: a slug differs per language. A post that is not published in the page's language is left out (`withRelatedPosts`), so the link list needs no edit when a translation or a scheduled post goes live.
- `theme`: `title` (a plain heading such as "Työ ja talous") and `standLine` (one sentence under it). No body, no page.
    - A collection has at most one foundation, one goal and one theme per pillar number. Nothing in the code fixes the number of themes.
    - A theme's goals are listed by `order`. There are no groups inside a theme.
- `hub`, `fiscal`: `title`, `description`; `hub` also `lede` (one sentence under the title) and `emphasis` (exactly "Teknologiaa omilla ehdoillamme"). The hub body is optional and short. Body headings start at `##`; no paragraph over 140 words. A page unit may cite `sources` with `[^n]` markers under the same matching rule as a goal; its sources are listed under the body.
- Every unit's `aliases` render as empty anchors where the unit is shown. A theme's heading on the hub carries the theme's `anchor`; a goal page and the costing page carry the unit's own `anchor`, which their h1 does not.
- The costing page shows the bottom line first. A table that comes before the first `##` heading of the fiscal unit is its summary: the page draws it as a figure (the bold row in large type, the positive rows as one bar with each row's share of their sum, negative rows listed without a share) instead of a table. If an amount does not parse, the table renders as a table. Every `##` section of the costing page is a closed `<details>` with the heading as its summary; a section that opens with a table also shows that table's header amount there, and the header row itself is visually hidden. The sections open for print. The full-text page, the Markdown and the PDF keep the plain body.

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
| Labels FI/SV/EN (tier labels included), pillar tones, hero image | `src/content/goals.ts` |
| Components | `src/components/goals/` (`GoalBlock`, `GoalsBody`, `GoalsFeatured`, `GoalsGroupList`, `GoalsLinkList`, `GoalsDownloads`, `GoalsAliases`, `GoalsSources`, `GoalsFiscalSummary`; `tones.ts`, `printFolds.client.ts`) |
| Pillar and goal blocks of the home and election pages | `src/components/frontPage/Pillar.astro` (`goalsPillar`), `Synthesis.astro` (`lang`) |
| Routes | `src/pages/[lang]/[goals]/index.astro`, `[goals]/[page]/index.astro`, `[goals].md.ts`, `[goals]/[page].md.ts` |
| PDF | `scripts/goals-pdf.ts` (`npm run goals:pdf`, after the build) |
| Content check | `scripts/checks/goals.ts` (`npm run check:goals`, lint-staged, CI) |

### Routes

| Page | fi | sv | en |
|---|---|---|---|
| Hub | `/fi/tavoitteet/` | `/sv/mal/` | `/en/goals/` |
| Goal | `/fi/tavoitteet/<slug>/` | `/sv/mal/<slug>/` | `/en/goals/<slug>/` |
| Costing | `/fi/tavoitteet/laskelma/` | `/sv/mal/kalkyl/` | `/en/goals/costing/` |
| Full text | `/fi/tavoitteet/kaikki/` | `/sv/mal/allt/` | `/en/goals/full-text/` |
| Markdown, all | `/fi/tavoitteet.md` | `/sv/mal.md` | `/en/goals.md` |
| PDF | `/fi/tavoitteet.pdf` | `/sv/mal.pdf` | `/en/goals.pdf` |

`<slug>` is the goal file's `slug` frontmatter, else the unit id. A slug equal to a fixed segment of its language, or to another goal's slug in that language, fails the build.

### Which pages a language gets

- A goal page: the goal file and its theme's file exist in the language.
- The costing page: the fiscal unit exists in the language.
- Hub, full text, Markdown-all and PDF: the language is complete, that is the hub exists, at least one theme exists and every hub, fiscal, theme and goal unit has the language file.
- hreflang lists only the languages the page exists in (`hreflangLangs`); the header language switch sends a missing language to its front page.

### What each page shows

- Hub: the title with the slogan, `lede` under it, the optional body, then the featured goals as cards (title and `summary`, each a link to the goal's page), then one section per theme in `order`: the theme's `title` as an `h2` with the theme's `anchor`, `standLine` under it, and its goals as a list of title links. No tier labels, no tables. The downloads come last.
- Goal page: the title is the h1 and the theme's title the eyebrow, linked to the theme's section on the hub. Under it the goal block (summary, commitments, price, body, track record, "Lue lisää", sources), then the other goals of the same theme as a link list and a link back to the hub.
- Full text, Markdown and PDF: themes in `order`, each with its title and `standLine`, then its goals in full.
- Home and election pages: a `Pillar` block with `goalsPillar={n}` carries the anchor `pilari-n` (`pelare-n`, `pillar-n`) and lists the pillar's goals, each linked to its page, under `goalsLabels[lang].pillarGoals(n)`: in Finnish "Tavoitteeni taloudelle", "Tavoitteeni sivistykselle", "Tavoitteeni vapaudelle"; Swedish and English use one wording for all three. The list's heading links to the theme's section on the hub. `Synthesis` with `lang` lists the goals of the goal theme the same way. Both lists render only when the language builds the hub and every goal page of that theme (`goalsThemeLinks`).

### Indexing

`GOALS_INDEXABLE` in `src/lib/goalsRoutes.ts` is the single switch. While `false`: every page carries `noindex`, the sitemap filter drops the section, `dist/_headers` gets `X-Robots-Tag: noindex` for the pages, `.md` and `.pdf` files, no OG cards are generated and llms.txt has no section. When it is `true`, every goal page gets its own OG card with the goal's title, and llms.txt lists the hub, every goal page and the costing page. Flipping it to `true` reverses all of these. There is no nav entry in either state.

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
- Rules live once in `src/lib/goalsRules.ts`; the build asserts structure, the check adds the editorial budgets. Tier, pillar number, the number of featured goals and the uniqueness of goal slugs are structure.
- `scripts/checks/goals.ts` parses a restricted YAML subset and fails on anything else rather than passing it unexamined.
- A goals unit changed without an `updatedDate` bump in its `meta.json` fails `updated-date`.

### Scenarios

```gherkin
Scenario: Hub lists every goal
  Given two themes with three goals each, one goal marked featured
  Then the hub shows one card for the featured goal
  And one section per theme with its title, its stand line and three title links
  And every link leads to that goal's own page

Scenario: Goal page
  Given a goal of a theme with two other goals
  Then its page has the goal's title as h1 and its summary as meta description
  And links the two other goals and the theme's section on the hub

Scenario: Pillar bound to the home page
  Given Finnish builds the goal pages of pillar 2 and Swedish does not
  Then /fi/ lists those goals inside the "Pilari kaksi" block, each linked to its page
  And /sv/ shows the block without a list

Scenario: Partly translated section
  Given a theme and one of its goals have sv.md, and the hub does not
  Then /sv/mal/<slug>/ is built for that goal
  And /sv/mal/ is not built
  And the page's hreflang set is fi, sv and x-default

Scenario: Unpublished section
  Given GOALS_INDEXABLE is false
  Then every goals page has robots noindex
  And no goals URL is in the sitemap, llms.txt or the OG card list

Scenario: Copy link without JavaScript
  Given a goal block on the full-text page
  Then the copy-link control is a plain link to the goal's own page
```

### Open items

- The goal budgets still allow the longer first drafts (body 120, unit 220 words). Lower the maxima to 90 and 170 once every goal has been shortened.
- The `ai` flag of a goal is no longer shown anywhere; remove it or use it when the section is published.
- Sitemap `lastmod` for goals pages is not wired; do it when the flag is flipped.
- No e2e spec yet for the goals pages themselves.
- The home and election pages now link into the section while `GOALS_INDEXABLE` is `false`: the pages stay `noindex` but are reachable from published pages.
