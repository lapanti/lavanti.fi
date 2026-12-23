/**
 * Per-giver totals for `npm run donations:list` (spec: .agents/specs/donate/spec.md): MobilePay
 * online donations from /lahjoita plus approved sign adoptions, keyed the same way as the adoption
 * CLI, so the 2 000 € disclosure threshold and the 6 000 € cap count every channel on the site.
 */

/* eslint-disable import-x/extensions -- node --experimental-strip-types needs explicit extensions */
import type { DonationRow } from '../../src/lib/donations.ts'

import { type Adoption, type CapCheck, capCheck, donation, payerKey } from '../adoptions/entry.ts'
/* eslint-enable import-x/extensions */

export interface GiverTotal {
    check: CapCheck
    euros: number
    /** The name as MobilePay or the form gave it first. */
    name: string
}

/** Donations without a shared name: the giver must be found in the MobilePay report. */
export const unnamed = (donations: DonationRow[]): DonationRow[] => donations.filter((d) => !d.payer_name?.trim())

/** Totals per giver, largest first, across donations and approved adoptions. */
export const giverTotals = (donations: DonationRow[], approved: Adoption[]): GiverTotal[] => {
    const totals = new Map<string, { euros: number; name: string }>()
    const add = (key: string, name: string, euros: number) => {
        const entry = totals.get(key) ?? { euros: 0, name }
        totals.set(key, { euros: entry.euros + euros, name: entry.name })
    }
    for (const d of donations) {
        const name = d.payer_name?.trim()
        if (name) add(payerKey({ company_name: null, payer_name: name, sign_name: null }), name, d.cents / 100)
    }
    for (const row of approved)
        add(payerKey(row), row.company_name ?? row.payer_name ?? row.sign_name ?? '', donation(row))

    return [...totals.values()]
        .map((t) => ({ check: capCheck(t.euros), euros: t.euros, name: t.name }))
        .sort((a, b) => b.euros - a.euros || a.name.localeCompare(b.name, 'fi'))
}
