import { describe, expect, it } from 'vitest'

import {
    checkGoalsPage,
    checkJsonLdDomains,
    checkJsonLdGraph,
    checkPage,
    findTags,
    isSkippablePage,
    parseAttrs,
} from './dist-head'

// ── shared test fixtures ──────────────────────────────────────────────────────

const PERSON_ID = 'https://lavanti.fi/fi/laurista/#person'
const WEBSITE_ID = 'https://lavanti.fi/#website'
const IS_PART_OF = { '@id': WEBSITE_ID }
const WEBSITE = {
    '@context': 'https://schema.org',
    '@id': WEBSITE_ID,
    '@type': 'WebSite',
    publisher: { '@id': PERSON_ID },
}

/** One JSON-LD script tag; page entities get isPartOf unless the caller overrides it. */
const ldScript = (node: Record<string, unknown>): string =>
    `<script type="application/ld+json">${JSON.stringify(node)}</script>`
const pageLd = (type: string, extra: Record<string, unknown> = {}): string =>
    ldScript({ '@context': 'https://schema.org', '@type': type, isPartOf: IS_PART_OF, ...extra })

const PAGE_PATH = '/fi/about/'
const POST_PATH = '/fi/blog/1/testi-artikkeli/'
const NEWSLETTER_PATH = '/fi/uutiskirje/1/testi-kirje/'
const CHARSET = '<meta charset="utf-8">'

const BUILT_PATHS = new Set([
    '/fi/about/',
    '/sv/about/',
    '/en/about/',
    '/fi/blog/1/testi-artikkeli/',
    '/sv/blog/1/test-artikel/',
    '/en/blog/1/test-article/',
    '/fi/uutiskirje/1/testi-kirje/',
    '/sv/nyhetsbrev/1/test-brev/',
    '/en/newsletter/1/test-issue/',
])

interface HeadOverrides {
    body?: string
    canonical?: string
    charset?: string
    description?: string
    head?: string
    hreflangs?: string
    jsonld?: string
    ogImage?: string
    rss?: string
    title?: string
    website?: string
}

function pageHtml(overrides: HeadOverrides = {}): string {
    const {
        body = '',
        canonical = '<link href="https://lavanti.fi/fi/about/" rel="canonical">',
        charset = CHARSET,
        head = '',
        description = '<meta name="description" content="Kuvaus sivusta">',
        hreflangs = [
            '<link href="https://lavanti.fi/fi/about/" hreflang="fi" rel="alternate">',
            '<link href="https://lavanti.fi/sv/about/" hreflang="sv" rel="alternate">',
            '<link href="https://lavanti.fi/en/about/" hreflang="en" rel="alternate">',
            '<link href="https://lavanti.fi/fi/about/" hreflang="x-default" rel="alternate">',
        ].join(''),
        jsonld = pageLd('ProfilePage'),
        ogImage = '',
        rss = '<link href="/fi/rss.xml" rel="alternate" title="Blogi" type="application/rss+xml">',
        title = '<title>Testisivu | Lauri Lavanti</title>',
        website = ldScript(WEBSITE),
    } = overrides
    const ogUrl = /href="([^"]*)" rel="canonical"/.exec(canonical)?.[1] ?? 'https://lavanti.fi/fi/about/'

    return `<html><head>${charset}${title}${description}${canonical}${hreflangs}${rss}${head}
        <meta content="Testisivu" property="og:title">
        <meta content="Kuvaus sivusta" property="og:description">
        <meta content="${ogUrl}" property="og:url">
        ${ogImage}${jsonld}${website}</head><body>${body}</body></html>`
}

// ── hero preload fixtures ─────────────────────────────────────────────────────

const HERO_SRCSET = 'https://lavanti.fi/images/x/w=864 864w, https://lavanti.fi/images/x/w=1728 1728w'
const HERO_SIZES = '(min-width: 769px) min(1224px, 100vw - 7rem), calc(100vw - 2rem)'
const HERO_IMG = `<img alt="" fetchpriority="high" sizes="${HERO_SIZES}" src="https://lavanti.fi/images/x/w=1728" srcset="${HERO_SRCSET}" width="1728" height="1320">`
const HERO_PRELOAD = `<link as="image" fetchpriority="high" imagesizes="${HERO_SIZES}" imagesrcset="${HERO_SRCSET}" rel="preload">`

// ── parseAttrs / findTags ─────────────────────────────────────────────────────

describe('parseAttrs', () => {
    it('parses attributes regardless of order', () => {
        expect(parseAttrs('<meta name="robots" content="noindex">')).toEqual({
            content: 'noindex',
            name: 'robots',
        })
        expect(parseAttrs('<meta content="noindex, nofollow" name="robots">')).toEqual({
            content: 'noindex, nofollow',
            name: 'robots',
        })
    })
})

describe('findTags', () => {
    it('collects every tag of the given name', () => {
        const html = '<link rel="canonical" href="a"><meta name="x" content="y"><link rel="alternate" href="b">'
        expect(findTags(html, 'link')).toHaveLength(2)
        expect(findTags(html, 'meta')).toHaveLength(1)
    })
})

// ── isSkippablePage ───────────────────────────────────────────────────────────

describe('isSkippablePage', () => {
    it('skips redirect stubs', () => {
        expect(isSkippablePage('<meta http-equiv="refresh" content="0;url=/fi/">')).toBe(true)
    })

    it('skips noindex pages with either attribute order', () => {
        expect(isSkippablePage('<meta name="robots" content="noindex">')).toBe(true)
        expect(isSkippablePage('<meta content="noindex, nofollow" name="robots">')).toBe(true)
    })

    it('keeps indexable pages', () => {
        expect(isSkippablePage(pageHtml())).toBe(false)
    })
})

// ── checkPage ─────────────────────────────────────────────────────────────────

describe('checkPage', () => {
    it('passes a fully valid page', () => {
        expect(checkPage(pageHtml(), PAGE_PATH, BUILT_PATHS)).toEqual([])
    })

    it('requires exactly one UTF-8 declaration', () => {
        expect(checkPage(pageHtml({ charset: '' }), PAGE_PATH, BUILT_PATHS)).toContain(
            'expected exactly one <meta charset>, found 0'
        )
        expect(checkPage(pageHtml({ head: CHARSET }), PAGE_PATH, BUILT_PATHS)).toContain(
            'expected exactly one <meta charset>, found 2'
        )
        expect(checkPage(pageHtml({ charset: '<meta charset="iso-8859-1">' }), PAGE_PATH, BUILT_PATHS)).toContain(
            'expected UTF-8 charset, found "iso-8859-1"'
        )
    })

    it('accepts a charset ending at byte 1024 but not 1025 with multibyte text before it', () => {
        const padding = ' '.repeat(1024 - Buffer.byteLength(`<html><head><!--ä-->${CHARSET}`))
        const atLimit = pageHtml({ charset: `<!--ä-->${padding}${CHARSET}` })
        expect(checkPage(atLimit, PAGE_PATH, BUILT_PATHS)).toEqual([])
        expect(checkPage(atLimit.replace('ä', '€'), PAGE_PATH, BUILT_PATHS)).toContain(
            '<meta charset> ends at byte 1025, beyond the first 1024 bytes'
        )
    })

    it.each(['<style>:root{--color:green}</style>', '<link href="/site.css" rel="stylesheet">'])(
        'rejects a charset after %s even within the first 1024 bytes',
        (styles) => {
            const html = pageHtml({ charset: styles + CHARSET })
            expect(checkPage(html, PAGE_PATH, BUILT_PATHS)).toContain('<meta charset> must precede styles')
        }
    )

    it('flags a missing title', () => {
        const problems = checkPage(pageHtml({ title: '' }), PAGE_PATH, BUILT_PATHS)
        expect(problems).toContain('expected exactly one <title>, found 0')
    })

    it('flags an empty meta description', () => {
        const problems = checkPage(
            pageHtml({ description: '<meta name="description" content="">' }),
            PAGE_PATH,
            BUILT_PATHS
        )
        expect(problems).toContain('missing or empty meta description')
    })

    it('flags a missing canonical', () => {
        const problems = checkPage(pageHtml({ canonical: '' }), PAGE_PATH, BUILT_PATHS)
        expect(problems).toContain('expected exactly one canonical link, found 0')
    })

    it('flags a canonical pointing at another page', () => {
        const problems = checkPage(
            pageHtml({ canonical: '<link href="https://lavanti.fi/fi/" rel="canonical">' }),
            PAGE_PATH,
            BUILT_PATHS
        )
        expect(problems.some((p) => p.includes('differs from page path'))).toBe(true)
    })

    it('accepts percent-encoded canonical for a raw-unicode page path', () => {
        const path = '/sv/blog/38/en-kall-skord-for-kyrkslätt/'
        const html = pageHtml({
            canonical: '<link href="https://lavanti.fi/sv/blog/38/en-kall-skord-for-kyrksl%C3%A4tt/" rel="canonical">',
            hreflangs: [
                `<link href="https://lavanti.fi${path}" hreflang="fi" rel="alternate">`,
                `<link href="https://lavanti.fi${path}" hreflang="sv" rel="alternate">`,
                `<link href="https://lavanti.fi${path}" hreflang="en" rel="alternate">`,
                `<link href="https://lavanti.fi${path}" hreflang="x-default" rel="alternate">`,
            ].join(''),
            rss: '<link href="/sv/rss.xml" rel="alternate" title="Blogg" type="application/rss+xml">',
        })
        const problems = checkPage(html, path, new Set([path]))
        expect(problems.filter((p) => p.includes('canonical'))).toEqual([])
    })

    it('flags an incomplete hreflang set', () => {
        const problems = checkPage(
            pageHtml({ hreflangs: '<link href="https://lavanti.fi/fi/about/" hreflang="fi" rel="alternate">' }),
            PAGE_PATH,
            BUILT_PATHS
        )
        expect(problems.some((p) => p.startsWith('expected hreflang set'))).toBe(true)
    })

    it('flags an hreflang target that is not a built page', () => {
        const hreflangs = [
            '<link href="https://lavanti.fi/fi/about/" hreflang="fi" rel="alternate">',
            '<link href="https://lavanti.fi/sv/missing/" hreflang="sv" rel="alternate">',
            '<link href="https://lavanti.fi/en/about/" hreflang="en" rel="alternate">',
            '<link href="https://lavanti.fi/fi/about/" hreflang="x-default" rel="alternate">',
        ].join('')
        const problems = checkPage(pageHtml({ hreflangs }), PAGE_PATH, BUILT_PATHS)
        expect(problems).toContain('hreflang sv points at "/sv/missing/" which is not a built page')
    })

    it('flags x-default not matching the fi URL', () => {
        const hreflangs = [
            '<link href="https://lavanti.fi/fi/about/" hreflang="fi" rel="alternate">',
            '<link href="https://lavanti.fi/sv/about/" hreflang="sv" rel="alternate">',
            '<link href="https://lavanti.fi/en/about/" hreflang="en" rel="alternate">',
            '<link href="https://lavanti.fi/en/about/" hreflang="x-default" rel="alternate">',
        ].join('')
        const problems = checkPage(pageHtml({ hreflangs }), PAGE_PATH, BUILT_PATHS)
        expect(problems.some((p) => p.includes('x-default'))).toBe(true)
    })

    it('flags a missing RSS autodiscovery link', () => {
        const problems = checkPage(pageHtml({ rss: '' }), PAGE_PATH, BUILT_PATHS)
        expect(problems).toContain('missing RSS autodiscovery link for /fi/rss.xml')
    })

    it('flags unparseable JSON-LD and unknown types', () => {
        expect(
            checkPage(
                pageHtml({ jsonld: '<script type="application/ld+json">{nope}</script>' }),
                PAGE_PATH,
                BUILT_PATHS
            )
        ).toContain('JSON-LD block does not parse as JSON')
        expect(
            checkPage(
                pageHtml({
                    jsonld: '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Nonsense"}</script>',
                }),
                PAGE_PATH,
                BUILT_PATHS
            )
        ).toContain('unknown JSON-LD @type "Nonsense"')
        expect(
            checkPage(
                pageHtml({
                    jsonld: '<script type="application/ld+json">{"@context":"https://evilschema.org.example.com","@type":"Person"}</script>',
                }),
                PAGE_PATH,
                BUILT_PATHS
            )
        ).toContain('JSON-LD @context is "https://evilschema.org.example.com", expected "https://schema.org"')
    })

    it('passes a hero page whose preload mirrors the hero img', () => {
        expect(checkPage(pageHtml({ body: HERO_IMG, head: HERO_PRELOAD }), PAGE_PATH, BUILT_PATHS)).toEqual([])
    })

    it('flags a hero image without a preload link', () => {
        const problems = checkPage(pageHtml({ body: HERO_IMG }), PAGE_PATH, BUILT_PATHS)
        expect(problems).toContain('hero image (fetchpriority=high) has no preload link')
    })

    it('flags a preload whose imagesrcset drifted from the hero markup', () => {
        const drifted = HERO_PRELOAD.replace('864 864w', '999 999w')
        const problems = checkPage(pageHtml({ body: HERO_IMG, head: drifted }), PAGE_PATH, BUILT_PATHS)
        expect(problems).toContain('image preload imagesrcset does not match any hero img/source srcset')
    })

    it('flags a preload whose imagesizes drifted from the hero sizes', () => {
        const drifted = HERO_PRELOAD.replace(`imagesizes="${HERO_SIZES}"`, 'imagesizes="100vw"')
        const problems = checkPage(pageHtml({ body: HERO_IMG, head: drifted }), PAGE_PATH, BUILT_PATHS)
        expect(problems).toContain('image preload imagesizes differs from its hero element sizes')
    })

    it('flags crossorigin and href double-download hazards on image preloads', () => {
        const withCrossorigin = HERO_PRELOAD.replace('rel="preload"', 'crossorigin="" rel="preload"')
        expect(checkPage(pageHtml({ body: HERO_IMG, head: withCrossorigin }), PAGE_PATH, BUILT_PATHS)).toContain(
            'image preload carries crossorigin (double-download hazard)'
        )
        const withHref = HERO_PRELOAD.replace(
            'rel="preload"',
            'href="https://lavanti.fi/images/x/w=1728" rel="preload"'
        )
        expect(checkPage(pageHtml({ body: HERO_IMG, head: withHref }), PAGE_PATH, BUILT_PATHS)).toContain(
            'image preload carries an href fallback (double-download hazard)'
        )
    })

    it('accepts a preload matching a picture source and flags extra preloads on posts', () => {
        const sourceSrcset = 'https://lavanti.fi/images/y/w=560 560w'
        const body = `<picture><source media="(min-width: 769px)" sizes="470px" srcset="${sourceSrcset}">${HERO_IMG}</picture>`
        const sourcePreload = `<link as="image" fetchpriority="high" imagesizes="470px" imagesrcset="${sourceSrcset}" media="(min-width: 769px)" rel="preload">`
        expect(checkPage(pageHtml({ body, head: HERO_PRELOAD + sourcePreload }), PAGE_PATH, BUILT_PATHS)).toEqual([])

        const postOverrides: HeadOverrides = {
            body,
            canonical: `<link href="https://lavanti.fi${POST_PATH}" rel="canonical">`,
            head: HERO_PRELOAD + sourcePreload,
            hreflangs: [
                `<link href="https://lavanti.fi${POST_PATH}" hreflang="fi" rel="alternate">`,
                '<link href="https://lavanti.fi/sv/blog/1/test-artikel/" hreflang="sv" rel="alternate">',
                '<link href="https://lavanti.fi/en/blog/1/test-article/" hreflang="en" rel="alternate">',
                `<link href="https://lavanti.fi${POST_PATH}" hreflang="x-default" rel="alternate">`,
            ].join(''),
            jsonld: pageLd('BlogPosting', { datePublished: '2026-01-01' }),
            ogImage: '<meta content="https://lavanti.fi/images/x/og" property="og:image">',
        }
        expect(checkPage(pageHtml(postOverrides), POST_PATH, BUILT_PATHS)).toContain(
            'post page expected exactly one image preload, found 2'
        )
    })

    it('requires og:image and BlogPosting with datePublished on post pages', () => {
        const postOverrides: HeadOverrides = {
            canonical: `<link href="https://lavanti.fi${POST_PATH}" rel="canonical">`,
            hreflangs: [
                `<link href="https://lavanti.fi${POST_PATH}" hreflang="fi" rel="alternate">`,
                '<link href="https://lavanti.fi/sv/blog/1/test-artikel/" hreflang="sv" rel="alternate">',
                '<link href="https://lavanti.fi/en/blog/1/test-article/" hreflang="en" rel="alternate">',
                `<link href="https://lavanti.fi${POST_PATH}" hreflang="x-default" rel="alternate">`,
            ].join(''),
        }

        const missingBoth = checkPage(pageHtml(postOverrides), POST_PATH, BUILT_PATHS)
        expect(missingBoth).toContain('post page missing og:image')
        expect(missingBoth).toContain('post page missing BlogPosting JSON-LD')

        const valid = checkPage(
            pageHtml({
                ...postOverrides,
                jsonld: pageLd('BlogPosting', { datePublished: '2026-01-01' }),
                ogImage: '<meta content="https://lavanti.fi/images/x/og" property="og:image">',
            }),
            POST_PATH,
            BUILT_PATHS
        )
        expect(valid).toEqual([])
    })

    it('applies the article rules to newsletter archive issues', () => {
        const issueOverrides: HeadOverrides = {
            canonical: `<link href="https://lavanti.fi${NEWSLETTER_PATH}" rel="canonical">`,
            hreflangs: [
                `<link href="https://lavanti.fi${NEWSLETTER_PATH}" hreflang="fi" rel="alternate">`,
                '<link href="https://lavanti.fi/sv/nyhetsbrev/1/test-brev/" hreflang="sv" rel="alternate">',
                '<link href="https://lavanti.fi/en/newsletter/1/test-issue/" hreflang="en" rel="alternate">',
                `<link href="https://lavanti.fi${NEWSLETTER_PATH}" hreflang="x-default" rel="alternate">`,
            ].join(''),
        }

        const missingBoth = checkPage(pageHtml(issueOverrides), NEWSLETTER_PATH, BUILT_PATHS)
        expect(missingBoth).toContain('post page missing og:image')
        expect(missingBoth).toContain('post page missing BlogPosting JSON-LD')

        const valid = checkPage(
            pageHtml({
                ...issueOverrides,
                jsonld: pageLd('BlogPosting', { datePublished: '2026-04-25' }),
                ogImage:
                    '<meta content="https://lavanti.fi/og/fi__uutiskirje__1__testi-kirje.jpg" property="og:image">',
            }),
            NEWSLETTER_PATH,
            BUILT_PATHS
        )
        expect(valid).toEqual([])
    })
})

describe('checkPage FAQPage parity', () => {
    const who = {
        '@type': 'Question',
        acceptedAnswer: { '@type': 'Answer', text: 'Aino & Åke.' },
        name: 'Who’s coming?',
    }
    const where = {
        '@type': 'Question',
        acceptedAnswer: { '@type': 'Answer', text: 'The "town hall".' },
        name: 'Where?',
    }
    const first = '<div><h3>Who’s coming?</h3><p class="a1">Aino &amp; Åke.</p></div>'
    const second = '<div><h3>Where?</h3><p class="a1">The &quot;town hall&quot;.</p></div>'
    const plate = (rows: string) =>
        `<section class="faq section" data-astro-cid-test><h2>FAQ</h2><div class="qa">${rows}</div></section>`
    const check = (body: string, mainEntity: unknown = [who, where]) => {
        const jsonld =
            pageLd('ProfilePage') + ldScript({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity })

        return checkPage(pageHtml({ body, jsonld }), PAGE_PATH, BUILT_PATHS)
    }

    it('matches whole pairs in any order across inline formatting, entities and whitespace', () => {
        const formatted = `<div data-astro-cid-test>
            <h3 data-astro-cid-test> Who&#x2019;s&nbsp;<em>com&shy;ing</em>? </h3>
            <p data-astro-cid-test class="accent a1">Aino &#38;<br /> <strong>&Aring;ke</strong>.</p>
        </div>`
        expect(check(`<section>${plate(second + formatted)}</section>`)).toEqual([])
    })

    it('does not count hidden FAQ markup or samples in a script, template or comment', () => {
        const faq = plate(first + second)
        const hidden = `<div hidden><div>Example</div>${faq}</div>`
        expect(
            check(`<script>const sample = '${faq}'</script><template>${faq}</template><!--${faq}-->${hidden}`)
        ).toContain('FAQPage JSON-LD with no visible FAQ section')
    })

    it('decodes entities per text node and ignores inline formatting in structured answers', () => {
        const body = plate(first.replace('&amp;', '&<em>amp;</em>') + second)
        expect(check(body)).toContain('FAQPage JSON-LD pair for "Who’s coming?" not found in the visible FAQ')
        const formatted = { ...who, acceptedAnswer: { ...who.acceptedAnswer, text: '<em>Aino</em> &amp; Åke.' } }
        expect(check(plate(first + second), [formatted, where])).toEqual([])
    })

    it('rejects a different answer even when the expected pair appears elsewhere on the page', () => {
        const body = plate(first.replace('Åke', 'Otto') + second) + `<section>${first}</section>`
        expect(check(body)).toContain('FAQPage JSON-LD pair for "Who’s coming?" not found in the visible FAQ')
    })

    it('rejects a changed question and swapped answers even if all answers are visible', () => {
        const body = plate(first + second)
        expect(check(body, [{ ...who, name: 'Who?' }, where])).toContain(
            'FAQPage JSON-LD pair for "Who?" not found in the visible FAQ'
        )
        expect(
            check(body, [
                { ...who, name: where.name },
                { ...where, name: who.name },
            ])
        ).toContain('FAQPage JSON-LD pair for "Where?" not found in the visible FAQ')
    })

    it('matches each visible pair once and checks for extras in either direction', () => {
        expect(check(plate(first + second), [who, who])).toContain(
            'FAQPage JSON-LD pair for "Who’s coming?" not found in the visible FAQ'
        )
        expect(check(plate(first + second + second))).toContain(
            'visible FAQ pair for "Where?" missing from FAQPage JSON-LD'
        )
    })

    it('rejects empty and incomplete JSON-LD entries rather than silently skipping them', () => {
        expect(check(plate(first + second), [])).toContain('FAQPage JSON-LD has no question/answer pairs')
        expect(check(plate(first + second), [who, { name: 'Where?' }])).toContain(
            'FAQPage JSON-LD mainEntity[1] needs a non-empty name and acceptedAnswer.text'
        )
    })

    it('requires JSON-LD only for a qualifying FAQ plate, not a single entry or unrelated prose', () => {
        expect(checkPage(pageHtml({ body: plate(first + second) }), PAGE_PATH, BUILT_PATHS)).toContain(
            'visible FAQ section with no FAQPage JSON-LD'
        )
        const body = `<section>${first}${second}</section>${plate(first)}`
        expect(checkPage(pageHtml({ body }), PAGE_PATH, BUILT_PATHS)).toEqual([])
    })
})

describe('checkJsonLdGraph', () => {
    const ctx = { '@context': 'https://schema.org' }
    const page = { ...ctx, '@type': 'WebPage', isPartOf: IS_PART_OF }
    const lauriRef = { '@id': PERSON_ID, '@type': 'Person', name: 'Lauri Lavanti', url: 'https://lavanti.fi/fi/' }

    it('passes a page linked to one WebSite with @id Person references', () => {
        const event = { ...ctx, '@type': 'Event', organizer: lauriRef, performer: lauriRef }
        expect(checkJsonLdGraph([{ ...page, author: lauriRef }, WEBSITE, event])).toEqual([])
    })

    it('flags a missing or duplicated WebSite node', () => {
        expect(checkJsonLdGraph([page])).toContain('expected exactly one WebSite JSON-LD node, found 0')
        expect(checkJsonLdGraph([page, WEBSITE, { ...ctx, '@type': 'WebSite' }])).toContain(
            'expected exactly one WebSite JSON-LD node, found 2'
        )
    })

    it('flags a WebSite node with the wrong @id', () => {
        expect(checkJsonLdGraph([page, { ...WEBSITE, '@id': 'https://lavanti.fi/' }])).toContain(
            `WebSite JSON-LD @id is "https://lavanti.fi/", expected "${WEBSITE_ID}"`
        )
    })

    it('flags a page entity without isPartOf', () => {
        expect(checkJsonLdGraph([{ ...ctx, '@type': 'CollectionPage' }, WEBSITE])).toContain(
            `CollectionPage JSON-LD missing isPartOf → ${WEBSITE_ID}`
        )
    })

    it('flags a reference to Lauri written out without the Person @id', () => {
        const inline = { '@type': 'Person', name: 'Lauri Lavanti', url: 'https://lavanti.fi/fi/' }
        const event = { ...ctx, '@type': 'Event', organizer: inline, performer: inline }
        expect(checkJsonLdGraph([page, WEBSITE, event])).toContain(
            `2 Person reference(s) to Lauri Lavanti without @id ${PERSON_ID}`
        )
    })

    it('allows guest co-authors without an @id', () => {
        const guest = { '@type': 'Person', name: 'Guest Author', url: 'https://example.com/' }
        expect(checkJsonLdGraph([{ ...page, author: [lauriRef, guest] }, WEBSITE])).toEqual([])
    })

    it('flags more than one canonical Person node', () => {
        const canonical = { ...lauriRef, birthDate: '1991-10-01' }
        expect(checkJsonLdGraph([{ ...ctx, ...canonical }, { ...page, about: canonical }, WEBSITE])).toContain(
            'expected at most one canonical Person node, found 2'
        )
    })
})

describe('checkJsonLdDomains', () => {
    const image = { '@type': 'ImageObject', url: 'https://lavanti.fi/og/x.jpg' }

    it('allows primaryImageOfPage on the WebPage a BlogPosting is the main entity of', () => {
        const posting = {
            '@type': 'BlogPosting',
            image,
            mainEntityOfPage: { '@type': 'WebPage', primaryImageOfPage: image },
        }
        expect(checkJsonLdDomains([posting])).toEqual([])
    })

    it('flags primaryImageOfPage on a BlogPosting', () => {
        expect(checkJsonLdDomains([{ '@type': 'BlogPosting', primaryImageOfPage: image }])).toEqual([
            'primaryImageOfPage is a WebPage property, found on BlogPosting',
        ])
    })

    it('flags WebPage-only properties on nested nodes', () => {
        const page = { '@type': 'CollectionPage', mainEntity: { '@type': 'ItemList', breadcrumb: 'x' } }
        expect(checkJsonLdDomains([page])).toEqual(['breadcrumb is a WebPage property, found on ItemList'])
    })
})

describe('goals pages', () => {
    const GOALS_PATH = '/sv/mal/ett/'
    const link = (path: string, hreflang: string): string =>
        `<link href="https://lavanti.fi${path}" hreflang="${hreflang}" rel="alternate">`
    const goalsHtml = (hreflangs: string): string =>
        pageHtml({
            canonical: `<link href="https://lavanti.fi${GOALS_PATH}" rel="canonical">`,
            hreflangs,
        }).replace('<html>', '<html lang="sv">')
    const built = new Set([...BUILT_PATHS, GOALS_PATH, '/fi/tavoitteet/yksi/'])
    const hreflangProblems = (html: string): string[] =>
        checkPage(html, GOALS_PATH, built).filter((problem) => /hreflang|x-default/.test(problem))

    it('accepts a subset of languages on a goals page when fi, the page language and x-default are there', () => {
        const html = goalsHtml(
            [
                link('/fi/tavoitteet/yksi/', 'fi'),
                link(GOALS_PATH, 'sv'),
                link('/fi/tavoitteet/yksi/', 'x-default'),
            ].join('')
        )

        expect(hreflangProblems(html)).toEqual([])
    })

    it('still requires the page language and x-default on a goals page', () => {
        const html = goalsHtml([link('/fi/tavoitteet/yksi/', 'fi'), link('/fi/tavoitteet/yksi/', 'x-default')].join(''))

        expect(hreflangProblems(html)).toEqual(['expected hreflang set fi,sv,en,x-default, found fi,x-default'])
    })

    it('requires noindex while the section is unpublished', () => {
        const noindex = '<html><head><meta content="noindex, nofollow" name="robots"></head><body></body></html>'

        expect(checkGoalsPage(noindex, false)).toEqual([])
        expect(checkGoalsPage('<html><head></head><body></body></html>', false)).toEqual([
            'goals page without robots noindex while GOALS_INDEXABLE is false',
        ])
        expect(checkGoalsPage('<html><head></head><body></body></html>', true)).toEqual([])
    })

    it('flags a fragment id used twice on a page', () => {
        const html = '<html><head></head><body><h2 id="goal-a">A</h2><li id="goal-a">B</li><p id="b"></p></body></html>'

        expect(checkGoalsPage(html, true)).toEqual(['fragment id "goal-a" appears more than once'])
    })
})
