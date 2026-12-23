---
name: aeo-check
description: Review MDX pages, posts and newsletters for clear answers, factual accuracy, primary sources, freshness and faithful translations. AEO/GEO editorial review, not a search visibility test.
argument-hint: [file-path or glob pattern]
---

Perform a comprehensive AEO audit on the MDX file(s) at `$ARGUMENTS`.
If no argument is given, check the file most recently mentioned or opened in the conversation.
If `$ARGUMENTS` is a directory or glob, use Glob to find all matching `.mdx` files and audit each one.

Here, AEO (answer engine optimization) and GEO (generative engine optimization) mean helping readers find and verify answers. Run `/seo-check` alongside this review. Neither check measures or guarantees rankings, inclusion in AI answers or citations.

[Google's guidance for generative AI search](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) recommends useful, reliable content and ordinary SEO. Google does not require a particular passage length, question format or special schema. Assess actual Google visibility separately with Search Console data. Never pass or fail a page based on a generated answer or whether it links to the site.

> **Automated house rules** (`scripts/mdx-validate.sh`), not search engine requirements:
> - At least one question-form H2/H3 (including recognised `heading` props); ≥3 for posts tagged `artificial-intelligence`
> - A targeted list of vague terms in prose, e.g. "affordable", "quickly", "recently"
> - At most 150 words per prose paragraph
> - `mdx-deep.ts` flags posts ≥90 days old without `updatedDate`. The collection schema requires `publishDate` and `updatedDate` even for new posts.
>
> *Judgment-call checks — still run these:*
> - Answer-first structure (opening 100 words)
> - Passage self-containment and cross-reference avoidance
> - Accuracy, primary sources and the currency of time-sensitive claims
> - Authorship and relevant first-hand experience
> - FAQ structure opportunities
> - List vs. prose balance
> - Conversational query coverage and follow-up anticipation
> - Translation fidelity across Finnish, Swedish and English

---

## Data to collect before running checks

1. Read the MDX frontmatter and body. For `src/content/{posts,newsletters}/<id>/{fi,sv,en}.mdx`, read the shared `meta.json` for dates and any tags. For `src/pages/`, use the `layout` field and locale directory.
2. Open the original and available translations side by side. Preserve verbatim motions and speeches: apply style advice only to the introduction and afterword (see `.agents/specs/posts/verbatim-documents.md`).
3. Check factual claims against the cited material. If a source or translation is unavailable, say what a human still needs to verify. Do not mark it as passed.

---

## Checks

Run every applicable check. Mark each as **Error**, **Warning**, **Pass**, or **Info**. The editorial targets below guide human review; they do not add automated gates.

---

### 1. Answer-first structure

Can a reader identify the main point quickly without losing important conditions or uncertainty?

| Check | Severity |
|---|---|
| The body states the main claim or answer within the first 100 words | Warning if absent |
| Each major section (under an H2) opens with a 1–3 sentence direct answer before supporting detail | Warning if sections consistently bury the point |
| At least one passage of 40–60 words stands alone as an answer to a reader's question | Warning if absent — a drafting target, not an extraction window. Never cut necessary context to fit it. |
| No prose paragraph exceeds the site's 150-word maximum | Warning — suggest a natural paragraph break |

---

### 2. Conversational headings

Read the heading and the text below it together. A question mark alone doesn't tell you whether the section answers the question.

| Check | Severity |
|---|---|
| Question headings express real reader concerns and the sections answer them | Warning if a question goes unanswered |
| Headings are descriptive and specific — not vague labels like "Introduction", "More information", "Background" | Warning for each vague heading found |
| Headings avoid clickbait that obscures the topic or overstates the evidence | Warning |

---

### 3. Passage self-containment

Readers may jump directly to a section. Look for missing context that would change the meaning of the answer.

| Check | Severity |
|---|---|
| Check 3 random passages: does each define any acronyms or jargon it uses, without relying on a definition given earlier in the text? | Warning if a passage would be incomprehensible in isolation |
| "This", "it", "they", "the above", "as mentioned" used to refer to something defined only in a different section | Warning — breaks passage self-containment |
| Each section covers one main idea | Warning if a section mixes two distinct topics under one heading |

---

### 4. Data specificity

Distinguish verifiable facts from opinion, projections and proposals. Don't invent precision to satisfy a style target.

| Check | Severity |
|---|---|
| Posts making factual claims include at least one specific, verifiable detail (number, cost, timeframe or measurement) | Warning if absent — suggest a detail the evidence supports |
| Vague quantifiers used where a specific figure could be given: "many", "some", "a lot", "various", "several", "affordable", "quickly", "recently" | Warning for each avoidable instance |
| Values, units, denominators, dates and comparisons match the original data | Warning for discrepancies — show the claim and the source side by side |

---

### 5. Accuracy, sources and authorship

Follow the link to the primary source where available: the decision minutes, enacted law, original study or dataset. A byline, a link or an AI-generated summary is not verification.

| Check | Severity |
|---|---|
| Statistics, quotes and factual claims name a source that supports the wording, scope and degree of certainty | Warning for each unsupported claim — identify the relevant passage or what needs verification |
| Factual or data-heavy posts link to the underlying evidence, not just a retelling | Warning if missing; identify secondary sources as such |
| Readers can identify the author and the basis for first-hand claims from the byline, bio or text | Warning if absent on a blog post |
| Content on specialist topics (digital security, legal, financial, medical) demonstrates subject-matter expertise explicitly | Error if specialist claims are made with no expertise signals |

---

### 6. Freshness

Check whether a newer release, vote or decision has changed the answer. A recent `updatedDate` does not establish accuracy. Record the actual revision date; never change a date just to appear current.

| Check | Severity |
|---|---|
| `publishDate` present in the post's `meta.json` | Error if absent (automated) |
| `updatedDate` present on posts ≥90 days old | Warning if absent (also enforced by `mdx-deep.ts`) |
| For data older than 18 months, check for a newer release and whether the stated period is clear | Warning if outdated data is presented as current; historical evidence can still be appropriate |
| Body contains a temporal anchor ("As of [year]", "Updated [month year]", "In [year]") on time-sensitive claims | Warning if absent on posts making factual claims that may date |

---

### 7. FAQ and structured answer opportunities

FAQs are optional. Recommend one only where it helps a reader. The site renders the visible FAQ and `FAQPage` JSON-LD together at two entries; that is a local display rule.

| Check | Severity |
|---|---|
| Post contains 2+ sections that could be reformatted as explicit Q&A pairs (question heading + direct answer paragraph) | Info — flag as an opportunity to add FAQ structure |
| Existing FAQ answers agree with the text, its sources and the other translations | Info — point out any discrepancies for the author to check |
| Post answers a "What is X?", "How to X", or "Why X?" | Pass if present; Info if absent |
| Run `npm run suggest:faq -- <post\|newsletter> <id> --lang <fi\|sv\|en>` (skips with a notice without a Jev key). Report "candidates", "doubtful" entries to recheck and the count against the two-entry threshold. The author chooses the questions and writes each answer by hand in the document's voice. Spec `.agents/specs/jev/faq.md` | Info — advisory only; check suggestions against the text |

---

### 8. List vs. prose balance

Choose the format that makes the information easiest to use.

| Check | Severity |
|---|---|
| Instructional content (steps, procedures, requirements, comparisons) uses lists rather than prose | Warning if instructional content is buried in long paragraphs |
| Lists are not over-used: narrative, contextual, or explanatory content should remain as prose | Info if the entire post is lists with no prose |
| No list item is longer than 2 sentences — longer items should be sub-sections with their own headings | Warning |

---

### 9. Conversational query coverage

State the reader's likely question in their own language. Don't force an exact query phrase into the text.

| Check | Severity |
|---|---|
| A reader can identify at least one question the post addresses, e.g. "How to…", "What is…", "Why does…" | Warning if the purpose is unclear |
| Post's `title` or `description` includes or implies the question | Info if neither does |
| Post addresses at least one likely follow-up question beyond its main topic | Info if absent |

---

### 10. Translation fidelity

Compare `fi`, `sv` and `en` against the original. Correct `lang` and `hreflang` metadata cannot tell you whether the translations say the same thing.

| Check | Severity |
|---|---|
| `lang` matches the file path locale (automated) | Error if mismatch |
| Names, figures, dates, sources, negations, qualifications and the author's position agree across locales | Warning — flag mismatches for human review, e.g. a proposal translated as a decision |
| Each version uses natural language and explains unfamiliar institutions without changing the facts | Info if local context is missing |

---

## Output format

Produce a structured report for each file:

```
## AEO Report: src/content/posts/<id>/en.mdx

### Errors (1)
- [Authorship] Specialist claims about digital security made with no author expertise signals

### Warnings (4)
- [Answer-first] Opening 100 words provide context but no direct answer — lead with the core claim
- [Data specificity] "Many countries" used 3 times — replace with specific figures where available
- [Freshness] The budget is described as pending. Check the latest council minutes.
- [Translation] The English text says "approved"; the Finnish original says "proposed".

### Opportunities (2)
- [FAQ structure] 3 sections could be reformatted as Q&A pairs for readers comparing costs
- [Conversational headings] Name the service in the question so readers know which fee it covers

### Passed (6)
- section structure ✓ (one main idea per section)
- passage length ✓ (no prose paragraph over 150 words)
- accuracy ✓ (3 figures checked against the original budget table)
- lists used for instructional content ✓
- lang matches file path ✓ (en)
- publishDate present ✓ (2025-01-10)

---
Score: 6/13 checks passed (1 error, 4 warnings, 2 opportunities)
```

Use **Opportunities** (not warnings) for structural improvements like FAQ reformatting and heading rewrites — these are enhancements, not problems.

The score counts review items only. If all checks pass: print "All AEO checks passed." followed by the pass list.

**Do NOT auto-fix any issues** unless the user explicitly asks you to fix them after seeing the report.
