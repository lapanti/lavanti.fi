import { getAllByRole, getByRole, queryByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { goalsUnits } from '../../../tests/goalsFixtures'
import { renderAstroComponent } from '../../../tests/helpers'
import { buildGoalsSites } from '../../lib/goals'
import GoalsTheme from './GoalsTheme.astro'

/* The bundled script's src is an absolute path of the machine the test runs on. */
const withoutScripts = (result: HTMLElement): HTMLElement => {
    result.querySelectorAll('script').forEach((script) => script.remove())

    return result
}

describe('<GoalsTheme />', () => {
    const [theme, goalTheme] = buildGoalsSites(goalsUnits()).fi.themes

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsTheme, { props: { lang: 'fi', mode: 'page', theme } })

        expect(withoutScripts(result).firstChild).toMatchSnapshot()
    })

    it('should render the question, its answer and the goals as h2 on the theme page', async () => {
        const result = await renderAstroComponent(GoalsTheme, { props: { lang: 'fi', mode: 'page', theme } })

        expect(getByRole(result, 'heading', { level: 2, name: 'What does this theme change?' })).toBeDefined()
        expect(result.querySelector('.goals-theme-answer')).toHaveTextContent('The direct answer.')
        expect(getByRole(result, 'heading', { level: 2, name: 'Title of goal-a' })).toBeDefined()
        expect(getByRole(result, 'heading', { level: 2, name: 'Title of goal-b' })).toBeDefined()
        expect(queryByRole(result, 'heading', { name: /Title of one/ })).toBeNull()
        expect(result.querySelector('.goals-theme-tier')).toBeNull()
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

    it('should render a tier label, an anchored section heading and no jump list on the full-text page', async () => {
        const result = await renderAstroComponent(GoalsTheme, {
            props: { fiscalHref: '#the-fiscal', lang: 'fi', mode: 'section', theme },
        })

        expect(result.querySelector('.goals-theme-tier')).toHaveTextContent('Pilari yksi')
        expect(getByRole(result, 'heading', { level: 2, name: 'Title of one' })).toHaveAttribute('id', 'one')
        expect(result.querySelector('.goals-theme-slogan')).toHaveTextContent(
            'Digitaalisesti itsenäinen Suomi tarvitsee'
        )
        expect(getByRole(result, 'heading', { level: 3, name: 'Title of goal-a' })).toBeDefined()
        expect(queryByRole(result, 'navigation')).toBeNull()
        expect(getAllByRole(result, 'link', { name: 'Katso laskelma' })[0]).toHaveAttribute('href', '#the-fiscal')
    })

    it('should give the goal theme its slogan line and its own tier label', async () => {
        const result = await renderAstroComponent(GoalsTheme, {
            props: { lang: 'fi', mode: 'section', theme: goalTheme },
        })

        expect(result.querySelector('.goals-theme-tier')).toHaveTextContent('Määränpää')
        expect(result.querySelector('.goals-theme-slogan')).toHaveTextContent('Omilla ehdoillamme tarkoittaa')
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
