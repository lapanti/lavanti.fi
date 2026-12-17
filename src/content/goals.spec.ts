import { describe, expect, it } from 'vitest'

import { goalsHero, goalsLabels, goalsPillarTones } from './goals'
import { type Lang, LANGS } from './nav'

describe('goalsLabels', () => {
    it('has the same labels in every language', () => {
        const keys = Object.keys(goalsLabels.fi).toSorted()

        for (const lang of LANGS) expect(Object.keys(goalsLabels[lang]).toSorted()).toEqual(keys)
    })

    it('uses the Finnish section labels of the unit format', () => {
        const { also, commitments, price, proof, sources, why } = goalsLabels.fi

        expect([why, commitments, price, proof, sources, also]).toEqual([
            'Miksi',
            'Mitä teen eduskunnassa',
            'Hinta',
            'Näyttö',
            'Lähteet',
            'Lisäksi',
        ])
    })

    it('fills in the template labels', () => {
        expect(goalsLabels.fi.copyLink('Otsikko')).toBe('Kopioi linkki tavoitteeseen: Otsikko')
        expect(goalsLabels.sv.copyLink('Rubrik')).toBe('Kopiera länk till målet: Rubrik')
        expect(goalsLabels.en.copyLink('Title')).toBe('Copy link to the goal: Title')
        expect(goalsLabels.fi.pillarHome('Pilari yksi')).toBe('Pilari yksi etusivulla')
        expect(goalsLabels.sv.pillarHome('Pelare ett')).toBe('Pelare ett på startsidan')
        expect(goalsLabels.en.pillarHome('Pillar one')).toBe('Pillar one on the front page')
    })

    it('labels each tier, the pillars as the home page numbers them', () => {
        const tiers = (lang: Lang): string[] => [
            goalsLabels[lang].tier('foundation', null),
            goalsLabels[lang].tier('pillar', 1),
            goalsLabels[lang].tier('pillar', 2),
            goalsLabels[lang].tier('pillar', 3),
            goalsLabels[lang].tier('goal', null),
        ]

        expect(tiers('fi')).toEqual(['Perusta', 'Pilari yksi', 'Pilari kaksi', 'Pilari kolme', 'Määränpää'])
        expect(tiers('sv')).toEqual(['Grunden', 'Pelare ett', 'Pelare två', 'Pelare tre', 'Målet'])
        expect(tiers('en')).toEqual(['Foundation', 'Pillar one', 'Pillar two', 'Pillar three', 'The goal'])
        expect(goalsLabels.fi.tier('pillar', null)).toBe('Pilari')
    })

    it('heads a pillar list by the pillar in Finnish and by one wording elsewhere', () => {
        const headings = (lang: Lang): string[] => ([1, 2, 3] as const).map((n) => goalsLabels[lang].pillarGoals(n))

        expect(headings('fi')).toEqual([
            'Tavoitteeni taloudelle',
            'Tavoitteeni sivistykselle',
            'Tavoitteeni vapaudelle',
        ])
        expect(new Set(headings('sv'))).toEqual(new Set(['Mina mål i den här pelaren']))
        expect(new Set(headings('en'))).toEqual(new Set(['My goals in this pillar']))
    })

    it('names the list of AI goals', () => {
        expect(LANGS.map((lang) => goalsLabels[lang].aiGoals)).toEqual([
            'Tekoäly tavoitteissani',
            'AI i mina mål',
            'AI in my goals',
        ])
    })
})

describe('goalsPillarTones', () => {
    it('gives each pillar the tone of its block on the home page', () => {
        expect(goalsPillarTones).toEqual({ 1: 'oat', 2: 'peach', 3: 'aqua' })
    })
})

describe('goalsHero', () => {
    it('describes the photo in every language', () => {
        for (const lang of LANGS) expect(goalsHero.alt[lang]).toContain('Lauri Lavanti')
    })
})
