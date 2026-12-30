import { describe, expect, it } from 'vitest'

import { GAME_STATUSES, games } from './games'
import { LANGS } from './nav'

describe('games data', () => {
    it('should export a non-empty array', () => {
        expect(games.length).toBeGreaterThan(0)
    })

    it('every title should be present and unique', () => {
        const titles = games.map(({ title }) => title)

        expect(titles.every(Boolean)).toBe(true)
        expect(new Set(titles).size).toBe(titles.length)
    })

    it('every rating should be a whole number from 1 to 5', () => {
        for (const { rating } of games) {
            expect([1, 2, 3, 4, 5]).toContain(rating)
        }
    })

    it('every status, when present, should be a known value', () => {
        for (const { status } of games) {
            expect([undefined, ...GAME_STATUSES]).toContain(status)
        }
    })

    it('every comment should be present in all locales', () => {
        for (const { comment, title } of games) {
            for (const lang of LANGS) {
                expect(comment[lang], `${title} ${lang}`).toBeTruthy()
            }
        }
    })
})
