import { afterEach, describe, expect, it, vi } from 'vitest'

import { siteToday } from './siteToday'

describe('siteToday', () => {
    afterEach(() => {
        vi.unstubAllEnvs()
    })

    it('reads the Helsinki day from the clock without an override', () => {
        vi.stubEnv('SITE_TODAY', '')

        // 22:30 UTC on 6 Dec is already 7 Dec in Helsinki (UTC+2).
        expect(siteToday(new Date('2026-12-06T22:30:00Z'))).toBe('2026-12-07')
    })

    it('returns SITE_TODAY when set', () => {
        vi.stubEnv('SITE_TODAY', '2026-12-08')

        expect(siteToday(new Date('2026-12-06T12:00:00Z'))).toBe('2026-12-08')
    })

    it.each(['2026-02-30', 'tomorrow', '2026-12-8'])('throws on a malformed SITE_TODAY %s', (value) => {
        vi.stubEnv('SITE_TODAY', value)

        expect(() => siteToday()).toThrow('SITE_TODAY')
    })
})
