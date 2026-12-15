import { describe, expect, it } from 'vitest'

import { goalsHero, goalsLabels } from './goals'
import { LANGS } from './nav'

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
        expect(goalsLabels.fi.eyebrow(2, 6)).toBe('Tavoitteeni 2/6')
        expect(goalsLabels.sv.eyebrow(2, 6)).toBe('Mina mål 2/6')
        expect(goalsLabels.en.eyebrow(2, 6)).toBe('My goals 2/6')
        expect(goalsLabels.fi.copyLink('Otsikko')).toBe('Kopioi linkki tavoitteeseen: Otsikko')
        expect(goalsLabels.sv.copyLink('Rubrik')).toBe('Kopiera länk till målet: Rubrik')
        expect(goalsLabels.en.copyLink('Title')).toBe('Copy link to the goal: Title')
        expect(goalsLabels.fi.themesHeading(6)).toBe('Tavoitteeni 6 teemassa')
        expect(goalsLabels.sv.themesHeading(6)).toBe('Mina mål i 6 teman')
        expect(goalsLabels.en.themesHeading(6)).toBe('My goals in 6 themes')
    })
})

describe('goalsHero', () => {
    it('describes the photo in every language', () => {
        for (const lang of LANGS) expect(goalsHero.alt[lang]).toContain('Lauri Lavanti')
    })
})
