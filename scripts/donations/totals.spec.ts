import type { DonationRow } from '../../src/lib/donations'
import type { Adoption } from '../adoptions/entry'

import { describe, expect, it } from 'vitest'

import { giverTotals, unnamed } from './totals'

const gift = (id: number, euros: number, payer_name: null | string): DonationRow => ({
    cents: euros * 100,
    id,
    lang: 'fi',
    paid_at: '2026-12-22T10:00:00.000Z',
    payer_name,
})

const adoption = (patch: Partial<Adoption>): Adoption =>
    ({ company_name: null, payer_name: null, quantity: 5, sign_name: null, ...patch }) as Adoption

describe('giverTotals', () => {
    it('adds donations and approved adoptions per giver and flags the disclosure threshold', () => {
        const totals = giverTotals(
            [gift(1, 1000, 'Maija Meikäläinen'), gift(2, 900, ' maija  meikäläinen ')],
            [adoption({ payer_name: 'Maija Meikäläinen', quantity: 5 })]
        )
        expect(totals).toEqual([{ check: 'warn', euros: 2000, name: 'Maija Meikäläinen' }])
    })

    it('stops above 6 000 euros and leaves small givers ok', () => {
        const totals = giverTotals(
            [1, 2, 3, 4, 5, 6, 7].map((id) => gift(id, 1000, 'Iso Antaja')).concat(gift(8, 30, 'Pieni Antaja')),
            []
        )
        expect(totals.map((t) => [t.name, t.euros, t.check])).toEqual([
            ['Iso Antaja', 7000, 'stop'],
            ['Pieni Antaja', 30, 'ok'],
        ])
    })

    it('leaves donations without a shared name out of the totals', () => {
        const donations = [gift(1, 50, null), gift(2, 30, '  ')]
        expect(giverTotals(donations, [])).toEqual([])
        expect(unnamed(donations).map((d) => d.id)).toEqual([1, 2])
    })
})
