import { getAllByRole, getByRole, queryByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../../tests/helpers'
import GoalsLinkList from './GoalsLinkList.astro'

describe('<GoalsLinkList />', () => {
    const links = [
        { href: '/fi/tavoitteet/goal-a/', title: 'First goal' },
        { href: '/fi/tavoitteet/goal-b/', title: 'Second goal' },
    ]
    const href = '/fi/tavoitteet/#one'

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsLinkList, {
            props: { heading: 'Tavoitteeni taloudelle', href, links },
        })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should render the heading and one link per goal to its page', async () => {
        const result = await renderAstroComponent(GoalsLinkList, {
            props: { heading: 'Muut tämän teeman tavoitteet', links },
        })
        const list = getByRole(result, 'list')

        expect(getByRole(result, 'heading', { level: 3, name: 'Muut tämän teeman tavoitteet' })).toBeDefined()
        expect(getAllByRole(list, 'link').map((link) => link.getAttribute('href'))).toEqual(
            links.map((link) => link.href)
        )
        expect(getAllByRole(result, 'link')).toHaveLength(2)
    })

    it('should link the heading to the theme’s section on the hub and take the heading level asked for', async () => {
        const result = await renderAstroComponent(GoalsLinkList, {
            props: { heading: 'Tavoitteeni taloudelle', href, level: 4, links },
        })
        const heading = getByRole(result, 'heading', { level: 4, name: 'Tavoitteeni taloudelle' })

        expect(getByRole(heading, 'link', { name: 'Tavoitteeni taloudelle' })).toHaveAttribute('href', href)
    })

    it('should render nothing without links', async () => {
        const result = await renderAstroComponent(GoalsLinkList, {
            props: { heading: 'Muut tämän teeman tavoitteet', links: [] },
        })

        expect(queryByRole(result, 'heading')).toBeNull()
        expect(queryByRole(result, 'list')).toBeNull()
    })
})
