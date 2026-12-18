/**
 * Browser glue for AdoptionPayment.astro. Reads only the validated query (ref, n, y, u, mp) and the
 * adopter's own sessionStorage entry; writes only textContent and the thanks link.
 */

import {
    parseThanksParams,
    pollPayment,
    readStoredAdoption,
    thanksHref,
    type ThanksParams,
} from '../../lib/adoptionClient'

export interface AdoptionPaymentData {
    almost: Record<number, string>
    continue: string
    donate: Record<number, string>
    online: { checking: string; donate: Record<number, string>; failed: string; slow: string; unavailable: string }
    refNote: string
    thanksPath: string
    transferMessage: string
}

type Query = <T extends Element = HTMLElement>(selector: string) => T

/**
 * MobilePay online, when the server has it switched on: a button that opens MobilePay with the
 * amount filled in, and the check when MobilePay sends the donor back with `mp=1`.
 */
const initOnline = async (q: Query, data: AdoptionPaymentData, params: ThanksParams, token: string) => {
    const status = q('[data-online-status]')
    const say = (text: string) => {
        status.textContent = text
        status.hidden = false
    }

    if (params.returned) {
        say(data.online.checking)
        const state = await pollPayment(params.ref)
        if (state === 'paid') {
            window.location.replace(thanksHref(data.thanksPath, params))
            return
        }
        if (state === 'pending') {
            // Probably approved and still on its way: the number would invite a second donation.
            say(data.online.slow)
            q('[data-manual]').hidden = true
            return
        }
        say(data.online.failed)
    }

    // Starting a payment needs the edit token, which only the tab that sent the form holds.
    if (!token) return
    let enabled = false
    try {
        const res = await fetch('/api/adoptoi/maksu')
        enabled = res.ok && ((await res.json()) as { enabled?: unknown }).enabled === true
    } catch {
        // Offline or blocked: the number stays.
    }
    if (!enabled) return

    const online = q('[data-online]')
    const button = q<HTMLButtonElement>('[data-online-donate]')
    q('[data-manual]').hidden = true
    online.hidden = false
    button.textContent = data.online.donate[params.quantity]
    button.addEventListener('click', async () => {
        button.disabled = true
        let url: unknown
        try {
            const res = await fetch('/api/adoptoi/maksu', {
                body: JSON.stringify({ ref: params.ref, token }),
                headers: { 'Content-Type': 'application/json' },
                method: 'POST',
            })
            if (res.ok) url = ((await res.json()) as { redirectUrl?: unknown }).redirectUrl
        } catch {
            // Reported below as unavailable.
        }
        if (typeof url === 'string' && url.startsWith('https://')) {
            window.location.assign(url)
            return
        }
        // MobilePay doesn't answer: back to the number.
        say(data.online.unavailable)
        online.hidden = true
        q('[data-manual]').hidden = false
    })
}

const initAdoptionPayment = async (): Promise<void> => {
    const root = document.querySelector<HTMLElement>('[data-payment]')
    const dataEl = document.getElementById('adoption-payment-data')
    if (!root || !dataEl) return
    const data = JSON.parse(dataEl.textContent ?? '{}') as AdoptionPaymentData
    const q: Query = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!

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
        return
    }
    q('[data-almost]').textContent = data.almost[params.quantity]
    q('[data-donate]').textContent = data.donate[params.quantity]
    q('[data-ref-note]').textContent = data.refNote.replace('%s', () => params.ref)
    q('[data-transfer-message]').textContent = data.transferMessage.replace('%s', () => params.ref)
    q<HTMLButtonElement>('[data-ref-copy]').dataset.copy = params.ref

    const stored = readStoredAdoption(() => window.sessionStorage)
    await initOnline(q, data, params, stored && stored.ref === params.ref ? stored.token : '')
}

// Loaded with <script src> from AdoptionPayment.astro.
void initAdoptionPayment()
