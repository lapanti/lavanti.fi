# Feature: Goals pages (Tavoitteeni)

## Blueprint

### Context

The campaign's goals are published as a small section of their own: a hub, one page per theme, a costing page, a full-text page, and the same text as Markdown and PDF. The text is written unit by unit in a sibling repository and arrives as files; this site renders whatever units are in `src/content/goals/` and depends on none of their ids. Until the text is approved the whole section is built but kept out of search (issue #1786).

The section follows the campaign story: in the age of AI the economy, education and freedom (the three pillars) carry a digitally independent Finland (the goal), so that technology is used on our own terms. Climate and nature is the foundation: the precondition for the rest, and deliberately not a link in that chain. Every theme has one of these three tiers, and the pages, the Markdown and the PDF show them in the order foundation, pillars, goal.

### Content

One unit per directory: `src/content/goals/<unit-id>/{meta.json, fi.md, sv.md, en.md}`. Plain Markdown with YAML frontmatter, not MDX. Finnish is written first; a unit without `fi.md` fails the build.

- `meta.json` (shared by the languages): `kind` (`goal | theme | hub | story | closing | fiscal`), `theme`, `order`, `anchor`, `aliases`, `sources[{n, publisher, title, url, date}]`, `relatedPosts`, `fiscal: null | {mEur, note}`, `reviewFlags`, optional `updatedDate`. A theme adds `tier` (`foundation | pillar | goal`) and `pillar` (`1 | 2 | 3` for tier `pillar`, else `null`). A goal adds `group` (a group id of its theme, or `null`), `ai` (the goal is about AI) and optional `noFigure: true`.
- `goal`: `title` (≤ 80 chars), `summary` (≤ 25 words), `commitments[{id, text}]` (2–4), optional `price`, `proof`. Body 60–120 words, prose only, at least one figure unless `noFigure` waives it, `[^n]` markers that match `sources`. Unit 150–220 words.
    - `relatedPosts` of a goal: at most 3 blog post ids, none twice, each with a Finnish post. A goal block lists them under "Lue lisää" ("Läs mer", "Read more") after the track record and ahead of the sources, on the theme page, the full-text page and so the PDF, and in the Markdown files with absolute addresses. Ids, not slugs: a slug differs per language. A post that is not published in the page's language is left out (`withRelatedPosts`), so the link list needs no edit when a translation or a scheduled post goes live.
- `theme`: `title`, `slug`, `standLine`, the line of its tier, optional `groups[{id, title}]`, `question`, `answer` (60–90 words), `description` (120–160 chars), `also[]` (≤ 5). Body is the lede. Unit 120–200 words.
    - Tier `goal` takes `sloganLine` (Finnish opens "Omilla ehdoillamme tarkoittaa, että"). Tiers `pillar` and `foundation` take `linkLine` and may not carry a `sloganLine`: a pillar's says why a digitally independent Finland needs it, the foundation's states the precondition and, in Finnish, names neither AI, digital independence nor the slogan.
    - A collection has at most one foundation, one goal and one theme per pillar number. Nothing in the code fixes the number of themes.
    - `groups` are in-page sections of the theme's goals. When a theme has groups, every goal of it names one in `group`; a goal of a theme without groups has `group: null`. Page order is group by group, and by `order` inside a group. A group id is a fragment id like any anchor.
- `hub`, `story`, `closing`, `fiscal`: `title`, `description`; `hub` also `lede` (the campaign story, shown under the title), `storyShort` and `emphasis` (exactly "Teknologiaa omilla ehdoillamme"). Body headings start at `##`; no paragraph over 140 words. A page unit may cite `sources` with `[^n]` markers under the same matching rule as a goal; its sources are listed under the body.
- Every unit's `aliases` render as empty anchors where the unit is shown. A theme page and the costing page also carry the unit's own `anchor`, which their h1 does not. An alias equal to one of the theme's own group ids is not rendered separately: the group heading carries the id, so a link to a theme that became a group lands on the group.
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
| Components | `src/components/goals/` (`GoalBlock`, `GoalsBody`, `GoalsTheme`, `GoalsThemeCards`, `GoalsThemeNav`, `GoalsJumpList`, `GoalsDownloads`, `GoalsAliases`, `GoalsSources`, `GoalsTierBand`, `GoalsLinkList`, `GoalsFiscalSummary`; `tones.ts`, `printFolds.client.ts`) |
| Pillar and goal blocks of the home and election pages | `src/components/frontPage/Pillar.astro` (`goalsPillar`), `Synthesis.astro` (`lang`) |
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

### Tiers on the pages

- Tier label (`goalsLabels[lang].tier`): "Perusta", "Pilari yksi / kaksi / kolme", "Määränpää" (sv "Grunden", "Pelare ett / två / tre", "Målet"; en "Foundation", "Pillar one / two / three", "The goal"). The pillar wording is that of the home page's Pillar eyebrows.
- Hub: `lede` under the title, `storyShort` ahead of the body, then the theme cards in one band per run of a tier (`goalsBands`): foundation, the pillars side by side, goal. Each card carries its tier label. Under the cards "Tekoäly tavoitteissani" links every goal with `ai: true` to its anchor on its theme page (`goalsAiLinks`).
- Theme page: the tier label is the eyebrow, the tier's line the intro. `GoalsTierBand` under the banner shows `standLine` on the ground of the tier (`goalsTone`): pillar 1 oat, 2 peach, 3 aqua, the tones of the home page's Pillar blocks; foundation sand; goal off-white with blue ink. A pillar's band links to the pillar's block on the home page (`goalsPillarHomePath`, `/fi/#pilari-1`). Previous and next follow `order`.
- A theme with groups renders each group under a heading with the group's id and its goals one heading level down; the jump list shows the groups, each linked. The jump list is an unordered list: goal headings carry no numbers, so the links to them carry none either.
- Full text, Markdown and PDF: same order; each theme opens with its tier label ("Pilari yksi: Talous toimivaksi" in Markdown) and groups get their own heading.
- Home and election pages: a `Pillar` block with `goalsPillar={n}` carries the anchor `pilari-n` (`pelare-n`, `pillar-n`) and lists the pillar's theme page and its goals under `goalsLabels[lang].pillarGoals(n)`: in Finnish "Tavoitteeni taloudelle", "Tavoitteeni sivistykselle", "Tavoitteeni vapaudelle"; Swedish and English use one wording for all three. `Synthesis` with `lang` lists the goals of the goal theme. Both lists render only when the language builds that theme's page (`goalsThemeLinks`).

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
- Rules live once in `src/lib/goalsRules.ts`; the build asserts structure, the check adds the editorial budgets. Tier, pillar number, which line a tier takes, the shape of `groups` and a goal's `group` are structure.
- `scripts/checks/goals.ts` parses a restricted YAML subset and fails on anything else rather than passing it unexamined.
- A goals unit changed without an `updatedDate` bump in its `meta.json` fails `updated-date`.

### Scenarios

```gherkin
Scenario: Theme with groups
  Given a pillar theme with groups A and B and a legacy alias equal to B's id
  Then its page shows A's goals under a heading with id A, then B's
  And the jump list links both groups ahead of their goals
  And the alias renders no anchor of its own

Scenario: Pillar bound to the home page
  Given Finnish builds the page of pillar 2 and Swedish does not
  Then /fi/ lists that theme and its goals inside the "Pilari kaksi" block
  And /sv/ shows the block without a list
  And the theme page links back to /fi/#pilari-2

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
- No e2e spec yet for the goals pages themselves.
- The home and election pages now link into the section while `GOALS_INDEXABLE` is `false`: the pages stay `noindex` but are reachable from published pages.
