import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import {
    buildRequests,
    changedUrls,
    INDEXNOW_KEY,
    parseSitemapEntries,
    parseSitemapIndex,
    plan,
    SITE_ORIGIN,
    submit,
} from './indexnow'

const index = (...children: string[]): string =>
    `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${children
        .map((loc) => `<sitemap><loc>${loc}</loc><lastmod>2026-12-10T00:00:00.000Z</lastmod></sitemap>`)
        .join('')}</sitemapindex>`

const urlset = (entries: Record<string, string | undefined>): string =>
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Object.entries(
        entries
    )
        .map(
            ([loc, lastmod]) =>
                `<url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}<xhtml:link rel="alternate" hreflang="fi" href="${loc}"/></url>`
        )
        .join('')}</urlset>`

describe('parseSitemapIndex', () => {
    it('lists the child sitemaps, not their lastmod', () => {
        expect(
            parseSitemapIndex(index('https://lavanti.fi/sitemap-0.xml', 'https://lavanti.fi/sitemap-1.xml'))
        ).toEqual(['https://lavanti.fi/sitemap-0.xml', 'https://lavanti.fi/sitemap-1.xml'])
    })
})

describe('parseSitemapEntries', () => {
    it('maps loc to lastmod, empty when absent, and ignores hreflang hrefs', () => {
        const entries = parseSitemapEntries(
            urlset({
                'https://lavanti.fi/fi/': '2026-12-09T00:00:00.000Z',
                'https://lavanti.fi/fi/a/?x=1&amp;y=2': undefined,
            })
        )
        expect([...entries]).toEqual([
            ['https://lavanti.fi/fi/', '2026-12-09T00:00:00.000Z'],
            ['https://lavanti.fi/fi/a/?x=1&y=2', ''],
        ])
    })
})

describe('changedUrls', () => {
    const live = new Map([
        ['https://lavanti.fi/fi/same/', '2026-01-01'],
        ['https://lavanti.fi/fi/edited/', '2026-01-01'],
        ['https://lavanti.fi/fi/removed/', '2026-01-01'],
        ['https://lavanti.fi/fi/undated/', ''],
    ])
    const built = new Map([
        ['https://lavanti.fi/fi/same/', '2026-01-01'],
        ['https://lavanti.fi/fi/edited/', '2026-12-10'],
        ['https://lavanti.fi/fi/new/', '2026-12-10'],
        ['https://lavanti.fi/fi/undated/', ''],
        ['https://elsewhere.example/', '2026-12-10'],
    ])

    it('returns new, edited and removed URLs on the site, sorted', () => {
        expect(changedUrls(live, built)).toEqual([
            'https://lavanti.fi/fi/edited/',
            'https://lavanti.fi/fi/new/',
            'https://lavanti.fi/fi/removed/',
        ])
    })

    it('returns nothing when the sitemaps match', () => {
        expect(changedUrls(live, new Map(live))).toEqual([])
    })
})

describe('buildRequests', () => {
    it('names the host and the key file served from public/', () => {
        expect(buildRequests(['https://lavanti.fi/fi/'])).toEqual([
            {
                host: 'lavanti.fi',
                key: INDEXNOW_KEY,
                keyLocation: `https://lavanti.fi/${INDEXNOW_KEY}.txt`,
                urlList: ['https://lavanti.fi/fi/'],
            },
        ])
    })

    it('splits at 10 000 URLs per request', () => {
        const urls = Array.from({ length: 10_001 }, (_, i) => `https://lavanti.fi/${i}/`)
        expect(buildRequests(urls).map((r) => r.urlList.length)).toEqual([10_000, 1])
    })

    it('returns no request for no URLs', () => {
        expect(buildRequests([])).toEqual([])
    })
})

describe('key file', () => {
    it('is served from public/ with the key as its only content', () => {
        const path = join(import.meta.dirname, '..', 'public', `${INDEXNOW_KEY}.txt`)
        expect(existsSync(path)).toBe(true)
        expect(readFileSync(path, 'utf8')).toBe(INDEXNOW_KEY)
    })
})

describe('plan and submit', () => {
    const dir = mkdtempSync(join(tmpdir(), 'indexnow-'))
    afterAll(() => rmSync(dir, { force: true, recursive: true }))
    writeFileSync(join(dir, 'sitemap-index.xml'), index(`${SITE_ORIGIN}/sitemap-0.xml`))
    writeFileSync(
        join(dir, 'sitemap-0.xml'),
        urlset({ [`${SITE_ORIGIN}/fi/`]: '2026-12-10', [`${SITE_ORIGIN}/fi/new/`]: '2026-12-10' })
    )
    const liveFetch = async (url: string): Promise<string> =>
        url.endsWith('sitemap-index.xml')
            ? index(`${SITE_ORIGIN}/sitemap-0.xml`)
            : urlset({ [`${SITE_ORIGIN}/fi/`]: '2026-12-10' })
    const lines: string[] = []
    const log = (line: string): void => void lines.push(line)

    it('plans the URLs missing from the live sitemap', async () => {
        const out = join(dir, 'plan.json')
        expect(await plan({ distDir: dir, fetch: liveFetch, log, out })).toEqual([`${SITE_ORIGIN}/fi/new/`])
        expect(JSON.parse(readFileSync(out, 'utf8'))).toEqual([`${SITE_ORIGIN}/fi/new/`])
    })

    it('plans nothing when the live sitemap cannot be fetched', async () => {
        const out = join(dir, 'empty.json')
        const failing = async (): Promise<string> => Promise.reject(new Error('HTTP 503'))
        expect(await plan({ distDir: dir, fetch: failing, log, out })).toEqual([])
        expect(JSON.parse(readFileSync(out, 'utf8'))).toEqual([])
        expect(lines.at(-1)).toContain('HTTP 503')
    })

    it('posts the planned URLs and reports acceptance', async () => {
        const bodies: unknown[] = []
        const post = async (body: unknown): Promise<{ status: number; text: string }> => {
            bodies.push(body)

            return { status: 202, text: '' }
        }
        expect(await submit({ file: join(dir, 'plan.json'), log, post })).toBe(true)
        expect(bodies).toEqual(buildRequests([`${SITE_ORIGIN}/fi/new/`]))
    })

    it('reports a rejected submission without throwing', async () => {
        const post = async (): Promise<{ status: number; text: string }> => ({ status: 403, text: 'Key not valid' })
        expect(await submit({ file: join(dir, 'plan.json'), log, post })).toBe(false)
        expect(lines.at(-1)).toContain('HTTP 403 Key not valid')
    })

    it('posts nothing for an empty plan', async () => {
        const post = async (): Promise<never> => Promise.reject(new Error('must not post'))
        expect(await submit({ file: join(dir, 'empty.json'), log, post })).toBe(true)
    })
})
