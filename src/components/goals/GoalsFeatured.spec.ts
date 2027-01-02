import { getAllByRole, getByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { goalUnit } from '../../../tests/goalsFixtures'
import { renderAstroComponent } from '../../../tests/helpers'
import GoalsFeatured from './GoalsFeatured.astro'

describe('<GoalsFeatured />', () => {
    const goals = [goalUnit('goal-a', 'one', 1), { ...goalUnit('goal-c', 'two', 1), slug: 'kolmas' }]

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsFeatured, { props: { goals } })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should render one card per goal, the whole card a link to the goal’s page', async () => {
        const result = await renderAstroComponent(GoalsFeatured, { props: { goals } })
        const links = getAllByRole(result, 'link')

        expect(getAllByRole(result, 'listitem')).toHaveLength(2)
        expect(links.map((link) => link.getAttribute('href'))).toEqual([
            '/fi/tavoitteet/goal-a/',
            '/fi/tavoitteet/kolmas/',
        ])
        expect(getByRole(links[0], 'heading', { level: 2, name: 'Title of goal-a' })).toBeDefined()
        expect(links[0]).toHaveTextContent('Summary of goal-a.')
    })

    it('should render nothing when no goal is featured', async () => {
        const result = await renderAstroComponent(GoalsFeatured, { props: { goals: [] } })

        expect(result.querySelector('ul')).toBeNull()
    })
})
