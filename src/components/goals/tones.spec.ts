import { describe, expect, it } from 'vitest'

import { colors } from '../../lib/styles'
import { goalsTone } from './tones'

describe('goalsTone', () => {
    it('gives a pillar the tone of its block on the home page: oat, peach, aqua', () => {
        expect(goalsTone('pillar', 1)).toEqual({ ground: colors.oat, ink: colors.oatInk, inkSoft: colors.oatSoft })
        expect(goalsTone('pillar', 2).ground).toBe(colors.peach)
        expect(goalsTone('pillar', 3).ground).toBe(colors.aquaBlue)
    })

    it('gives the foundation and the goal a plate ground of their own', () => {
        expect(goalsTone('foundation', null).ground).toBe(colors.lightSand)
        expect(goalsTone('goal', null)).toMatchObject({ ground: colors.offWhite, ink: colors.blueInk })
    })

    it('falls back to the foundation’s tone for a pillar without a number', () => {
        expect(goalsTone('pillar', null)).toEqual(goalsTone('foundation', null))
    })
})
