import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../../tests/helpers'
import GoalsFiscalSummary from './GoalsFiscalSummary.astro'

describe('<GoalsFiscalSummary />', () => {
    const rows = [
        { label: 'Menoleikkaukset', text: '6,00', total: false, value: 6 },
        { label: 'Veronkorotukset', text: '2,00', total: false, value: 2 },
        { label: 'Menolisäykset', text: '−3,00', total: false, value: -3 },
        { label: 'Julkinen talous vahvistuu', text: '5,00', total: true, value: 5 },
    ]
    const props = { lang: 'fi' as const, rows, unit: 'mrd € vuodessa' }

    it('should state the bottom line with its unit and label', async () => {
        const result = await renderAstroComponent(GoalsFiscalSummary, { props })

        expect(result.querySelector('.amount')?.textContent).toBe('5,00')
        expect(result.querySelector('.unit')?.textContent).toBe('mrd € vuodessa')
        expect(result.querySelector('figcaption')?.textContent).toBe('Julkinen talous vahvistuu')
    })

    it('should draw one decorative segment per positive part, sized by its amount', async () => {
        const result = await renderAstroComponent(GoalsFiscalSummary, { props })
        const bar = result.querySelector('.bar')
        const segments = [...result.querySelectorAll('.seg')].map((segment) => segment.getAttribute('style') ?? '')

        expect(bar?.getAttribute('aria-hidden')).toBe('true')
        expect(segments).toHaveLength(2)
        expect(segments[0]).toContain('flex: 6 1 0%')
        expect(segments[1]).toContain('flex: 2 1 0%')
    })

    it('should list every part with its share of the adjustment, and spending without one', async () => {
        const result = await renderAstroComponent(GoalsFiscalSummary, { props })
        const items = [...result.querySelectorAll('.item')].map((item) => [
            item.querySelector('.name')?.textContent,
            item.querySelector('.figures')?.textContent?.replace(/\s+/g, ' ').trim(),
        ])

        expect(items).toEqual([
            ['Menoleikkaukset', '6,00 75,0 %'],
            ['Veronkorotukset', '2,00 25,0 %'],
            ['Menolisäykset', '−3,00'],
        ])
    })

    it('should render the parts without a headline when the table has no bottom line', async () => {
        const result = await renderAstroComponent(GoalsFiscalSummary, {
            props: { ...props, rows: rows.filter((row) => !row.total) },
        })

        expect(result.querySelector('.headline')).toBeNull()
        expect(result.querySelector('figcaption')).toBeNull()
        expect(result.querySelectorAll('.item')).toHaveLength(3)
    })
})
