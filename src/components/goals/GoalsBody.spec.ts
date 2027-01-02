import { getByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../../tests/helpers'
import GoalsBody from './GoalsBody.astro'

describe('<GoalsBody />', () => {
    const html = '<p>Intro.</p><h2>Method</h2><table><tr><td>1</td></tr></table>'

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsBody, { props: { html, tableLabel: 'Laskelma' } })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should put the lead paragraph ahead of the body, and no paragraph without one', async () => {
        const led = await renderAstroComponent(GoalsBody, {
            props: { html, lead: 'The story in two sentences.', tableLabel: 'Laskelma' },
        })
        const plain = await renderAstroComponent(GoalsBody, { props: { html: '', tableLabel: 'Laskelma' } })

        expect([...led.querySelectorAll('.goals-body > p')].map((p) => p.textContent)).toEqual([
            'The story in two sentences.',
            'Intro.',
        ])
        expect(plain.querySelector('p')).toBeNull()
    })

    it('should fold the sections on request, with the heading as the control', async () => {
        const plain = await renderAstroComponent(GoalsBody, { props: { html, tableLabel: 'Laskelma' } })
        const folded = await renderAstroComponent(GoalsBody, { props: { fold: true, html, tableLabel: 'Laskelma' } })
        const section = folded.querySelector('details.goal-fold')

        expect(plain.querySelector('details')).toBeNull()
        expect(section?.hasAttribute('open')).toBe(false)
        expect(section?.querySelector('summary h2')?.textContent).toBe('Method')
        expect(section?.querySelector('.table-scroll table')).not.toBeNull()
    })

    it('should keep the heading levels by default and shift them on request', async () => {
        const plain = await renderAstroComponent(GoalsBody, { props: { html, tableLabel: 'Laskelma' } })
        const shifted = await renderAstroComponent(GoalsBody, { props: { html, shift: 1, tableLabel: 'Laskelma' } })

        expect(getByRole(plain, 'heading', { level: 2, name: 'Method' })).toBeDefined()
        expect(getByRole(shifted, 'heading', { level: 3, name: 'Method' })).toBeDefined()
    })

    it('should link footnote markers to the unit’s sources on request', async () => {
        const cited = '<p>A sum.[^2]</p>'
        const plain = await renderAstroComponent(GoalsBody, { props: { html: cited, tableLabel: 'Laskelma' } })
        const linked = await renderAstroComponent(GoalsBody, {
            props: { footnotes: { anchor: 'the-fiscal', label: 'Lähde' }, html: cited, tableLabel: 'Laskelma' },
        })

        expect(plain.querySelector('a')).toBeNull()
        expect(getByRole(linked, 'link', { name: 'Lähde 2' })).toHaveAttribute('href', '#the-fiscal-source-2')
    })

    it('should wrap a table in a labelled, focusable scroll region', async () => {
        const result = await renderAstroComponent(GoalsBody, { props: { html, tableLabel: 'Laskelma' } })
        const region = getByRole(result, 'region', { name: 'Laskelma' })

        expect(region).toHaveAttribute('tabindex', '0')
        expect(region.querySelector('table')).not.toBeNull()
    })
})
