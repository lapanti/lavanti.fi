import { getByRole, queryByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../../tests/helpers'
import GoalsDownloads from './GoalsDownloads.astro'

describe('<GoalsDownloads />', () => {
    const props = {
        fiscalHref: '/fi/tavoitteet/laskelma/',
        fullTextHref: '/fi/tavoitteet/kaikki/',
        lang: 'fi' as const,
        markdownHref: '/fi/tavoitteet.md',
        pdfHref: '/fi/tavoitteet.pdf',
        updatedDate: '2026-12-15',
    }

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsDownloads, { props })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should link the PDF and Markdown files without prefetching them', async () => {
        const result = await renderAstroComponent(GoalsDownloads, { props })
        const pdf = getByRole(result, 'link', { name: 'PDF' })
        const markdown = getByRole(result, 'link', { name: 'Markdown (.md)' })

        expect(pdf).toHaveAttribute('href', '/fi/tavoitteet.pdf')
        expect(pdf).toHaveAttribute('data-astro-prefetch', 'false')
        expect(markdown).toHaveAttribute('href', '/fi/tavoitteet.md')
    })

    it('should link the full-text and fiscal pages when given', async () => {
        const result = await renderAstroComponent(GoalsDownloads, { props })

        expect(getByRole(result, 'link', { name: 'Lue kaikki tavoitteet yhdeltä sivulta' })).toHaveAttribute(
            'href',
            '/fi/tavoitteet/kaikki/'
        )
        expect(getByRole(result, 'link', { name: 'Katso laskelma' })).toHaveAttribute(
            'href',
            '/fi/tavoitteet/laskelma/'
        )
    })

    it('should show the date of the latest change in the page language', async () => {
        const result = await renderAstroComponent(GoalsDownloads, { props })
        const time = result.querySelector('time')

        expect(time).toHaveAttribute('datetime', '2026-12-15')
        expect(time).toHaveTextContent('15.12.2026')
    })

    it('should leave out the optional links and the date', async () => {
        const result = await renderAstroComponent(GoalsDownloads, {
            props: { lang: 'en', markdownHref: '/en/goals.md', pdfHref: '/en/goals.pdf' },
        })

        expect(queryByRole(result, 'link', { name: 'See the costing' })).toBeNull()
        expect(queryByRole(result, 'link', { name: 'Read all goals on one page' })).toBeNull()
        expect(result.querySelector('time')).toBeNull()
    })
})
