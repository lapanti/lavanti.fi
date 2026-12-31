import type { TopListItem } from '../content/topLists'

import { getAllByRole, getByRole, queryByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../tests/helpers'
import TopLists from './TopLists.astro'

describe('<TopLists />', () => {
    const comment = { en: 'Good.', fi: 'Hyvä.', sv: 'Bra.' }
    const books: TopListItem[] = [
        { byline: 'Kirjailija', comment, title: { en: 'Book A', fi: 'Kirja A', sv: 'Bok A' } },
        { byline: 'Kirjailija', comment, title: { en: 'Book B', fi: 'Kirja B', sv: 'Bok B' } },
    ]
    const games: TopListItem[] = [{ comment, title: { en: 'Peli A', fi: 'Peli A', sv: 'Peli A' } }]

    const headings = { booksHeading: 'Kirjat', gamesHeading: 'Pelit', heading: 'Suosikit' }

    it('should render nothing when both lists are empty', async () => {
        const result = await renderAstroComponent(TopLists, {
            props: { ...headings, books: [], games: [], lang: 'fi' },
        })

        expect(queryByRole(result, 'heading')).toBeNull()
        expect(queryByRole(result, 'list')).toBeNull()
    })

    it('should leave out an empty list', async () => {
        const result = await renderAstroComponent(TopLists, { props: { ...headings, books: [], games, lang: 'fi' } })

        expect(getByRole(result, 'heading', { name: 'Pelit' })).toBeDefined()
        expect(queryByRole(result, 'heading', { name: 'Kirjat' })).toBeNull()
    })

    it.each([
        { first: 'Book A – Kirjailija', lang: 'en' },
        { first: 'Kirja A – Kirjailija', lang: 'fi' },
        { first: 'Bok A – Kirjailija', lang: 'sv' },
    ])('should render the $lang lists in order', async ({ first, lang }) => {
        const result = await renderAstroComponent(TopLists, { props: { ...headings, books, games, lang } })

        expect(getAllByRole(result, 'heading').map(({ textContent }) => textContent.trim())).toEqual([
            'Suosikit',
            'Kirjat',
            'Pelit',
        ])
        expect(result.querySelectorAll('ol')).toHaveLength(2)
        expect(getAllByRole(result, 'listitem')).toHaveLength(3)
        expect(result.querySelector('li p')?.textContent.replace(/\s+/g, ' ').trim()).toBe(first)
    })
})
