/**
 * Browser-side helpers for the donation page (spec: .agents/specs/donate/spec.md), kept free of
 * the DOM so they are unit-tested here. donate.client.ts wires them to the page.
 */
import { DEFAULT_EUROS, isValidEuros, parseSumma, PRESETS } from './donationAmounts'

export type DonationState = 'failed' | 'paid' | 'pending'

/** What the page selects on load: a preset button, or the own-amount field with its value. */
export type Selection = { euros: number; kind: 'own' } | { euros: number; kind: 'preset' }

/** `?summa=N` picks a preset when N is one, else fills the own amount; anything invalid gives 30 €. */
export const initialSelection = (search: string): Selection => {
    const euros = parseSumma(new URLSearchParams(search).get('summa'))
    if (euros === null) return { euros: DEFAULT_EUROS, kind: 'preset' }

    return (PRESETS as readonly number[]).includes(euros) ? { euros, kind: 'preset' } : { euros, kind: 'own' }
}

/** The own-amount field as whole euros, or null when it isn't 10–1 000 in plain digits. */
export const parseOwnAmount = (value: string): null | number => {
    const trimmed = value.replace(/\s/g, '')
    if (!/^\d{1,4}$/.test(trimmed)) return null
    const euros = Number(trimmed)

    return isValidEuros(euros) ? euros : null
}

const RETURN = /^lahjoitus-(en|fi|sv)-[0-9a-z]{20}$/

/** The reference MobilePay sent the donor back with, or null. */
export const returnedReference = (search: string): null | string => {
    const reference = new URLSearchParams(search).get('maksu')

    return reference !== null && RETURN.test(reference) ? reference : null
}

/**
 * Asks `/api/lahjoita?maksu=` until MobilePay has an answer: `paid` or `failed`, or `pending` when
 * `tries` run out or the check doesn't respond.
 */
export const pollDonation = async (
    reference: string,
    fetchFn: typeof fetch = fetch,
    tries = 15,
    wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
): Promise<DonationState> => {
    // Only a well-formed reference ever reaches the request, whoever calls this.
    if (!RETURN.test(reference)) return 'failed'
    for (let i = 0; i < tries; i++) {
        if (i > 0) await wait(2000)
        try {
            const res = await fetchFn(`/api/lahjoita?${new URLSearchParams({ maksu: reference }).toString()}`)
            const state = res.ok ? ((await res.json()) as { state?: string }).state : undefined
            if (state === 'paid' || state === 'failed') return state
        } catch {
            // Offline for a moment: try again.
        }
    }

    return 'pending'
}
