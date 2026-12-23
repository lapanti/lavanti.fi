---
name: review-content
description: >-
  Unified content review: SEO + AEO judgment-call checks + writing style +
  voter persona alignment in one pass. Trigger when user says "review this
  post", "check this before committing", "tarkista tämä", or any request to
  audit an MDX blog file. Runs only judgment-call checks — automated checks
  (frontmatter, slug, headings) are enforced by pre-commit hooks.
argument-hint: <file-path>
---

Terse. Drop filler. Fragments OK.

Read `$ARGUMENTS` (required — stop and ask if missing).

Run these checks in order. Single combined report at the end.

Motion or speech post (`council-motion` or `speech` tag): review only the intro and afterword for §1–§4. The document under `Aloite kokonaisuudessaan` / `Puhe kokonaisuudessaan` (and sv/en equivalents) is verbatim, signature included: never flag its wording, length, ending or signature. Instead check the format in `.agents/specs/posts/verbatim-documents.md`: answer-first intro with a question H2, boundary H2 + source line, nothing inserted into the document, paragraph counts equal across locales.

---

## 1. SEO judgment calls

From `seo-check` skill — judgment section only (skip anything enforced by pre-commit):
- Title and description: unique? CTR-optimised? Primary keyword near front?
- OG image present and rich? JSON-LD `dateModified` emitted?
- E-E-A-T signals: author credentials visible?
- External links: authoritative sources? Any broken or low-quality?
- Body word count: thin (<300) or bloated (>4000)?

## 2. AEO/GEO judgment calls

From `aeo-check` — review for readers. Question counts and passage lengths are house style, not measures of search visibility. Never gate publication on a generated answer or citation.

- Accuracy: separate facts from opinions, proposals and forecasts. Is there at least one verifiable detail? Check figures, dates, units and quotes against the original report, dataset or minutes. Does the primary source support the claim as written?
- Freshness: do time-sensitive claims still hold? Check the latest decision or release, not just `updatedDate`. Keep historical claims in their original timeframe.
- Translation fidelity: compare `fi`, `sv` and `en` with the original, including titles and FAQs. Flag changes in meaning, numbers, qualifications, sources or the author's position. Identify the passages and anything a human still needs to verify.
- Clarity: do the first 100 words state the main point? Can a reader understand 3 sampled passages out of context? Do question headings get direct answers?
- Format: would 2+ sections work better as Q&A pairs? Are instructions easy to follow without turning narrative into lists?

## 3. Style check

Read `/home/lapanti/code/lavanti-2027/docs/positioning/tone-of-voice.md` for reference.

Flag:
- Hallintokieli or bureaucratic phrases
- Passive voice in opinion statements
- Moralising tone ("meidän täytyy", "on velvollisuus")
- AI utopia/dystopia language ("mullistaa", "tuhoaa kaiken")
- Party clichés ("vihreät arvot", ideological labels)
- Hedging that dilutes claims ("ehkä voitaisiin")
- Off-voice opening (abstraction instead of concrete scene)
- En-dash overuse (>2 per piece) or em-dashes present

## 4. Persona check

- Who is this content actually speaking to? State explicitly.
- Map to segment (A/C/D/E) — is that the right primary target?
- Any segment blockers triggered? (see write skill for blocker lists)
- Any Tier 3 assumptions (IT/privacy as a voting issue stated as fact)?
- Does post connect to AI/digitaalinen itsenäisyys? If not, does it include one of the pillar tags (`artificial-intelligence`, `digital-independence`, `economy`, `culture-and-education`, `freedom`)? Flag if neither.

## 5. Link suggestions

Run `npm run suggest:links -- <post|newsletter> <id>` for the file's document (skips with a notice when no Jev key is set). Go through every row: report ★ rows the post does not act on as suggestions, weaker rows as options worth a look, every "doubtful" row as a question, and the "links now" line against the 3–10 budget. Do not propose anchor text. Advisory only. Spec: `.agents/specs/jev/links.md`.

## 6. Tag suggestions (posts only)

Run `npm run suggest:tags -- post <id>` (skips with a notice when no Jev key is set). Report every "consider" row as a tag to weigh, every "doubtful" row as a question about an assigned tag, and the "pillar" table against the pillar requirement. Editorial tags are never suggested; check them against the occasion instead. The decision and the `meta.json` edit are the author's. Advisory only. Spec: `.agents/specs/jev/tags.md`.

## 7. FAQ candidates

Run `npm run suggest:faq -- <post|newsletter> <id> --lang <fi|sv|en>` for the locale under review (skips with a notice when no Jev key is set). Report "candidates" in order, "doubtful" entries to check against the text, and "faq entries" against the site's two-entry display threshold. Advisory only. The author picks questions and writes answers by hand in the document's voice. Do not draft answers. Spec: `.agents/specs/jev/faq.md`.

---

## Output format

```
## Content Review: [file path]

### Errors
- [SEO/AEO/Style/Persona] description

### Warnings
- [SEO/AEO/Style/Persona] description

### Style notes
- description

### Persona notes
- Primary segment: X — [on-target / off-target / unclear]
- description

### Passed
- check ✓

---
Score: X/Y checks passed (E errors, W warnings)
```

Do NOT auto-fix. Report only unless user explicitly asks for fixes.
