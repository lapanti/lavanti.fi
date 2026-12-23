import type { Lang } from '../../src/content/nav'

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { checkSitemap, readSitemaps } from './dist-sitemap'

const SITE = 'https://lavanti.fi'
const home = { en: '/en/', fi: '/fi/', sv: '/sv/' }
const about = { en: '/en/about/', fi: '/fi/laurista/', sv: '/sv/om-lauri/' }
const post = { en: '/en/blog/1/school/', fi: '/fi/blog/1/koulu/', sv: '/sv/blog/1/skolan-i-kyrkslätt/' }
const issue = { en: '/en/newsletter/1/work/', fi: '/fi/uutiskirje/1/tyo/', sv: '/sv/nyhetsbrev/1/arbete/' }
type Group = Record<Lang, string>

const urlset = (entries: string[]) => `<urlset xmlns:xhtml="http://www.w3.org/1999/xhtml">${entries.join('')}</urlset>`

function fixture(...groups: Group[]) {
    const pages = new Map<string, string>()
    const entries = new Map<string, string>()
    const set = (path: string, group: Group, fallback = group.fi) => {
        const links = Object.entries({ ...group, 'x-default': fallback })
        const html = links.map(
            ([lang, url]) => `<link href="${SITE}${encodeURI(url)}" hreflang="${lang}" rel="alternate">`
        )
        const xml = links
            .reverse()
            .map(([lang, url]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${SITE}${url}"/>`)
        pages.set(
            path,
            `<link rel="canonical" href="${SITE}${encodeURI(path)}">${html.join('')}<link rel="alternate" type="application/rss+xml" href="/fi/rss.xml">`
        )
        entries.set(path, `<url><loc>${SITE}${path}</loc>${xml.join('')}</url>`)
    }
    for (const group of groups) for (const path of Object.values(group)) set(path, group)
    const check = (redirects = '') =>
        checkSitemap(pages, redirects, [{ path: '/sitemap-0.xml', xml: urlset([...entries.values()]) }]).problems

    return { check, entries, pages, set }
}

describe('built translations and sitemap', () => {
    it('follows only indexed files and matches localized UTF-8 paths in any link order', ({ onTestFinished }) => {
        const dir = mkdtempSync(join(tmpdir(), 'dist-sitemap-'))
        onTestFinished(() => rmSync(dir, { force: true, recursive: true }))
        const { entries, pages } = fixture(home, about, post, issue)
        const urls = [...entries.values()]
        writeFileSync(
            join(dir, 'sitemap-index.xml'),
            `<sitemapindex><sitemap><loc>${SITE}/one.xml</loc></sitemap><sitemap><loc>${SITE}/two.xml</loc></sitemap></sitemapindex>`
        )
        writeFileSync(join(dir, 'one.xml'), urlset(urls.slice(0, 4)))
        writeFileSync(join(dir, 'two.xml'), urlset(urls.slice(4)))
        writeFileSync(join(dir, 'sitemap-0.xml'), urlset([`<url><loc>${SITE}/en/stale/</loc></url>`]))

        expect(checkSitemap(pages, '', readSitemaps(dir))).toEqual({ groups: 4, pages: 12, problems: [] })
    })

    it('rejects a real but unrelated translation even when the sitemap copies the mistake', () => {
        const { check, set } = fixture(home, about)
        set(home.fi, { ...home, en: about.en })

        expect(check()).toContain('/fi/: hreflang en → /en/about/ is not reciprocal: fi points to "/fi/laurista/"')
    })

    it('does not accept an alternate whose canonical points elsewhere', () => {
        const { check, pages } = fixture(home, about)
        pages.set(home.en, pages.get(home.en)!.replace(`${SITE}/en/`, `${SITE}/en/about/`))

        expect(check()).toContain('/fi/: hreflang en → /en/ is not a canonical indexable page')
    })

    it('rejects pairs that link back but disagree on the third translation', () => {
        const { check, set } = fixture(home, about)
        set(home.fi, { ...home, en: about.en })
        set(about.en, { ...about, fi: home.fi })
        set(about.fi, { ...about, en: home.en })
        set(home.en, { ...home, fi: about.fi })

        expect(check()).toContainEqual(expect.stringContaining('inconsistent alternates'))
    })

    it.each([
        { field: 'post ID', group: { ...post, en: '/en/blog/2/school/' } },
        { field: 'newsletter ID', group: { ...issue, sv: '/sv/nyhetsbrev/2/arbete/' } },
        { field: 'collection with the same ID', group: { ...post, en: issue.en } },
    ])('rejects a reciprocal cluster that changes $field', ({ group }) => {
        expect(fixture(group).check()).toContainEqual(expect.stringContaining('changes article collection or ID'))
    })

    it('requires the correct language, the canonical self-link and the Finnish default', () => {
        const { check, set } = fixture(home, about)
        set(home.en, { ...home, en: home.sv, sv: home.en })
        set(about.sv, about, about.en)

        const problems = check()
        expect(problems).toContain('/en/: hreflang en must point to itself')
        expect(problems).toContain('/en/: hreflang en → /sv/ has the wrong locale')
        expect(problems).toContain('/sv/om-lauri/: x-default must match fi')
    })

    it('catches sitemap-only drift and duplicate languages instead of comparing targets as a set', () => {
        const { check, entries } = fixture(home, about)
        entries.set(
            home.fi,
            entries.get(home.fi)!.replace('href="https://lavanti.fi/en/"', `href="${SITE}${about.en}"`)
        )
        entries.set(home.sv, entries.get(home.sv)!.replace('hreflang="x-default"', 'hreflang="fi"'))

        const problems = check()
        expect(problems).toContain('/sitemap-0.xml: /fi/ hreflang differs from HTML (en: "/en/about/" vs "/en/")')
        expect(problems).toContainEqual(expect.stringContaining('/sv/ hreflang differs from HTML (x-default'))
    })

    it('skips redirects, noindex and not-found pages, but rejects links and sitemap entries targeting them', () => {
        const { check, entries, pages, set } = fixture(home)
        const redirects = '/en/old /en/ 301'
        pages.set('/', '')
        pages.set('/en/old/', '')
        pages.set('/sv/404/', '')
        pages.set('/fi/blog/1/', '<meta http-equiv="refresh" content="0;url=/fi/">')
        pages.set('/en/thanks/', '<meta content="noindex, nofollow" name="robots">')
        expect(check(redirects)).toEqual([])

        set(home.fi, { ...home, en: '/en/thanks/' })
        entries.set(home.sv, entries.get(home.sv)!.replace(`${SITE}/sv/`, `${SITE}/en/old/`))
        const problems = check(redirects)
        expect(problems).toContain('/fi/: hreflang en → /en/thanks/ is not a canonical indexable page')
        expect(problems).toContain('/sitemap-0.xml: /en/old/ is not a canonical indexable page')
        expect(problems).toContain('/sv/: missing from sitemap')
    })

    it('rejects duplicate URLs and sitemap-only scheduled articles', () => {
        const { entries, pages } = fixture(post)
        const en = entries.get(post.en)!
        const problems = checkSitemap(pages, '', [
            { path: '/a.xml', xml: urlset([...entries.values()]) },
            { path: '/b.xml', xml: urlset([en, en.replace(post.en, '/en/blog/99/future/')]) },
        ]).problems

        expect(problems).toContain('/b.xml: duplicate sitemap URL /en/blog/1/school/')
        expect(problems).toContain('/b.xml: /en/blog/99/future/ is not a canonical indexable page')
    })

    it.each(['https://other.example/fi/', `${SITE}/fi/?a=1`, `${SITE}/fi/#section`])(
        'does not collapse %s into the canonical URL',
        (url) => {
            const { check, entries } = fixture(home)
            entries.set(home.fi, entries.get(home.fi)!.replace(`${SITE}/fi/`, url))

            expect(check()).toContain(`/sitemap-0.xml: missing or invalid <loc> "${url}"`)
        }
    )
})
