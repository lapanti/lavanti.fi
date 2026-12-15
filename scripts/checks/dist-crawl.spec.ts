import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { goalsHeaderRules } from '../../src/lib/goalsRoutes'
import {
    checkGoalsOutput,
    checkLlmsTxt,
    checkPageLinks,
    checkRedirectsOutput,
    collectFunctionRoutes,
    extractLlmsLinks,
    extractOgImage,
    extractPageLinks,
    normalizePath,
    parseRedirects,
    rootRedirectRules,
} from './dist-crawl'

describe('normalizePath', () => {
    it('adds a trailing slash to page routes and leaves file routes untouched', () => {
        expect(normalizePath('/fi/about')).toBe('/fi/about/')
        expect(normalizePath('/fi/about/')).toBe('/fi/about/')
        expect(normalizePath('/fi/rss.xml')).toBe('/fi/rss.xml')
    })

    it('strips fragments and query strings', () => {
        expect(normalizePath('/fi/about/#team')).toBe('/fi/about/')
        expect(normalizePath('/fi/about/?utm=x')).toBe('/fi/about/')
    })

    it('percent-decodes so encoded links match the UTF-8 filesystem', () => {
        expect(normalizePath('/sv/blog/38/en-kall-skord-for-kyrksl%C3%A4tt/')).toBe(
            '/sv/blog/38/en-kall-skord-for-kyrkslätt/'
        )
    })
})

describe('extractOgImage', () => {
    it('extracts a site-origin og:image as a root-relative path (content-first order)', () => {
        const html = '<meta content="https://lavanti.fi/og/fi__about.jpg" property="og:image" />'
        expect(extractOgImage(html)).toBe('/og/fi__about.jpg')
    })

    it('handles the property-first attribute order', () => {
        const html = '<meta property="og:image" content="https://lavanti.fi/og/fi.jpg" />'
        expect(extractOgImage(html)).toBe('/og/fi.jpg')
    })

    it('returns null when there is no og:image', () => {
        expect(extractOgImage('<meta name="twitter:card" content="summary" />')).toBeNull()
    })
})

describe('extractLlmsLinks', () => {
    it('collects site-origin and root-relative links, ignoring external ones', () => {
        const md = [
            '- [Home](https://lavanti.fi/fi/)',
            '- [About](/fi/about/)',
            '- [External](https://example.com/x/)',
            '- [Mastodon](https://mastodon.social/@laurilavanti)',
        ].join('\n')

        expect(extractLlmsLinks(md)).toEqual(['/fi/', '/fi/about/'])
    })
})

describe('checkLlmsTxt', () => {
    const servable = new Set(['/fi/', '/fi/about/'])

    it('passes when every internal link resolves to a built page', () => {
        expect(checkLlmsTxt('[Home](https://lavanti.fi/fi/) [About](/fi/about/)', servable, new Set())).toEqual([])
    })

    it('flags a link to a missing page', () => {
        const problems = checkLlmsTxt('[Gone](https://lavanti.fi/fi/gone/)', servable, new Set())

        expect(problems).toHaveLength(1)
        expect(problems[0]).toContain('missing page')
    })

    it('flags a link that points at a redirect source instead of the canonical target', () => {
        const problems = checkLlmsTxt('[Old](https://lavanti.fi/blogi/)', servable, new Set(['/blogi/']))

        expect(problems).toHaveLength(1)
        expect(problems[0]).toContain('redirect source')
    })
})

describe('parseRedirects', () => {
    it('parses rule lines and skips comments and blanks', () => {
        const text = ['# comment', '', '/about /fi/about/ 301', '/blog /fi/blog/ 301'].join('\n')

        expect(parseRedirects(text)).toEqual([
            { source: '/about', target: '/fi/about/' },
            { source: '/blog', target: '/fi/blog/' },
        ])
    })
})

describe('checkRedirectsOutput', () => {
    const servable = new Set(['/fi/about/', '/fi/blog/', '/fi/blog/51/digitaalinen/'])

    it('passes for locale-less aliases and bare-id posts whose targets are built pages', () => {
        const rules = [
            { source: '/about', target: '/fi/about/' },
            { source: '/about/', target: '/fi/about/' },
            { source: '/fi/blog/51/', target: '/fi/blog/51/digitaalinen/' },
        ]

        expect(checkRedirectsOutput(rules, servable)).toEqual([])
    })

    it('flags a chain (target is itself a redirect source)', () => {
        const rules = [
            { source: '/a/', target: '/b/' },
            { source: '/b/', target: '/fi/about/' },
        ]
        const problems = checkRedirectsOutput(rules, servable)

        expect(problems.some((p) => p.includes('chain'))).toBe(true)
    })

    it('checks the root Function redirect to /fi/ and /sv/ in one hop', () => {
        const rules = rootRedirectRules()

        expect(rules).toEqual([
            { source: '/', target: '/fi/' },
            { source: '/', target: '/sv/' },
        ])
        expect(checkRedirectsOutput(rules, new Set(['/fi/', '/sv/']))).toEqual([])
        expect(checkRedirectsOutput(rules, new Set(['/fi/']))).toEqual([
            'dead-end: "/" -> "/sv/" resolves to no built page',
        ])
    })

    it('flags a rule that redirects to the root, since / is itself a redirect', () => {
        const problems = checkRedirectsOutput(
            [{ source: '/home/', target: '/' }, ...rootRedirectRules()],
            new Set(['/', '/fi/', '/sv/'])
        )

        expect(problems).toEqual(['chain: "/home/" -> "/", whose target is itself a redirect source'])
    })

    it('flags a dead-end (target resolves to no built page)', () => {
        const problems = checkRedirectsOutput([{ source: '/x/', target: '/fi/missing/' }], servable)

        expect(problems).toHaveLength(1)
        expect(problems[0]).toContain('dead-end')
    })
})

describe('extractPageLinks', () => {
    it('keeps root-relative and site-origin links and skips external, protocol-relative and /images/ ones', () => {
        const html = [
            '<a href="/fi/blog/1/a/">a</a>',
            '<a class="x" href="https://lavanti.fi/sv/media/">b</a>',
            '<a href="https://example.com/fi/">c</a>',
            '<a href="//cdn.example.com/x">d</a>',
            '<a href="mailto:lauri@example.com">e</a>',
            '<a download href="/images/kuva/w=3000">f</a>',
            '<link href="/fi/rss.xml">',
        ].join('')
        expect(extractPageLinks(html)).toEqual(['/fi/blog/1/a/', '/sv/media/'])
    })
})

describe('checkPageLinks', () => {
    const servable = new Set(['/fi/', '/fi/blog/80/kuka-omistaa/', '/fi/rss.xml'])
    const redirectSources = new Set(['/fi/blog/80/'])
    const functionRoutes = new Set(['/lahjoita/'])

    it('passes built pages, assets, fragments and Pages Function routes', () => {
        const links = ['/fi/', '/fi/blog/80/kuka-omistaa/#otsikko', '/fi/rss.xml', '/lahjoita']
        expect(checkPageLinks(links, servable, redirectSources, functionRoutes)).toEqual([])
    })

    it('flags a link to an unbuilt (scheduled) post once per page', () => {
        const links = ['/fi/blog/72/koodari-vastaan-kone/', '/fi/blog/72/koodari-vastaan-kone/']
        expect(checkPageLinks(links, servable, redirectSources, functionRoutes)).toEqual([
            'links a missing page "/fi/blog/72/koodari-vastaan-kone/"',
        ])
    })

    it('flags a link to a redirect source', () => {
        expect(checkPageLinks(['/fi/blog/80/'], servable, redirectSources, functionRoutes)[0]).toContain(
            'redirect source'
        )
    })
})

describe('collectFunctionRoutes', () => {
    it('maps the repo functions/ tree to routes, skipping dynamic segments', () => {
        const routes = collectFunctionRoutes(join(import.meta.dirname, '..', '..', 'functions'))
        expect(routes).toContain('/')
        expect(routes).toContain('/lahjoita/')
        expect(routes).toContain('/api/suosittele/stats/')
        expect([...routes].some((route) => route.includes('['))).toBe(false)
    })
})

describe('checkGoalsOutput', () => {
    const headers = goalsHeaderRules(false).join('\n')
    const servable = new Set(['/fi/tavoitteet/', '/fi/tavoitteet.md'])
    const sitemap = (path: string): string => `<urlset><url><loc>https://lavanti.fi${path}</loc></url></urlset>`

    it('accepts an unpublished section that is out of the sitemap and carries its header rules', () => {
        expect(checkGoalsOutput(servable, sitemap('/fi/laurista/'), headers, false)).toEqual([])
    })

    it('flags a goals URL in the sitemap while the section is unpublished', () => {
        expect(checkGoalsOutput(servable, sitemap('/fi/tavoitteet/'), headers, false)).toEqual([
            'sitemap lists "/fi/tavoitteet/" while GOALS_INDEXABLE is false',
        ])
        expect(checkGoalsOutput(servable, sitemap('/fi/tavoitteet/'), '', true)).toEqual([])
    })

    it('flags a missing noindex header rule', () => {
        const problems = checkGoalsOutput(servable, '', headers.replace('/fi/tavoitteet.pdf', '/fi/other.pdf'), false)

        expect(problems).toEqual(['_headers has no "X-Robots-Tag: noindex" rule for "/fi/tavoitteet.pdf"'])
    })

    it('flags a hub built without its Markdown file', () => {
        expect(checkGoalsOutput(new Set(['/sv/mal/']), '', headers, false)).toEqual([
            '/sv/mal/ is built but /sv/mal.md is not',
        ])
    })
})
