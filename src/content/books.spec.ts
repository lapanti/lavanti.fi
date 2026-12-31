import { describe, expect, it } from 'vitest'

import { books } from './books'
import { LANGS } from './nav'

describe('books data', () => {
    it('should export a non-empty array', () => {
        expect(books.length).toBeGreaterThan(0)
    })

    it('every Finnish title should be unique', () => {
        expect(new Set(books.map(({ title }) => title.fi)).size).toBe(books.length)
    })

    it('every rating should be a whole number from 1 to 5', () => {
        for (const { rating } of books) {
            expect([1, 2, 3, 4, 5]).toContain(rating)
        }
    })

    it('every book should have an author, and a title and comment in all locales', () => {
        for (const { author, comment, title } of books) {
            expect(author, `${title.fi} author`).toBeTruthy()
            for (const lang of LANGS) {
                expect(title[lang], `${title.fi} ${lang}`).toBeTruthy()
                expect(comment[lang], `${title.fi} ${lang}`).toBeTruthy()
            }
        }
    })
})
