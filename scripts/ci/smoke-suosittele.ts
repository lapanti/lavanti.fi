/**
 * smoke-suosittele.ts
 *
 * Posts a real multipart JPEG to POST /api/suosittele on a fresh deployment and checks that the
 * photo got past `parseSubmission`. Catches a Pages compatibility setting that makes Workers parse
 * file fields as strings (flag `formdata_parser_supports_files`), which unit tests under Node
 * cannot reproduce.
 *
 * The post carries no Turnstile token, so nothing is ever stored:
 *   - production stops at Turnstile → `virhe=varmistus`
 *   - preview has no DB or TURNSTILE_SECRET → `virhe=palvelu`
 * Either means the photo parsed. `virhe=photo` (or anything else) fails the run.
 * Only this tokenless probe can be repeated, never a visitor's submission.
 *
 * Usage: node --experimental-strip-types scripts/ci/smoke-suosittele.ts <deployment-url>
 * Imports nothing but Node built-ins, so it runs without `npm ci`.
 */

import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

/** JPEG magic bytes; `sniffPhotoType` reads only the first 12. */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9])

const MAX_ATTEMPTS = 5
// A fresh deployment can return 404. Never retry a redirect, including a photo rejection.
const TRANSIENT_HTTP = new Set([404, 408, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524])
const TRANSIENT_NETWORK = new Set(['EAI_AGAIN', 'ECONNRESET', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET'])

const smokeForm = (): FormData => {
    const form = new FormData()
    form.append('name', 'CI-savutesti')
    form.append('title_fi', 'Savutesti')
    form.append('recommendation', 'Automaattinen tarkistus, ei tallenneta mihinkään.')
    form.append('consent', 'yes')
    form.append('website', '')
    form.append('photo', new File([JPEG], 'savutesti.jpg', { type: 'image/jpeg' }))

    return form
}

type Verdict = { message: string; outcome: 'fail' | 'pass' | 'retry' }

const verdict = (res: Response, url: URL): Verdict => {
    if (res.status !== 303) {
        const ray = res.headers.get('cf-ray')?.slice(0, 64)

        return {
            message: `expected a 303 redirect, got ${res.status}${ray ? ` (cf-ray: ${ray})` : ''}`,
            outcome: TRANSIENT_HTTP.has(res.status) ? 'retry' : 'fail',
        }
    }
    const location = res.headers.get('location')
    if (!location) return { message: '303 without Location', outcome: 'fail' }
    const target = URL.parse(location, url)
    if (['palvelu', 'varmistus'].some((code) => target?.href === `${url.origin}/fi/suosittele/?virhe=${code}#lomake`)) {
        return { message: `photo parsed (${location})`, outcome: 'pass' }
    }
    if (target?.searchParams.get('virhe') === 'photo') {
        return {
            message:
                'virhe=photo: the deployment rejects a valid JPEG; check compatibility flag formdata_parser_supports_files',
            outcome: 'fail',
        }
    }

    return { message: 'unexpected redirect: expected the form with virhe=palvelu or virhe=varmistus', outcome: 'fail' }
}

const transientNetworkCode = (error: unknown) => {
    const cause = error instanceof Error ? error.cause : null
    const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined

    return typeof code === 'string' && TRANSIENT_NETWORK.has(code) ? code : null
}

const probe = async (url: URL, fetchImpl: typeof fetch): Promise<Verdict> => {
    let res: Response
    try {
        res = await fetchImpl(url, {
            body: smokeForm(),
            method: 'POST',
            redirect: 'manual',
            signal: AbortSignal.timeout(10_000),
        })
    } catch (error) {
        if (error instanceof Error && error.name === 'TimeoutError') {
            return { message: 'request timed out', outcome: 'retry' }
        }
        const code = transientNetworkCode(error)
        if (!code) throw error

        return { message: `fetch failed (${code})`, outcome: 'retry' }
    }

    // Status and Location are conclusive even if the connection resets after the headers.
    const result = verdict(res, url)
    try {
        await res.body?.cancel()
    } catch (error) {
        const reason =
            transientNetworkCode(error) ?? (error instanceof Error ? error.name.slice(0, 64) : 'unknown error')

        return { ...result, message: `${result.message}; body cleanup failed (${reason})` }
    }

    return result
}

interface SmokeDeps {
    fetchImpl?: typeof fetch
    log?: (line: string) => void
    sleep?: (ms: number) => Promise<void>
}

export async function runSmoke(base: string, deps: SmokeDeps = {}): Promise<void> {
    const url = new URL('/api/suosittele', base)
    const log = deps.log ?? console.log
    const sleep = deps.sleep ?? delay
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        const { message, outcome } = await probe(url, deps.fetchImpl ?? fetch)
        const line = `suosittele smoke: ${url.href} (attempt ${attempt}/${MAX_ATTEMPTS}): ${message}`
        if (outcome === 'pass') {
            log(line)

            return
        }
        if (outcome === 'fail' || attempt === MAX_ATTEMPTS) throw new Error(line)
        const wait = 2000 * 2 ** (attempt - 1)
        log(`${line}; retrying in ${wait} ms`)
        await sleep(wait)
    }
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url)
if (isMain) {
    const base = process.argv[2]
    if (!base) {
        console.error('usage: smoke-suosittele.ts <deployment-url>')
        process.exit(1)
    }
    try {
        await runSmoke(base)
    } catch (error) {
        console.error(error instanceof Error ? error.message : error)
        process.exitCode = 1
    }
}
