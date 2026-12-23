/**
 * Check translation clusters and sitemap parity against the production build,
 * not the source collections (which include scheduled posts and newsletters).
 * Run: node --experimental-strip-types scripts/checks/dist-sitemap.ts dist
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/* eslint-disable import-x/extensions -- node --experimental-strip-types needs explicit extensions */
import { LANGS } from '../../src/content/nav.ts'
import { NEWSLETTER_SEGMENTS } from '../../src/lib/newsletterRoutes.ts'
import { decodeXml, parseSitemapIndex, SITE_ORIGIN, SITEMAP_INDEX, sitemapUrls } from '../indexnow.ts'
import { normalizePath, parseRedirects, rootRedirectRules } from './dist-crawl.ts'
import { collectPages, findTags, isSkippablePage } from './dist-head.ts'
/* eslint-enable import-x/extensions */

const HREFLANGS = [...LANGS, 'x-default']
type Alternates = Map<string, string>
type Pages = Map<string, Alternates>
interface Sitemap {
    path: string
    xml: string
}

/** Compare UTF-8 paths, without turning off-site URLs, queries or fragments into canonical pages. */
function sitePath(href: string): string | undefined {
    const url = URL.parse(href)
    if (url?.origin !== SITE_ORIGIN || url.username || url.password || /[?#]/.test(href)) return
    try {
        return decodeURI(url.pathname).normalize()
    } catch (error) {
        if (!(error instanceof URIError)) throw error

        return undefined
    }
}

export function readSitemaps(distDir: string): Sitemap[] {
    const children = parseSitemapIndex(readFileSync(join(distDir, SITEMAP_INDEX), 'utf8'))
    if (!children.length) throw new Error(`${SITEMAP_INDEX}: no child sitemaps`)

    return children.map((href) => {
        const path = sitePath(href)
        if (!path || !/^\/(?:[\w-]+\/)*[\w.-]+\.xml$/.test(path))
            throw new Error(`${SITEMAP_INDEX}: invalid child sitemap "${href}"`)

        return { path, xml: readFileSync(join(distDir, path), 'utf8') }
    })
}

function alternates(tags: Record<string, string>[], source: string, problems: string[]): Alternates {
    const links = tags.filter((tag) => tag.rel === 'alternate' && tag.hreflang)
    const targets: Alternates = new Map()
    for (const { href, hreflang } of links) {
        const target = sitePath(decodeXml(href ?? ''))
        if (!target) problems.push(`${source}: invalid hreflang ${hreflang} URL "${href}"`)
        else targets.set(hreflang, target)
    }
    if (links.length !== HREFLANGS.length || !HREFLANGS.every((lang) => targets.has(lang)))
        problems.push(`${source}: expected hreflang ${HREFLANGS}, found ${links.map((link) => link.hreflang)}`)

    return targets
}

function differences(left: Alternates, right: Alternates): string {
    return HREFLANGS.filter((lang) => left.get(lang) !== right.get(lang))
        .map((lang) => `${lang}: "${left.get(lang)}" vs "${right.get(lang)}"`)
        .join(', ')
}

/** Slugs and newsletter route segments are localized; collection and ID are not. */
function articleKey(path: string): string | undefined {
    const [, locale, section, id, slug] = path.split('/')
    if (!slug || !/^\d+$/.test(id)) return
    if (section === 'blog') return `post:${id}`
    if (LANGS.some((lang) => lang === locale && section === NEWSLETTER_SEGMENTS[lang])) return `newsletter:${id}`
}

function checkClusters(pages: Pages, problems: string[]): void {
    for (const [path, links] of pages) {
        const locale = path.split('/')[1]
        const article = articleKey(path)
        if (links.get(locale) !== path) problems.push(`${path}: hreflang ${locale} must point to itself`)
        if (links.get('x-default') !== links.get('fi')) problems.push(`${path}: x-default must match fi`)

        for (const lang of LANGS) {
            const target = links.get(lang)
            if (!target) continue
            const source = `${path}: hreflang ${lang} → ${target}`
            if (!target.startsWith(`/${lang}/`)) problems.push(`${source} has the wrong locale`)
            const other = pages.get(target)
            if (!other) {
                problems.push(`${source} is not a canonical indexable page`)
                continue
            }
            if (article !== articleKey(target)) problems.push(`${source} changes article collection or ID`)
            const drift = differences(links, other)
            if (other.get(locale) !== path)
                problems.push(`${source} is not reciprocal: ${locale} points to "${other.get(locale)}"`)
            else if (drift) problems.push(`${source} has inconsistent alternates (${drift})`)
        }
    }
}

function checkEntries(pages: Pages, sitemaps: Sitemap[], problems: string[]): void {
    const seen = new Set<string>()
    for (const { path, xml } of sitemaps) {
        for (const { block, loc } of sitemapUrls(xml)) {
            const url = loc && sitePath(loc)
            if (!url) {
                problems.push(`${path}: missing or invalid <loc> "${loc}"`)
                continue
            }
            if (seen.has(url)) problems.push(`${path}: duplicate sitemap URL ${url}`)
            seen.add(url)
            const expected = pages.get(url)
            if (!expected) {
                problems.push(`${path}: ${url} is not a canonical indexable page`)
                continue
            }
            const links = alternates(findTags(block, 'xhtml:link'), `${path}: ${url}`, problems)
            const drift = differences(links, expected)
            if (drift) problems.push(`${path}: ${url} hreflang differs from HTML (${drift})`)
        }
    }
    for (const path of pages.keys()) {
        if (!seen.has(path)) problems.push(`${path}: missing from sitemap`)
    }
}

export function checkSitemap(built: ReadonlyMap<string, string>, redirects: string, sitemaps: Sitemap[]) {
    const problems: string[] = []
    const rules = [...parseRedirects(redirects), ...rootRedirectRules()]
    const sources = new Set(rules.map(({ source }) => normalizePath(source).normalize()))
    const pages: Pages = new Map()
    for (const [route, html] of built) {
        const path = route.normalize()
        if (sources.has(path) || /^\/(?:[a-z]{2}\/)?404\/$/.test(path) || isSkippablePage(html)) continue
        const links = findTags(html, 'link')
        const canonical = links.filter((link) => link.rel === 'canonical')
        if (canonical.length !== 1 || sitePath(decodeXml(canonical[0].href ?? '')) !== path) {
            problems.push(`${path}: expected one canonical link to this page`)
            continue
        }
        pages.set(path, alternates(links, path, problems))
    }
    if (!pages.size) problems.push('no canonical indexable pages')
    checkClusters(pages, problems)
    checkEntries(pages, sitemaps, problems)
    const groups = new Set([...pages.values()].map((links) => links.get('fi')))

    return { groups: groups.size, pages: pages.size, problems }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const distDir = resolve(process.argv[2] ?? 'dist')
    try {
        const { groups, pages, problems } = checkSitemap(
            collectPages(distDir),
            readFileSync(join(distDir, '_redirects'), 'utf8'),
            readSitemaps(distDir)
        )
        for (const problem of problems) console.error(`ERROR [dist-sitemap] ${problem}`)
        if (problems.length) process.exitCode = 1
        else console.log(`OK: ${pages} indexable URLs in ${groups} reciprocal hreflang groups match the sitemap`)
    } catch (error) {
        console.error(`ERROR [dist-sitemap] ${String(error)}`)
        process.exitCode = 1
    }
}
