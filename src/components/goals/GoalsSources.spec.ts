import { getByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../../tests/helpers'
import GoalsSources from './GoalsSources.astro'

describe('<GoalsSources />', () => {
    const sources = [
        { date: '2026', n: 1, publisher: 'Statistics Office', title: 'A report', url: 'https://example.com/report' },
        { date: '', n: 2, publisher: 'Ministry', title: 'A survey', url: 'https://example.com/survey' },
    ]
    const props = { anchor: 'the-fiscal', heading: 'Lähteet', level: 2 as const, sources }

    it('should list every source under the heading with the id a footnote links to', async () => {
        const result = await renderAstroComponent(GoalsSources, { props })
        const items = [...result.querySelectorAll('li')]

        expect(getByRole(result, 'heading', { level: 2, name: 'Lähteet' })).toBeDefined()
        expect(items.map((item) => item.id)).toEqual(['the-fiscal-source-1', 'the-fiscal-source-2'])
        expect(getByRole(result, 'link', { name: 'A report' })).toHaveAttribute('href', 'https://example.com/report')
        expect(items[0]).toHaveTextContent('Statistics Office, 2026')
        expect(items[1].querySelector('.goals-source-meta')).toHaveTextContent(/^Ministry$/)
    })

    it('should use the given heading level', async () => {
        const result = await renderAstroComponent(GoalsSources, { props: { ...props, level: 3 } })

        expect(getByRole(result, 'heading', { level: 3, name: 'Lähteet' })).toBeDefined()
    })

    it('should render nothing without sources', async () => {
        const result = await renderAstroComponent(GoalsSources, { props: { ...props, sources: [] } })

        expect(result.querySelector('.goals-sources')).toBeNull()
    })
})
