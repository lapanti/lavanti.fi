import { describe, expect, it } from 'vitest'

import { handleRoot, rootTarget } from './rootRedirect'

describe('rootTarget', () => {
    it.each([
        [null, '/fi/'],
        ['', '/fi/'],
        ['fi-FI,fi;q=0.9', '/fi/'],
        ['sv-SE,sv;q=0.9,en;q=0.8', '/sv/'],
        ['SV', '/sv/'],
        ['en-US,en;q=0.9', '/fi/'],
        ['de-DE', '/fi/'],
        ['en;q=0.5,sv;q=0.8', '/sv/'],
        ['sv;q=0.5,fi;q=0.8', '/fi/'],
        ['sv;q=1.000,en', '/sv/'],
        ['en,sv;q=1.000', '/fi/'],
        ['*', '/fi/'],
        ['*;q=0.8,sv;q=0.5', '/fi/'],
        ['sv;q=0', '/fi/'],
        ['sv-FI; Q=0.000', '/fi/'],
        ['sv;q=', '/fi/'],
        ['sv;q=abc,en', '/fi/'],
        ['sv;q=-0.1', '/fi/'],
        ['sv;q=1.1,en', '/fi/'],
        ['sv;q=1e0', '/fi/'],
        ['sv;q=0.1234', '/fi/'],
        ['sv;q=1;q=0', '/fi/'],
        ['sv-;q=1', '/fi/'],
        ['en;q=2, SV-FI ; Q=0.001', '/sv/'],
    ])('maps %j to %s', (header, expected) => {
        expect(rootTarget(header)).toBe(expected)
    })
})

describe('handleRoot', () => {
    it('answers with a one-hop 302 that varies on Accept-Language', () => {
        const response = handleRoot(new Request('https://lavanti.fi/', { headers: { 'Accept-Language': 'sv-FI' } }))

        expect(response.status).toBe(302)
        expect(response.headers.get('Location')).toBe('/sv/')
        expect(response.headers.get('Vary')).toBe('Accept-Language')
        expect(response.headers.get('Cache-Control')).toBe('private, max-age=0')
    })

    it('keeps the query string', () => {
        const response = handleRoot(new Request('https://lavanti.fi/?utm_source=vihreat'))

        expect(response.headers.get('Location')).toBe('/fi/?utm_source=vihreat')
    })
})
