/**
 * dist-crawl.ts
 *
 * Built-output crawl-artifact guardrail. Validates the site-level delivery
 * files that the per-page head check (dist-head.ts) and @astrojs/sitemap do not
 * cover:
 *
 *   - llms.txt: every internal link resolves to a built page. The file is
 *     hand-curated and has shipped broken links before (#1380); nothing else
 *     validates it. A link to a redirect source (rather than the canonical
 *     target) is also flagged.
 *   - _redirects: every rule target resolves to a built page or asset, with no
 *     chain (a target that is itself a redirect source) and no dead-end. This
 *     covers the derived locale-less aliases and bare-id post redirects, which
 *     are generated at build time and never see a source-map audit. The root
 *     `/` → `/fi/` | `/sv/` Pages Function redirect is checked the same way.
 *   - page links: every internal <a href> on every built page resolves to a
 *     built page, asset or Pages Function route, and not to a redirect source.
 *     Fragments on HTML links must exist in the destination document.
 *
 *   - goals section (.agents/specs/goals/spec.md): while GOALS_INDEXABLE is false no
 *     goals URL is in the sitemap and `_headers` carries the noindex rules; the
 *     whole-text Markdown file exists beside every hub. The hub's PDF link is an
 *     ordinary page link, so a build that skipped `npm run goals:pdf` fails here.
 *
 * Unit tests cover the pure checks; the CLI runs them against dist/.
 *
 * Run: node --experimental-strip-types scripts/checks/dist-crawl.ts dist
 * Exit 0 = clean. Exit 1 = broken links, chains, or dead-ends.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import process from 'node:process'

/* eslint-disable import-x/extensions -- node --experimental-strip-types needs explicit extensions */
import {
    GOALS_INDEXABLE,
    goalsHeaderRules,
    goalsHubPath,
    goalsMarkdownPath,
    isGoalsPath,
} from '../../src/lib/goalsRoutes.ts'
import { ROOT_TARGETS } from '../../src/lib/rootRedirect.ts'
/* eslint-enable import-x/extensions */

const SITE = 'https://lavanti.fi'

/** Match percent-encoded paths and fragments against UTF-8 filenames and HTML IDs. */
function decode(value: string): string {
    try {
        return decodeURIComponent(value)
    } catch (error) {
        if (!(error instanceof URIError)) throw error
        return value
    }
}

/**
 * Normalise a URL path for comparison against the built-output set: strip any
 * fragment and query, percent-decode, ensure a leading slash, and add a
 * trailing slash to page routes (file routes with an extension are left as-is).
 */
export function normalizePath(path: string): string {
    const withoutFragment = path.split('#')[0]
    const withoutQuery = decode(withoutFragment.split('?')[0])
    if (withoutQuery === '' || withoutQuery === '/') return '/'
    const withLeading = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`
    if (withLeading.endsWith('/')) return withLeading
    const lastSegment = withLeading.split('/').pop() ?? ''

    return /\.[^/]+$/.test(lastSegment) ? withLeading : `${withLeading}/`
}

/**
 * Collect the built output as two sets: `pages` (HTML documents, with index.html served at `/`)
 * and `servable` (every asset path plus those page paths).
 */
export function collectServable(distDir: string): { pages: Set<string>; servable: Set<string> } {
    const pages = new Set<string>()
    const servable = new Set<string>()
    const walk = (dir: string): void => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const full = join(dir, entry.name)
            if (entry.isDirectory()) {
                walk(full)
                continue
            }
            const rel = `/${relative(distDir, full).split(sep).join('/')}`
            servable.add(rel)
            if (entry.name.endsWith('.html')) {
                const pagePath = rel.replace(/\/index\.html$/, '/')
                pages.add(pagePath)
                servable.add(pagePath)
            }
        }
    }
    walk(distDir)

    return { pages, servable }
}

/** Resolve path segments, queries and fragments against the source document before checking the origin. */
function localLink(href: string, base: URL): string | null {
    const url = URL.parse(href, base)
    if (url?.origin !== SITE || url.protocol !== 'https:') return null

    return `${url.pathname}${url.search}${url.hash}`
}

/** Extract internal link targets from markdown. */
export function extractLlmsLinks(markdown: string): string[] {
    const links: string[] = []
    const base = new URL('/llms.txt', SITE)
    for (const match of markdown.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
        const link = localLink(match[1].trim(), base)
        if (link) links.push(link)
    }

    return links
}

/** Problem descriptions for llms.txt (empty = ok). */
export function checkLlmsTxt(markdown: string, servable: Set<string>, redirectSources: Set<string>): string[] {
    const problems: string[] = []
    for (const raw of extractLlmsLinks(markdown)) {
        const path = normalizePath(raw)
        if (redirectSources.has(path)) {
            problems.push(`links a redirect source "${raw}" — link the canonical target instead`)
        } else if (!servable.has(path)) {
            problems.push(`links a missing page "${raw}"`)
        }
    }

    return problems
}

interface PageLinks {
    links: string[]
    targets: Set<string>
}

/** Collect both ends of links in Astro's static HTML without a DOM dependency in the CI job. */
export function extractPageLinks(html: string, page: string): PageLinks {
    const links: string[] = []
    const targets = new Set<string>()
    const base = new URL(page, SITE)

    /* Ignore markup inside comments and raw text, but keep opening tags that may have IDs. */
    const markup = html.replace(/<!--[\s\S]*?-->|(<(script|style|textarea|title)\b[^>]*>)[\s\S]*?<\/\2>/gi, '$1')
    const tags = /<([a-z][\w:-]*)\s(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi
    const attributes = /\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g
    for (const [tag, element] of markup.matchAll(tags)) {
        const isAnchor = element.toLowerCase() === 'a'
        for (const [, key, double, single, bare] of tag.matchAll(attributes)) {
            const attr = key.toLowerCase()
            const value = (double ?? single ?? bare).replaceAll('&amp;', '&')
            if (attr === 'id' || (isAnchor && attr === 'name')) targets.add(value)
            if (!isAnchor || attr !== 'href') continue
            const link = localLink(value, base)
            // Cloudflare Images transforms are served off-dist.
            if (link && !link.startsWith('/images/')) links.push(link)
        }
    }

    return { links, targets }
}

/**
 * Problem descriptions for one page's internal links (empty = ok). A link must reach a built
 * page or asset, or a Pages Function route (the /lahjoita and /mp short links). A link to a
 * missing page is how a post linking a scheduled post shipped a 404 (Ahrefs, 2026-11).
 */
export function checkPageLinks(
    links: string[],
    servable: Set<string>,
    redirectSources: Set<string>,
    functionRoutes: Set<string>,
    documents: Map<string, PageLinks>
): string[] {
    const problems = new Set<string>()
    for (const raw of links) {
        const path = normalizePath(raw)
        if (redirectSources.has(path)) {
            problems.add(`links a redirect source "${raw}" — link the canonical target instead`)
        } else if (!servable.has(path) && !functionRoutes.has(path)) {
            problems.add(`links a missing page "${raw}"`)
        } else if (raw.includes('#')) {
            const targets = documents.get(path.replace(/\/index\.html$/, '/'))?.targets
            // Empty fragments, #top and text directives do not require an element ID.
            const fragment = decode(raw.slice(raw.indexOf('#') + 1).split(':~:')[0])
            if (targets && fragment && fragment.toLowerCase() !== 'top' && !targets.has(fragment)) {
                problems.add(`links a missing fragment "${raw}"`)
            }
        }
    }

    return [...problems]
}

/** Routes served by Pages Functions (functions/*.ts), as normalised paths; `/` is the root redirect. */
export function collectFunctionRoutes(functionsDir: string): Set<string> {
    const routes = new Set<string>()
    const walk = (dir: string, prefix: string): void => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            if (entry.isDirectory()) walk(join(dir, entry.name), `${prefix}/${entry.name}`)
            else if (/\.ts$/.test(entry.name) && !entry.name.startsWith('_') && !entry.name.includes('['))
                routes.add(normalizePath(`${prefix}/${entry.name.replace(/\.ts$/, '').replace(/^index$/, '')}`))
        }
    }
    walk(functionsDir, '')

    return routes
}

/**
 * Extract the `og:image` URL from a built HTML document as a root-relative path, or
 * null when there is none or it points off-site. Handles both attribute orders
 * (`content`/`property`), since Head.astro emits `content` first.
 */
export function extractOgImage(html: string): string | null {
    const match =
        html.match(/<meta[^>]*\bproperty=["']og:image["'][^>]*\bcontent=["']([^"']+)["']/i) ??
        html.match(/<meta[^>]*\bcontent=["']([^"']+)["'][^>]*\bproperty=["']og:image["']/i)
    if (!match) return null
    const url = match[1]
    if (url.startsWith(`${SITE}/`)) return url.slice(SITE.length)
    if (url.startsWith('/')) return url

    return null
}

export interface RedirectRule {
    source: string
    target: string
}

/** Parse Cloudflare `_redirects` lines (`<source> <target> <code>`). */
export function parseRedirects(text: string): RedirectRule[] {
    return text
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0 && !line.startsWith('#'))
        .map((line) => {
            const [source, target] = line.split(/\s+/)

            return { source, target }
        })
}

/**
 * The `/` redirect lives in a Pages Function (functions/index.ts), not `_redirects`. Its targets
 * join the rule set so each must be a built page one hop away, and a link to `/` counts as a
 * link to a redirect source.
 */
export function rootRedirectRules(): RedirectRule[] {
    return ROOT_TARGETS.map((target) => ({ source: '/', target }))
}

/** Problem descriptions for the generated `_redirects` (empty = ok). */
export function checkRedirectsOutput(rules: RedirectRule[], servable: Set<string>): string[] {
    const problems: string[] = []
    const sources = new Set(rules.map((rule) => normalizePath(rule.source)))
    for (const { source, target } of rules) {
        const normalizedTarget = normalizePath(target)
        if (sources.has(normalizedTarget)) {
            problems.push(`chain: "${source}" -> "${target}", whose target is itself a redirect source`)
        } else if (!servable.has(normalizedTarget)) {
            problems.push(`dead-end: "${source}" -> "${target}" resolves to no built page`)
        }
    }

    return problems
}

/**
 * Goals-section delivery rules. `sitemapXml` is every sitemap file concatenated,
 * `headers` the built `_headers` file.
 */
export function checkGoalsOutput(
    servable: Set<string>,
    sitemapXml: string,
    headers: string,
    indexable: boolean = GOALS_INDEXABLE
): string[] {
    const problems: string[] = []
    const listed = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)]
        .map((m) => new URL(m[1]).pathname)
        .filter(isGoalsPath)
    if (!indexable) {
        for (const path of listed) problems.push(`sitemap lists "${path}" while GOALS_INDEXABLE is false`)
        for (const rule of goalsHeaderRules(false).filter((line) => line.startsWith('/'))) {
            if (
                !new RegExp(`^${rule.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n {2}X-Robots-Tag: noindex$`, 'm').test(
                    headers
                )
            )
                problems.push(`_headers has no "X-Robots-Tag: noindex" rule for "${rule}"`)
        }
    }
    for (const lang of ['fi', 'sv', 'en'] as const) {
        if (servable.has(goalsHubPath(lang)) && !servable.has(goalsMarkdownPath(lang)))
            problems.push(`${goalsHubPath(lang)} is built but ${goalsMarkdownPath(lang)} is not`)
    }

    return problems
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(sep).join('/'))

if (isMain) {
    const distDir = process.argv[2] ?? 'dist'
    const { pages, servable } = collectServable(distDir)
    if (![...pages].some((page) => page.endsWith('/'))) {
        process.stderr.write(`\x1b[31mERROR\x1b[0m [dist-crawl] no index.html files found under "${distDir}"\n`)
        process.exit(1)
    }

    let hasError = false
    const report = (file: string, problem: string): void => {
        process.stderr.write(`\x1b[31mERROR\x1b[0m [dist-crawl] ${file}: ${problem}\n`)
        hasError = true
    }

    const redirectsText = readFileSync(join(distDir, '_redirects'), 'utf8')
    const rules = [...parseRedirects(redirectsText), ...rootRedirectRules()]
    const redirectSources = new Set(rules.map((rule) => normalizePath(rule.source)))

    const llmsText = readFileSync(join(distDir, 'llms.txt'), 'utf8')
    for (const problem of checkLlmsTxt(llmsText, servable, redirectSources)) report('llms.txt', problem)
    for (const problem of checkRedirectsOutput(rules, servable)) report('_redirects', problem)

    const sitemapXml = readdirSync(distDir)
        .filter((file) => /^sitemap-\d+\.xml$/.test(file))
        .map((file) => readFileSync(join(distDir, file), 'utf8'))
        .join('\n')
    for (const problem of checkGoalsOutput(servable, sitemapXml, readFileSync(join(distDir, '_headers'), 'utf8')))
        report('goals', problem)

    /*
     * Every generated per-page OG card (og:image → /og/*.jpg) must have been built.
     * A page pointing at a card the endpoint never enumerated is a silent broken share
     * image; /images/* fallbacks (Cloudflare Images) live off-dist and are skipped.
     */
    const functionRoutes = collectFunctionRoutes(process.argv[3] ?? 'functions')
    const documents = new Map<string, PageLinks>()
    let ogChecked = 0
    for (const page of pages) {
        const html = readFileSync(join(distDir, page, page.endsWith('/') ? 'index.html' : ''), 'utf8')
        /* Meta-refresh redirect stubs carry only their target link, which _redirects already covers. */
        if (!/http-equiv="refresh"/.test(html)) documents.set(page, extractPageLinks(html, page))

        const ogPath = extractOgImage(html)
        if (!ogPath?.startsWith('/og/')) continue
        ogChecked++
        /*
         * normalizePath percent-decodes so an encoded URL (e.g. %C3%A4) matches the
         * UTF-8 filename on disk, exactly as the llms.txt/_redirects checks do.
         */
        if (!servable.has(normalizePath(ogPath))) report(page, `og:image "${ogPath}" has no built card`)
    }

    /* A link may point to a page later in the walk. Index all targets before checking any fragments. */
    let linksChecked = 0
    for (const [page, { links }] of documents) {
        linksChecked += links.length
        for (const problem of checkPageLinks(links, servable, redirectSources, functionRoutes, documents)) {
            report(page, problem)
        }
    }

    if (!hasError) {
        console.log(
            `OK: llms.txt links, ${linksChecked} page links, ${rules.length} redirect rules, and ${ogChecked} og:image cards resolve against ${pages.size} built pages`
        )
    }
    process.exit(hasError ? 1 : 0)
}
