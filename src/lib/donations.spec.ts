import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeDb } from '../../tests/formFakes'
import { fakeMobilePay, MOBILEPAY_ENV } from '../../tests/mobilePayFakes'
import { isValidEuros, parseSumma } from './donationAmounts'
import {
    donationReference,
    handleDonateLink,
    handleDonationList,
    handleDonationStart,
    handleDonationStatus,
    langOfReference,
} from './donations'
import { resetTokenCache } from './mobilePay'

const NOW = new Date('2026-12-22T10:15:00Z')
const RANDOM = 'abcdefghij0123456789'
const random = () => RANDOM
const REFERENCE = `lahjoitus-fi-${RANDOM}`
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Instagram 350.0'
const LANDING = 'https://landing.vipps.no?token=x'

const online = (results: Record<string, unknown[]> = {}) => {
    const fake = fakeDb(results)

    return { calls: fake.calls, env: { ...MOBILEPAY_ENV, DB: fake.db, MOBILEPAY_WEBHOOK_SECRET: 'whsec' } }
}

beforeEach(resetTokenCache)

describe('amounts', () => {
    it.each([10, 30, 1000])('accepts %s', (euros) => expect(isValidEuros(euros)).toBe(true))
    it.each([9, 1001, 25.5, '30', Number.NaN, null])('refuses %s', (euros) => expect(isValidEuros(euros)).toBe(false))

    it('reads ?summa= as plain whole euros only', () => {
        expect(parseSumma('50')).toBe(50)
        expect(parseSumma('1000')).toBe(1000)
        for (const bad of [null, '', '5', '5000', '5e1', '50.0', ' 50', '-50', '0x32']) {
            expect(parseSumma(bad)).toBeNull()
        }
    })
})

describe('references', () => {
    it('carries the locale and 20 random base36 characters', () => {
        const reference = donationReference('sv')
        expect(reference).toMatch(/^lahjoitus-sv-[0-9a-z]{20}$/)
        expect(reference.length).toBeLessThanOrEqual(64)
        expect(donationReference('sv')).not.toBe(reference)
        expect(langOfReference(reference)).toBe('sv')
    })

    it('reads no locale from anything else', () => {
        for (const bad of ['adoptoi-K-12345-abc', 'lahjoitus-de-abcdefghij0123456789', `${REFERENCE}x`]) {
            expect(langOfReference(bad)).toBeNull()
        }
    })
})

describe('GET /lahjoita', () => {
    const get = (query: string, ua = PHONE, headers: Record<string, string> = {}) =>
        new Request(`https://lavanti.fi/lahjoita${query}`, {
            headers: { 'Sec-Fetch-Mode': 'navigate', 'User-Agent': ua, ...headers },
        })

    it('opens the donation page and counts the click as form', async () => {
        const { calls, env } = online()
        const mp = fakeMobilePay()
        const res = await handleDonateLink(get('?utm_source=ig'), env, mp.fetchFn, NOW, random)
        expect(res.status).toBe(302)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/lahjoita/?utm_source=ig')
        expect(calls[0].args).toEqual(['2026-12-22T10:00:00Z', 'ig', null, 'form'])
        expect(mp.calls).toHaveLength(0)
    })

    it('sends a direct amount link straight to MobilePay', async () => {
        const { calls, env } = online()
        const mp = fakeMobilePay({ redirectUrl: LANDING })
        const res = await handleDonateLink(get('?summa=50&utm_source=ig'), env, mp.fetchFn, NOW, random)
        expect(res.status).toBe(302)
        expect(res.headers.get('Location')).toBe(LANDING)
        expect(res.headers.get('Cache-Control')).toBe('no-store')
        expect(JSON.parse(mp.calls[1].init.body as string)).toMatchObject({
            amount: { currency: 'EUR', value: 5000 },
            paymentDescription: 'Lahjoitus vaalikeräykseen',
            profile: { scope: 'name' },
            reference: REFERENCE,
            returnUrl: `https://lavanti.fi/fi/lahjoita/?maksu=${REFERENCE}`,
            userFlow: 'WEB_REDIRECT',
        })
        expect(calls).toHaveLength(1)
        expect(calls[0].args).toEqual(['2026-12-22T10:00:00Z', 'ig', null, 'direct'])
    })

    it.each([
        ['WhatsApp', 'WhatsApp/2.23.20.0'],
        ['Facebook', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'],
        ['Meta', 'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)'],
        ['Telegram', 'TelegramBot (like TwitterBot)'],
        ['Slack', 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)'],
        ['Skype', 'Mozilla/5.0 (Windows NT 6.1; WOW64) SkypeUriPreview Preview/0.5'],
        ['Google', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'],
        ['Mastodon', 'Mastodon/4.5.0 (http.rb/5.3.1; +https://mastodon.social/)'],
        ['Bluesky', 'Bluesky Cardyb/1.1; +mailto:support@bsky.app'],
        ['no user agent', ''],
    ])('gives the %s link preview the page, not a payment', async (_, ua) => {
        const { env } = online()
        const mp = fakeMobilePay({ redirectUrl: LANDING })
        const res = await handleDonateLink(get('?summa=50', ua), env, mp.fetchFn, NOW, random)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/lahjoita/?summa=50')
        expect(mp.calls).toHaveLength(0)
    })

    it('starts the payment in a browser without fetch metadata, but does not count the click', async () => {
        const { calls, env } = online()
        const mp = fakeMobilePay({ redirectUrl: LANDING })
        const old = new Request('https://lavanti.fi/lahjoita?summa=50', { headers: { 'User-Agent': PHONE } })
        const res = await handleDonateLink(old, env, mp.fetchFn, NOW, random)
        expect(res.headers.get('Location')).toBe(LANDING)
        expect(calls).toHaveLength(0)
    })

    it('gives a prefetch the page, not a payment', async () => {
        const { env } = online()
        const mp = fakeMobilePay({ redirectUrl: LANDING })
        const headers = { 'Sec-Fetch-Mode': 'no-cors', 'Sec-Purpose': 'prefetch' }
        const res = await handleDonateLink(get('?summa=50', PHONE, headers), env, mp.fetchFn, NOW, random)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/lahjoita/?summa=50')
        expect(mp.calls).toHaveLength(0)
    })

    it('gives an invalid amount the page', async () => {
        const { env } = online()
        const mp = fakeMobilePay({ redirectUrl: LANDING })
        const res = await handleDonateLink(get('?summa=5'), env, mp.fetchFn, NOW, random)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/lahjoita/?summa=5')
        expect(mp.calls).toHaveLength(0)
    })

    it('gives the page while online mode is off', async () => {
        const { env } = online()
        const mp = fakeMobilePay({ redirectUrl: LANDING })
        const off = { ...env, MOBILEPAY_WEBHOOK_SECRET: undefined }
        const res = await handleDonateLink(get('?summa=50'), off, mp.fetchFn, NOW, random)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/lahjoita/?summa=50')
        expect(mp.calls).toHaveLength(0)
    })

    it('falls back to the page when MobilePay fails', async () => {
        const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const { calls, env } = online()
        const res = await handleDonateLink(get('?summa=50'), env, fakeMobilePay({}, 500).fetchFn, NOW, random)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/lahjoita/?summa=50')
        expect(calls[0].args.at(-1)).toBe('form')
        expect(errorLog).toHaveBeenCalledOnce()
        errorLog.mockRestore()
    })

    describe('when MobilePay does not answer', () => {
        beforeEach(() => vi.useFakeTimers())
        afterEach(() => vi.useRealTimers())

        it('falls back to the page after 8 s', async () => {
            const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
            const { env } = online()
            const hang = (url: string) =>
                url.endsWith('/accesstoken/get')
                    ? Promise.resolve(Response.json({ access_token: 'at', expires_in: '86398' }))
                    : new Promise<Response>(() => undefined)
            const pending = handleDonateLink(get('?summa=50'), env, hang, NOW, random)
            await vi.advanceTimersByTimeAsync(8000)
            const res = await pending
            expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/lahjoita/?summa=50')
            errorLog.mockRestore()
        })
    })
})

describe('POST /api/lahjoita', () => {
    const post = (body: unknown) =>
        new Request('https://lavanti.fi/api/lahjoita', {
            body: typeof body === 'string' ? body : JSON.stringify(body),
            method: 'POST',
        })

    it('starts a payment for the chosen amount and stores nothing', async () => {
        const { calls, env } = online()
        const mp = fakeMobilePay({ redirectUrl: LANDING })
        const res = await handleDonationStart(post({ euros: 30, lang: 'sv' }), env, mp.fetchFn, NOW, random)
        expect(await res.json()).toEqual({ redirectUrl: LANDING })
        expect(JSON.parse(mp.calls[1].init.body as string)).toMatchObject({
            amount: { currency: 'EUR', value: 3000 },
            paymentDescription: 'Gåva till valinsamlingen',
            reference: `lahjoitus-sv-${RANDOM}`,
            returnUrl: `https://lavanti.fi/sv/donera/?maksu=lahjoitus-sv-${RANDOM}`,
        })
        expect(calls).toHaveLength(0)
    })

    it.each([9, 1001, 25.5, '30'])('refuses %s euros without calling MobilePay', async (euros) => {
        const { env } = online()
        const mp = fakeMobilePay({ redirectUrl: LANDING })
        const res = await handleDonationStart(post({ euros, lang: 'fi' }), env, mp.fetchFn)
        expect(res.status).toBe(400)
        expect(await res.json()).toEqual({ error: 'summa' })
        expect(mp.calls).toHaveLength(0)
    })

    it('refuses an unknown locale or a body that is not JSON', async () => {
        const { env } = online()
        const mp = fakeMobilePay()
        for (const body of [{ euros: 30, lang: 'de' }, { euros: 30 }, 'not json']) {
            const res = await handleDonationStart(post(body), env, mp.fetchFn)
            expect(res.status).toBe(400)
            expect(await res.json()).toEqual({ error: 'lomake' })
        }
    })

    it('answers 503 while online mode is off or MobilePay fails', async () => {
        const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const { env } = online()
        const off = { ...env, MOBILEPAY_WEBHOOK_SECRET: undefined }
        expect((await handleDonationStart(post({ euros: 30, lang: 'fi' }), off, fakeMobilePay().fetchFn)).status).toBe(
            503
        )
        const down = await handleDonationStart(post({ euros: 30, lang: 'fi' }), env, fakeMobilePay({}, 500).fetchFn)
        expect(down.status).toBe(503)
        expect(await down.json()).toEqual({ error: 'palvelu' })
        errorLog.mockRestore()
    })
})

describe('GET /api/lahjoita', () => {
    const status = (reference?: string) =>
        new Request(`https://lavanti.fi/api/lahjoita${reference === undefined ? '' : `?maksu=${reference}`}`)
    const authorized = {
        aggregate: { authorizedAmount: { value: 5000 }, capturedAmount: { value: 0 } },
        state: 'AUTHORIZED',
        userDetails: { firstName: 'Maija', lastName: 'Meikäläinen' },
    }

    it('reports whether online mode is on', async () => {
        const { env } = online()
        expect(await (await handleDonationStatus(status(), env, fakeMobilePay().fetchFn)).json()).toEqual({
            enabled: true,
        })
        const off = { ...env, MOBILEPAY_WEBHOOK_SECRET: undefined }
        expect(await (await handleDonationStatus(status(), off, fakeMobilePay().fetchFn)).json()).toEqual({
            enabled: false,
        })
    })

    it('captures a confirmed payment and writes one row', async () => {
        const { calls, env } = online()
        const mp = fakeMobilePay((url) =>
            url.endsWith('/capture') ? { aggregate: { capturedAmount: { value: 5000 } } } : authorized
        )
        const res = await handleDonationStatus(status(REFERENCE), env, mp.fetchFn, NOW)
        expect(await res.json()).toEqual({ state: 'paid' })
        const capture = mp.calls.find((c) => c.url.endsWith('/capture'))
        expect(JSON.parse(capture?.init.body as string)).toEqual({
            modificationAmount: { currency: 'EUR', value: 5000 },
        })
        expect(calls).toEqual([
            {
                args: [REFERENCE, 5000, 'fi', 'Maija Meikäläinen', NOW.toISOString()],
                sql: 'INSERT OR IGNORE INTO donations (mp_reference, cents, lang, payer_name, paid_at) VALUES (?, ?, ?, ?, ?)',
            },
        ])
    })

    it('captures nothing twice on a replay', async () => {
        const { calls, env } = online()
        const captured = { ...authorized, aggregate: { ...authorized.aggregate, capturedAmount: { value: 5000 } } }
        const mp = fakeMobilePay(captured)
        const res = await handleDonationStatus(status(REFERENCE), env, mp.fetchFn, NOW)
        expect(await res.json()).toEqual({ state: 'paid' })
        expect(mp.calls.some((c) => c.url.endsWith('/capture'))).toBe(false)
        expect(calls[0].sql).toContain('INSERT OR IGNORE')
    })

    it.each([
        ['ABORTED', 'failed'],
        ['EXPIRED', 'failed'],
        ['TERMINATED', 'failed'],
        ['CREATED', 'pending'],
    ])('answers %s as %s and writes nothing', async (state, expected) => {
        const { calls, env } = online()
        const mp = fakeMobilePay({ aggregate: {}, state })
        const res = await handleDonationStatus(status(REFERENCE), env, mp.fetchFn, NOW)
        expect(await res.json()).toEqual({ state: expected })
        expect(calls).toHaveLength(0)
    })

    it('answers failed for a reference this site did not make, without calling MobilePay', async () => {
        const { env } = online()
        const mp = fakeMobilePay(authorized)
        for (const bad of ['adoptoi-K-12345-x', 'lahjoitus-fi-short', '']) {
            expect(await (await handleDonationStatus(status(bad), env, mp.fetchFn)).json()).toEqual({
                state: 'failed',
            })
        }
        expect(mp.calls).toHaveLength(0)
    })

    it('answers 503 when MobilePay fails', async () => {
        const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const { env } = online()
        const res = await handleDonationStatus(status(REFERENCE), env, fakeMobilePay({}, 500).fetchFn, NOW)
        expect(res.status).toBe(503)
        errorLog.mockRestore()
    })
})

describe('closing at 00:00 Europe/Helsinki on 30 August 2027', () => {
    const LAST = new Date('2027-08-29T20:59:59.999Z')
    const CLOSED = new Date('2027-08-29T21:00:00Z')
    const enabled = new Request('https://lavanti.fi/api/lahjoita')
    const link = () =>
        new Request('https://lavanti.fi/lahjoita?summa=50', {
            headers: { 'Sec-Fetch-Mode': 'navigate', 'User-Agent': PHONE },
        })
    const start = () =>
        new Request('https://lavanti.fi/api/lahjoita', {
            body: JSON.stringify({ euros: 30, lang: 'fi' }),
            method: 'POST',
        })

    it('starts payments until the last millisecond', async () => {
        const { env } = online()
        const { fetchFn } = fakeMobilePay({ redirectUrl: LANDING })
        expect(await (await handleDonationStatus(enabled, env, fetchFn, LAST)).json()).toEqual({ enabled: true })
        expect((await handleDonationStart(start(), env, fetchFn, LAST)).status).toBe(200)
        expect((await handleDonateLink(link(), env, fetchFn, LAST)).headers.get('Location')).toBe(LANDING)
    })

    it('starts no payment afterwards', async () => {
        const { env } = online()
        const mp = fakeMobilePay({ redirectUrl: LANDING })
        expect(await (await handleDonationStatus(enabled, env, mp.fetchFn, CLOSED)).json()).toEqual({ enabled: false })
        expect((await handleDonationStart(start(), env, mp.fetchFn, CLOSED)).status).toBe(503)
        expect((await handleDonateLink(link(), env, mp.fetchFn, CLOSED)).headers.get('Location')).toBe(
            'https://lavanti.fi/fi/lahjoita/?summa=50'
        )
        expect(mp.calls).toHaveLength(0)
    })

    it('still captures a payment started before closing, but stores no row', async () => {
        const { calls, env } = online()
        const mp = fakeMobilePay({
            aggregate: { authorizedAmount: { value: 5000 }, capturedAmount: { value: 0 } },
            state: 'AUTHORIZED',
        })
        const returned = new Request(`https://lavanti.fi/api/lahjoita?maksu=${REFERENCE}`)
        expect(await (await handleDonationStatus(returned, env, mp.fetchFn, CLOSED)).json()).toEqual({ state: 'paid' })
        expect(mp.calls.some((c) => c.url.endsWith('/capture'))).toBe(true)
        expect(calls).toHaveLength(0)
    })
})

describe('GET /api/lahjoita/lista', () => {
    const list = (token?: string) =>
        new Request('https://lavanti.fi/api/lahjoita/lista', {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
    const row = { cents: 5000, id: 1, lang: 'fi', paid_at: NOW.toISOString(), payer_name: 'Maija Meikäläinen' }

    it('needs the owner token', async () => {
        const { db } = fakeDb({ 'FROM donations': [row] })
        expect((await handleDonationList(list(), { ADOPTIONS_TOKEN: 'admin', DB: db })).status).toBe(401)
        expect((await handleDonationList(list('wrong'), { ADOPTIONS_TOKEN: 'admin', DB: db })).status).toBe(401)
        expect((await handleDonationList(list('admin'), { DB: db })).status).toBe(401)
    })

    it('lists confirmed donations', async () => {
        const { db } = fakeDb({ 'FROM donations': [row] })
        const res = await handleDonationList(list('admin'), { ADOPTIONS_TOKEN: 'admin', DB: db })
        expect(await res.json()).toEqual({ donations: [row] })
    })
})
