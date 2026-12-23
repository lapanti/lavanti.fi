import { describe, expect, it } from 'vitest'

import { ADOPTION_MUNICIPALITIES } from '../lib/signAdoptions'
import { adoptionContent } from './signAdoption'

const SAMPLE_ARGS: unknown[][] = [
    [1, 24],
    [2, 24],
    ['Sjoerd', 2],
    ['Sjoerd', 2, 55],
    [27.5],
    [{ company: false, name: 'Sjoerd', quantity: 1, ref: 'K-12345' }],
    [{ company: true, name: 'Sjoerd', quantity: 2, ref: 'K-12345' }],
]

/** Every string in a locale; functions are called with each set of sample arguments. */
const strings = (value: unknown): string[] => {
    if (typeof value === 'string') return [value]
    if (typeof value === 'function') {
        const fn = value as (...args: unknown[]) => unknown

        return SAMPLE_ARGS.map((args) => fn(...args)).flatMap(strings)
    }
    if (Array.isArray(value)) return value.flatMap(strings)
    if (value && typeof value === 'object') return Object.values(value).flatMap(strings)

    return []
}

describe('adoptionContent', () => {
    it('labels every municipality in every language', () => {
        for (const t of Object.values(adoptionContent)) {
            expect(Object.keys(t.form.municipalityOptions).sort()).toEqual([...ADOPTION_MUNICIPALITIES].sort())
        }
    })

    it('has an error message for every code the handler sends', () => {
        const codes = [
            'billing_address',
            'business_id',
            'company_name',
            'consent_company',
            'consent_print',
            'email',
            'lomake',
            'message',
            'municipality',
            'palvelu',
            'quantity',
            'sign_name',
            'suljettu',
            'varmistus',
        ]
        for (const t of Object.values(adoptionContent)) expect(Object.keys(t.form.errors).sort()).toEqual(codes)
    })

    it.each([
        ['fi', /\b(osta\w*|sponsor\w*|mainospaik\w*|näkyvyy\w*|palaut\w*)/i],
        ['sv', /\b(köp\w*|sponsr\w*|sponsor\w*|synlighet|återbetal\w*)/i],
        ['en', /\b(buy\w*|bought|purchas\w*|sponsor\w*|visibility|refund\w*)/i],
    ] as const)('keeps purchase and refund words out of %s', (lang, banned) => {
        for (const s of strings(adoptionContent[lang])) expect(s).not.toMatch(banned)
    })

    it('uses no dashes as punctuation', () => {
        for (const t of Object.values(adoptionContent)) {
            for (const s of strings(t)) expect(s).not.toMatch(/[–—]/)
        }
    })

    it('follows the sign count in the labels', () => {
        const fi = adoptionContent.fi.form
        expect(fi.cta(1)).toBe('Adoptoi kyltti')
        expect(fi.cta(2)).toBe('Adoptoi 2 kylttiä')
        expect(fi.chip(5, 100)).toBe('5 kylttiä · 100 €')
        expect(fi.chipPerSign(27.5)).toBe('27,50 €/kyltti')
        expect(adoptionContent.en.form.chipPerSign(20)).toBe('€20 per sign')
        // A no-break space keeps the amount and the euro sign on one line.
        expect(fi.nextStep(60)).toContain('lahjoitat 60 € MobilePayllä')
        expect(adoptionContent.fi.thanks.almost(60)).toBe('Melkein valmis: lahjoita 60 € MobilePayllä')
        expect(fi.nextStepCompany(60)).toContain('60 euron laskun')
        expect(fi.consentPrint(2)).toContain('vaalikyltteihin')
        expect(adoptionContent.fi.mobilePay.donate(60)).toBe('Lahjoita 60 euroa MobilePayllä numerolla 46492.')
        expect(adoptionContent.en.form.chip(1, 30)).toBe('1 sign · €30')
        expect(adoptionContent.sv.form.cta(3)).toBe('Adoptera 3 skyltar')
    })

    it('writes the confirmation email without empty double lines', () => {
        const { body, subject } = adoptionContent.fi.mail({
            company: false,
            name: 'Sjoerd',
            quantity: 2,
            ref: 'K-12345',
        })
        expect(subject).toBe('Onnea uusista adoptiokylteistäsi')
        expect(body).toContain('kiitos, että adoptoit 2 tienvarsikylttiäni!')
        expect(body).toContain('nimesi "Sjoerd" tulee jokaiseen kylttiin.')
        expect(body).not.toContain('tarra')
        expect(adoptionContent.fi.mail({ company: false, name: 'A', quantity: 1, ref: 'K-1' }).subject).toBe(
            'Onnea uudesta adoptiokyltistäsi'
        )
        expect(body).toContain('K-12345')
        expect(body).not.toMatch(/\n\n\n/)
        expect(adoptionContent.en.mail({ company: true, name: 'Paja Oy', quantity: 1, ref: 'K-1' }).body).toContain(
            'invoice'
        )
    })
})
