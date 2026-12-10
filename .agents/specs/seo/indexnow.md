# Spec: IndexNow submission after production deploy

> **Pattern**: [The Spec](https://asdlc.io/patterns/the-spec) — Living document, permanent source of truth.
> **Status**: `Active`
> **Last updated**: 2026-12-10

---

## Intent

Search engines that support [IndexNow](https://www.indexnow.org/documentation) (Bing, Yandex, Seznam, and the AI search products built on Bing's index) learn about a change when the site tells them, not only when they next recrawl. Each production deploy submits the URLs it changed.

---

## Design

- **Key**: `INDEXNOW_KEY` in `scripts/indexnow.ts`, served as `public/<key>.txt` with the key as its only content. The key is public by design; it only proves the submitter controls the host. A unit test keeps the constant and the file in step.
- **What changed**: the deploy job diffs the live sitemap (`https://lavanti.fi/sitemap-index.xml` and its children) against `dist/`. A URL is submitted when it is new, removed, or its `<lastmod>` differs. `<lastmod>` derives from `updatedDate`, so boilerplate changes (related posts, footer, bio) are not submitted; bump `updatedDate` to get a page resubmitted.
- **Order**: `plan` runs before `pages deploy` (the live sitemap is still the old one) and writes the list to `$RUNNER_TEMP/indexnow.json`; `submit` runs after, so the crawler fetches the new content. `submit` runs whenever the deploy step succeeded, even if a later step (the `/api/suosittele` smoke test) failed: once production has changed, the next run diffs against the new live sitemap and would never submit these URLs.
- **Scope**: only `refs/heads/main` (push, scheduled-publish merges, and the nightly fallback dispatch). PR preview deploys never submit.
- **Failure**: never blocks a deploy. An unreachable live sitemap plans an empty list rather than the whole sitemap; a rejected submission (non-200/202) logs a GitHub Actions warning. Both steps also run with `continue-on-error`.
- **API**: `POST https://api.indexnow.org/indexnow` with `{ host, key, keyLocation, urlList }`, at most 10 000 URLs per request.

---

## Verification

- `scripts/indexnow.spec.ts`: sitemap parsing, diffing, request body, key file, and plan/submit with injected fetch and POST.
- After a production deploy: the Deploy job log lists the planned URLs and `IndexNow: submitted N URLs (HTTP 200|202)`. Bing Webmaster Tools → IndexNow shows the submissions.
