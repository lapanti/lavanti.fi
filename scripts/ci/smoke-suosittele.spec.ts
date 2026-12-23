import { describe, expect, it, vi } from 'vitest'

import { handleSubmit } from '../../src/lib/recommendationSubmissions'
import { runSmoke } from './smoke-suosittele'

const deployment = 'https://x.pages.dev'
const passing = '/fi/suosittele/?virhe=palvelu#lomake'
const mocks = () => ({
    fetchImpl: vi.fn<typeof fetch>(),
    log: vi.fn<(line: string) => void>(),
    sleep: vi.fn<(ms: number) => Promise<void>>().mockResolvedValue(undefined),
})
const interruptedBody = () =>
    new ReadableStream<Uint8Array>({
        start(controller) {
            controller.error(new TypeError('terminated', { cause: { code: 'ECONNRESET' } }))
        },
    })

describe('smoke-suosittele', () => {
    it.each([
        [
            'production (Turnstile stops it)',
            {
                DB: { prepare: vi.fn() },
                RECOMMENDATION_PHOTOS: { delete: vi.fn(), get: vi.fn(), put: vi.fn() },
                TURNSTILE_SECRET: 's',
            },
        ],
        ['preview (no bindings)', {}],
    ])('passes against a working handler on %s', async (_, env) => {
        const deps = mocks()
        const turnstile = vi.fn<typeof fetch>()
        deps.fetchImpl.mockImplementation((url, init) => handleSubmit(new Request(url, init), env, turnstile))

        await runSmoke(deployment, deps)

        expect(deps.fetchImpl).toHaveBeenCalledOnce()
        expect(turnstile).not.toHaveBeenCalled()
        if ('DB' in env) {
            expect(env.DB.prepare).not.toHaveBeenCalled()
            expect(env.RECOMMENDATION_PHOTOS.put).not.toHaveBeenCalled()
        }
    })

    it('retries a fresh 404 and a gateway failure with only the tokenless multipart probe', async () => {
        const deps = mocks()
        deps.fetchImpl
            .mockResolvedValueOnce(new Response('not ready', { headers: { 'cf-ray': 'abc-HEL' }, status: 404 }))
            .mockResolvedValueOnce(new Response(null, { status: 503 }))
            .mockResolvedValueOnce(new Response(null, { headers: { location: passing }, status: 303 }))

        await runSmoke(deployment, deps)

        expect(deps.sleep.mock.calls).toEqual([[2000], [4000]])
        expect(deps.log.mock.calls[0][0]).toMatch(/x\.pages\.dev.*1\/5.*404.*abc-HEL/)
        expect(deps.log.mock.calls.flat().join()).not.toContain('not ready')
        expect(deps.fetchImpl).toHaveBeenCalledTimes(3)
        for (const [url, init] of deps.fetchImpl.mock.calls) {
            const req = new Request(url, init)
            expect(req.url).toBe(`${deployment}/api/suosittele`)
            expect(req.method).toBe('POST')
            expect(req.redirect).toBe('manual')
            expect(init?.signal).toBeInstanceOf(AbortSignal)
            const form = await req.formData()
            expect(form.get('photo')).toBeInstanceOf(File)
            expect(form.has('cf-turnstile-response')).toBe(false)
        }
    })

    it('keeps the 404 retry and subsequent 303 success when the bodies reset after headers', async () => {
        const deps = mocks()
        deps.fetchImpl
            .mockResolvedValueOnce(new Response(interruptedBody(), { status: 404 }))
            .mockResolvedValueOnce(new Response(interruptedBody(), { headers: { location: passing }, status: 303 }))

        await runSmoke(deployment, deps)

        expect(deps.fetchImpl).toHaveBeenCalledTimes(2)
        expect(deps.sleep.mock.calls).toEqual([[2000]])
        expect(deps.log.mock.calls[0][0]).toMatch(/1\/5.*404.*cleanup failed.*ECONNRESET.*retrying/)
        expect(deps.log.mock.calls[1][0]).toMatch(/2\/5.*photo parsed.*cleanup failed.*ECONNRESET/)
    })

    it('never retries a photo rejection even if the body resets', async () => {
        const deps = mocks()
        const headers = { location: '/fi/suosittele/?virhe=photo#lomake' }
        deps.fetchImpl.mockResolvedValue(new Response(interruptedBody(), { headers, status: 303 }))

        await expect(runSmoke(deployment, deps)).rejects.toThrow(/virhe=photo.*cleanup failed.*ECONNRESET/)
        expect(deps.fetchImpl).toHaveBeenCalledOnce()
        expect(deps.sleep).not.toHaveBeenCalled()
    })

    it('fails on a persistent 404 after bounded backoff, without a final sleep', async () => {
        const deps = mocks()
        deps.fetchImpl.mockResolvedValue(new Response(null, { status: 404 }))

        await expect(runSmoke(deployment, deps)).rejects.toThrow(/5\/5.*404/)
        expect(deps.fetchImpl).toHaveBeenCalledTimes(5)
        expect(deps.sleep.mock.calls).toEqual([[2000], [4000], [8000], [16000]])
    })

    it('retries timeouts and connection resets, not arbitrary fetch errors', async () => {
        const deps = mocks()
        const fatal = new TypeError('invalid request')
        deps.fetchImpl
            .mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'))
            .mockRejectedValueOnce(new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } }))
            .mockRejectedValue(fatal)

        await expect(runSmoke(deployment, deps)).rejects.toBe(fatal)
        expect(deps.fetchImpl).toHaveBeenCalledTimes(3)
        expect(deps.sleep).toHaveBeenCalledTimes(2)
    })

    it.each([
        [303, '/fi/suosittele/?virhe=photo#lomake', /formdata_parser_supports_files/],
        [303, '/fi/suosittele/kiitos/', /unexpected redirect/],
        [303, '/fi/suosittele/?virhe=name#lomake', /unexpected redirect/],
        [303, '/elsewhere/?virhe=palvelu#lomake', /unexpected redirect/],
        [303, `https://other.pages.dev${passing}`, /unexpected redirect/],
        [303, null, /location/i],
        [302, passing, /302/],
        [405, null, /405/],
    ])('fails immediately on %s %s', async (status, location, reason) => {
        const deps = mocks()
        deps.fetchImpl.mockResolvedValue(new Response(null, { headers: location ? { location } : {}, status }))

        await expect(runSmoke(deployment, deps)).rejects.toThrow(reason)
        expect(deps.fetchImpl).toHaveBeenCalledOnce()
        expect(deps.sleep).not.toHaveBeenCalled()
    })
})
