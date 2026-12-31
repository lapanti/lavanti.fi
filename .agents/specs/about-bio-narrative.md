# Spec: About pages — short candidate page with CV and game sub-pages

> **Pattern**: [The Spec](https://asdlc.io/patterns/the-spec) — Living document, permanent source of truth.
> **Status**: `Active`
> **Last updated**: 2026-12-30

---

## Intent

The about page answers one question for a reader who is choosing a candidate: why this one. Most
readers decide in the first two screens and read a fraction of the words, so the page states who
Lauri is, what he has achieved and what he works for before anything else, and offers a next step.

Before this spec the page was 1,829 words (about 28 mobile screens). The CV took about 40 % of the
length and the reasons to vote about 16 %. The only call to action in the body sat at screen 26,
and the strongest evidence first appeared at screen 7. The page switched between third and first
person, and repeated the same three facts three times each.

The page is therefore split. The main page is a short first-person candidate page. The full CV and
the game shelf each get their own sub-page, linked from the main page, so the detail stays
available to readers and machines without standing between a voter and the argument.

---

## Scope

### In scope
- Main about page in three locales: `/fi/laurista/`, `/sv/om-lauri/`, `/en/about/`, including its
  frontmatter `title`, `emphasis`, `intro`, `pageTitle` and `description`
- CV sub-page in three locales: `/fi/laurista/cv/`, `/sv/om-lauri/cv/`, `/en/about/cv/`
- Game sub-page in three locales: `/fi/laurista/hylly/`, `/sv/om-lauri/hylla/`, `/en/about/shelf/`
- An `id="person"` anchor on the FI main page ([jsonld-person](./seo/jsonld-person.md) requires it;
  it is missing today)
- `src/content/aboutPhotos.ts`: a selection of five photos in two groups (see Data Model)
- `src/lib/breadcrumbs.ts`: an `about` parent so sub-pages get Home → About → page
- `scripts/checks/updated-date.ts`: `books.json`, `games.json` and `topLists.json` map to the three game pages; each
  `{fi,sv,en}-cv.ts` maps to the CV page of its locale
- `llms.txt`: one new link, label `Ansioluettelo`, to `/fi/laurista/cv/`
- Language fixes in the FI main page and `src/content/fi-cv.ts` (Data Model § Banned wording)
- Kirkkonummi pages (fi/sv/en): state when the Pride flag flies (twice a year)
- Same-change updates to the specs this one overrides: [CV](./cv/spec.md) (Usage),
  [About photo strips](./pages/about-photo-timeline.md), [llms.txt](./seo/llms-txt.md)
- Unit tests for the contract; aria-snapshot and screenshot baselines for the three main pages.
  The sub-pages have E2E render, accessibility and overflow tests but no goldens: the game shelf
  changes with every entry. The Kirkkonummi pages have no E2E spec of their own

- Visual emphasis on the main pages, from an independent design review:
  - the hero carries a button that jumps to the call-to-action section
  - the three calls to action are site buttons (`Chips` `variant="buttons"`), the first one solid
  - positions sit on an `aqua` plate and calls to action on a `peach` plate (`Plate` accent
    grounds, which take the ground's ink pair for heading, eyebrow and body text)
  - on screens of 1200 px and wider the facts and positions run in two columns and the
    achievements in three (`FactsList` `columns`, `UL` `columns`, `Prose` `wide`); running text
    keeps its measure
  - photo grids are `dense`: two columns on phones with the first photo full width when the count
    is odd, and no empty cell on wider screens
  - list items in `Prose` take the body text colour

### Out of scope
- `PERSON_ID` and the shape of the `Person` / `ProfilePage` JSON-LD
- `CurriculumVitae` and `GameShelf` component internals and the `CvRow` type
- New photos and new hero images; sub-pages reuse the main page's hero assets
- The `scroll` layout of `PhotoStrip`; it stays in the component, unused on the about pages
- Header and footer menus: no new entries (the "Laurista" link stays active on sub-pages because
  the active state matches by path prefix)
- The old `#pelit` anchor; it is dropped without a replacement
- SV and EN wording fixes in the CV data files
- Front page and elections page copy; the newsletter signup component

---

## Contract

Terms used below:

- **Hero**: the banner rendered from frontmatter (`title`, `emphasis`, `intro`).
- **Body**: everything the MDX file renders after the hero, excluding photo captions and the
  newsletter signup.

```gherkin
Feature: About pages

  # ── Main page ────────────────────────────────────────────────────────────────

  Scenario: Sections appear in the fixed order
    Given the main about page in any locale
    Then the body sections appear in this order:
      | # | Section                       | Content                                        |
      | 1 | Facts                         | FactsList, 4 or 5 items                        |
      | 2 | Who and why I am standing     | prose                                          |
      | 3 | What I have achieved          | list of exactly 3 items                        |
      | 4 | What I work for               | list of exactly 6 positions                    |
      | 5 | Calls to action               | adopt a sign, join, donate                     |
      | 6 | Roots and everyday life       | prose and two photo grids                      |
      | 7 | Elsewhere                     | social chips, CV link, game link, Wikipedia    |
      | 8 | Newsletter signup             | existing component                             |
    And no CurriculumVitae and no GameShelf is rendered

  Scenario: The page fits the word budget
    Given the main about page in any locale
    When the words of the hero intro and the body are counted
    Then the count is at most 650

  Scenario: The first call to action comes early
    Given the FI main about page at a 390 × 844 viewport
    Then the first of the three calls to action starts within the first 6 viewport heights

  Scenario: Achievements are the three recorded ones
    Given the "What I have achieved" section in any locale
    Then it lists the three achievements in Data Model § Achievements, in that order
    And each item contains its number or date
    And each item contains its link

  Scenario: Positions are the six recorded ones
    Given the "What I work for" section in any locale
    Then it lists the six positions in Data Model § Positions, in that order
    And each position is one sentence with one link to its post, except position 5, which links
      each of its two halves to its own post

  Scenario: Hero and body are in first person
    Given the FI main about page
    Then neither the hero intro nor the body contains "Lauri Lavanti on", "Hän on", "Hänen" or "Lauri kertoi"
    And personDescription is not imported by the page

  Scenario: Hero and meta follow the recorded constraints
    Given the main about page in any locale
    Then the hero title, emphasis, intro, pageTitle and description meet Data Model § Hero and meta

  Scenario: Calls to action are in the body
    Given the main about page in any locale
    Then section 5 links to the adopt-a-sign page, the join page and the donate page of that locale

  Scenario: Sub-pages are reachable from the main page
    Given the main about page in any locale
    Then section 7 links to the CV page and the game page of the same locale
    And section 7 contains a visible link to the Wikipedia article

  Scenario: Entity anchor exists
    Given the FI main about page
    Then exactly one element has id "person", and it is the section 2 container
    And the page emits ProfilePage JSON-LD with mainEntity @id https://lavanti.fi/fi/laurista/#person

  Scenario: Photos never scroll sideways
    Given the main about page in any locale at viewport widths 390 and 1440
    Then exactly two PhotoStrips are rendered, both in section 6, both with layout "grid"
    And the first shows the photos of group "early" and the second those of group "later"
    And no element in the body has scrollWidth greater than clientWidth

  # ── Sub-pages ────────────────────────────────────────────────────────────────

  Scenario: CV page renders the full CV
    Given the CV page in any locale
    Then fiduciaries, work experience and education render in that order from the locale's cv data file
    And the first link in the body leads back to the main about page

  Scenario: Game page renders the game shelf
    Given the game page in any locale
    Then the hero intro says what the page lists
    And the game plate renders, in order: the existing game prose including the campaign-break note,
      the GameShelf from games.json, the Steam profile link and a link back to the main about page

  Scenario: Top lists open the game page once they are filled
    Given the game page in any locale
    When topLists.json holds five books or five games
    Then a plate before the game plate renders each non-empty list as an ordered list, books first
    And a book takes its title, author and comment from books.json; its rating is stored but not rendered
    And a game takes its title and comment from games.json, or carries its own when it is not there
    And no top list plate is rendered while both lists are empty

  Scenario: Sub-page frontmatter
    Given any CV or game page
    Then its frontmatter matches Data Model § Sub-page frontmatter
    And it is in the sitemap and declares hreflang alternates for fi, sv and en
    And its BreadcrumbList is Home → About → the page

  # ── Checks ───────────────────────────────────────────────────────────────────

  Scenario: Game list change requires a game page date bump
    Given a commit changes src/content/games.json without bumping updatedDate on the game pages
    When the updated-date check runs
    Then it fails and lists the three game pages and no main about page

  Scenario Outline: CV data change requires that locale's CV page date bump
    Given a commit changes <data file> without bumping updatedDate on <page>
    When the updated-date check runs
    Then it fails and lists <page>

    Examples:
      | data file             | page                               |
      | src/content/fi-cv.ts  | src/pages/fi/laurista/cv/index.mdx |
      | src/content/sv-cv.ts  | src/pages/sv/om-lauri/cv/index.mdx |
      | src/content/en-cv.ts  | src/pages/en/about/cv/index.mdx    |

  Scenario: Banned wording is gone
    Given src/pages/fi/laurista/index.mdx and src/content/fi-cv.ts
    Then no string or pattern in Data Model § Banned wording matches, case-insensitively,
      in the file named in its "Where" column

  Scenario: Pride flagging occasions are stated on the Kirkkonummi pages
    Given the Kirkkonummi page in any locale
    Then the Pride bullet names both occasions in Data Model § Pride flagging
    And the FI and SV bullet headings no longer say "vuosittainen" or "Årlig"

  Scenario: Dates are bumped
    Given the change set
    Then updatedDate is the implementation date on the three main pages, the six new sub-pages
      and the three Kirkkonummi pages

  Scenario: Build and tests pass
    When npm run build, npm run check, npm run lint, npm run test and npm run test:e2e are executed
    Then all succeed
    And aria snapshots and screenshot baselines are regenerated for the three main pages and committed
```

---

## Data Model

No new types except the photo group. Existing data moves with its component:

| Data | Rendered on |
|------|-------------|
| `src/content/{fi,sv,en}-cv.ts` | CV page of that locale |
| `src/content/books.json` | Three game pages, the books picked in `topLists.json` |
| `src/content/games.json` | Three game pages |
| `src/content/topLists.json` | Three game pages |
| `src/content/aboutPhotos.ts` | Main page, five photos |
| `personDescription` (`src/content/person.ts`) | JSON-LD and meta only |

### Photos

`AboutPhotoSection` and `aboutPhotosBySection` are replaced by a group and its derived map. The
seven unselected entries are deleted from `aboutPhotos.ts`; the image assets stay in storage.

```typescript
export type AboutPhotoGroup = 'early' | 'later'
// aboutPhotosByGroup: Record<AboutPhotoGroup, AboutPhoto[]>, each sorted by year
```

| Group | Photos (FI caption) |
|-------|---------------------|
| `early` | 2005 – Matkalla saareen mökille; 2007 – Basistina bändissä; 2011 – Varusmiespalvelus |
| `later` | 2015 – Opiskelijamaajoukkueessa; 2020 – Potkupyöräharjoituksia esikoisen kanssa |

Both strips pass `layout="grid"` explicitly.

### Achievements

| # | Achievement | Number or date | Link |
|---|-------------|----------------|------|
| 1 | Started and leads the Digital Independence citizens' initiative | 50,000 signatures, July 2026 | post 88 |
| 2 | Initiative for Pride flagging in Kirkkonummi | approved 30–14 on 9 March 2026 | post 64 |
| 3 | Founded Markkinavihreät | early summer 2026; parliamentary candidates in 11 electoral districts | `https://markkinavihreat.fi/ketka/` |

Neither the member count nor the candidate count of Markkinavihreät is published; the page gives
the number of electoral districts.

### Positions

| # | Position | Post |
|---|----------|------|
| 1 | Critical public-sector data and services stay in European hands | 82 |
| 2 | No scanning of private messages; the passport register is abolished | 101 |
| 3 | Incentive traps are removed with basic income | 102 |
| 4 | Lower the threshold for entrepreneurship | 74 |
| 5 | No new fossil subsidies; clean electricity as a competitive advantage | 84 for the first half, 65 for the second |
| 6 | Local nature is kept as towns grow (worded generally, not Kirkkonummi-specific) | 91 |

"Post N" is the post in `src/content/posts/N/`, linked by its slug in the page's locale.

### Pride flagging

The flag flies twice a year: during Helsinki Pride week, and in September during the week of the
rainbow service of the Kirkkonummi parishes. The main about pages and the Kirkkonummi pages use
this wording. The initiative's own title ("vuosittainen Pride-liputus") may stay where it is
quoted as a title.

### Hero and meta

FI source text; SV and EN are translated from the approved FI.

| Field | FI constraint |
|-------|---------------|
| `title` + `emphasis` | `Lauri` + `Lavanti` in all locales |
| `pageTitle` | Starts with `Lauri Lavanti`; no "Teknologiaosaaja" (third person is allowed in `pageTitle` and `description` only) |
| `intro` | First person, at most 40 words, names the candidacy, the district and the party |
| `description` | At most 155 characters; names Kirkkonummi, the party and the district |

### Sub-page frontmatter

| Field | CV page | Game page |
|-------|---------|-----------|
| `type` | `WebPage` | `WebPage` |
| `variant`, `plated` | `split`, `true` | `split`, `true` |
| `heroImage`, `mobileHeroImage`, `alt` | same as the main page | same as the main page |
| `title` (FI / SV / EN) | Ansioluettelo / Meritförteckning / CV | Hyllyni / Min hylla / My shelf |
| `pageTitle` (FI) | `Ansioluettelo: työ, opinnot, luottamustoimet` | `Hyllyni: suosikkikirjani ja suosikkipelini` |
| `description` | first person; names what the page lists (positions of trust, work, education) | first person; names what the page lists and the campaign break |
| first plate `heading` (FI) | `Mistä kokemukseni on peräisin?` | `Mitkä ovat suosikkini?` |
| `breadcrumbParent` | `about` | `about` |
| `langAlternates` | all three locales | all three locales |

SV and EN values are translations of the FI values. The site-wide content validators set the
lengths (`pageTitle` 50–60 characters with the site suffix, `description` 120–160) and require one
question-format heading per page, which is why each sub-page opens with a headed plate. The
link back to the main page is the first link in that plate on the CV page and the last link of the
body on the game page.

### Canonical terms

| Field | FI | EN | SV |
|-------|----|----|-----|
| Job title | johtava ohjelmistokehittäjä | lead developer | ledande programutvecklare |
| Party | Vihreät | Greens | De Gröna |
| Role | Kirkkonummen kunnanvaltuutettu, Vihreän valtuustoryhmän pj. | Kirkkonummi councillor, Green group chair | fullmäktigeledamot i Kyrkslätt, ordförande för De Grönas fullmäktigegrupp |
| Education | DI (Aalto-yliopisto) | MSc (Aalto University) | DI (Aalto-universitetet) |
| Concept | digitaalinen itsenäisyys | digital independence | digital självständighet |
| Employer in body text | pankissa | at a bank | på en bank |

### Banned wording (FI, case-insensitive)

| String or pattern | Where | Use instead |
|-------------------|-------|-------------|
| `sidosryhm` | main page | name who: users, customers |
| `sillanrakentaj` | main page | drop |
| `/\bei ole [^.]{0,60}, vaan\b/` and `/\bei pohjaa\b/` | main page | state the claim directly |
| `kandidaatte` (job applicants; the degree words `kandidaatintyö` and `kandidaattivaihe` stay) | cv | `hakijoita` |
| `vakiinnuttaen`, `saaden`, `tavaten`, `tasapainottaen` | cv | finite verbs, two sentences |
| `observability` | cv | `havainnoitavuus` |
| a `title:` value containing `developer`, `engineer`, `lead` or `trainee` | cv | Finnish titles |

---

## Dependencies

- [Pages Spec](./pages/spec.md) — MDX page structure, frontmatter schema, layouts
- [CV Spec](./cv/spec.md) — component and data files; its Usage line changes to the CV pages
- [Person JSON-LD](./seo/jsonld-person.md) — `PERSON_ID`, `ProfilePage`, `#person` anchor, Wikipedia link
- [About photo strips](./pages/about-photo-timeline.md) — its scenarios "Three strips of four" and
  "Strips sit at the thematic seams" are replaced by this spec's photo scenario
- [llms.txt](./seo/llms-txt.md) — pillar links gain the CV page

---

## Anti-patterns

- **Do not** delete the CV or game data to hit the word budget — move it to its sub-page.
- **Do not** render `personDescription` in the hero or body. Its third-person sentence repeats on
  several pages and readers take it for boilerplate; it exists for JSON-LD and meta.
- **Do not** set `type: 'ProfilePage'` on a sub-page. There is one Person entity page per locale.
- **Do not** list job duties on the main page; they live on the CV page. The approved copy
  (decision 12) keeps two sentences on the current role in section 2, because they carry the
  argument of that section. Add no more.
- **Do not** repeat a fact. Candidacy, council role and Kirkkonummi roots are each stated once in
  the body; the facts list may state them once more.
- **Do not** list a role or a proposal as an achievement. An achievement is a result: something
  passed, collected, founded or won.
- **Do not** list a result that needs a defence. The 2025 municipal election (third place kept, one
  seat lost) belongs on the CV page with its context.
- **Do not** put a horizontally scrolling row on the page. Show fewer photos instead.
- **Do not** pick achievements, positions or photos other than those recorded here. If one cannot be
  backed by its link on the implementation date, stop and ask.
- **Do not** translate before the FI copy is approved; SV and EN follow the approved FI text.
- **Do not** use "digitaalinen riippumattomuus" or "lead software developer".

---

## Decisions

| # | Decision | Date |
|---|----------|------|
| 1 | The body says "pankissa"; the employer is named only on the CV page | 2026-12-30 |
| 2 | No horizontal scroll for photos; five photos in two grids | 2026-12-30 |
| 3 | The `#pelit` anchor is dropped | 2026-12-30 |
| 4 | Three achievements, as in Data Model; the Markkinavihreät member count is not published | 2026-12-30 |
| 5 | The 2025 municipal election result is not listed as an achievement | 2026-12-30 |
| 6 | Sub-pages are not added to the header or footer menus (differs from the issue's "update nav") | 2026-12-30 |
| 7 | Calls to action sit before "Roots and everyday life" so they are reached early on mobile | 2026-12-30 |
| 8 | Six positions, as in Data Model; nature is included, AI in the curriculum is not | 2026-12-30 |
| 9 | The facts list stays, at 4–5 items | 2026-12-30 |
| 10 | Pride flagging occasions, as in Data Model | 2026-12-30 |
| 11 | Hero title is the name; the first call to action is the sign adoption page, not the elections page | 2026-12-30 |
| 12 | FI copy approved by the author | 2026-12-30 |

## Open questions

| # | Question | Blocks |
|---|----------|--------|
| – | None | – |

---

## Changelog

| Date | Change |
|------|--------|
| 2026-06-03 | Initial draft: reorder sections, add theme sentence and civic section |
| 2026-12-30 | Rewritten for #1871: short candidate page, CV and game sub-pages, first person, photo grids without sideways scroll, banned wording |
| 2026-12-30 | Revised after two spec reviews: hero in scope, `#person` anchor, defined "body", recorded achievements, positions and photos, sub-page frontmatter, testable wording checks |
| 2026-12-30 | Implementation: sub-page `pageTitle`, `description` and opening heading follow the content validators; the applicant ban is narrowed so that degree words stay; the identity-sentence test no longer covers the about pages |
| 2026-12-30 | Implementation review: goldens cover the three main pages only; the job-duty rule yields to the approved copy; the main pages name both Pride occasions; the word budget test counts facts, headings and chip labels |
| 2026-12-30 | Author decisions after review: position 2 states abolition of the passport register, as post 101 does; position 5 links its second half to post 65; playing position is linebacker in SV and EN |
| 2026-12-31 | Game sub-page moved to a content-neutral address (`hylly`, `hylla`, `shelf`) so that books and board games can join it later without a redirect |
| 2026-12-31 | Top five lists of books and games (`TopLists`, `topLists.json`), rendered on the three game pages once filled; the pages are renamed from game shelf to shelf |
| 2026-12-31 | Books get their own data file, `books.json`, with ratings, so that the full reading list can be added to it later |
| 2026-12-31 | The game pages get a hero intro, and their link back to the main about page moves to the end |
| 2026-12-31 | Visual emphasis after an independent design review: hero button, button-style calls to action, two accent plates, columns on wide screens, dense photo grids, list text in body colour |
