import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { goalsHeaderRules } from '../../src/lib/goalsRoutes'
import {
    checkGoalsOutput,
    checkLlmsTxt,
    checkPageLinks,
    checkRedirectsOutput,
    collectFunctionRoutes,
    collectServable,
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

    it('keeps a malformed percent escape as written, so the link is reported instead of crashing the crawl', () => {
        expect(normalizePath('/fi/100%/')).toBe('/fi/100%/')
    })
})

describe('collectServable', () => {
    it.each(['', '/'])('maps index.html to its directory and keeps other files (dist path suffix "%s")', (suffix) => {
        const dist = mkdtempSync(join(tmpdir(), 'dist-servable-'))
        try {
            mkdirSync(join(dist, 'fi'))
            for (const file of ['fi/index.html', 'fi/rss.xml', '404.html']) writeFileSync(join(dist, file), '')

            const { pages, servable } = collectServable(`${dist}${suffix}`)
            expect(pages).toEqual(new Set(['/fi/', '/404.html']))
            expect(servable).toEqual(new Set(['/fi/', '/fi/index.html', '/fi/rss.xml', '/404.html']))
        } finally {
            rmSync(dist, { force: true, recursive: true })
        }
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
    it('resolves local links relative to llms.txt and ignores external ones', () => {
        const md = [
            '- [Home](https://lavanti.fi/fi/)',
            '- [About](/fi/about/)',
            '- [Blog](fi/about/../blog/)',
            '- [External](https://example.com/x/)',
            '- [CDN](//cdn.example.com/file.pdf)',
            '- [Mastodon](https://mastodon.social/@laurilavanti)',
        ].join('\n')

        expect(extractLlmsLinks(md)).toEqual(['/fi/', '/fi/about/', '/fi/blog/'])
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
    it('keeps internal anchors but skips external links, other schemes and Cloudflare Images', () => {
        const html = [
            '<a href="/fi/blog/1/a/">a</a>',
            '<a class="x" href="https://lavanti.fi/sv/media/">b</a>',
            '<a href="https://example.com/fi/">c</a>',
            '<a href="//cdn.example.com/x">d</a>',
            '<a href="mailto:lauri@example.com">e</a>',
            '<a download href="/images/kuva/w=3000">f</a>',
            '<a href="../images/kuva/w=3000">g</a>',
            '<a href="tel:+123">h</a>',
            '<a data-href="/not-a-link/">i</a>',
            '<link href="/fi/rss.xml">',
        ].join('')
        expect(extractPageLinks(html, '/fi/').links).toEqual(['/fi/blog/1/a/', '/sv/media/'])
    })

    it('does not treat example markup or unrelated attributes as links or targets', () => {
        const html = [
            '<!-- <a href="/gone/" id="gone"> -->',
            '<script>const sample = `<a href="#missing">`</script>',
            '<input name="field" data-id="field">',
            `<a title="example href='/wrong/'" href="#right">link</a>`,
            '<h2 id=right>Heading</h2>',
        ].join('')

        expect(extractPageLinks(html, '/fi/')).toEqual({ links: ['/fi/#right'], targets: new Set(['right']) })
    })

    it('resolves fragments, queries and relative paths against the document, not the site root', () => {
        const html = [
            '<a href="#main">skip</a>',
            '<a href="?a=1&amp;b=2#team">team</a>',
            "<a href='../blog/./1/../'>posts</a>",
            '<a href="contact">contact</a>',
            '<a href="https://lavanti.fi/fi/about/../rss.xml">feed</a>',
        ].join('')

        expect(extractPageLinks(html, '/fi/about/').links).toEqual([
            '/fi/about/#main',
            '/fi/about/?a=1&b=2#team',
            '/fi/blog/',
            '/fi/about/contact',
            '/fi/rss.xml',
        ])
    })
})

describe('checkPageLinks', () => {
    const post = '/fi/blog/80/kuka-omistaa/'
    const servable = new Set(['/fi/', '/fi/blog/1/', post, '/fi/rss.xml', '/fi/file.pdf'])
    const redirectSources = new Set(['/', '/fi/blog/1/', '/fi/blog/80/'])
    const functionRoutes = new Set(['/', '/lahjoita/'])
    const documents = new Map([
        ['/fi/', extractPageLinks('<main id="main"><a name="old"></a></main>', '/fi/')],
        [post, extractPageLinks(`<h2 id='pää&amp;asia'>Text</h2><div data-id="main">`, post)],
    ])
    const check = (links: string[]) => checkPageLinks(links, servable, redirectSources, functionRoutes, documents)

    it('checks decoded IDs on the destination document and accepts named anchors and the empty fragment', () => {
        const html = [
            '<a href="#main">main</a>',
            '<a href="#old">legacy</a>',
            '<a href="#">top</a>',
            '<a href="#top">top</a>',
            '<a href="#:~:text=hello">text</a>',
            '<a href="blog/80/kuka-omistaa?ref=1#p%C3%A4%C3%A4%26asia">heading</a>',
            '<a href="rss.xml">feed</a>',
            '<a href="file.pdf#page=2">page 2</a>',
            '<a href="/lahjoita?amount=10#form">donate</a>',
        ].join('')
        expect(check(extractPageLinks(html, '/fi/').links)).toEqual([])
    })

    it('reports missing local and cross-page fragments once, without matching another page or a data-id', () => {
        const html = [
            '<a href="#missing">here</a>',
            '<a href="#missing">again</a>',
            '<a href="blog/80/kuka-omistaa/#main">there</a>',
            '<a href="./gone/?ref=1#main">missing page</a>',
        ].join('')
        expect(check(extractPageLinks(html, '/fi/').links)).toEqual([
            'links a missing fragment "/fi/#missing"',
            'links a missing fragment "/fi/blog/80/kuka-omistaa/#main"',
            'links a missing page "/fi/gone/?ref=1#main"',
        ])
    })

    it('flags a link to an unbuilt (scheduled) post once per page', () => {
        const links = ['/fi/blog/72/koodari-vastaan-kone/', '/fi/blog/72/koodari-vastaan-kone/']
        expect(check(links)).toEqual(['links a missing page "/fi/blog/72/koodari-vastaan-kone/"'])
    })

    it('reports redirects before considering built stubs, Functions or fragments', () => {
        expect(check(['/fi/blog/80/', '/fi/blog/1?ref=2#missing', '/'])).toEqual([
            'links a redirect source "/fi/blog/80/" — link the canonical target instead',
            'links a redirect source "/fi/blog/1?ref=2#missing" — link the canonical target instead',
            'links a redirect source "/" — link the canonical target instead',
        ])
    })
})

it('crawls across HTML files and rejects an on-disk redirect stub in both HTML and llms.txt', () => {
    const dist = mkdtempSync(join(tmpdir(), 'dist-crawl-'))
    const write = (path: string, text: string) => {
        mkdirSync(dirname(join(dist, path)), { recursive: true })
        writeFileSync(join(dist, path), text)
    }
    const crawl = () =>
        spawnSync(process.execPath, ['--experimental-strip-types', join(import.meta.dirname, 'dist-crawl.ts'), dist], {
            encoding: 'utf8',
        })

    try {
        write('fi/index.html', '<a href="../sv/?lang=sv#r%C3%A4tt">SV</a>')
        write('sv/index.html', '<h2 id="rätt">SV</h2>')
        write('fi/blog/1/index.html', '<meta http-equiv="refresh" content="0;url=/fi/blog/1/post/">')
        write('fi/blog/1/post/index.html', '<main id="post"></main>')
        write('_redirects', '/fi/blog/1/ /fi/blog/1/post/ 301')
        write('_headers', goalsHeaderRules().join('\n'))
        write('llms.txt', '[Post](/fi/blog/1/post/)')
        const clean = crawl()
        expect(clean.status, clean.stderr).toBe(0)

        write('404.html', '<a href="fi/blog/1/">Post</a><a href="sv/index.html#missing">SV</a>')
        write('llms.txt', '[Post](https://lavanti.fi/fi/blog/1/)')
        const broken = crawl()
        expect(broken.status).toBe(1)
        expect(broken.stderr).toContain('llms.txt: links a redirect source "/fi/blog/1/"')
        expect(broken.stderr).toContain('/404.html: links a redirect source "/fi/blog/1/"')
        expect(broken.stderr).toContain('/404.html: links a missing fragment "/sv/index.html#missing"')
    } finally {
        rmSync(dist, { force: true, recursive: true })
    }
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
