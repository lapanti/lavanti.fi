# Spec: FAQ candidate ranking

> **Pattern**: [The Spec](https://asdlc.io/patterns/the-spec) — Living document, permanent source of truth.
> **Status**: `Active`
> **Last updated**: 2026-10-02

---

## Intent

Posts and newsletter issues can carry a per-locale `faq` list that becomes `FAQPage` JSON-LD once it has two entries, and AI answer engines quote a page far more often when it answers a question it literally poses. Today 28 of 78 posts have a `faq`; the rest have none, and the ones that exist were written from memory when the post was drafted. The questions worth asking already exist as text: the question-form headings that the AEO rule requires in every post and issue, in the post itself and in its neighbours. Nobody re-reads the neighbours to harvest them.

This feature is an author-run, advisory script that ranks those existing questions for one document: which of them the document actually answers, and which a voter would ask before reading it. It also scores the document's existing `faq` questions, so an entry that drifted from the text after edits is flagged. The author picks the questions and writes the answers. The step belongs to `/write`, `/review-content` and `/aeo-check`; nothing gates on it, because a FAQ is optional content and Jev can neither write a question nobody wrote nor an answer.

---

## Scope

### In scope
- `scripts/jev/faq.ts` — network-free helpers: question-form detection for headings (the `aeo.sh` rule), candidate harvesting from a document and its related neighbours, dedupe against the existing `faq`, request building, ranking and rendering
- `scripts/jev/corpus.ts` — `Document.faq: string[]` (the `q` of every frontmatter `faq` entry) and `Document.h3s` alongside `h2s`, plus `bodyStateFor(doc)` (the document with its prose) for answerability
- `scripts/suggest-faq.ts` + `npm run suggest:faq` — `post <id>… | newsletter <id>… | tag <id>…` with `--lang`, `--answerable`, `--doubtful`, `--category-wide`, `--out`
- Category FAQ candidates (`tag <id>`, #1502): the faq questions and question headings of every post carrying the tag, ranked for the category page's `faq` (tags spec)
- `.claude/skills/write/SKILL.md`, `review-content/SKILL.md`, `aeo-check/SKILL.md` — a "FAQ candidates" step
- Unit tests for the helpers and for the CLI with an injected client; no network in tests
- `ARCHITECTURE.md` paragraph

### Out of scope
- Generating questions or answers — Jev returns typed decisions only; a question that nobody wrote as a heading cannot be proposed
- Writing `faq` frontmatter or gating on it: no receipt kind, no `check:suggestions` change, no `--changed-since` (a FAQ is optional content and the AEO rule on headings is the enforced part)
- Candidates from tag siblings for a *post or issue* FAQ (the issue's first idea): unbounded on broad tags — 51 posts carry `kirkkonummi` — and superseded by the related ranking. The category mode harvests tag siblings on purpose: there the tag is the document
- Cross-kind neighbours: `related.json` ranks same-kind documents only, so a post's neighbours are posts and an issue's are issues
- Component heading props (`heading="…"`): no post uses them today; `aeo.sh` accepts them, the harvester does not until one exists
- Tag, link and related suggestions (#1491, #1490, #1487)

---

## Contract

```gherkin
Feature: FAQ candidates for one document

  Scenario: Candidates for a post
    Given a key and post 57, whose related.json entry ranks up to ten posts (entries hold 1–10 today)
    When `npm run suggest:faq -- post 57` runs
    Then the candidates are the question-form H2/H3 headings of post 57 (fi) and of its ranked neighbours (fi), each once, minus any that match a question already in post 57's fi `faq`; inline markup is stripped from the wording
    And the questions are, per candidate i, `a<i>` = noul "The article answers this question directly: <question>" and `u<i>` = score with criteria ['1','2','3','4','5'] "How likely is a voter to ask this before reading the article? (1 = never, 5 = almost always): <question>", and per existing faq question j, `f<j>` = the same noul
    And they are sent in chunks of at most 40 questions per request (FAQ_QUESTIONS_MAX, as links.ts does), every chunk with bodyStateFor(post 57) as state, answers merged; a document is ⌈n / 40⌉ requests
    And stdout shows a "candidates" table of candidates with answerability ≥ the effective --answerable, sorted by usefulness desc, then answerability desc, then harvest order (stable), columns question, source (own | <key>), answers (two decimals), usefulness (one decimal)
    And a "doubtful" table of existing faq questions with answerability < the effective --doubtful, least answered first, columns question, answers, or "no doubtful faq entries"
    And a line "faq entries: <n> (FAQPage JSON-LD needs 2)"
    And "no candidates above <answerable>" replaces an empty candidates table
    And a missing or wrongly typed answer for any `a<i>`, `u<i>` or `f<j>` is a failed request (below)

  Scenario: Question-form headings
    Given the headings of a document
    When candidates are harvested
    Then a heading counts when it starts with an EN, FI or SV question word from QUESTION_WORDS in faq.ts followed by the end or a non-letter, ends with "?", or its first word (letters only) ends in -ko/-kö followed by the end or a non-letter — in Unicode terms, because JS \b treats ä and ö as non-word characters
    And "Mitä käy…", "Mikä on…", "Pitäisikö…", "Är det…" and "Koko kuva" (the -ko rule, as aeo.sh) count; "Mitään…" and "Kokoomus…" do not
    And H2 and H3 both count, in document order

  Scenario: Locale
    Given `--lang en`
    When the script runs
    Then the document, its neighbours' headings and its existing faq all come from en.mdx; the question instructions stay English in every locale

  Scenario: Usefulness
    Given a score answer with probabilities over the levels 1–5
    When usefulness is computed
    Then it is the expected value, printed with one decimal

  Scenario: Dedupe
    Given two candidates or a candidate and an existing faq question that are equal after stripping inline markup, trimming, lower-casing and dropping a trailing "?"
    When candidates are harvested
    Then the later one is dropped

  Scenario: Existing faq read from the frontmatter
    Given a locale file whose frontmatter has a `faq:` block
    When the corpus is built
    Then Document.faq holds the value of every `- q:` line inside the block (up to the next top-level key), at any indent, single-quoted with '' unescaped, double-quoted with a bare apostrophe allowed, or bare — the quote grammar of fmField, in `faqQuestionsOf` in corpus.ts
    And a file without the block yields []

  Scenario: Newsletter target
    Given `newsletter 2`
    When the script runs
    Then it works the same with the issue's ranked issues as neighbours

  Scenario: No related entry
    Given a document without an entry in related.json (new, not yet generated)
    When the script runs
    Then it uses the document's own headings only and prints "no related entry for <key>: own headings only"

  Scenario: No candidates and no faq
    Given a document with no question-form headings, no neighbours with any, and no faq
    When the script runs
    Then it prints "no candidates" and the faq-entries line and exits 0 without a request

  Scenario: No candidates but an existing faq
    Given a document with no candidates and two faq entries
    When the script runs
    Then the `f<j>` questions are still sent, the candidates table reads "no candidates above <answerable>" and the doubtful table is rendered

  Scenario: Report file
    Given `--out report.md`
    When the script finishes, with or without a failed request
    Then the sections and the failure line are also written to the file; the usage line, "not found", the skipped notice and the malformed-related.json line go to stdout only, as for links

  Scenario: Several documents
    Given `post 57 post 71`
    When the script runs
    Then one section per document, in the given order, one request each

  Scenario: Skills
    Given /write, /review-content or /aeo-check is run on a document
    Then the skill instructs running `npm run suggest:faq -- <post|newsletter> <id>`, picking questions from the table, writing each answer by hand in the document's voice, and mentions the two-entry JSON-LD threshold

Feature: FAQ candidates for a category

  Scenario: Candidates for a tag
    Given a key and `tag economy`, a tag file imported in src/content/tags.ts
    When `npm run suggest:faq -- tag economy` runs
    Then the candidates are, for every published post carrying the tag (publishDate ≤ today in Helsinki; scheduled posts and newsletters never, since an answer must not rest on a post that is not public yet), newest first by publishDate then id, the post's fi `faq` questions and then its question-form H2/H3 headings, each once, minus any that match a question already in the tag's `faq.fi`; inline markup stripped
    And the state is { category: names.fi, description: descriptions.fi joined by blank lines, posts: the posts' titles, one per line }
    And the questions are, per candidate i, `c<i>` = noul "This question is about the category topic as a whole, not about one article, event, motion or date: <question>" and `u<i>` = score with criteria ['1'–'5'] "How likely is a voter browsing this category to ask this? (1 = never, 5 = almost always): <question>", chunked at 40 per request
    And stdout shows a "candidates" table of candidates with category-wide ≥ the effective --category-wide (default 0.5, provisional), sorted by usefulness desc, then category-wide desc, then harvest order, columns question, source (<post key>), category-wide (two decimals), usefulness (one decimal), or "no candidates above <category-wide>"
    And a line "faq entries: <n> (FAQPage JSON-LD needs 2) · posts: <n>"
    And the author writes each answer by hand, grounded in the source post, into the tag file's `faq.<lang>`

  Scenario: Unknown or unregistered tag
    Given `tag nope`, or a tag file that src/content/tags.ts does not import
    When the script runs
    Then it prints "tag:<id> not found" and exits 2 without a request

  Scenario: Malformed tag id
    Given `tag Economy` or `tag 1`
    When the script runs
    Then it prints the usage line and exits 2

Feature: Common behaviour

  Scenario: No key
    Given neither key is set
    When the script runs
    Then it prints the skipped notice and exits 0

  Scenario: Bad arguments
    Given an unknown kind, a non-numeric id, an unknown lang, or a threshold outside (0, 1]
    When the script runs
    Then it prints the usage line and exits 2

  Scenario: Unknown document
    Given `post 999`
    When the script runs
    Then it prints "post:999 not found" and exits 2

  Scenario: Failed request
    Given a request that fails after the client's retries, or an answer that is missing or of the wrong type
    When the script runs
    Then it prints the sections completed so far, then "failed at <key>: <error>", writes --out when given, and exits 1

  Scenario: Malformed related.json
    Given a related.json that exists but does not parse to the expected shape
    When the script runs
    Then it prints "<path> is malformed; run npm run check:related" before any request and exits 1; a missing related.json is not an error (every document falls back to its own headings, with the notice)
```

---

## Data Model

```typescript
// scripts/jev/corpus.ts (change)
export interface Document {
    // …existing fields
    faq: string[]          // the q of every frontmatter faq entry, in order; [] when none
    h3s: string[]          // '### ' headings, as h2s
}
export function headingsOf(body: string, level: 2 | 3 = 2): string[]
export function sectionHeadingsOf(body: string): string[]             // H2 and H3 in document order (h2s/h3s lose the interleaving)
export function faqQuestionsOf(frontmatter: string): string[]         // the faq: block only; fmField's quote grammar per `- q:` line
export function bodyStateFor(doc: Document): Record<string, string>   // { title, description, headings: sectionHeadingsOf(body), body: prose paragraphs with markup stripped, joined by blank lines }

// scripts/jev/faq.ts — shared library, no CLI
export const ANSWERABLE_THRESHOLD = 0.7       // provisional: not measured by the eval gate; tuned on the first runs
export const DOUBTFUL_THRESHOLD = 0.3         // provisional
export const NEIGHBOUR_COUNT = RANKED_MAX     // the whole related.json entry (10), one constant with related.ts
const FAQ_QUESTIONS_MAX = 40                  // questions per request, as BACKLINK_QUESTIONS_MAX; module-private
export function isQuestionHeading(heading: string): boolean            // the aeo.sh rule in Unicode terms
export function normaliseQuestion(q: string): string                    // stripMarkup, trim, lower-case, drop trailing ?
export interface Candidate { question: string; source: 'own' | DocKey }
export function harvest(doc: Document, neighbours: Document[]): Candidate[]   // own first (sectionHeadingsOf(doc.body), document order), then neighbours in ranked order; deduped; existing faq excluded
export function faqQuestions(doc: Document, candidates: Candidate[]): Record<string, QuestionSpec>   // a<i>, u<i> (criteria '1'–'5'), f<j>
export function chunkQuestions(questions: Record<string, QuestionSpec>): Array<Record<string, QuestionSpec>>   // ≤ FAQ_QUESTIONS_MAX each, key order
export interface RankedCandidate extends Candidate { answers: number; usefulness: number }
export function rank(candidates: Candidate[], answers: Record<string, Answer>, opts: { answerable: number }): RankedCandidate[]   // throws on a missing or wrongly typed answer
export function doubtfulFaq(doc: Document, answers: Record<string, Answer>, opts: { doubtful: number }): Array<{ answers: number; question: string }>
export const expectedScore = (probabilities: Record<string, number>): number   // Σ Number(level) × p over the keys present; not renormalised; a non-numeric key adds 0
export const CATEGORY_WIDE_THRESHOLD = 0.5    // tag mode; provisional
export function harvestTag(existing: string[], posts: Document[]): Candidate[]   // per post: faq questions, then question headings; deduped; existing tag faq excluded
export function tagFaqQuestions(candidates: Candidate[]): Record<string, QuestionSpec>   // c<i>, u<i>
export interface TagCandidate extends Candidate { categoryWide: number; usefulness: number }
export function rankTag(candidates: Candidate[], answers: Record<string, Answer>, opts: { categoryWide: number }): TagCandidate[]

// scripts/jev/tags.ts
export async function loadLocalTag(dir: string, file: string): Promise<LocalTag>   // the LocalTag export, imported with a content-hash query

// scripts/suggest-faq.ts — CLI
//   suggest:faq -- <post|newsletter|tag> <id>… [--lang fi|sv|en] [--answerable 0.7] [--doubtful 0.3] [--category-wide 0.5] [--out <md>]
export async function runFaq(argv: string[], env: NodeJS.ProcessEnv, deps?: { client?; log?; related?: RelatedFile | null; relatedPath?; root?; tagsDir? }): Promise<number>
```

Requests: per document, 2 × (own + neighbours' question headings) + existing faq nouls, typically 20–60 questions; the worst case today is 11 headings × 11 documents ≈ 240 questions, hence the 40-per-request chunking (6 requests). State is under 2,500 tokens (the longest post is 1,575 words); ≈ $0.0003–0.001 per document. Related neighbours come from `src/content/related.json` read with `readRelatedFile` in `scripts/jev/related.ts` — not `src/lib/related.ts`, whose JSON import has no `with { type: 'json' }` attribute and fails under Node's strip-types loader.

State: `stateFor` (title, description, headings, bounded lead) is enough for the link and tag decisions but not for "answers this question directly", which needs the prose. `bodyStateFor` sends every prose paragraph with markup stripped, well inside the 32k context.

---

## Dependencies

- [Jev decision pipeline](./spec.md) — client, corpus, exit-code and notice conventions
- [Related ranking](./related.md) — `related.json` entries and `readRelatedFile`; a document without an entry falls back to its own headings
- [Link suggestions](./links.md) — CLI conventions (positional `kind id` pairs, `--out`, failure output)
- `scripts/checks/aeo.sh` — the AEO validator and FAQ harvester share `isQuestionHeading` from `scripts/jev/faq.ts`
- `src/components/Head.astro:231` — the two-entry `FAQPage` threshold quoted in the output

---

## Anti-patterns

- **Do not** generate or paraphrase questions — every candidate is a heading someone wrote; the script reports it verbatim
- **Do not** write `faq` frontmatter or add a receipt — advisory content aid, as the issue says
- **Do not** send `stateFor` for answerability — the bounded lead cannot say whether the body answers a question; send the prose
- **Do not** harvest tag siblings for a post or issue — unbounded on broad tags; the related ranking is the neighbourhood. Only the `tag` target harvests them, because the category is the subject
- **Do not** score category candidates for answerability — a tag description answers nothing; the category mode asks whether the question is category-wide instead
- **Do not** mix locales — candidates, existing faq and state all come from the same `--lang` file
- **Do not** use `\b` around Finnish or Swedish words in JS — it is ASCII-only, so "Mitä" would never match; test with ä/ö fixtures
- **Do not** import `src/lib/related.ts` from a script — its JSON import lacks the import attribute Node requires

---

## Calibration runs

2026-09-23, model `typesafe/jev-1.13-20260917` via OpenRouter, thresholds at their provisional values, fi.

- `suggest:faq -- post 57` (4 faq entries, 4 related neighbours, 7 candidates, one request): four candidates above 0.7 — "Mitä muutoksia tekoäly tuo?" (post 47, 0.81, usefulness 3.0), "Mitä tekoäly ei voi korvata?" (post 44, 0.77, 2.9), then the post's own "Mistä kehittäjälle maksetaan jatkossa?" (0.78, 1.6) and "Miksi koodin tuottamisen hinta romahtaa?" (0.87, 1.6). At `--answerable 0.3` one more row appears (own "Mitä Suomi tarvitsee nyt?" at 0.53); the two remaining candidates stayed under 0.3. No doubtful faq entries: the four existing questions all scored above 0.3.
- `newsletter 2` (2 faq entries, 3 issue neighbours): three own headings above 0.7 (0.79–0.92), nothing from the neighbours; no doubtful entries.
- Reading: answerability separates well (0.3–0.9 across the seven candidates), usefulness compresses to 1.3–3.0, so the sort is a mild tie-break rather than a ranking; a second run moved values by ≤ 0.02. Thresholds kept; usefulness is shown, not filtered on.

---

## Open Questions

*(none)*

---

## Changelog

| Date | Change |
|------|--------|
| 2026-10-02 | Category mode `tag <id>` for #1502: tagged posts' faq questions and question headings, scored category-wide and voter usefulness |
| 2026-09-23 | Critic review of the implementation (FAIL → fixed): headings harvested in document order via sectionHeadingsOf, malformed related.json tested through an injected path, neighbours tested in en and for an issue, NEIGHBOUR_COUNT shares RANKED_MAX, bare faq values reject a leading quote, report-file scope stated |
| 2026-09-23 | Implemented; calibration runs on post 57 and issue 2 recorded, thresholds kept |
| 2026-09-23 | Critic review (FAIL → revised): readRelatedFile instead of the src/lib JSON import, Unicode question rule with ä/ö fixtures, faq parsing rule and helper named, score criteria '1'–'5' and expectedScore semantics, 40-question chunking, no-candidates-with-faq, report file and unexpected-error scenarios, tie-break and decimals, markup stripped in dedupe |
| 2026-09-23 | Initial draft for #1492: related neighbours instead of tag siblings, existing faq scored as doubtful, newsletters as targets, no gate (author decisions on discovery) |
