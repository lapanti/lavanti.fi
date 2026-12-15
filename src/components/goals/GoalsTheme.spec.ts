import { getAllByRole, getByRole, queryByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { goalsUnits } from '../../../tests/goalsFixtures'
import { renderAstroComponent } from '../../../tests/helpers'
import { buildGoalsSites } from '../../lib/goals'
import GoalsTheme from './GoalsTheme.astro'

describe('<GoalsTheme />', () => {
    const [theme] = buildGoalsSites(goalsUnits()).fi.themes

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsTheme, { props: { lang: 'fi', mode: 'page', theme } })
        /* The bundled script's src is an absolute path of the machine the test runs on. */
        result.querySelectorAll('script').forEach((script) => script.remove())

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should render the question, its answer and the goals as h2 on the theme page', async () => {
        const result = await renderAstroComponent(GoalsTheme, { props: { lang: 'fi', mode: 'page', theme } })

        expect(getByRole(result, 'heading', { level: 2, name: 'What does this theme change?' })).toBeDefined()
        expect(result.querySelector('.goals-theme-answer')).toHaveTextContent('The direct answer.')
        expect(getByRole(result, 'heading', { level: 2, name: 'Title of goal-a' })).toBeDefined()
        expect(getByRole(result, 'heading', { level: 2, name: 'Title of goal-b' })).toBeDefined()
        expect(queryByRole(result, 'heading', { name: /Title of one/ })).toBeNull()
    })

    it('should generate the jump list from the goal titles', async () => {
        const result = await renderAstroComponent(GoalsTheme, { props: { lang: 'fi', mode: 'page', theme } })
        const nav = getByRole(result, 'navigation', { name: 'Tällä sivulla' })

        expect(getAllByRole(nav, 'link').map((link) => link.getAttribute('href'))).toEqual(['#goal-a', '#goal-b'])
    })

    it('should render the also list under its own heading', async () => {
        const result = await renderAstroComponent(GoalsTheme, { props: { lang: 'fi', mode: 'page', theme } })

        expect(getByRole(result, 'heading', { level: 2, name: 'Lisäksi' })).toBeDefined()
        expect(result.querySelector('.goals-theme-also li')).toHaveTextContent('A minor measure.')
    })

    it('should leave out the also list when the theme has none', async () => {
        const result = await renderAstroComponent(GoalsTheme, {
            props: { lang: 'fi', mode: 'page', theme: { ...theme, theme: { ...theme.theme, also: [] } } },
        })

        expect(queryByRole(result, 'heading', { name: 'Lisäksi' })).toBeNull()
    })

    it('should render a numbered, anchored section heading and no jump list on the full-text page', async () => {
        const result = await renderAstroComponent(GoalsTheme, {
            props: { fiscalHref: '#the-fiscal', lang: 'fi', mode: 'section', theme },
        })

        expect(getByRole(result, 'heading', { level: 2, name: '1. Title of one' })).toHaveAttribute('id', 'one')
        expect(result.querySelector('.goals-theme-slogan')).toHaveTextContent('Omilla ehdoillamme tarkoittaa')
        expect(getByRole(result, 'heading', { level: 3, name: 'Title of goal-a' })).toBeDefined()
        expect(queryByRole(result, 'navigation')).toBeNull()
        expect(getAllByRole(result, 'link', { name: 'Katso laskelma' })[0]).toHaveAttribute('href', '#the-fiscal')
    })

    it('should keep the theme anchor and its aliases resolving in both modes', async () => {
        const aliased = { ...theme, theme: { ...theme.theme, aliases: ['one-old'] } }
        const page = await renderAstroComponent(GoalsTheme, { props: { lang: 'fi', mode: 'page', theme: aliased } })
        const section = await renderAstroComponent(GoalsTheme, {
            props: { lang: 'fi', mode: 'section', theme: aliased },
        })

        expect(page.querySelector('span#one')).not.toBeNull()
        expect(page.querySelector('span#one-old')).not.toBeNull()
        expect(section.querySelectorAll('#one')).toHaveLength(1)
        expect(section.querySelector('span#one-old')).not.toBeNull()
    })
})
