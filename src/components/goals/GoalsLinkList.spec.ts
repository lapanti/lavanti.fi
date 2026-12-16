import { getAllByRole, getByRole, queryByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../../tests/helpers'
import GoalsLinkList from './GoalsLinkList.astro'

describe('<GoalsLinkList />', () => {
    const links = [
        { href: '/fi/tavoitteet/yksi/#goal-a', title: 'First goal' },
        { href: '/fi/tavoitteet/kaksi/#goal-b', title: 'Second goal' },
    ]
    const lead = { href: '/fi/tavoitteet/yksi/', title: 'Theme one' }

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsLinkList, {
            props: { heading: 'Tavoitteeni tässä pilarissa', lead, links },
        })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should render the heading and one link per goal to its anchor', async () => {
        const result = await renderAstroComponent(GoalsLinkList, {
            props: { heading: 'Tekoäly tavoitteissani', links },
        })
        const list = getByRole(result, 'list')

        expect(getByRole(result, 'heading', { level: 3, name: 'Tekoäly tavoitteissani' })).toBeDefined()
        expect(getAllByRole(list, 'link').map((link) => link.getAttribute('href'))).toEqual(
            links.map((link) => link.href)
        )
        expect(getAllByRole(result, 'link')).toHaveLength(2)
    })

    it('should link the theme page ahead of the goals and take the heading level asked for', async () => {
        const result = await renderAstroComponent(GoalsLinkList, {
            props: { heading: 'Tavoitteeni tässä pilarissa', lead, level: 4, links },
        })

        expect(getByRole(result, 'heading', { level: 4, name: 'Tavoitteeni tässä pilarissa' })).toBeDefined()
        expect(getAllByRole(result, 'link')[0]).toHaveAttribute('href', lead.href)
        expect(getByRole(result, 'link', { name: 'Theme one' })).toBeDefined()
    })

    it('should render nothing without links', async () => {
        const result = await renderAstroComponent(GoalsLinkList, {
            props: { heading: 'Tekoäly tavoitteissani', links: [] },
        })

        expect(queryByRole(result, 'heading')).toBeNull()
        expect(queryByRole(result, 'list')).toBeNull()
    })
})
