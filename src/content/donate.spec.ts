import { describe, expect, it } from 'vitest'

import { donateContent } from './donate'

const ASSOCIATION = 'Digitaalisen itsenäisyyden puolesta ry'

describe('donateContent', () => {
    it.each(['fi', 'sv', 'en'] as const)('%s names the association and the amount', (lang) => {
        const t = donateContent[lang]
        expect(t.lead(ASSOCIATION)).toContain(ASSOCIATION)
        expect(t.pay(30)).toContain('30')
        expect(t.pay('%s')).toContain('%s')
        expect(t.payNoAmount).not.toMatch(/\d/)
    })

    it('puts the euro sign first only in English', () => {
        expect(donateContent.en.pay(30)).toContain('€30')
        expect(donateContent.fi.pay(30)).toContain('30 €')
        expect(donateContent.sv.pay(30)).toContain('30 €')
    })

    it('keeps thousands together with no-break spaces', () => {
        for (const lang of ['fi', 'sv'] as const) {
            expect(donateContent[lang].limits).toContain('6 000')
            expect(donateContent[lang].limits).not.toContain('6 000')
        }
    })
})
