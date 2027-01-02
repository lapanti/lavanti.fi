import { describe, expect, it } from 'vitest'

import { goalsHero, goalsLabels } from './goals'
import { type Lang, LANGS } from './nav'

describe('goalsLabels', () => {
    it('has the same labels in every language', () => {
        const keys = Object.keys(goalsLabels.fi).toSorted()

        for (const lang of LANGS) expect(Object.keys(goalsLabels[lang]).toSorted()).toEqual(keys)
    })

    it('uses the Finnish section labels of the unit format', () => {
        const { commitments, price, proof, sources, why } = goalsLabels.fi

        expect([why, commitments, price, proof, sources]).toEqual([
            'Miksi',
            'Mitä teen eduskunnassa',
            'Hinta',
            'Näyttö',
            'Lähteet',
        ])
    })

    it('fills in the template labels', () => {
        expect(goalsLabels.fi.copyLink('Otsikko')).toBe('Kopioi linkki tavoitteeseen: Otsikko')
        expect(goalsLabels.sv.copyLink('Rubrik')).toBe('Kopiera länk till målet: Rubrik')
        expect(goalsLabels.en.copyLink('Title')).toBe('Copy link to the goal: Title')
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
})

describe('goalsHero', () => {
    it('describes the photo in every language', () => {
        for (const lang of LANGS) expect(goalsHero.alt[lang]).toContain('Lauri Lavanti')
    })
})
