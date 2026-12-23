import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { sitemapPages } from './reflow'

describe('sitemapPages', () => {
    const dist = mkdtempSync(join(tmpdir(), 'reflow-'))
    afterAll(() => rmSync(dist, { force: true, recursive: true }))
    const write = (file: string, xml: string) => writeFileSync(join(dist, file), xml)

    beforeEach(() => {
        write(
            'sitemap-index.xml',
            `<sitemapindex>
                <sitemap><loc>https://lavanti.fi/first.xml</loc></sitemap>
                <sitemap><loc>https://lavanti.fi/second.xml</loc></sitemap>
            </sitemapindex>`
        )
        write('first.xml', '<urlset><url><loc>https://lavanti.fi/fi/</loc></url></urlset>')
    })

    it('checks each URL across all children once and preserves encoded slugs', () => {
        write(
            'second.xml',
            `<urlset>
                <url><loc>https://lavanti.fi/fi/</loc></url>
                <url><loc>https://lavanti.fi/en/</loc></url>
                <url><loc>https://lavanti.fi/sv/kyrksl%C3%A4tt/</loc></url>
            </urlset>`
        )
        expect(sitemapPages(dist).map((url) => url.pathname)).toEqual(['/fi/', '/en/', '/sv/kyrksl%C3%A4tt/'])
    })

    it('rejects an empty child even if other pages exist, and an empty index', () => {
        write('second.xml', '<urlset/>')
        expect(() => sitemapPages(dist)).toThrow('second.xml: no page URLs')
        write('sitemap-index.xml', '<sitemapindex/>')
        expect(() => sitemapPages(dist)).toThrow('no child sitemaps')
    })

    it('does not silently substitute a local page for an off-site URL', () => {
        write('second.xml', '<urlset><url><loc>https://example.org/en/</loc></url></urlset>')
        expect(() => sitemapPages(dist)).toThrow('Unexpected sitemap origin')
    })
})
