import type { Browser, ViewportSize } from '@playwright/test'

import { chromium } from '@playwright/test'
import { preview } from 'astro'
import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/* eslint-disable import-x/extensions -- node --experimental-strip-types needs explicit extensions */
import { horizontalOverflow, OVERFLOW_TOLERANCE } from '../../tests/e2e/helpers/horizontalOverflow.ts'
import { parseSitemapEntries, parseSitemapIndex, SITE_ORIGIN } from '../indexnow.ts'
/* eslint-enable import-x/extensions */

const viewports = [
    { height: 568, width: 320 },
    { height: 780, width: 360 },
]

function siteUrl(loc: string): URL {
    const url = new URL(loc, SITE_ORIGIN)
    if (url.origin !== SITE_ORIGIN) throw new Error(`Unexpected sitemap origin: ${loc}`)

    return url
}

export function sitemapPages(distDir: string): URL[] {
    const index = join(distDir, 'sitemap-index.xml')
    const children = parseSitemapIndex(readFileSync(index, 'utf8'))
    if (!children.length) throw new Error(`${index}: no child sitemaps`)

    const pages = new Set<string>()
    for (const child of children) {
        const file = join(distDir, siteUrl(child).pathname)
        const entries = parseSitemapEntries(readFileSync(file, 'utf8'))
        if (!entries.size) throw new Error(`${file}: no page URLs`)
        for (const url of entries.keys()) pages.add(url)
    }

    return Array.from(pages, siteUrl)
}

async function checkViewport(browser: Browser, origin: string, urls: URL[], viewport: ViewportSize): Promise<string[]> {
    const page = await browser.newPage({ serviceWorkers: 'block', viewport })
    await page
        .context()
        .route('**/*', (route, request) =>
            request.method() === 'GET' && new URL(request.url()).origin === origin ? route.continue() : route.abort()
        )

    const failures: string[] = []
    for (const url of urls) {
        const target = `${origin}${url.pathname}${url.search}`
        const label = `- ${url.href} at ${viewport.width}px`
        try {
            const response = await page.goto(target)
            if (!response?.ok()) throw new Error(response ? `HTTP ${response.status()}` : 'No response')
            if (page.url() !== target) throw new Error(`Redirected to ${page.url()}`)
            if (!(await page.locator('main').count())) throw new Error('Missing main content')

            const delta = await horizontalOverflow(page)
            if (delta > OVERFLOW_TOLERANCE) failures.push(`${label}: +${delta}px horizontal overflow`)
        } catch (error) {
            failures.push(`${label}: ${String(error)}`)
        }
    }

    return failures
}

async function sweep(origin: string, urls: URL[]): Promise<string[]> {
    const browser = await chromium.launch()
    try {
        const results = await Promise.all(viewports.map((viewport) => checkViewport(browser, origin, urls, viewport)))

        return results.flat()
    } finally {
        await browser.close()
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const urls = sitemapPages('dist')
    const host = '127.0.0.1'
    const server = await preview({ logLevel: 'error', server: { host, port: 0 } })
    try {
        const failures = await sweep(`http://${host}:${server.port}`, urls)
        const widths = viewports.map(({ width }) => `${width}px`).join(' and ')
        const report = [
            `Sitemap reflow: ${urls.length} URLs at ${widths}, ${failures.length} failures.`,
            '',
            ...failures,
        ].join('\n')
        console.log(report)
        if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`)
        if (failures.length) process.exitCode = 1
    } finally {
        await server.stop()
    }
}
