import { getAllByRole, getByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { goalsUnits, goalThemeUnit, goalUnit, themeUnit } from '../../../tests/goalsFixtures'
import { renderAstroComponent } from '../../../tests/helpers'
import { buildGoalsSites } from '../../lib/goals'
import { colors } from '../../lib/styles'
import GoalsThemeCards from './GoalsThemeCards.astro'

describe('<GoalsThemeCards />', () => {
    const sites = buildGoalsSites(goalsUnits())

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsThemeCards, { props: { lang: 'fi', themes: sites.fi.themes } })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should render one card per theme, the whole card a link to the theme page', async () => {
        const result = await renderAstroComponent(GoalsThemeCards, { props: { lang: 'fi', themes: sites.fi.themes } })
        const links = getAllByRole(result, 'link')

        expect(getAllByRole(result, 'listitem')).toHaveLength(2)
        expect(links.map((link) => link.getAttribute('href'))).toEqual(['/fi/tavoitteet/yksi/', '/fi/tavoitteet/two/'])
        expect(links[0]).toHaveTextContent('Pilari yksi')
        expect(links[0]).toHaveTextContent('Stand of one.')
        expect(links[0]).toHaveTextContent('Ensimmäinen tavoite: Title of goal-a')
        expect(getByRole(links[0], 'heading', { level: 3, name: 'Title of one' })).toBeDefined()
        expect(links[1]).toHaveTextContent('Määränpää')
    })

    it('should put the cards in one band per tier: the foundation, the pillars, the goal', async () => {
        const units = [
            { ...themeUnit('ground', 1), pillar: null, tier: 'foundation' as const },
            themeUnit('first', 2),
            { ...themeUnit('second', 3), pillar: 2 as const },
            { ...themeUnit('third', 4), pillar: 3 as const },
            goalThemeUnit('aim', 5),
            ...['ground', 'first', 'second', 'third', 'aim'].map((theme) => goalUnit(`goal-${theme}`, theme, 1)),
        ]
        const result = await renderAstroComponent(GoalsThemeCards, {
            props: { lang: 'fi', themes: buildGoalsSites(units).fi.themes },
        })
        const bands = getAllByRole(result, 'list')
        const labels = [...result.querySelectorAll('.goals-card-tier')].map((label) => label.textContent)

        expect(bands.map((band) => getAllByRole(band, 'listitem').length)).toEqual([1, 3, 1])
        expect(bands.map((band) => band.className)).toEqual([
            expect.stringContaining('goals-cards--foundation'),
            expect.stringContaining('goals-cards--pillar'),
            expect.stringContaining('goals-cards--goal'),
        ])
        expect(labels).toEqual(['Perusta', 'Pilari yksi', 'Pilari kaksi', 'Pilari kolme', 'Määränpää'])
    })

    it('should mark a pillar’s card with the tone of that pillar on the home page', async () => {
        const result = await renderAstroComponent(GoalsThemeCards, { props: { lang: 'fi', themes: sites.fi.themes } })
        const [pillar, goal] = getAllByRole(result, 'link')

        expect(pillar.getAttribute('style')).toContain(colors.oat)
        expect(goal.getAttribute('style')).toContain(colors.blueInk)
    })

    it('should render only the themes a language has, with its own labels', async () => {
        const result = await renderAstroComponent(GoalsThemeCards, { props: { lang: 'sv', themes: sites.sv.themes } })

        expect(getAllByRole(result, 'link')).toHaveLength(1)
        expect(getByRole(result, 'link')).toHaveTextContent('Pelare ett')
        expect(getByRole(result, 'link')).toHaveTextContent('Första målet:')
    })

    it('should leave out the first-goal line for a theme without goals', async () => {
        const result = await renderAstroComponent(GoalsThemeCards, {
            props: { lang: 'fi', themes: [{ ...sites.fi.themes[0], goals: [] }] },
        })

        expect(result.querySelector('.goals-card-first')).toBeNull()
    })
})
