import { getAllByRole, getByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { goalsUnits } from '../../../tests/goalsFixtures'
import { renderAstroComponent } from '../../../tests/helpers'
import { buildGoalsSites } from '../../lib/goals'
import GoalsThemeCards from './GoalsThemeCards.astro'

describe('<GoalsThemeCards />', () => {
    const sites = buildGoalsSites(goalsUnits())

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsThemeCards, {
            props: { lang: 'fi', themes: sites.fi.themes, total: sites.fi.themeTotal },
        })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should render one card per theme, the whole card a link to the theme page', async () => {
        const result = await renderAstroComponent(GoalsThemeCards, {
            props: { lang: 'fi', themes: sites.fi.themes, total: sites.fi.themeTotal },
        })
        const links = getAllByRole(result, 'link')

        expect(getAllByRole(result, 'listitem')).toHaveLength(2)
        expect(links.map((link) => link.getAttribute('href'))).toEqual(['/fi/tavoitteet/yksi/', '/fi/tavoitteet/two/'])
        expect(links[0]).toHaveTextContent('1/2')
        expect(links[0]).toHaveTextContent('Stand of one.')
        expect(links[0]).toHaveTextContent('Ensimmäinen tavoite: Title of goal-a')
        expect(getByRole(links[0], 'heading', { level: 3, name: 'Title of one' })).toBeDefined()
    })

    it('should keep the numbering of the whole collection when a language has fewer themes', async () => {
        const result = await renderAstroComponent(GoalsThemeCards, {
            props: { lang: 'sv', themes: sites.sv.themes, total: sites.sv.themeTotal },
        })

        expect(getAllByRole(result, 'link')).toHaveLength(1)
        expect(getByRole(result, 'link')).toHaveTextContent('1/2')
        expect(getByRole(result, 'link')).toHaveTextContent('Första målet:')
    })

    it('should leave out the first-goal line for a theme without goals', async () => {
        const result = await renderAstroComponent(GoalsThemeCards, {
            props: { lang: 'fi', themes: [{ ...sites.fi.themes[0], goals: [] }], total: 1 },
        })

        expect(result.querySelector('.goals-card-first')).toBeNull()
    })
})
