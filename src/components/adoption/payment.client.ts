/**
 * Browser glue for AdoptionPayment.astro. Reads only the validated query (ref, n, y, u); writes
 * only textContent and the thanks link.
 */

import { parseThanksParams, thanksHref } from '../../lib/adoptionClient'

export interface AdoptionPaymentData {
    almost: Record<number, string>
    continue: string
    donate: Record<number, string>
    refNote: string
    thanksPath: string
}

const initAdoptionPayment = (): void => {
    const root = document.querySelector<HTMLElement>('[data-payment]')
    const dataEl = document.getElementById('adoption-payment-data')
    if (!root || !dataEl) return
    const data = JSON.parse(dataEl.textContent ?? '{}') as AdoptionPaymentData
    const q = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!

    const params = parseThanksParams(window.location.search)
    if (!params) {
        q('[data-invalid]').hidden = false
        return
    }
    q('[data-valid]').hidden = false

    const donated = q<HTMLAnchorElement>('[data-donated]')
    donated.href = thanksHref(data.thanksPath, params)
    if (params.company) {
        // A company pays later by invoice: no MobilePay block, just the note and a way on.
        q('[data-private]').hidden = true
        q('[data-company]').hidden = false
        donated.textContent = data.continue
    } else {
        q('[data-almost]').textContent = data.almost[params.quantity]
        q('[data-donate]').textContent = data.donate[params.quantity]
        q('[data-ref-note]').textContent = data.refNote.replace('%s', () => params.ref)
        q<HTMLButtonElement>('[data-ref-copy]').dataset.copy = params.ref
    }
}

// Loaded with <script src> from AdoptionPayment.astro.
initAdoptionPayment()
