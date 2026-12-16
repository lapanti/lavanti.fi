/**
 * goals-pdf.ts
 *
 * Post-build step: prints the goals full-text page of every language that has one into
 * a PDF inside the build output, e.g. dist/fi/tavoitteet.pdf, which the hub links to
 * (.agents/specs/goals/spec.md). Serves dist/ from a local static server and drives the
 * Playwright Chromium that the e2e suite already uses, so the PDF is the page's own print
 * stylesheet and no PDF library is needed.
 *
 * The file is a tagged PDF with a heading outline. It makes no PDF/UA claim: nothing
 * here validates against the standard.
 *
 * Run after `npm run build`: npm run goals:pdf [-- <dist dir>]
 * Needs Playwright's Chromium (`npx playwright install chromium`), or GOALS_PDF_CHROME
 * pointing at a Chromium or Chrome binary already on the machine.
 * Exit 0 = every expected PDF written (or no language has a full-text page yet).
 * Exit 1 = a page failed to load or print.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { extname, join, relative, sep } from 'node:path'
import process from 'node:process'

/* eslint-disable import-x/extensions -- node --experimental-strip-types needs explicit extensions */
import { GOALS_SEGMENTS, goalsAllPath, goalsPdfPath } from '../src/lib/goalsRoutes.ts'
/* eslint-enable import-x/extensions */

type Lang = keyof typeof GOALS_SEGMENTS

const MIME: Record<string, string> = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
}

export const contentType = (file: string): string => MIME[extname(file).toLowerCase()] ?? 'application/octet-stream'

/**
 * Every file of the build output by the URL path it is served at. An index.html also
 * answers at its directory's path with the trailing slash. The server only ever opens a
 * path from this listing, so a request cannot name a file: it can only pick one.
 */
export function servableFiles(distDir: string): Map<string, string> {
    const files = new Map<string, string>()
    for (const entry of readdirSync(distDir, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile()) continue
        const file = join(entry.parentPath, entry.name)
        const urlPath = `/${relative(distDir, file).split(sep).join('/')}`
        files.set(urlPath, file)
        if (entry.name === 'index.html') files.set(urlPath.slice(0, -entry.name.length), file)
    }

    return files
}

/**
 * The file a request path picks from the listing, or undefined when it matches none: a
 * missing file, a directory without its slash, a path with `..` in it, a broken escape.
 */
export function resolveFile(files: ReadonlyMap<string, string>, urlPath: string): string | undefined {
    try {
        return files.get(decodeURIComponent(urlPath.split(/[?#]/)[0]))
    } catch {
        return undefined
    }
}

export interface PdfTarget {
    lang: Lang
    /** URL path of the full-text page, the print source. */
    page: string
    /** URL path of the PDF, which is also its place under the build output. */
    pdf: string
}

/** One target per language whose full-text page is in the build output. */
export const pdfTargets = (distDir: string): PdfTarget[] =>
    (Object.keys(GOALS_SEGMENTS) as Lang[])
        .toSorted()
        .map((lang) => ({ lang, page: goalsAllPath(lang), pdf: goalsPdfPath(lang) }))
        .filter((target) => existsSync(join(distDir, target.page, 'index.html')))

/** Footer of every PDF page: where the text lives and the page number. Chromium fills the two classes in. */
export const footerTemplate = (address: string): string =>
    `<div style="color:#4A4E45;display:flex;font-family:sans-serif;font-size:8px;justify-content:space-between;padding:0 16mm;width:100%">` +
    `<span>${address}</span><span><span class="pageNumber"></span>/<span class="totalPages"></span></span></div>`

const serve = (distDir: string): Promise<Server> =>
    new Promise((resolve, reject) => {
        const files = servableFiles(distDir)
        const server = createServer((request, response) => {
            const file = resolveFile(files, request.url ?? '/')
            if (!file) {
                response.writeHead(404).end()

                return
            }
            response.writeHead(200, { 'Content-Type': contentType(file) }).end(readFileSync(file))
        })
        server.once('error', reject)
        // Port 0: any free port, so a running dev or preview server is never in the way.
        server.listen(0, '127.0.0.1', () => resolve(server))
    })

async function main(distDir: string): Promise<number> {
    const targets = pdfTargets(distDir)
    if (targets.length === 0) {
        console.log(`[goals-pdf] no goals full-text page under "${distDir}", nothing to print`)

        return 0
    }

    const { chromium } = await import('@playwright/test')
    const server = await serve(distDir)
    const address = server.address()
    const origin = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
    // GOALS_PDF_CHROME: a Chromium or Chrome binary to use instead of Playwright's own download.
    const browser = await chromium.launch({ executablePath: process.env.GOALS_PDF_CHROME || undefined })
    let failed = 0

    try {
        for (const target of targets) {
            const page = await browser.newPage()
            // The build output is self-contained for print; analytics and remote images are not needed.
            await page.route(
                (url) => url.origin !== origin,
                (route) => route.abort()
            )
            const response = await page.goto(origin + target.page, { waitUntil: 'load' })
            if (!response?.ok()) {
                console.error(`[goals-pdf] ${target.page}: HTTP ${response?.status() ?? 'no response'}`)
                failed += 1
                await page.close()
                continue
            }
            await page.emulateMedia({ media: 'print' })
            await page.evaluate(() => document.fonts.ready)
            await page.pdf({
                displayHeaderFooter: true,
                footerTemplate: footerTemplate(`lavanti.fi${target.page}`),
                format: 'A4',
                headerTemplate: '<span></span>',
                margin: { bottom: '20mm', left: '16mm', right: '16mm', top: '18mm' },
                outline: true,
                path: join(distDir, target.pdf),
                tagged: true,
            })
            await page.close()
            console.log(`[goals-pdf] wrote ${join(distDir, target.pdf)}`)
        }
    } finally {
        await browser.close()
        server.close()
    }

    return failed > 0 ? 1 : 0
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(sep).join('/'))

if (isMain) {
    main(process.argv[2] ?? 'dist').then(
        (code) => process.exit(code),
        (error: unknown) => {
            console.error(`[goals-pdf] ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`)
            process.exit(1)
        }
    )
}
