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
and the strongest evidence first appeared at screen 7. The body switched between third and first
person, and repeated the same three facts three times each.

The page is therefore split. The main page is a short first-person candidate page. The full CV and
the game shelf each get their own sub-page, linked from the main page, so the detail stays
available to readers and machines without standing between a voter and the argument.

---

## Scope

### In scope
- Main about page in three locales: `/fi/laurista/`, `/sv/om-lauri/`, `/en/about/`
- CV sub-page in three locales: `/fi/laurista/cv/`, `/sv/om-lauri/cv/`, `/en/about/cv/`
- Game shelf sub-page in three locales: `/fi/laurista/pelit/`, `/sv/om-lauri/spel/`, `/en/about/games/`
- Section order, word budget, voice and calls to action of the main page
- Language fixes in the FI body and `src/content/fi-cv.ts` (see Data Model § Banned wording)
- `scripts/checks/updated-date.ts`: `games.json` maps to the three game pages; the CV data files
  map to the three CV pages
- `llms.txt`: adds the FI CV page next to the existing about link
- Photos on the main page: grid layout only, at most two strips of three photos
- Pride wording on the Kirkkonummi pages (fi/sv/en): the flagging happens twice a year

### Out of scope
- `PERSON_ID` and the shape of the `Person` / `ProfilePage` JSON-LD ([jsonld-person](./seo/jsonld-person.md))
- `CurriculumVitae` and `GameShelf` component internals and the `CvRow` type
- New photos, new hero images, new components other than what a sub-page route needs
- The `scroll` layout of `PhotoStrip` itself; it stays in the component, unused on the about pages
- The old `#pelit` anchor on the main page; it is dropped without a replacement
- Main navigation: the sub-pages are not added to the header or footer menus
- Front page and elections page copy
- Newsletter signup component

---

## Contract

```gherkin
Feature: About pages

  # ── Main page ────────────────────────────────────────────────────────────────

  Scenario: Sections appear in the fixed order
    Given a visitor opens the main about page in any locale
    Then the body sections appear in this order:
      | # | Section                         |
      | 1 | Who and why I am standing       |
      | 2 | What I have achieved            |
      | 3 | What I work for                 |
      | 4 | Roots and everyday life         |
      | 5 | Calls to action                 |
      | 6 | Elsewhere (social, CV, games)   |
      | 7 | Newsletter signup               |

  Scenario: The page fits the word budget
    Given the main about page in any locale
    When the visible words inside main are counted, excluding photo captions and the newsletter signup
    Then the count is at most 650

  Scenario: Achievements carry evidence
    Given the "What I have achieved" section
    Then it lists 3 or 4 items
    And each item contains a number or a date
    And each item links to a page or post that backs it

  Scenario: Positions are concrete and linked
    Given the "What I work for" section
    Then it lists 4 to 6 positions of one sentence each
    And each position links to a post or a category page
    And the list is not limited to technology topics

  Scenario: The body is in first person
    Given the main about page in any locale
    Then no visible body sentence refers to Lauri in the third person
    And personDescription is not rendered in the visible body

  Scenario: Calls to action are in the body
    Given the main about page in any locale
    Then the body contains a link to the elections page, the join page and the donate page
    And all three appear before the "Elsewhere" section

  Scenario: Sub-pages are reachable from the main page
    Given the main about page in any locale
    Then the body links to the CV page and the game page of the same locale

  Scenario: Entity anchor and structured data are unchanged
    Given the FI main about page
    Then /fi/laurista/#person resolves to an element on the page
    And the page emits ProfilePage JSON-LD with mainEntity @id https://lavanti.fi/fi/laurista/#person
    And a visible link to the Wikipedia article is present

  Scenario: Photos never scroll sideways
    Given the main about page in any locale at any viewport width
    Then at most two PhotoStrips are rendered
    And each has at most three photos and uses the grid layout
    And no element inside main scrolls horizontally

  # ── Sub-pages ────────────────────────────────────────────────────────────────

  Scenario: CV page renders the full CV
    Given a visitor opens the CV page in any locale
    Then fiduciaries, work experience and education render in that order from the locale's cv data file
    And the page links back to the main about page

  Scenario: Game page renders the game shelf
    Given a visitor opens the game page in any locale
    Then the game shelf renders from games.json
    And the note about the campaign break is present
    And the page links back to the main about page

  Scenario: Sub-pages are indexable and cross-linked by language
    Given any CV or game page
    Then it is in the sitemap
    And it declares hreflang alternates for fi, sv and en
    And its JSON-LD type is WebPage, not ProfilePage

  Scenario: CV and game content are absent from the main page
    Given the main about page in any locale
    Then no CurriculumVitae and no GameShelf component is rendered

  # ── Checks ───────────────────────────────────────────────────────────────────

  Scenario: Game list change requires a game page date bump
    Given a commit changes src/content/games.json
    And updatedDate is not bumped on all three game pages
    When the updated-date check runs
    Then it fails and lists the three game pages
    And it does not list the main about pages

  Scenario: CV data change requires a CV page date bump
    Given a commit changes src/content/fi-cv.ts
    And updatedDate is not bumped on /fi/laurista/cv/
    When the updated-date check runs
    Then it fails and lists that page

  Scenario: Banned wording is gone
    Given the FI main about page and src/content/fi-cv.ts
    Then none of the strings in Data Model § Banned wording occur

  Scenario: Pride wording is consistent
    Given the main about pages and the Kirkkonummi pages in all locales
    Then every mention of Pride flagging says twice a year
    And none says annual

  Scenario: Build and tests pass
    When npm run build, npm run check, npm run lint and npm run test are executed
    Then all succeed
    And aria snapshots for the nine pages pass after one update run
```

---

## Data Model

No new data types. Existing data moves with its component:

| Data | Rendered on |
|------|-------------|
| `src/content/{fi,sv,en}-cv.ts` | CV page of that locale |
| `src/content/games.json` | Three game pages |
| `src/content/aboutPhotos.ts` | Main page: up to six selected photos in two grids (roots and everyday life; politics) |
| `personDescription` (`src/content/person.ts`) | JSON-LD and meta only |

Sub-page frontmatter follows the [Pages Spec](./pages/spec.md): `type: 'WebPage'`, own `slug`,
`langAlternates` for all three locales, `updatedDate`.

Canonical terms:

| Field | FI | EN | SV |
|-------|----|----|-----|
| Job title | johtava ohjelmistokehittäjä | lead developer | ledande programutvecklare |
| Party | Vihreät | Greens | De Gröna |
| Role | Kirkkonummen kunnanvaltuutettu, Vihreän valtuustoryhmän pj. | Kirkkonummi councillor, Green group chair | fullmäktigeledamot i Kyrkslätt, ordförande för De Grönas fullmäktigegrupp |
| Education | DI (Aalto-yliopisto) | MSc (Aalto University) | DI (Aalto-universitetet) |
| Concept | digitaalinen itsenäisyys | digital independence | digital självständighet |

### Banned wording (FI)

| String | Where | Use instead |
|--------|-------|-------------|
| `sidosryhmien kanssa` | body | name who: users, customers |
| `sillanrakentajana rakentamassa` | body | one verb, or drop |
| `ei ole ideologiaa, vaan` | body | state the claim directly |
| `ei pohjaa hypeen` | body | drop |
| `kandidaatteja` (job applicants) | cv | `hakijoita` |
| `vakiinnuttaen`, `saaden`, `tavaten`, `tasapainottaen` | cv | finite verbs, two sentences |
| `Lead developer`, `Team Lead`, `Software developer`, `Software engineer`, `Seasonal trainee` | cv titles | Finnish titles |
| `observability` | cv | `havainnoitavuus` |

---

## Dependencies

- [Pages Spec](./pages/spec.md) — MDX page structure, frontmatter schema, layouts
- [CV Spec](./cv/spec.md) — component and data files; its "Usage" line moves to the CV pages
- [Person JSON-LD](./seo/jsonld-person.md) — `PERSON_ID`, `ProfilePage`, visible Wikipedia link
- [About photo strips](./pages/about-photo-timeline.md) — three scroll strips of four become at
  most two grids of three; that spec is updated in the same change
- [llms.txt](./seo/llms-txt.md) — pillar links gain the CV page

---

## Anti-patterns

- **Do not** delete the CV or game data to hit the word budget — move it to its sub-page.
- **Do not** render `personDescription` in the body. Its third-person sentence repeats on several
  pages and readers take it for boilerplate; it exists for JSON-LD and meta.
- **Do not** move or rename the `#person` anchor, and do not set `type: 'ProfilePage'` on a sub-page.
  There is one Person entity page per locale.
- **Do not** describe job duties in the main page. State what the experience lets Lauri do for the
  reader; the duties live on the CV page.
- **Do not** list positions for one audience only. The list covers economy, climate and nature,
  education and digital rights together.
- **Do not** repeat a fact. Candidacy, council role and Kirkkonummi roots are each stated once.
- **Do not** add sub-pages to the main navigation; they are detail pages.
- **Do not** put a horizontally scrolling row on the page. A reader scrolling down should never
  have to change direction to see content; show fewer photos instead.
- **Do not** list a role or a proposal as an achievement. An achievement is a result: something
  passed, collected, founded or won.
- **Do not** list a result that needs a defence. The 2025 municipal election (third place kept, one
  seat lost) belongs on the CV page with its context, not among the achievements.
- **Do not** translate before the FI copy is approved; SV and EN follow the approved FI text.
- **Do not** use "digitaalinen riippumattomuus" or "lead software developer".

---

## Decisions

| # | Decision | Date |
|---|----------|------|
| 1 | The body says "pankissa"; the employer is named only on the CV page | 2026-12-30 |
| 2 | No horizontal scroll for photos; fewer photos in grids | 2026-12-30 |
| 3 | The `#pelit` anchor is dropped | 2026-12-30 |
| 4 | Achievements 1 and 2: the citizens' initiative (50,000 signatures, July 2026) and the Pride flagging initiative (approved 30–14 on 9 March 2026) | 2026-12-30 |

## Open questions

| # | Question | Default if unanswered |
|---|----------|-----------------------|
| 1 | Achievement 3 | Founding Markkinavihreät, with the founding year and member count |
| 2 | Achievement 4 | None: the page lists three. Add a fourth only if it needs no explanation: a named target adopted into the Kirkkonummi budget, or member growth of the local association in 2025 with a number |
| 3 | Which 4–6 positions? | Chosen by the author when the FI copy is written |
| 4 | Which six photos? | Chosen by the author; the rest stay in `aboutPhotos.ts` unrendered |

---

## Changelog

| Date | Change |
|------|--------|
| 2026-06-03 | Initial draft: reorder sections, add theme sentence and civic section |
| 2026-12-30 | Rewritten for #1871: short candidate page, CV and game sub-pages, first person, photo grids without sideways scroll, banned wording |
