/**
 * Browser glue for DonatePicker.astro. Reads only `?summa=` and `?maksu=`; writes only
 * textContent, hidden flags and the address bar.
 */

import type { Lang } from '../../content/nav'

import { initialSelection, parseOwnAmount, pollDonation, returnedReference } from '../../lib/donateClient'

export interface DonatePickerData {
    invalid: string
    lang: Lang
    /** The pay button with "%s" for the amount. */
    pay: string
    payNoAmount: string
    states: { checking: string; failed: string; slow: string; unavailable: string }
    thanksHeading: string
}

type Query = <T extends Element = HTMLElement>(selector: string) => T

/** Drops `maksu` from the address bar, so a reload or a shared URL doesn't check the payment again. */
const forgetReturn = () => {
    const url = new URL(window.location.href)
    url.searchParams.delete('maksu')
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
}

const isOnline = async (): Promise<boolean> => {
    try {
        const res = await fetch('/api/lahjoita')

        return res.ok && ((await res.json()) as { enabled?: unknown }).enabled === true
    } catch {
        // Offline or blocked: the donation methods below stay the way to give.
        return false
    }
}

const initPicker = (q: Query, root: HTMLElement, data: DonatePickerData, say: (text: string) => void) => {
    const fmt = new Intl.NumberFormat(data.lang === 'en' ? 'en-GB' : `${data.lang}-FI`)
    const radios = [...root.querySelectorAll<HTMLInputElement>('input[name="summa"]')]
    const own = q<HTMLInputElement>('[data-own]')
    const error = q('[data-own-error]')
    const pay = q<HTMLButtonElement>('[data-pay]')

    /** The chosen amount: the own field when it has anything in it, else the checked preset. */
    const chosen = (): null | number => {
        if (own.value.trim() !== '') return parseOwnAmount(own.value)
        const checked = radios.find((r) => r.checked)

        return checked ? Number(checked.value) : null
    }
    const refresh = () => {
        const euros = chosen()
        const bad = own.value.trim() !== '' && euros === null
        error.hidden = !bad
        own.setAttribute('aria-invalid', String(bad))
        pay.disabled = euros === null
        pay.textContent = euros === null ? data.payNoAmount : data.pay.replace('%s', fmt.format(euros))
    }

    const selection = initialSelection(window.location.search)
    if (selection.kind === 'own') {
        for (const r of radios) r.checked = false
        own.value = String(selection.euros)
    } else {
        for (const r of radios) r.checked = Number(r.value) === selection.euros
    }
    for (const r of radios) {
        r.addEventListener('change', () => {
            own.value = ''
            refresh()
        })
    }
    own.addEventListener('input', () => {
        if (own.value.trim() !== '') for (const r of radios) r.checked = false
        refresh()
    })
    refresh()

    pay.addEventListener('click', async () => {
        const euros = chosen()
        if (euros === null) return refresh()
        pay.disabled = true
        let url: unknown
        try {
            const res = await fetch('/api/lahjoita', {
                body: JSON.stringify({ euros, lang: data.lang }),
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
        say(data.states.unavailable)
        q('[data-picker]').hidden = true
    })

    const picker = q('[data-picker]')
    picker.classList.remove('waiting')
    picker.hidden = false
}

const initDonate = async (): Promise<void> => {
    const root = document.querySelector<HTMLElement>('[data-donate]')
    const dataEl = document.getElementById('donate-picker-data')
    if (!root || !dataEl) return
    const data = JSON.parse(dataEl.textContent ?? '{}') as DonatePickerData
    const q: Query = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!
    const status = q('[data-status]')
    const say = (text: string) => {
        status.textContent = text
        status.hidden = false
    }

    const reference = returnedReference(window.location.search)
    if (reference) {
        q('[data-picker]').hidden = true
        say(data.states.checking)
        const state = await pollDonation(reference)
        if (state === 'paid') {
            status.hidden = true
            q('[data-thanks]').hidden = false
            // The page heading asks "how much?"; after a donation it thanks instead.
            const heading = root.closest('section')?.querySelector('h1')
            if (heading) heading.textContent = data.thanksHeading
            forgetReturn()
            return
        }
        if (state === 'pending') {
            // Probably approved and on its way: a pay button would invite a second donation.
            say(data.states.slow)
            return
        }
        say(data.states.failed)
        forgetReturn()
    }

    if (await isOnline()) initPicker(q, root, data, say)
    else q('[data-picker]').hidden = true
}

// Loaded with <script src> from DonatePicker.astro.
void initDonate()
