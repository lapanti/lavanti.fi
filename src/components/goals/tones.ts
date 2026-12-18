import type { GoalsPillar, GoalsTier } from '../../content/goals'

import { goalsPillarTones } from '../../content/goals'
import { colors } from '../../lib/styles'

export interface GoalsTone {
    ground: string
    ink: string
    inkSoft: string
}

/** The accent-plate pairs of the home page's Pillar blocks (frontPage/Pillar.astro). */
const PILLAR_TONES: Record<'aqua' | 'oat' | 'peach', GoalsTone> = {
    aqua: { ground: colors.aquaBlue, ink: colors.aquaInk, inkSoft: colors.aquaInkSoft },
    oat: { ground: colors.oat, ink: colors.oatInk, inkSoft: colors.oatSoft },
    peach: { ground: colors.peach, ink: colors.peachInk, inkSoft: colors.peachInkSoft },
}

/** The foundation takes the plate sand; the goal takes the off-white and blue ink of the home page's Synthesis block. */
const TIER_TONES: Record<Exclude<GoalsTier, 'pillar'>, GoalsTone> = {
    foundation: { ground: colors.lightSand, ink: colors.forestGreen, inkSoft: colors.eyebrowNeutral },
    goal: { ground: colors.offWhite, ink: colors.blueInk, inkSoft: colors.blueInkSoft },
}

/** Ground and inks of a theme by its tier: a pillar carries the tone of its block on the home page. */
export const goalsTone = (tier: GoalsTier, pillar: GoalsPillar | null): GoalsTone =>
    tier === 'pillar' ? (pillar ? PILLAR_TONES[goalsPillarTones[pillar]] : TIER_TONES.foundation) : TIER_TONES[tier]
