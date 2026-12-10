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
 *
 * Usage: node --experimental-strip-types scripts/ci/smoke-suosittele.ts <deployment-url>
 * Imports nothing but Node built-ins, so it runs without `npm ci`.
 */

import { fileURLToPath } from 'node:url'

/** JPEG magic bytes; `sniffPhotoType` reads only the first 12. */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9])

const PASSING = new Set(['palvelu', 'varmistus'])

export const smokeForm = (): FormData => {
    const form = new FormData()
    form.append('name', 'CI-savutesti')
    form.append('title_fi', 'Savutesti')
    form.append('recommendation', 'Automaattinen tarkistus, ei tallenneta mihinkään.')
    form.append('consent', 'yes')
    form.append('website', '')
    form.append('photo', new File([JPEG], 'savutesti.jpg', { type: 'image/jpeg' }))

    return form
}

/** Returns null when the response shows the photo parsed, otherwise the reason it did not. */
export const verdict = (status: number, location: string | null): null | string => {
    if (status !== 303 || !location) return `expected a 303 redirect, got ${status} ${location ?? ''}`.trim()
    const code = new URL(location, 'https://x.invalid').searchParams.get('virhe')
    if (code && PASSING.has(code)) return null
    if (code === 'photo') {
        return 'virhe=photo: the deployment rejects a valid JPEG; check compatibility flag formdata_parser_supports_files'
    }

    return `unexpected redirect ${location}`
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url)
if (isMain) {
    const base = process.argv[2]
    if (!base) {
        console.error('usage: smoke-suosittele.ts <deployment-url>')
        process.exit(1)
    }
    const res = await fetch(new URL('/api/suosittele', base), {
        body: smokeForm(),
        method: 'POST',
        redirect: 'manual',
    })
    const problem = verdict(res.status, res.headers.get('location'))
    if (problem) {
        console.error(`suosittele smoke: ${problem}`)
        process.exit(1)
    }
    console.log(`suosittele smoke: photo parsed (${res.headers.get('location')})`)
}
