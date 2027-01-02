/**
 * dist-head.ts
 *
 * Built-HTML head guardrail. Scans every page in the build output (dist/ by
 * default) and asserts the SEO-critical head tags survived the layout → Head
 * prop wiring. Unit tests cover Head.astro's own logic; this check catches a
 * layout silently dropping a prop, which no unit test can see.
 *
 * Checks per indexable page (redirect stubs and noindex pages are skipped):
 *   - exactly one UTF-8 declaration, before styles and wholly within the first 1024 bytes
 *   - exactly one non-empty <title>
 *   - non-empty meta description
 *   - canonical present, absolute on the site origin, trailing slash, and
 *     pointing at the page's own path
 *   - hreflang links for exactly fi+sv+en plus x-default equal to the fi URL; a goals
 *     page, translated unit by unit, may list fewer languages but always fi and its own
 *   - every hreflang target exists as a built page (guards the locale-swap
 *     fallback in Head.astro against pages shipped in fewer than 3 locales)
 *   - og:title, og:description and og:url present; og:url equals canonical
 *   - og:image present on blog post pages
 *   - RSS autodiscovery link matching the page locale
 *   - every JSON-LD block parses, declares schema.org and a known @type;
 *     blog post pages carry a BlogPosting with datePublished
 *   - JSON-LD graph: exactly one WebSite node, with the site @id; every page
 *     entity (WebPage, BlogPosting, CollectionPage, ProfilePage) has isPartOf
 *     pointing at it; at most one canonical Person node, and every other
 *     reference to Lauri carries the Person @id; WebPage-only properties
 *     (primaryImageOfPage, breadcrumb, …) appear on WebPage types only
 *   - FAQPage question/answer pairs match the rendered FAQ plate
 *   - LCP hero preload drift guard (.agents/specs/lcp-delivery.md): every
 *     fetchpriority=high hero has an image preload whose imagesrcset/imagesizes
 *     are byte-equal to the hero <img>/<source> markup, with no crossorigin and
 *     no href; post pages carry exactly one image preload
 *
 * Goals pages (.agents/specs/goals/spec.md) are checked whether indexable or not:
 *   - while GOALS_INDEXABLE is false every one of them carries a robots noindex
 *   - no fragment id appears twice on a page (goal anchors, aliases, commitments, sources)
 */

import type { FaqItem } from '../../src/lib/jsonld'

import { readdirSync, readFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import process from 'node:process'

/* eslint-disable import-x/extensions -- node --experimental-strip-types needs explicit extensions */
import { hasFaqSection } from '../../src/lib/faq.ts'
import { GOALS_INDEXABLE, isGoalsPath } from '../../src/lib/goalsRoutes.ts'
import { NEWSLETTER_SEGMENTS } from '../../src/lib/newsletterRoutes.ts'
import { stripSoftHyphens } from '../../src/lib/text.ts'
/* eslint-enable import-x/extensions */

const SITE = 'https://lavanti.fi'
const LANGS = ['fi', 'sv', 'en']
const KNOWN_JSONLD_TYPES = new Set([
    'BlogPosting',
    'BreadcrumbList',
    'CollectionPage',
    'Event',
    'FAQPage',
    'Person',
    'ProfilePage',
    'WebPage',
    'WebSite',
])
/*
 * Mirrors of src/content/person.ts and src/lib/jsonld.ts. person.ts cannot be imported
 * here: its extensionless imports do not resolve under --experimental-strip-types.
 */
const PERSON_ID = 'https://lavanti.fi/fi/laurista/#person'
const PERSON_NAME = 'Lauri Lavanti'
const PERSON_URL = 'https://lavanti.fi/fi/'
const WEBSITE_ID = 'https://lavanti.fi/#website'
const PAGE_ENTITY_TYPES = new Set(['BlogPosting', 'CollectionPage', 'ProfilePage', 'WebPage'])
const POST_PATH_RE = /^\/(fi|sv|en)\/blog\/\d+\/.+\/$/
/* Newsletter archive issues: /{lang}/{uutiskirje|newsletter|nyhetsbrev}/{id}/{slug}/ — article rules apply. */
const NEWSLETTER_PATH_RE = new RegExp(`^/(fi|sv|en)/(${Object.values(NEWSLETTER_SEGMENTS).join('|')})/\\d+/.+/$`)

type TagAttrs = Record<string, string>

/** URL pathname with percent-encoding decoded, so it compares against raw dist dir names. */
const urlPath = (href: string): string => decodeURIComponent(new URL(href).pathname)

/** Parse the attributes of a single HTML tag into an object (order-agnostic). */
export function parseAttrs(tag: string): TagAttrs {
    const attrs: TagAttrs = {}
    for (const m of tag.matchAll(/([\w:-]+)="([^"]*)"/g)) {
        attrs[m[1]] = m[2]
    }
    return attrs
}

/** Collect all tags with the given name from an HTML document. */
export function findTags(html: string, tagName: string): TagAttrs[] {
    return [...html.matchAll(new RegExp(`<${tagName}\\b[^>]*>`, 'g'))].map((m) => parseAttrs(m[0]))
}

/** True for redirect stubs and noindex pages, which carry no SEO head. */
export function isSkippablePage(html: string): boolean {
    if (/http-equiv="refresh"/.test(html)) return true
    return findTags(html, 'meta').some((t) => t.name === 'robots' && /noindex/.test(t.content ?? ''))
}

/** Recursively collect built pages as { pagePath: html } (dist-relative URL paths). */
export function collectPages(distDir: string): Map<string, string> {
    const pages = new Map<string, string>()
    const walk = (dir: string): void => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const full = join(dir, entry.name)
            if (entry.isDirectory()) walk(full)
            else if (entry.name === 'index.html') {
                const rel = full.slice(distDir.length).split(sep).join('/')
                pages.set(rel.replace(/index\.html$/, ''), readFileSync(full, 'utf8'))
            }
        }
    }
    walk(distDir)
    return pages
}

/** Every object node in a JSON-LD value, depth first, the value itself included. */
function jsonLdNodes(value: unknown): Array<Record<string, unknown>> {
    if (Array.isArray(value)) return value.flatMap(jsonLdNodes)
    if (value === null || typeof value !== 'object') return []
    const node = value as Record<string, unknown>

    return [node, ...Object.values(node).flatMap(jsonLdNodes)]
}

/*
 * schema.org declares these properties on WebPage only. Placed on a CreativeWork such as
 * BlogPosting they fail validation (UNKNOWN_FIELD), which Ahrefs reports site-wide.
 */
const WEBPAGE_ONLY_PROPERTIES = ['breadcrumb', 'lastReviewed', 'primaryImageOfPage', 'relatedLink', 'significantLink']
const WEBPAGE_TYPES = new Set(['AboutPage', 'CollectionPage', 'FAQPage', 'ItemPage', 'ProfilePage', 'WebPage'])

/** Property-domain rules: a WebPage-only property on any other typed node. */
export function checkJsonLdDomains(blocks: Array<Record<string, unknown>>): string[] {
    const problems: string[] = []
    for (const node of jsonLdNodes(blocks)) {
        const type = node['@type']
        if (typeof type !== 'string' || WEBPAGE_TYPES.has(type)) continue
        for (const prop of WEBPAGE_ONLY_PROPERTIES) {
            if (prop in node) problems.push(`${prop} is a WebPage property, found on ${type}`)
        }
    }

    return problems
}

/**
 * Graph-linking rules over the page's parsed JSON-LD blocks. Guest co-authors are
 * Person nodes without an @id by design, so the reference rule only covers Lauri,
 * recognised by name or url. A reference may carry name and url beside the @id; the
 * canonical node is the one with the full field set, told apart by birthDate.
 */
export function checkJsonLdGraph(blocks: Array<Record<string, unknown>>): string[] {
    const problems: string[] = []

    const websites = blocks.filter((b) => b['@type'] === 'WebSite')
    if (websites.length !== 1) problems.push(`expected exactly one WebSite JSON-LD node, found ${websites.length}`)
    else if (websites[0]['@id'] !== WEBSITE_ID)
        problems.push(`WebSite JSON-LD @id is "${websites[0]['@id']}", expected "${WEBSITE_ID}"`)

    for (const block of blocks) {
        const type = block['@type'] as string
        if (PAGE_ENTITY_TYPES.has(type) && (block.isPartOf as { '@id'?: unknown } | undefined)?.['@id'] !== WEBSITE_ID)
            problems.push(`${type} JSON-LD missing isPartOf → ${WEBSITE_ID}`)
    }

    const persons = jsonLdNodes(blocks).filter(
        (n) => n['@type'] === 'Person' && (n.name === PERSON_NAME || n.url === PERSON_URL)
    )
    const canonical = persons.filter((n) => n.birthDate !== undefined)
    if (canonical.length > 1) problems.push(`expected at most one canonical Person node, found ${canonical.length}`)
    const unlinked = persons.filter((n) => n['@id'] !== PERSON_ID).length
    if (unlinked > 0) problems.push(`${unlinked} Person reference(s) to ${PERSON_NAME} without @id ${PERSON_ID}`)

    problems.push(...checkJsonLdDomains(blocks))

    return problems
}

/* Astro escapes, Nordic letters and common typography. The dist job runs without node_modules. */
const FAQ_ENTITIES: Record<string, string> = {
    Aring: 'Å',
    Auml: 'Ä',
    Ouml: 'Ö',
    amp: '&',
    apos: "'",
    aring: 'å',
    auml: 'ä',
    euro: '€',
    gt: '>',
    hellip: '…',
    ldquo: '“',
    lsquo: '‘',
    lt: '<',
    mdash: '—',
    nbsp: ' ',
    ndash: '–',
    ouml: 'ö',
    quot: '"',
    rdquo: '”',
    rsquo: '’',
    shy: '',
}

function decodeFaqEntities(text: string): string {
    return text.replace(/&(#(?:x[\da-f]+|\d+)|[a-z]+);/gi, (entity, name: string) => {
        if (!name.startsWith('#')) return Object.hasOwn(FAQ_ENTITIES, name) ? FAQ_ENTITIES[name] : entity
        const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1))

        return code <= 0x10ffff ? String.fromCodePoint(code) : entity
    })
}

/*
 * Read tags and text from the original Astro output, never from markup rebuilt
 * by deleting fragments. Comments and raw-text elements are opaque tokens.
 */
function* faqTokens(html: string) {
    const tokens = /<!--.*?-->|<(script|style|noscript)\b[^>]*>.*?<\/\1\s*>|<(\/?[a-z][\w:-]*)\b[^>]*>|([^<]+|<)/gis
    const voidTag = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/
    const hidden: string[] = []
    for (const [raw, , name, content] of html.matchAll(tokens)) {
        if (!name && !content) continue
        const tag = name?.toLowerCase()
        if (hidden.length) {
            if (tag === hidden.at(-1)) hidden.push(tag)
            else if (tag === `/${hidden.at(-1)}`) hidden.pop()
            continue
        }
        if (tag && (tag === 'template' || /\shidden(?=[\s=>])/.test(raw))) {
            if (!voidTag.test(tag)) hidden.push(tag)
            continue
        }
        const text = content ? decodeFaqEntities(content) : ['br', 'p', '/p'].includes(tag) ? ' ' : ''
        yield { raw, tag, text }
    }
}

const normalizeFaqText = (text: string) => stripSoftHyphens(text).normalize().replace(/\s+/g, ' ').trim()

function faqText(value: unknown): string {
    if (typeof value !== 'string') return ''
    let text = ''
    for (const token of faqTokens(value)) text += token.text

    return normalizeFaqText(text)
}

/** Faq.astro puts each h3 and its answer in one div. Never pair text across rows or sections. */
function visibleFaqPairs(html: string): FaqItem[] {
    const hasClass = (tag: string, name: string) => parseAttrs(tag).class?.split(/\s+/).includes(name) ?? false
    const pairs: FaqItem[] = []
    let inFaq = false
    let row: FaqItem | undefined
    let field: keyof FaqItem | undefined
    for (const { raw, tag, text } of faqTokens(html)) {
        if (tag === 'section' || tag === '/section') {
            inFaq = tag === 'section' && hasClass(raw, 'faq')
            row = undefined
        }
        if (!inFaq) continue
        if (tag === 'h3') {
            row = { a: '', q: '' }
            field = 'q'
        } else if (tag === '/div') row = undefined
        else if (!row) continue
        else if (tag === '/h3') field = undefined
        else if (tag === 'p' && hasClass(raw, 'a1')) field = 'a'
        else if (tag === '/p' && field === 'a') {
            pairs.push({ a: normalizeFaqText(row.a), q: normalizeFaqText(row.q) })
            row = undefined
        } else if (field) row[field] += text
    }

    return pairs
}

function checkFaqParity(html: string, blocks: Array<Record<string, unknown>>): string[] {
    const faqs = blocks.filter((block) => block['@type'] === 'FAQPage')
    const visible = visibleFaqPairs(html)
    if (!faqs.length) return hasFaqSection(visible) ? ['visible FAQ section with no FAQPage JSON-LD'] : []
    if (!visible.length) return ['FAQPage JSON-LD with no visible FAQ section']

    for (const { mainEntity } of faqs) {
        if (!Array.isArray(mainEntity) || !mainEntity.length) return ['FAQPage JSON-LD has no question/answer pairs']
        for (const [i, item] of mainEntity.entries()) {
            const q = faqText(item?.name)
            const a = faqText(item?.acceptedAnswer?.text)
            if (!q || !a) return [`FAQPage JSON-LD mainEntity[${i}] needs a non-empty name and acceptedAnswer.text`]

            /* Consume each match once: order is immaterial, but duplicates and swapped answers are not. */
            const match = visible.findIndex((pair) => pair.q === q && pair.a === a)
            if (match === -1) return [`FAQPage JSON-LD pair for "${q}" not found in the visible FAQ`]
            visible.splice(match, 1)
        }
    }

    return visible.map(({ q }) => `visible FAQ pair for "${q}" missing from FAQPage JSON-LD`)
}

/** Check one page; returns a list of problem descriptions (empty = ok). */
export function checkPage(html: string, pagePath: string, builtPaths: Set<string>): string[] {
    const problems: string[] = []
    const isPost = POST_PATH_RE.test(pagePath) || NEWSLETTER_PATH_RE.test(pagePath)
    const lang = pagePath.split('/')[1]

    const charsets = [...html.matchAll(/<meta\b[^>]*\scharset="([^"]*)"[^>]*>/gi)]
    if (charsets.length !== 1) {
        problems.push(`expected exactly one <meta charset>, found ${charsets.length}`)
    } else {
        const [tag] = charsets
        if (tag[1].toLowerCase() !== 'utf-8') problems.push(`expected UTF-8 charset, found "${tag[1]}"`)
        const prefix = html.slice(0, tag.index + tag[0].length)
        const end = Buffer.byteLength(prefix, 'utf8')
        if (end > 1024) problems.push(`<meta charset> ends at byte ${end}, beyond the first 1024 bytes`)
        if (/<style\b/i.test(prefix) || findTags(prefix, 'link').some((link) => link.rel === 'stylesheet'))
            problems.push('<meta charset> must precede styles')
    }

    const titles = [...html.matchAll(/<title[^>]*>([^<]*)<\/title>/g)].map((m) => m[1].trim())
    if (titles.length !== 1) problems.push(`expected exactly one <title>, found ${titles.length}`)
    else if (!titles[0]) problems.push('empty <title>')

    const metas = findTags(html, 'meta')
    const meta = (name: string, key = 'name') => metas.filter((t) => t[key] === name)

    if (!meta('description').some((t) => (t.content ?? '').trim())) problems.push('missing or empty meta description')

    const links = findTags(html, 'link')
    const canonicals = links.filter((t) => t.rel === 'canonical')
    if (canonicals.length !== 1) {
        problems.push(`expected exactly one canonical link, found ${canonicals.length}`)
    } else {
        const href = canonicals[0].href ?? ''
        if (!href.startsWith(`${SITE}/`)) problems.push(`canonical is not absolute on ${SITE}: "${href}"`)
        else if (!href.endsWith('/')) problems.push(`canonical lacks trailing slash: "${href}"`)
        else if (urlPath(href) !== pagePath)
            problems.push(`canonical path "${urlPath(href)}" differs from page path "${pagePath}"`)
    }

    const hreflangs = links.filter((t) => t.rel === 'alternate' && t.hreflang)
    const byLang = new Map(hreflangs.map((t) => [t.hreflang, t.href]))
    /* A goals page exists only in the languages its units are translated into. */
    const partial = isGoalsPath(pagePath) && byLang.has('fi') && byLang.has(lang) && byLang.has('x-default')
    const expected = partial ? [...LANGS.filter((l) => byLang.has(l)), 'x-default'] : [...LANGS, 'x-default']
    if (hreflangs.length !== expected.length || !expected.every((l) => byLang.has(l))) {
        problems.push(
            `expected hreflang set ${expected.join(',')}, found ${hreflangs.map((t) => t.hreflang).join(',') || 'none'}`
        )
    } else {
        if (byLang.get('x-default') !== byLang.get('fi'))
            problems.push(`x-default "${byLang.get('x-default')}" differs from fi "${byLang.get('fi')}"`)
        for (const [hl, href] of byLang) {
            if (!href?.startsWith(`${SITE}/`)) {
                problems.push(`hreflang ${hl} is not absolute on ${SITE}: "${href}"`)
            } else if (!builtPaths.has(urlPath(href))) {
                problems.push(`hreflang ${hl} points at "${urlPath(href)}" which is not a built page`)
            }
        }
    }

    for (const prop of ['og:title', 'og:description', 'og:url']) {
        if (!meta(prop, 'property').some((t) => (t.content ?? '').trim())) problems.push(`missing ${prop}`)
    }
    const ogUrl = meta('og:url', 'property')[0]?.content
    if (ogUrl && canonicals[0]?.href && ogUrl !== canonicals[0].href)
        problems.push(`og:url "${ogUrl}" differs from canonical "${canonicals[0].href}"`)
    if (isPost && !meta('og:image', 'property').some((t) => (t.content ?? '').trim()))
        problems.push('post page missing og:image')

    if (LANGS.includes(lang)) {
        const rss = links.filter((t) => t.rel === 'alternate' && t.type === 'application/rss+xml')
        if (!rss.some((t) => t.href === `/${lang}/rss.xml`))
            problems.push(`missing RSS autodiscovery link for /${lang}/rss.xml`)
    }

    const preloads = links.filter((t) => t.rel === 'preload' && t.as === 'image')
    const heroImgs = findTags(html, 'img').filter((t) => t.fetchpriority === 'high')
    const heroSrcsets = new Map<string, string>()
    for (const el of [...heroImgs, ...findTags(html, 'source')]) {
        if (el.srcset) heroSrcsets.set(el.srcset, el.sizes ?? '')
    }

    if (heroImgs.length > 0 && preloads.length === 0)
        problems.push('hero image (fetchpriority=high) has no preload link')
    if (isPost && heroImgs.length > 0 && preloads.length !== 1)
        problems.push(`post page expected exactly one image preload, found ${preloads.length}`)
    for (const p of preloads) {
        if (p.crossorigin !== undefined) problems.push('image preload carries crossorigin (double-download hazard)')
        if (p.href !== undefined) problems.push('image preload carries an href fallback (double-download hazard)')
        if (!p.imagesrcset) {
            problems.push('image preload missing imagesrcset')
        } else if (!heroSrcsets.has(p.imagesrcset)) {
            problems.push('image preload imagesrcset does not match any hero img/source srcset')
        } else if ((p.imagesizes ?? '') !== heroSrcsets.get(p.imagesrcset)) {
            problems.push('image preload imagesizes differs from its hero element sizes')
        }
    }

    const jsonldBlocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => m[1])
    if (jsonldBlocks.length === 0) problems.push('no JSON-LD blocks')
    const parsedTypes: Array<Record<string, unknown>> = []
    for (const block of jsonldBlocks) {
        try {
            const data = JSON.parse(block)
            if (data['@context'] !== 'https://schema.org')
                problems.push(`JSON-LD @context is "${data['@context']}", expected "https://schema.org"`)
            if (!KNOWN_JSONLD_TYPES.has(data['@type'])) problems.push(`unknown JSON-LD @type "${data['@type']}"`)
            parsedTypes.push(data)
        } catch {
            problems.push('JSON-LD block does not parse as JSON')
        }
    }
    if (isPost) {
        const posting = parsedTypes.find((d) => d['@type'] === 'BlogPosting')
        if (!posting) problems.push('post page missing BlogPosting JSON-LD')
        else if (!posting.datePublished) problems.push('BlogPosting JSON-LD missing datePublished')
    }
    if (parsedTypes.length > 0) problems.push(...checkJsonLdGraph(parsedTypes))
    problems.push(...checkFaqParity(html, parsedTypes))

    return problems
}

/**
 * Rules for a goals page that hold whether or not it is indexable, so they run before
 * the noindex skip: the section-wide noindex while unpublished, and unique fragment ids.
 */
export function checkGoalsPage(html: string, indexable: boolean = GOALS_INDEXABLE): string[] {
    const problems: string[] = []
    const noindex = findTags(html, 'meta').some((t) => t.name === 'robots' && /noindex/.test(t.content ?? ''))
    if (!indexable && !noindex) problems.push('goals page without robots noindex while GOALS_INDEXABLE is false')

    const ids = [...html.matchAll(/<[a-z][^>]*\sid="([^"]+)"/g)].map((m) => m[1])
    for (const id of new Set(ids.filter((value, index) => ids.indexOf(value) !== index)))
        problems.push(`fragment id "${id}" appears more than once`)

    return problems
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(sep).join('/'))

if (isMain) {
    const distDir = process.argv[2] ?? 'dist'
    const pages = collectPages(distDir)
    if (pages.size === 0) {
        process.stderr.write(`\x1b[31mERROR\x1b[0m [dist-head] no index.html files found under "${distDir}"\n`)
        process.exit(1)
    }

    const builtPaths = new Set(pages.keys())
    let checked = 0
    let hasError = false
    for (const [pagePath, html] of pages) {
        const isGoalsPage = isGoalsPath(pagePath) && !/http-equiv="refresh"/.test(html)
        const skipped = isSkippablePage(html)
        if (!skipped) checked += 1
        const problems = [
            ...(isGoalsPage ? checkGoalsPage(html) : []),
            ...(skipped ? [] : checkPage(html, pagePath, builtPaths)),
        ]
        for (const problem of problems) {
            process.stderr.write(`\x1b[31mERROR\x1b[0m [dist-head] ${pagePath}: ${problem}\n`)
            hasError = true
        }
    }

    if (checked === 0) {
        process.stderr.write(`\x1b[31mERROR\x1b[0m [dist-head] every page was skipped — check the skip heuristics\n`)
        process.exit(1)
    }
    if (!hasError) console.log(`OK: ${checked} indexable pages verified (${pages.size} built pages scanned)`)
    process.exit(hasError ? 1 : 0)
}
