import { describe, expect, it } from 'vitest'

import { renderAstroComponent } from '../../../tests/helpers'
import GoalsAliases from './GoalsAliases.astro'

describe('<GoalsAliases />', () => {
    it('should render one empty anchor per id', async () => {
        const result = await renderAstroComponent(GoalsAliases, { props: { ids: ['old-anchor', 'older-anchor'] } })
        const anchors = [...result.querySelectorAll('span[id]')]

        expect(anchors.map((anchor) => anchor.id)).toEqual(['old-anchor', 'older-anchor'])
        expect(anchors.every((anchor) => anchor.textContent === '')).toBe(true)
    })

    it('should render nothing without ids', async () => {
        const result = await renderAstroComponent(GoalsAliases, { props: { ids: [] } })

        expect(result.querySelector('[id]')).toBeNull()
    })
})
