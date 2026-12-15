import { getByRole, queryByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../../tests/helpers'
import GoalsThemeNav from './GoalsThemeNav.astro'

describe('<GoalsThemeNav />', () => {
    const previous = { href: '/fi/tavoitteet/yksi/', title: 'Yksi' }
    const next = { href: '/fi/tavoitteet/kolme/', title: 'Kolme' }

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsThemeNav, { props: { lang: 'fi', next, previous } })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should link the previous and the next theme', async () => {
        const result = await renderAstroComponent(GoalsThemeNav, { props: { lang: 'fi', next, previous } })
        const nav = getByRole(result, 'navigation', { name: 'Muut teemat' })

        expect(getByRole(nav, 'link', { name: /Edellinen\s+Yksi/ })).toHaveAttribute('href', previous.href)
        expect(getByRole(nav, 'link', { name: /Seuraava\s+Kolme/ })).toHaveAttribute('rel', 'next')
    })

    it('should render only the side that exists', async () => {
        const result = await renderAstroComponent(GoalsThemeNav, { props: { lang: 'sv', next } })

        expect(getByRole(result, 'link', { name: /Nästa\s+Kolme/ })).toBeDefined()
        expect(queryByRole(result, 'link', { name: /Föregående/ })).toBeNull()
    })

    it('should render nothing without neighbours', async () => {
        const result = await renderAstroComponent(GoalsThemeNav, { props: { lang: 'en' } })

        expect(queryByRole(result, 'navigation')).toBeNull()
    })
})
