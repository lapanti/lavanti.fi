import type { Lang } from '../content/nav'

/**
 * The one switch for search visibility of the goals section (.agents/specs/goals/spec.md).
 * While `false`, every goals page carries `noindex`, the Markdown and PDF files get an
 * `X-Robots-Tag: noindex` header, and the section stays out of the sitemap, `llms.txt`
 * and the generated OG cards. Flip to `true` to publish all of it at once.
 *
 * Kept free of astro:content (like newsletterRoutes.ts) so astro.config.mjs and the
 * plain-Node scripts (dist-head.ts, goals-pdf.ts) can import it.
 */
export const GOALS_INDEXABLE = false

/** First path segment after the locale: `/fi/tavoitteet/`, `/sv/mal/`, `/en/goals/`. */
export const GOALS_SEGMENTS: Record<Lang, string> = { en: 'goals', fi: 'tavoitteet', sv: 'mal' }

/** The fiscal page under the hub: `/fi/tavoitteet/laskelma/`. */
export const GOALS_FISCAL_SEGMENTS: Record<Lang, string> = { en: 'costing', fi: 'laskelma', sv: 'kalkyl' }

/** The full-text page under the hub, which is also the print and PDF source: `/fi/tavoitteet/kaikki/`. */
export const GOALS_ALL_SEGMENTS: Record<Lang, string> = { en: 'full-text', fi: 'kaikki', sv: 'allt' }

/** Hub path with the site's trailing slash, e.g. `/fi/tavoitteet/`. */
export const goalsHubPath = (lang: Lang): string => `/${lang}/${GOALS_SEGMENTS[lang]}/`

/** A page under the hub (theme, fiscal or full text), e.g. `/fi/tavoitteet/laskelma/`. */
export const goalsSubPath = (lang: Lang, segment: string): string => `${goalsHubPath(lang)}${segment}/`

export const goalsFiscalPath = (lang: Lang): string => goalsSubPath(lang, GOALS_FISCAL_SEGMENTS[lang])

export const goalsAllPath = (lang: Lang): string => goalsSubPath(lang, GOALS_ALL_SEGMENTS[lang])

/** Whole text as Markdown, e.g. `/fi/tavoitteet.md`. */
export const goalsMarkdownPath = (lang: Lang): string => `/${lang}/${GOALS_SEGMENTS[lang]}.md`

/** One theme as Markdown, e.g. `/fi/tavoitteet/digitaalinen-itsenaisyys.md`. */
export const goalsThemeMarkdownPath = (lang: Lang, slug: string): string =>
    `/${lang}/${GOALS_SEGMENTS[lang]}/${slug}.md`

/** Whole text as PDF, written after the build by scripts/goals-pdf.ts, e.g. `/fi/tavoitteet.pdf`. */
export const goalsPdfPath = (lang: Lang): string => `/${lang}/${GOALS_SEGMENTS[lang]}.pdf`

const PILLAR_ANCHORS: Record<Lang, string> = { en: 'pillar', fi: 'pilari', sv: 'pelare' }

/** Fragment id of a pillar's block on the home and election pages, e.g. `pilari-2`. */
export const goalsPillarAnchor = (lang: Lang, pillar: number): string => `${PILLAR_ANCHORS[lang]}-${pillar}`

/** A pillar's block on the home page, where its theme page links back to: `/fi/#pilari-2`. */
export const goalsPillarHomePath = (lang: Lang, pillar: number): string =>
    `/${lang}/#${goalsPillarAnchor(lang, pillar)}`

const GOALS_PATH = new RegExp(
    `^/(?:${Object.entries(GOALS_SEGMENTS)
        .map(([lang, segment]) => `${lang}/${segment}`)
        .join('|')})(?:[./]|$)`
)

/** True for every goals URL path: the hub, the pages under it and the `.md` / `.pdf` files. */
export const isGoalsPath = (pathname: string): boolean => GOALS_PATH.test(pathname)

/**
 * Cloudflare Pages `_headers` rules that keep the whole section out of search while
 * GOALS_INDEXABLE is false. The `.md` and `.pdf` files cannot carry a robots meta tag,
 * so the header is the only signal they have. Empty once the flag is flipped.
 */
export const goalsHeaderRules = (indexable: boolean = GOALS_INDEXABLE): string[] =>
    indexable
        ? []
        : (Object.keys(GOALS_SEGMENTS) as Lang[])
              .toSorted()
              .flatMap((lang) => [`${goalsHubPath(lang)}*`, goalsMarkdownPath(lang), goalsPdfPath(lang)])
              .flatMap((pattern) => [pattern, '  X-Robots-Tag: noindex', ''])
