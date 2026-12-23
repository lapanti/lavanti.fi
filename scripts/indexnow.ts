/**
 * indexnow.ts
 *
 * Submits the URLs a production deploy changed to IndexNow (Bing, Yandex, Seznam
 * and the search products built on their indexes). Two steps around the deploy:
 *
 *   plan   — before `pages deploy`: diffs the live sitemap against dist/ and
 *            writes the changed URLs (new, removed, or a different <lastmod>) as JSON.
 *   submit — after `pages deploy`: POSTs that list to the IndexNow API, so the
 *            crawler fetches the new content rather than the old.
 *
 * <lastmod> comes from updatedDate, so boilerplate-only changes (related posts,
 * footer) are not submitted. Neither step ever fails the deploy: a fetch or API
 * error is logged as a GitHub Actions warning and the exit code stays 0.
 *
 * Usage:
 *   node --experimental-strip-types scripts/indexnow.ts plan --dist dist --out <file>
 *   node --experimental-strip-types scripts/indexnow.ts submit --file <file>
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

export const SITE_ORIGIN = 'https://lavanti.fi'
/** Public by design: IndexNow verifies ownership by fetching /<key>.txt (public/). */
export const INDEXNOW_KEY = 'e083322b3e36a6fb7cb28d2b771e69cc'
const ENDPOINT = 'https://api.indexnow.org/indexnow'
export const SITEMAP_INDEX = 'sitemap-index.xml'
/** The protocol's per-request limit. */
const MAX_URLS_PER_REQUEST = 10_000

/** Sitemap <loc> → <lastmod> (empty string when the entry has none). */
export type SitemapEntries = Map<string, string>

interface IndexNowRequest {
    host: string
    key: string
    keyLocation: string
    urlList: string[]
}

type Log = (line: string) => void

export const decodeXml = (text: string): string =>
    text
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>')
        .replaceAll('&quot;', '"')
        .replaceAll('&apos;', "'")
        .replaceAll('&amp;', '&')

/** Child sitemap URLs listed in a sitemap index. */
export function parseSitemapIndex(xml: string): string[] {
    return [...xml.matchAll(/<sitemap>[\s\S]*?<loc>([^<]+)<\/loc>/g)].map((match) => decodeXml(match[1].trim()))
}

/** Keep each block with its location: the dist guard also needs duplicates and per-URL alternates. */
export function* sitemapUrls(xml: string) {
    for (const [block] of xml.matchAll(/<url>[\s\S]*?<\/url>/g)) {
        const loc = /<loc>([^<]+)<\/loc>/.exec(block)?.[1]

        yield { block, loc: loc && decodeXml(loc.trim()) }
    }
}

/** Every <url> entry of a urlset, keyed by <loc>. */
export function parseSitemapEntries(xml: string): SitemapEntries {
    const entries: SitemapEntries = new Map()
    for (const { block, loc } of sitemapUrls(xml)) {
        if (!loc) continue
        entries.set(loc, /<lastmod>([^<]+)<\/lastmod>/.exec(block)?.[1].trim() ?? '')
    }

    return entries
}

/** URLs that are new, removed, or carry a different <lastmod>; on this site only, sorted. */
export function changedUrls(live: SitemapEntries, built: SitemapEntries, origin: string = SITE_ORIGIN): string[] {
    const changed = new Set<string>()
    for (const [url, lastmod] of built) {
        if (live.get(url) !== lastmod) changed.add(url)
    }
    for (const url of live.keys()) {
        if (!built.has(url)) changed.add(url)
    }

    return [...changed].filter((url) => new URL(url).origin === origin).sort()
}

/** Request bodies for the IndexNow API, split at the per-request URL limit. */
export function buildRequests(
    urls: string[],
    origin: string = SITE_ORIGIN,
    key: string = INDEXNOW_KEY
): IndexNowRequest[] {
    const requests: IndexNowRequest[] = []
    for (let start = 0; start < urls.length; start += MAX_URLS_PER_REQUEST) {
        requests.push({
            host: new URL(origin).host,
            key,
            keyLocation: `${origin}/${key}.txt`,
            urlList: urls.slice(start, start + MAX_URLS_PER_REQUEST),
        })
    }

    return requests
}

/** Reads a sitemap index and its children through `read`, merging their entries. */
async function readSitemap(indexUrl: string, read: (url: string) => Promise<string>): Promise<SitemapEntries> {
    const entries: SitemapEntries = new Map()
    for (const child of parseSitemapIndex(await read(indexUrl))) {
        for (const [url, lastmod] of parseSitemapEntries(await read(new URL(child, indexUrl).href))) {
            entries.set(url, lastmod)
        }
    }

    return entries
}

const fetchText = async (url: string): Promise<string> => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)

    return res.text()
}

/** Maps a sitemap URL on the site to its file under dist/. */
const readDist =
    (distDir: string) =>
    async (url: string): Promise<string> =>
        readFileSync(join(distDir, new URL(url).pathname), 'utf8')

const warn: Log = (line) => console.log(`::warning title=IndexNow::${line}`)

interface PlanDeps {
    distDir: string
    fetch?: (url: string) => Promise<string>
    log?: Log
    origin?: string
    out: string
}

/** Writes the changed URLs to `out`; an unreachable live sitemap writes an empty list. */
export async function plan(deps: PlanDeps): Promise<string[]> {
    const log = deps.log ?? console.log
    const origin = deps.origin ?? SITE_ORIGIN
    const indexUrl = `${origin}/${SITEMAP_INDEX}`
    const built = await readSitemap(indexUrl, readDist(deps.distDir))
    let urls: string[] = []
    try {
        urls = changedUrls(await readSitemap(indexUrl, deps.fetch ?? fetchText), built, origin)
        log(`IndexNow plan: ${urls.length} changed of ${built.size} sitemap URLs`)
        for (const url of urls) log(`  ${url}`)
    } catch (error) {
        // Submitting the whole sitemap on every failed fetch would be noise to the API.
        ;(deps.log ?? warn)(`live sitemap unavailable, nothing will be submitted: ${String(error)}`)
    }
    writeFileSync(deps.out, `${JSON.stringify(urls, null, 4)}\n`)

    return urls
}

interface SubmitDeps {
    file: string
    log?: Log
    origin?: string
    post?: (body: IndexNowRequest) => Promise<{ status: number; text: string }>
}

const postRequest = async (body: IndexNowRequest): Promise<{ status: number; text: string }> => {
    const res = await fetch(ENDPOINT, {
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        method: 'POST',
    })

    return { status: res.status, text: await res.text() }
}

/** POSTs the planned URLs; returns true when every request was accepted (200/202). */
export async function submit(deps: SubmitDeps): Promise<boolean> {
    const log = deps.log ?? console.log
    const urls = JSON.parse(readFileSync(deps.file, 'utf8')) as string[]
    if (urls.length === 0) {
        log('IndexNow: nothing to submit')

        return true
    }
    let ok = true
    for (const body of buildRequests(urls, deps.origin)) {
        const { status, text } = await (deps.post ?? postRequest)(body)
        if (status === 200 || status === 202) {
            log(`IndexNow: submitted ${body.urlList.length} URLs (HTTP ${status})`)
        } else {
            ok = false
            ;(deps.log ?? warn)(`submission rejected: HTTP ${status} ${text.slice(0, 200)}`)
        }
    }

    return ok
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url)
if (isMain) {
    const { positionals, values } = parseArgs({
        allowPositionals: true,
        options: { dist: { type: 'string' }, file: { type: 'string' }, out: { type: 'string' } },
    })
    try {
        if (positionals[0] === 'plan' && values.dist && values.out) {
            await plan({ distDir: values.dist, out: values.out })
        } else if (positionals[0] === 'submit' && values.file) {
            await submit({ file: values.file })
        } else {
            console.error('Usage: indexnow.ts plan --dist <dir> --out <file> | submit --file <file>')
            process.exitCode = 2
        }
    } catch (error) {
        warn(`${positionals[0] ?? 'run'} failed: ${String(error)}`)
    }
}
