/**
 * Owner view of MobilePay online donations from /lahjoita (spec: .agents/specs/donate/spec.md):
 *
 *   npm run donations:list
 *
 * Prints every confirmed donation, newest first, then the total per giver across these donations
 * and the approved sign adoptions: "ILMOITETTAVA" from 2 000 euros (named in the election funding
 * disclosure) and "YLI RAJAN" above 6 000 (refund the excess). Donations whose payer did not share
 * a name are listed apart: find the giver in the MobilePay report.
 *
 * Env (.env): ADOPTIONS_TOKEN. ADOPTIONS_URL overrides the site origin (default https://lavanti.fi).
 */

/* eslint-disable import-x/extensions -- node --experimental-strip-types needs explicit extensions */
import type { DonationRow } from '../../src/lib/donations.ts'
import type { Adoption } from '../adoptions/entry.ts'

import { giverTotals, unnamed } from './totals.ts'
/* eslint-enable import-x/extensions */

const ORIGIN = process.env.ADOPTIONS_URL ?? 'https://lavanti.fi'

/** Server text with line breaks and other control characters dropped, so it can't forge output lines. */
const clean = (text: string) => text.replaceAll(/\p{Cc}/gu, ' ')

const exit = (message: string): never => {
    console.error(clean(message))
    process.exit(1)
}

const get = async <T>(path: string): Promise<T> => {
    const token = process.env.ADOPTIONS_TOKEN ?? exit('Missing ADOPTIONS_TOKEN (set it in .env).')
    const res = await fetch(`${ORIGIN}${path}`, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) exit(`GET ${path} failed: ${res.status} ${(await res.text()).slice(0, 200)}`)

    return (await res.json()) as T
}

const euro = (euros: number) => `${euros.toLocaleString('fi-FI', { maximumFractionDigits: 2 })} €`
const FLAG = { ok: '', stop: '  YLI RAJAN (yli 6 000 €)', warn: '  ILMOITETTAVA (≥ 2 000 €)' }

const list = async () => {
    const { donations } = await get<{ donations: DonationRow[] }>('/api/lahjoita/lista')
    const { adoptions } = await get<{ adoptions: Adoption[] }>('/api/adoptoi/pending?status=approved')
    if (!Array.isArray(donations) || !Array.isArray(adoptions)) exit('Unexpected response from the server.')

    console.log(`Lahjoitukset MobilePay onlinella (${Number(donations.length)})`)
    for (const d of donations) {
        const paid = clean(String(d.paid_at).slice(0, 16).replace('T', ' '))
        console.log(`  ${paid}  ${euro(Number(d.cents) / 100).padStart(9)}  ${clean(d.payer_name ?? '–')}`)
    }

    console.log('\nYhteensä lahjoittajittain (lahjoitukset + hyväksytyt kylttiadoptiot)')
    for (const t of giverTotals(donations, adoptions)) {
        console.log(`  ${euro(t.euros).padStart(9)}  ${clean(t.name)}${FLAG[t.check]}`)
    }

    const missing = unnamed(donations)
    if (missing.length > 0) {
        console.log(`\nNimi puuttuu (${Number(missing.length)}): etsi lahjoittaja MobilePayn raportista`)
        for (const d of missing) {
            console.log(`  #${Number(d.id)}  ${clean(String(d.paid_at).slice(0, 10))}  ${euro(Number(d.cents) / 100)}`)
        }
    }
}

const [command] = process.argv.slice(2)
if (command === 'list') await list()
else exit('Usage: npm run donations:list')
