import type { DonatePickerData } from './donate.client'

import { Window } from 'happy-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const DATA: DonatePickerData = {
    invalid: 'Bad amount',
    lang: 'fi',
    pay: 'Lahjoita %s €',
    payNoAmount: 'Lahjoita',
    states: { checking: 'Tarkistetaan', failed: 'Epäonnistui', slow: 'Hidas', unavailable: 'Ei käytössä' },
    thanksHeading: 'Kiitos!',
}

const MARKUP = `
<section><h1>Lahjoita</h1>
<div data-donate>
    <p data-status hidden></p>
    <div data-thanks hidden><p>Kiitos</p></div>
    <div class="waiting" data-picker>
        <input name="summa" type="radio" value="10" />
        <input checked name="summa" type="radio" value="30" />
        <input name="summa" type="radio" value="100" />
        <input data-own type="text" />
        <p data-own-error hidden></p>
        <button data-pay type="button">Lahjoita</button>
    </div>
</div>
</section>
<script id="donate-picker-data" type="application/json">${JSON.stringify(DATA)}</script>`

const REFERENCE = 'lahjoitus-fi-abcdefghij0123456789'

type Responder = (url: string, init?: RequestInit) => unknown

/** Loads the script against a fresh page; `respond` answers each fetch with a JSON body, or throws. */
const load = async (search: string, respond: Responder) => {
    const win = new Window({ url: `https://lavanti.fi/fi/lahjoita/${search}` })
    win.document.body.innerHTML = MARKUP
    const assign = vi.fn()
    const replaceState = vi.spyOn(win.history, 'replaceState')
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
        const body = respond(url, init)
        if (body instanceof Error) throw body
        if (body === 500) return new Response('', { status: 500 })

        return new Response(JSON.stringify(body), { status: 200 })
    })
    Object.defineProperty(win.location, 'assign', { value: assign })
    vi.stubGlobal('window', win)
    vi.stubGlobal('document', win.document)
    vi.stubGlobal('fetch', fetchFn)
    vi.resetModules()
    await import('./donate.client')
    const $ = <T extends Element = HTMLElement>(s: string) => win.document.querySelector(s) as unknown as T

    return { $, assign, fetchFn, replaceState, win }
}

/** The picker is laid out from the start, but invisible until online payment is known to be on. */
const shown = ($: (s: string) => HTMLElement) =>
    !$('[data-picker]').hidden && !$('[data-picker]').classList.contains('waiting')

/** Lets the script's awaited fetches settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('donate.client', () => {
    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('shows the picker with the preset amount when online', async () => {
        const { $ } = await load('', () => ({ enabled: true }))
        await vi.waitFor(() => expect(shown($)).toBe(true))
        expect($('[data-pay]').textContent).toBe('Lahjoita 30 €')
        expect($<HTMLButtonElement>('[data-pay]').disabled).toBe(false)
    })

    it('hides the picker when online payments are off', async () => {
        const { $, fetchFn } = await load('', () => ({ enabled: false }))
        await vi.waitFor(() => expect(fetchFn).toHaveBeenCalled())
        await settle()
        expect($('[data-picker]').hidden).toBe(true)
    })

    it('hides the picker when the status check fails', async () => {
        const { $, fetchFn } = await load('', () => new Error('offline'))
        await vi.waitFor(() => expect(fetchFn).toHaveBeenCalled())
        await settle()
        expect($('[data-picker]').hidden).toBe(true)
    })

    it('fills the own amount from ?summa and follows edits', async () => {
        const { $ } = await load('?summa=250', () => ({ enabled: true }))
        await vi.waitFor(() => expect(shown($)).toBe(true))
        const own = $<HTMLInputElement>('[data-own]')
        expect(own.value).toBe('250')
        expect($('[data-pay]').textContent).toBe('Lahjoita 250 €')

        own.value = '5000'
        own.dispatchEvent(new window.Event('input'))
        expect($('[data-own-error]').hidden).toBe(false)
        expect(own.getAttribute('aria-invalid')).toBe('true')
        expect($<HTMLButtonElement>('[data-pay]').disabled).toBe(true)
        expect($('[data-pay]').textContent).toBe('Lahjoita')

        const ten = $<HTMLInputElement>('input[value="10"]')
        ten.checked = true
        ten.dispatchEvent(new window.Event('change'))
        expect(own.value).toBe('')
        expect($('[data-own-error]').hidden).toBe(true)
        expect($('[data-pay]').textContent).toBe('Lahjoita 10 €')
    })

    it('selects a preset from ?summa', async () => {
        const { $ } = await load('?summa=100', () => ({ enabled: true }))
        await vi.waitFor(() => expect(shown($)).toBe(true))
        expect($<HTMLInputElement>('input[value="100"]').checked).toBe(true)
        expect($<HTMLInputElement>('input[value="30"]').checked).toBe(false)
    })

    it('starts a payment and opens MobilePay', async () => {
        const { $, assign, fetchFn } = await load('', (_url, init) =>
            init?.method === 'POST' ? { redirectUrl: 'https://mobilepay.example/pay' } : { enabled: true }
        )
        await vi.waitFor(() => expect(shown($)).toBe(true))
        $('[data-pay]').click()
        await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('https://mobilepay.example/pay'))
        const post = fetchFn.mock.calls.find(([, init]) => init?.method === 'POST')
        expect(JSON.parse(String(post?.[1]?.body))).toEqual({ euros: 30, lang: 'fi' })
    })

    it('reports unavailable when starting fails or returns no https URL', async () => {
        const { $, assign } = await load('', (_url, init) =>
            init?.method === 'POST' ? { redirectUrl: 'javascript:alert(1)' } : { enabled: true }
        )
        await vi.waitFor(() => expect(shown($)).toBe(true))
        $('[data-pay]').click()
        await vi.waitFor(() => expect($('[data-status]').textContent).toBe('Ei käytössä'))
        expect($('[data-picker]').hidden).toBe(true)
        expect(assign).not.toHaveBeenCalled()
    })

    it('reports unavailable when the start request throws', async () => {
        const { $ } = await load('', (_url, init) => (init?.method === 'POST' ? new Error('down') : { enabled: true }))
        await vi.waitFor(() => expect(shown($)).toBe(true))
        $('[data-pay]').click()
        await vi.waitFor(() => expect($('[data-status]').textContent).toBe('Ei käytössä'))
    })

    it('does nothing on pay without a valid amount', async () => {
        const { $, fetchFn } = await load('', () => ({ enabled: true }))
        await vi.waitFor(() => expect(shown($)).toBe(true))
        const own = $<HTMLInputElement>('[data-own]')
        own.value = 'abc'
        own.dispatchEvent(new window.Event('input'))
        const calls = fetchFn.mock.calls.length
        $<HTMLButtonElement>('[data-pay]').disabled = false
        $('[data-pay]').click()
        await settle()
        expect(fetchFn.mock.calls).toHaveLength(calls)
        expect($<HTMLButtonElement>('[data-pay]').disabled).toBe(true)
    })

    it('thanks the donor after a paid return and forgets the reference', async () => {
        const { $, fetchFn, replaceState } = await load(`?maksu=${REFERENCE}`, () => ({ state: 'paid' }))
        await vi.waitFor(() => expect($('[data-thanks]').hidden).toBe(false))
        expect($('h1').textContent).toBe('Kiitos!')
        expect($('[data-status]').hidden).toBe(true)
        expect($('[data-picker]').hidden).toBe(true)
        expect(replaceState).toHaveBeenCalledWith(null, '', '/fi/lahjoita/')
        expect(fetchFn).toHaveBeenCalledTimes(1)
    })

    it('says so after a failed return and shows the picker again', async () => {
        const { $, replaceState } = await load(`?maksu=${REFERENCE}`, (url) =>
            url.includes('maksu=') ? { state: 'failed' } : { enabled: true }
        )
        await vi.waitFor(() => expect(shown($)).toBe(true))
        expect($('[data-status]').textContent).toBe('Epäonnistui')
        expect(replaceState).toHaveBeenCalled()
    })

    it('does nothing without the picker on the page', async () => {
        const win = new Window({ url: 'https://lavanti.fi/' })
        const fetchFn = vi.fn()
        vi.stubGlobal('window', win)
        vi.stubGlobal('document', win.document)
        vi.stubGlobal('fetch', fetchFn)
        vi.resetModules()
        await import('./donate.client')
        await settle()
        expect(fetchFn).not.toHaveBeenCalled()
    })
})
