import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import { renderAstroComponent } from '../../tests/helpers'
import SignAdoptionForm from './SignAdoptionForm.astro'
import VolunteerForm from './VolunteerForm.astro'

// Mount each rendered form in its own happy-dom window. Load only the scripts under test, never Turnstile.
const mount = async (component: typeof VolunteerForm) => {
    vi.stubEnv('SITE_TODAY', '')
    const root = await renderAstroComponent(component, { props: { lang: 'en' } })
    const document = root.ownerDocument
    const window = document.defaultView!
    onTestFinished(() => window.close())
    root.querySelectorAll('script[src]').forEach((script) => script.remove())
    document.body.append(root)
    vi.stubGlobal('document', document)
    vi.stubGlobal('window', window)
    vi.stubGlobal('location', window.location)
    vi.stubGlobal('FormData', window.FormData)
    vi.stubGlobal('HTMLElement', window.HTMLElement)
    await import('./formDeadline.client')
    const form = document.querySelector('form')!
    const submit = () => form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))

    return { form, notice: document.getElementById('suljettu')!, submit, window }
}

describe('form intake in a stale tab', () => {
    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllEnvs()
        vi.unstubAllGlobals()
        vi.resetModules()
    })

    it('blocks submission before the form can save or send data if the timer has not fired', async () => {
        vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(new Date('2027-07-30T20:00:00Z'))
        const { form, notice, submit, window } = await mount(VolunteerForm)
        const send = vi.fn()
        form.addEventListener('submit', send)
        expect(submit()).toBe(true)
        form.querySelector<HTMLInputElement>('input[name="email"]')!.focus()

        vi.setSystemTime(new Date('2027-07-30T21:00:00Z'))
        expect(submit()).toBe(false)
        expect(send).toHaveBeenCalledTimes(1)
        expect(window.document.activeElement).toBe(notice)
    })

    it('closes a restored page without stealing focus from outside the form', async () => {
        vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(new Date('2027-07-30T20:00:00Z'))
        const { notice, window } = await mount(VolunteerForm)
        const button = window.document.createElement('button')
        window.document.body.append(button)
        button.focus()

        vi.setSystemTime(new Date('2027-08-01T12:00:00Z'))
        window.dispatchEvent(new window.Event('pageshow'))
        expect(notice.classList.contains('closed')).toBe(true)
        expect(window.document.activeElement).toBe(button)
    })

    it('offers a retry after failed verification but not after the server closes intake', async () => {
        vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(new Date('2027-08-29T20:00:00Z'))
        const { form, notice, submit, window } = await mount(SignAdoptionForm)
        const post = vi
            .fn()
            .mockResolvedValueOnce(Response.json({ error: 'varmistus' }, { status: 400 }))
            .mockResolvedValueOnce(Response.json({ error: 'suljettu' }, { status: 410 }))
        vi.stubGlobal('fetch', async (url: string) =>
            url.endsWith('/seina') ? Response.json({ names: [], signs: null }) : post()
        )
        window.turnstile = { reset: vi.fn() }
        form.querySelector<HTMLInputElement>('input[name="unnamed"]')!.checked = true
        form.querySelector<HTMLInputElement>('input[name="email"]')!.value = 'test@example.invalid'
        await import('./adoption/form.client')

        submit()
        await vi.waitFor(() => expect(window.turnstile?.reset).toHaveBeenCalledTimes(1))
        expect(notice.classList.contains('closed')).toBe(false)
        submit()
        await vi.waitFor(() => expect(notice.classList.contains('closed')).toBe(true))
        expect(window.location.hash).toBe('#suljettu')
        expect(window.sessionStorage.getItem('adoptoi')).toBeNull()
        expect(window.turnstile.reset).toHaveBeenCalledTimes(1)
    })
})
