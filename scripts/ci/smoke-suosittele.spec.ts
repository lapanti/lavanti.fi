import { describe, expect, it } from 'vitest'

import { handleSubmit } from '../../src/lib/recommendationSubmissions'
import { smokeForm, verdict } from './smoke-suosittele'

const post = () => new Request('https://lavanti.fi/api/suosittele', { body: smokeForm(), method: 'POST' })
const noFetch = () => Promise.reject(new Error('no network in tests'))

describe('smoke-suosittele', () => {
    it.each([
        ['production (Turnstile stops it)', { DB: {}, RECOMMENDATION_PHOTOS: {}, TURNSTILE_SECRET: 's' }],
        ['preview (no bindings)', {}],
    ])('passes against a working handler on %s', async (_, env) => {
        const res = await handleSubmit(post(), env as never, noFetch)
        expect(verdict(res.status, res.headers.get('location'))).toBeNull()
    })

    it('fails on virhe=photo and names the flag', () => {
        expect(verdict(303, 'https://x.pages.dev/fi/suosittele/?virhe=photo#lomake')).toMatch(
            /formdata_parser_supports_files/
        )
    })

    it.each([
        [303, 'https://x.pages.dev/fi/suosittele/kiitos/'],
        [303, 'https://x.pages.dev/fi/suosittele/?virhe=name#lomake'],
        [405, null],
    ])('fails on %s %s', (status, location) => {
        expect(verdict(status, location)).not.toBeNull()
    })
})
