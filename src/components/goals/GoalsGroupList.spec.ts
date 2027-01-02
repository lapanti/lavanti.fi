import { getAllByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { goalsUnits } from '../../../tests/goalsFixtures'
import { renderAstroComponent } from '../../../tests/helpers'
import { buildGoalsSites } from '../../lib/goals'
import GoalsGroupList from './GoalsGroupList.astro'

describe('<GoalsGroupList />', () => {
    const { themes } = buildGoalsSites(goalsUnits()).fi

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsGroupList, { props: { themes } })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should render one section per theme in order, its title an h2 with the theme’s anchor', async () => {
        const result = await renderAstroComponent(GoalsGroupList, { props: { themes } })
        const headings = getAllByRole(result, 'heading', { level: 2 })

        expect(headings.map((heading) => [heading.id, heading.textContent])).toEqual([
            ['one', 'Title of one'],
            ['two', 'Title of two'],
        ])
        expect(result.querySelector('section[aria-labelledby="one"] p')).toHaveTextContent('Stand of one.')
    })

    it('should link every goal by its title to its own page', async () => {
        const result = await renderAstroComponent(GoalsGroupList, { props: { themes } })
        const links = getAllByRole(result, 'link')

        expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
            ['Title of goal-a', '/fi/tavoitteet/goal-a/'],
            ['Title of goal-b', '/fi/tavoitteet/goal-b/'],
            ['Title of goal-c', '/fi/tavoitteet/goal-c/'],
        ])
    })

    it('should keep the aliases of a theme as empty anchors', async () => {
        const [first, ...rest] = themes
        const aliased = { ...first, theme: { ...first.theme, aliases: ['one-old'] } }
        const result = await renderAstroComponent(GoalsGroupList, { props: { themes: [aliased, ...rest] } })

        expect(result.querySelector('span#one-old')).toBeEmptyDOMElement()
    })
})
