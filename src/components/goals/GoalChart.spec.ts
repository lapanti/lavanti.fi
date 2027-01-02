import { getByText } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../../tests/helpers'
import GoalChart from './GoalChart.astro'

describe('<GoalChart />', () => {
    const rows = [
        { amount: 285, label: 'All assets', value: '285 bn' },
        { amount: 57, label: 'A fifth', value: '57 bn' },
        { amount: 0.1, label: 'A sliver', value: '0.1 bn' },
    ]

    it('should show the caption and every row as text', async () => {
        const result = await renderAstroComponent(GoalChart, { props: { caption: 'Pension assets', rows } })

        expect(getByText(result, 'Pension assets')).toBeDefined()
        rows.forEach((row) => {
            expect(getByText(result, row.label)).toBeDefined()
            expect(getByText(result, row.value)).toBeDefined()
        })
    })

    it('should scale the bars to the largest row and hide them from assistive technology', async () => {
        const result = await renderAstroComponent(GoalChart, { props: { caption: 'Pension assets', rows } })
        const fills = [...result.querySelectorAll<HTMLElement>('.fill')].map((fill) => fill.getAttribute('style'))

        expect(fills).toEqual(['--w: 100.00%', '--w: 20.00%', '--w: 0.75%'])
        result.querySelectorAll('.track').forEach((track) => expect(track).toHaveAttribute('aria-hidden', 'true'))
    })
})
