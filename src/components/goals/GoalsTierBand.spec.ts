import { getByRole, queryByRole } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../../tests/helpers'
import GoalsTierBand from './GoalsTierBand.astro'
import { goalsTone } from './tones'

describe('<GoalsTierBand />', () => {
    const home = { href: '/fi/#pilari-2', label: 'Pilari kaksi etusivulla' }

    it('should render', async () => {
        const result = await renderAstroComponent(GoalsTierBand, {
            props: { home, stand: 'Stand of the theme.', tone: goalsTone('pillar', 2) },
        })

        expect(result.firstChild).toMatchSnapshot()
    })

    it('should show the stand and link a pillar back to its block on the home page', async () => {
        const result = await renderAstroComponent(GoalsTierBand, {
            props: { home, stand: 'Stand of the theme.', tone: goalsTone('pillar', 2) },
        })

        expect(result.querySelector('.goals-tier-stand')).toHaveTextContent('Stand of the theme.')
        expect(getByRole(result, 'link', { name: 'Pilari kaksi etusivulla' })).toHaveAttribute('href', '/fi/#pilari-2')
    })

    it('should render no link for a tier without a block on the home page', async () => {
        const result = await renderAstroComponent(GoalsTierBand, {
            props: { stand: 'Stand of the theme.', tone: goalsTone('foundation', null) },
        })

        expect(queryByRole(result, 'link')).toBeNull()
    })
})
