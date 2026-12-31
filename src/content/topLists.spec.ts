import type { Book } from './books'
import type { Game } from './games'

import { describe, expect, it } from 'vitest'

import { LANGS } from './nav'
import { pickBooks, pickGames, TOP_LIST_LENGTH, topBooks, topGames } from './topLists'

describe('top lists data', () => {
    it.each(Object.entries({ topBooks, topGames }))('%s should be empty or complete', (_name, items) => {
        expect([0, TOP_LIST_LENGTH]).toContain(items.length)
    })

    it.each(Object.entries({ topBooks, topGames }))('%s should have unique, fully translated items', (_name, items) => {
        expect(new Set(items.map(({ title }) => title.fi)).size).toBe(items.length)
        for (const { comment, title } of items) {
            for (const lang of LANGS) {
                expect(title[lang], `${title.fi} ${lang}`).toBeTruthy()
                expect(comment[lang], `${title.fi} ${lang}`).toBeTruthy()
            }
        }
    })

    it('every book should name its author', () => {
        expect(topBooks.every(({ byline }) => byline)).toBe(true)
    })
})

describe('pickBooks', () => {
    const text = (value: string) => ({ en: `${value} en`, fi: value, sv: `${value} sv` })
    const shelf: Book[] = [
        { author: 'A. Kirjailija', comment: text('Hyvä.'), rating: 5, title: text('Kirja A') },
        { author: 'B. Kirjailija', comment: text('Hieno.'), rating: 4, title: text('Kirja B') },
    ]

    it('should keep the order of the picks and take the rest from the shelf', () => {
        expect(pickBooks(['Kirja B', 'Kirja A'], shelf)).toEqual([
            { byline: 'B. Kirjailija', comment: text('Hieno.'), title: text('Kirja B') },
            { byline: 'A. Kirjailija', comment: text('Hyvä.'), title: text('Kirja A') },
        ])
    })

    it('should fail on a title that is not on the shelf', () => {
        expect(() => pickBooks(['Kirja C'], shelf)).toThrow('"Kirja C" is not a Finnish title in books.json')
    })
})

describe('pickGames', () => {
    const comment = { en: 'Fun.', fi: 'Hauska.', sv: 'Roligt.' }
    const shelf: Game[] = [
        { comment, rating: 5, title: 'Peli A' },
        { comment, rating: 5, title: 'Peli B' },
    ]

    it('should keep the order of the picks and take the comment from the shelf', () => {
        const picked = pickGames(['Peli B', 'Peli A'], shelf)

        expect(picked.map(({ title }) => title.fi)).toEqual(['Peli B', 'Peli A'])
        expect(picked[0].comment).toBe(comment)
    })

    it('should take a game that is not on the shelf with its own comment', () => {
        const own = { en: 'Epic.', fi: 'Eeppinen.', sv: 'Episk.' }

        expect(pickGames([{ comment: own, title: 'Peli D' }], shelf)).toEqual([
            { comment: own, title: { en: 'Peli D', fi: 'Peli D', sv: 'Peli D' } },
        ])
    })

    it('should fail on a title that is not on the shelf', () => {
        expect(() => pickGames(['Peli C'], shelf)).toThrow('"Peli C" is not a title in games.json')
    })
})
