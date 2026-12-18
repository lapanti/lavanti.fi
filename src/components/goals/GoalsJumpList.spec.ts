import { getAllByRole, getByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../../tests/helpers'
import GoalsJumpList from './GoalsJumpList.astro'

describe('<GoalsJumpList />', () => {
    const items = [
        { href: '#goal-a', label: 'First goal' },
        { href: '#goal-b', label: 'Second goal' },
    ]
    const sections = [{ items }]
    const grouped = [
        { heading: { href: '#group-a', label: 'Group A' }, items: [items[0]] },
        { heading: { href: '#group-b', label: 'Group B' }, items: [items[1]] },
    ]

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsJumpList, { props: { label: 'Tällä sivulla', sections } })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should render with groups', async () => {
        const result = await renderAstroComponent(GoalsJumpList, {
            props: { label: 'Tällä sivulla', sections: grouped },
        })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should render a labelled navigation with one link per item', async () => {
        const result = await renderAstroComponent(GoalsJumpList, { props: { label: 'Tällä sivulla', sections } })
        const nav = getByRole(result, 'navigation', { name: 'Tällä sivulla' })

        expect(getAllByRole(nav, 'link').map((link) => link.getAttribute('href'))).toEqual(['#goal-a', '#goal-b'])
        expect(getByRole(nav, 'link', { name: 'Second goal' })).toBeDefined()
        expect(getAllByRole(nav, 'list')).toHaveLength(1)
    })

    it('should link each group ahead of its goals', async () => {
        const result = await renderAstroComponent(GoalsJumpList, {
            props: { label: 'Tällä sivulla', sections: grouped },
        })
        const nav = getByRole(result, 'navigation', { name: 'Tällä sivulla' })

        expect(getAllByRole(nav, 'link').map((link) => link.getAttribute('href'))).toEqual([
            '#group-a',
            '#goal-a',
            '#group-b',
            '#goal-b',
        ])
        expect(getAllByRole(nav, 'list')).toHaveLength(2)
    })
})
