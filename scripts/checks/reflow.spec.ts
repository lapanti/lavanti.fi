import type { Browser } from '@playwright/test'
import type { PreviewServer } from 'astro'

import { chromium } from '@playwright/test'
import { preview } from 'astro'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { sitemapPages } from './reflow'

// The unit-test job has no browser; the scheduled workflow runs the real one.
vi.mock('@playwright/test', () => ({ chromium: { launch: vi.fn() } }))
vi.mock('astro', () => ({ preview: vi.fn() }))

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

describe('reflow command', () => {
    const origin = 'http://127.0.0.1:4567'
    const close = vi.fn()
    const stop = vi.fn()
    type Outcome = { delta?: number; main?: number; status?: number; url?: string }
    type Handler = (route: object, request: object) => unknown

    async function run(outcomes: Record<string, Outcome | null>, onTestFinished: (fn: () => void) => void) {
        const root = mkdtempSync(join(tmpdir(), 'reflow-cli-'))
        const summary = join(root, 'summary.md')
        const cwd = process.cwd()
        const { argv, exitCode } = process
        onTestFinished(() => {
            process.chdir(cwd)
            process.argv = argv
            process.exitCode = exitCode
            vi.unstubAllEnvs()
            vi.restoreAllMocks()
            rmSync(root, { force: true, recursive: true })
        })
        mkdirSync(join(root, 'dist'))
        writeFileSync(
            join(root, 'dist', 'sitemap-index.xml'),
            '<sitemapindex><sitemap><loc>https://lavanti.fi/a.xml</loc></sitemap></sitemapindex>'
        )
        const urls = Object.keys(outcomes).map((path) => `<url><loc>https://lavanti.fi${path}</loc></url>`)
        writeFileSync(join(root, 'dist', 'a.xml'), `<urlset>${urls.join('')}</urlset>`)

        const handlers: Handler[] = []
        const newPage = async ({ viewport }: { viewport: { width: number } }) => {
            let current = ''
            const outcome = () => outcomes[new URL(current).pathname]

            return {
                context: () => ({ route: async (_glob: string, handler: Handler) => handlers.push(handler) }),
                // Deltas are given for 320px; 40px of it fits once the viewport is 360px wide.
                evaluate: async () => Math.max(0, (outcome()?.delta ?? 0) - (viewport.width - 320)),
                goto: async (url: string) => {
                    current = url
                    const status = outcome()?.status ?? 200

                    return outcome() && { ok: () => status < 400, status: () => status }
                },
                locator: () => ({ count: async () => outcome()?.main ?? 1 }),
                url: () => outcome()?.url ?? current,
            }
        }
        vi.mocked(chromium.launch).mockResolvedValue({ close, newPage } as unknown as Browser)
        vi.mocked(preview).mockResolvedValue({ port: 4567, stop } as unknown as PreviewServer)
        const log = vi.spyOn(console, 'log').mockReturnValue()
        vi.stubEnv('GITHUB_STEP_SUMMARY', summary)
        process.chdir(root)
        process.argv = [process.execPath, fileURLToPath(new URL('./reflow.ts', import.meta.url))]
        process.exitCode = undefined
        vi.resetModules()
        await import('./reflow')

        const report = readFileSync(summary, 'utf8').trim()
        expect(log.mock.calls.join('\n').trim()).toBe(report)

        return { exitCode: process.exitCode, handlers, report }
    }

    beforeEach(() => {
        close.mockClear()
        stop.mockClear()
    })

    it('fails and lists each URL, width and cause', async ({ onTestFinished }) => {
        const { exitCode, report } = await run(
            {
                '/en/blank/': { main: 0 },
                '/en/dead/': null,
                '/en/missing/': { status: 404 },
                '/en/moved/': { url: `${origin}/en/` },
                '/fi/gutter/': { delta: 1 },
                '/fi/narrow/': { delta: 2 },
                '/sv/wide/': { delta: 70 },
            },
            onTestFinished
        )
        const loadErrors = (width: number) => [
            `- https://lavanti.fi/en/blank/ at ${width}px: Error: Missing main content`,
            `- https://lavanti.fi/en/dead/ at ${width}px: Error: No response`,
            `- https://lavanti.fi/en/missing/ at ${width}px: Error: HTTP 404`,
            `- https://lavanti.fi/en/moved/ at ${width}px: Error: Redirected to ${origin}/en/`,
        ]
        expect(exitCode).toBe(1)
        expect(report.split('\n')).toEqual([
            'Sitemap reflow: 7 URLs at 320px and 360px, 11 failures.',
            '',
            ...loadErrors(320),
            '- https://lavanti.fi/fi/narrow/ at 320px: +2px horizontal overflow',
            '- https://lavanti.fi/sv/wide/ at 320px: +70px horizontal overflow',
            ...loadErrors(360),
            '- https://lavanti.fi/sv/wide/ at 360px: +30px horizontal overflow',
        ])
        expect(close).toHaveBeenCalledOnce()
        expect(stop).toHaveBeenCalledOnce()
    })

    it('passes clean pages and lets only GETs to its own preview through', async ({ onTestFinished }) => {
        const { exitCode, handlers, report } = await run({ '/fi/': {} }, onTestFinished)
        expect(exitCode).toBeUndefined()
        expect(report).toBe('Sitemap reflow: 1 URLs at 320px and 360px, 0 failures.')

        const verdict = (method: string, url: string) =>
            handlers.map((handler) =>
                handler({ abort: () => 'abort', continue: () => 'continue' }, { method: () => method, url: () => url })
            )
        expect(verdict('GET', `${origin}/fonts/a.woff2`)).toEqual(['continue', 'continue'])
        expect(verdict('POST', `${origin}/api/liity`)).toEqual(['abort', 'abort'])
        expect(verdict('GET', 'https://scripts.simpleanalyticscdn.com/latest.js')).toEqual(['abort', 'abort'])
    })
})
