import type { Game } from '../content/games'

import { getAllByRole, getByRole, getByText, queryByText } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../tests/helpers'
import GameShelf from './GameShelf.astro'

describe('<GameShelf />', () => {
    const comment = { en: 'Fun.', fi: 'Hauska.', sv: 'Roligt.' }
    const games: Game[] = [
        { comment, rating: 3, status: 'unfinished', title: 'Peli A' },
        { comment, rating: 5, title: 'Peli B' },
        { comment, rating: 4, title: 'Peli C' },
        { comment, rating: 4, status: 'playing', title: 'Peli D' },
    ]

    it('should list the current game first and the played games newest first', async () => {
        const result = await renderAstroComponent(GameShelf, { props: { games, lang: 'fi' } })
        const titles = [...result.querySelectorAll('.title')].map((title) => title.textContent.trim().slice(0, 6))

        expect(titles).toEqual(['Peli D', 'Peli C', 'Peli B', 'Peli A'])
    })

    it('should fold the games beyond recentCount into a disclosure', async () => {
        const result = await renderAstroComponent(GameShelf, { props: { games, lang: 'fi', recentCount: 1 } })
        const details = result.querySelector('details')

        expect(details).toHaveTextContent('Aiemmin pelatut (2)')
        expect(details?.querySelectorAll('li')).toHaveLength(2)
    })

    it('should leave out the disclosure and the current game when there are none', async () => {
        const result = await renderAstroComponent(GameShelf, { props: { games: games.slice(0, 3), lang: 'fi' } })

        expect(result.querySelector('details')).toBeNull()
        expect(queryByText(result, 'Nyt kesken')).toBeNull()
        expect(getAllByRole(result, 'listitem')).toHaveLength(3)
    })

    it.each([
        { lang: 'en', playing: 'In progress', recent: 'Played recently', score: '3/5 · unfinished', text: 'Fun.' },
        { lang: 'fi', playing: 'Nyt kesken', recent: 'Viimeksi pelatut', score: '3/5 · kesken', text: 'Hauska.' },
        { lang: 'sv', playing: 'På hälft just nu', recent: 'Senast spelade', score: '3/5 · på hälft', text: 'Roligt.' },
    ])('should render the $lang copy', async ({ lang, playing, recent, score, text }) => {
        const result = await renderAstroComponent(GameShelf, { props: { games, lang } })

        expect(getByRole(result, 'heading', { name: playing })).toBeDefined()
        expect(getByRole(result, 'heading', { name: recent })).toBeDefined()
        expect(getByText(result, score)).toBeDefined()
        expect(result).toHaveTextContent(text)
    })
})
