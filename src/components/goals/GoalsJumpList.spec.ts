import { getAllByRole, getByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../../tests/helpers'
import GoalsJumpList from './GoalsJumpList.astro'

describe('<GoalsJumpList />', () => {
    const items = [
        { href: '#goal-a', label: 'First goal' },
        { href: '#goal-b', label: 'Second goal' },
    ]

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsJumpList, { props: { items, label: 'Tällä sivulla' } })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should render a labelled navigation with one link per item', async () => {
        const result = await renderAstroComponent(GoalsJumpList, { props: { items, label: 'Tällä sivulla' } })
        const nav = getByRole(result, 'navigation', { name: 'Tällä sivulla' })

        expect(getAllByRole(nav, 'link').map((link) => link.getAttribute('href'))).toEqual(['#goal-a', '#goal-b'])
        expect(getByRole(nav, 'link', { name: 'Second goal' })).toBeDefined()
    })
})
