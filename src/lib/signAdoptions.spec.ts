import type { D1Like } from './formHandling'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { onRequestPost as submitAdoption } from '../../functions/api/adoptoi'
import { onRequestGet as paymentStatus } from '../../functions/api/adoptoi/maksu'
import { onRequestPost as receivePayment } from '../../functions/api/adoptoi/mobilepay'
import { fakeDb, localPages, turnstile } from '../../tests/formFakes'
import { fakeMobilePay, MOBILEPAY_ENV, signedWebhook } from '../../tests/mobilePayFakes'
import { resetTokenCache } from './mobilePay'
import {
    ADOPTION_MUNICIPALITIES,
    DISTRICT_MUNICIPALITIES,
    handleAction,
    handleMobilePayWebhook,
    handlePayStart,
    handlePayStatus,
    handlePending,
    handleRevoke,
    handleStats,
    handleSubmit,
    handleWall,
    hashToken,
    isValidBusinessId,
    isValidSignName,
    newEditToken,
    newRefCode,
    NO_PREFERENCE,
    normaliseName,
    parseAdoption,
} from './signAdoptions'

const form = (fields: Record<string, string>) => {
    const f = new FormData()
    for (const [k, v] of Object.entries(fields)) f.append(k, v)

    return f
}

const valid = {
    'cf-turnstile-response': 'tok',
    consent_print: 'yes',
    email: 'Testi@Example.fi',
    lang: 'fi',
    municipality: 'kirkkonummi',
    quantity: '2',
    sign_name: '  Åsa  Ødegaard ',
    utm_campaign: 'Adoptoi',
    utm_source: 'instagram',
}

const company = {
    ...valid,
    billing_address: 'laskut@paja.fi',
    business_id: '0112038-9',
    company_name: '3D-Paja Oy',
    consent_company: 'yes',
    sign_name: '3D-Paja Oy',
}

/** "En halua nimeäni kylttiin": the name and the name consent are left out. */
const unnamed = {
    'cf-turnstile-response': 'tok',
    email: 'testi@example.fi',
    lang: 'fi',
    municipality: 'espoo',
    quantity: '2',
    unnamed: 'yes',
}

const NOW = new Date('2026-11-14T12:00:00Z')
const gen = { ref: () => 'K-12345', token: () => 'secret-token' }

const post = (fields: Record<string, string>, accept = 'application/json') =>
    new Request('https://lavanti.fi/api/adoptoi', { body: form(fields), headers: { Accept: accept }, method: 'POST' })

const env = (db = fakeDb().db) => ({ DB: db, TURNSTILE_SECRET: 's' })

describe('municipalities', () => {
    it('lists the 25 district municipalities without Helsinki, plus no preference', () => {
        expect(DISTRICT_MUNICIPALITIES).toHaveLength(25)
        expect(DISTRICT_MUNICIPALITIES).not.toContain('helsinki')
        expect(ADOPTION_MUNICIPALITIES.at(-1)).toBe('ei-toivetta')
    })
})

describe('name rules', () => {
    it('normalises to NFC and collapses whitespace', () => {
        expect(normaliseName(' Äijä   Ö ')).toBe('Äijä Ö')
    })

    it('accepts letters in any script and the allowed punctuation', () => {
        for (const n of ['Sjoerd', 'Åsa Ødegaard', "O'Brien", 'Anna-Liisa K.', 'Ló’pez']) {
            expect(isValidSignName(n, false)).toBe(true)
        }
    })

    it('rejects digits and & without a company, too short and too long names', () => {
        expect(isValidSignName('3D-Paja Oy', false)).toBe(false)
        expect(isValidSignName('A & B', false)).toBe(false)
        expect(isValidSignName('A', false)).toBe(false)
        expect(isValidSignName('a'.repeat(25), false)).toBe(false)
        expect(isValidSignName('<b>', false)).toBe(false)
        expect(isValidSignName('3D-Paja & Co Oy', true)).toBe(true)
    })
})

describe('isValidBusinessId', () => {
    it('checks the Y-tunnus check digit', () => {
        expect(isValidBusinessId('0112038-9')).toBe(true)
        expect(isValidBusinessId('0112038-8')).toBe(false)
        expect(isValidBusinessId('1572860-0')).toBe(true)
        expect(isValidBusinessId('112038-9')).toBe(false)
    })

    it('rejects a remainder of 1, which has no valid check digit', () => {
        // 0000110: 1 × 8 + 1 × 4 = 12, and 12 mod 11 = 1.
        expect(isValidBusinessId('0000110-0')).toBe(false)
        expect(isValidBusinessId('0000110-1')).toBe(false)
    })
})

describe('parseAdoption', () => {
    it('accepts a private adoption and normalises it', () => {
        const r = parseAdoption(form(valid), NOW)
        expect(r.ok).toBe(true)
        if (!r.ok) return
        expect(r.row).toMatchObject({
            company_name: null,
            consent_company_at: null,
            consent_page_at: null,
            consent_print_at: NOW.toISOString(),
            consent_public_at: null,
            email: 'testi@example.fi',
            public: 0,
            quantity: 2,
            sign_name: 'Åsa Ødegaard',
            utm_campaign: 'adoptoi',
            utm_source: 'instagram',
        })
    })

    it('accepts a donation without a name: no name, print or person consent needed', () => {
        const r = parseAdoption(form(unnamed), NOW)
        expect(r.ok).toBe(true)
        if (!r.ok) return
        expect(r.row).toMatchObject({
            consent_page_at: null,
            consent_print_at: null,
            consent_public_at: null,
            named: 0,
            public: 0,
            quantity: 2,
            sign_name: null,
        })
    })

    it('takes the optional "Miksi adoptoin?" with the form, normalised; empty is none', () => {
        const r = parseAdoption(form({ ...valid, message: '  Siksi,  että ' }), NOW)
        expect(r.ok && r.row.message).toBe('Siksi, että')
        const none = parseAdoption(form(valid), NOW)
        expect(none.ok && none.row.message).toBeNull()
    })

    it('rejects a message over 140 characters or with control characters', () => {
        expect(parseAdoption(form({ ...valid, message: 'x'.repeat(141) }), NOW)).toEqual({
            error: 'message',
            ok: false,
        })
        expect(parseAdoption(form({ ...valid, message: 'Hei \u202Eabc' }), NOW)).toEqual({
            error: 'message',
            ok: false,
        })
    })

    it('drops the message of a donation without a name: it would show next to a name', () => {
        const r = parseAdoption(form({ ...unnamed, message: 'Siksi' }), NOW)
        expect(r.ok && r.row.message).toBeNull()
    })

    it('ignores a name and opt-ins posted with the no-name toggle on', () => {
        const r = parseAdoption(
            form({ ...valid, page: 'yes', public: 'yes', sign_name: 'Mikko 2', unnamed: 'yes' }),
            NOW
        )
        expect(r.ok && r.row).toMatchObject({ consent_page_at: null, named: 0, public: 0, sign_name: null })
        // A company may give without its name too, and still makes its declaration.
        const c = parseAdoption(form({ ...company, consent_company: '', unnamed: 'yes' }), NOW)
        expect(c).toEqual({ error: 'consent_company', ok: false })
        expect(parseAdoption(form({ ...unnamed, email: '' }), NOW)).toEqual({ error: 'email', ok: false })
    })

    it('accepts only a package sign count', () => {
        for (const n of ['1', '2', '3', '5', '10']) {
            const r = parseAdoption(form({ ...valid, quantity: n }), NOW)
            expect(r.ok && r.row.quantity).toBe(Number(n))
        }
        for (const n of ['4', '12', '20', 'muu', '']) {
            expect(parseAdoption(form({ ...valid, quantity: n }), NOW)).toEqual({ error: 'quantity', ok: false })
        }
    })

    it('reads a missing or empty municipality as no preference', () => {
        const empty = parseAdoption(form({ ...valid, municipality: '' }), NOW)
        expect(empty.ok && empty.row.municipality).toBe(NO_PREFERENCE)
        const withoutField = Object.fromEntries(Object.entries(valid).filter(([k]) => k !== 'municipality'))
        const missing = parseAdoption(form(withoutField), NOW)
        expect(missing.ok && missing.row.municipality).toBe(NO_PREFERENCE)
    })

    it('needs only the one print consent, which covers the person statement too', () => {
        const r = parseAdoption(form(valid), NOW)
        expect(r.ok && r.row.consent_print_at).toBe(NOW.toISOString())
    })

    it('treats the page opt-in as a list opt-in', () => {
        const r = parseAdoption(form({ ...valid, page: 'yes' }), NOW)
        expect(r.ok && r.row.public).toBe(1)
        expect(r.ok && r.row.consent_page_at).toBe(NOW.toISOString())
        const listed = parseAdoption(form({ ...valid, public: 'yes' }), NOW)
        expect(listed.ok && listed.row.consent_public_at).toBe(NOW.toISOString())
    })

    it('accepts a company with a valid business ID and its declaration', () => {
        const r = parseAdoption(form(company), NOW)
        expect(r.ok).toBe(true)
        if (!r.ok) return
        expect(r.row).toMatchObject({
            billing_address: 'laskut@paja.fi',
            business_id: '0112038-9',
            company_name: '3D-Paja Oy',
            consent_company_at: NOW.toISOString(),
        })
    })

    it.each([
        [{ lang: 'de' }, 'lang'],
        [{ website: 'x' }, 'honeypot'],
        [{ sign_name: 'Mikko 2' }, 'sign_name'],
        [{ quantity: '0' }, 'quantity'],
        [{ quantity: '21' }, 'quantity'],
        [{ quantity: '2.5' }, 'quantity'],
        [{ municipality: 'helsinki' }, 'municipality'],
        [{ email: 'nope' }, 'email'],
        [{ consent_print: '' }, 'consent_print'],
    ])('rejects %o as %s', (patch, code) => {
        expect(parseAdoption(form({ ...valid, ...patch }), NOW)).toEqual({ error: code, ok: false })
    })

    it.each([
        [{ company_name: 'x'.repeat(101) }, 'company_name'],
        [{ business_id: '0112038-8' }, 'business_id'],
        [{ billing_address: '' }, 'billing_address'],
        [{ consent_company: '' }, 'consent_company'],
    ])('rejects company %o as %s', (patch, code) => {
        expect(parseAdoption(form({ ...company, ...patch }), NOW)).toEqual({ error: code, ok: false })
    })
})

describe('generators', () => {
    it('makes K-NNNNN refs and 22-character tokens', () => {
        expect(newRefCode()).toMatch(/^K-[1-9]\d{4}$/)
        expect(newEditToken()).toMatch(/^[A-Za-z0-9_-]{22}$/)
    })

    it('redraws values in the biased tail instead of folding them with modulo', () => {
        const draws = [0xffffffff, 5]
        const spy = vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
            ;(array as Uint32Array)[0] = draws.shift() ?? 0

            return array
        })
        expect(newRefCode()).toBe('K-10005')
        expect(spy).toHaveBeenCalledTimes(2)
        spy.mockRestore()
    })

    it('hashes a token to hex SHA-256', async () => {
        expect(await hashToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    })
})

describe('handleSubmit', () => {
    it('returns a ref and token through the last millisecond of 29 August in Helsinki', async () => {
        const { calls, db } = fakeDb()
        const res = await handleSubmit(post(valid), env(db), turnstile(true), new Date('2027-08-29T20:59:59.999Z'), gen)
        expect(res.status).toBe(200)
        expect(await res.json()).toEqual({ ref: 'K-12345', token: 'secret-token' })
        expect(calls).toHaveLength(1)
        expect(calls[0].sql).toContain('INSERT INTO sign_adoptions')
        expect(calls[0].args).toContain('K-12345')
        expect(calls[0].args).toContain(await hashToken('secret-token'))
        expect(calls[0].args).not.toContain('secret-token')
    })

    it('closes JSON intake at Helsinki midnight before Turnstile, storage or payment', async () => {
        const { calls, db } = fakeDb()
        const fetch = vi.fn(turnstile(true))
        const online = { ...env(db), ...MOBILEPAY_ENV, MOBILEPAY_WEBHOOK_SECRET: 'whsec' }
        const res = await handleSubmit(post(valid), online, fetch, new Date('2027-08-29T21:00:00Z'))
        expect(res.status).toBe(410)
        expect(await res.json()).toEqual({ error: 'suljettu' })
        expect(fetch).not.toHaveBeenCalled()
        expect(calls).toHaveLength(0)
    })

    it('redirects a late plain post to the localized closed notice, even without a name', async () => {
        const { calls, db } = fakeDb()
        const verify = vi.fn(turnstile(true))
        const res = await handleSubmit(
            post({ ...unnamed, lang: 'en' }, 'text/html'),
            env(db),
            verify,
            new Date('2027-08-31T03:17:00Z')
        )
        expect(res.status).toBe(303)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/en/adopt/?virhe=suljettu#suljettu')
        expect(verify).not.toHaveBeenCalled()
        expect(calls).toHaveLength(0)
    })

    it('does not store an adoption if verification crosses midnight', async ({ onTestFinished }) => {
        vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(new Date('2027-08-29T20:59:59Z'))
        onTestFinished(() => {
            vi.useRealTimers()
        })
        const { calls, db } = fakeDb()
        const res = await handleSubmit(post(valid), env(db), () => {
            vi.setSystemTime(new Date('2027-08-29T21:00:00Z'))

            return turnstile(true)()
        })
        expect(res.status).toBe(410)
        expect(calls).toHaveLength(0)
    })

    it('stores the message unmoderated; message_at stays free for the payment-step edit', async () => {
        const { calls, db } = fakeDb()
        await handleSubmit(post({ ...valid, message: 'Siksi' }), env(db), turnstile(true), NOW, gen)
        expect(calls[0].sql).toContain('public, message, ref_code')
        expect(calls[0].args).toContain('Siksi')
        expect(calls[0].sql).not.toContain('message_at')
        expect(calls[0].sql).not.toContain('message_approved_at')
    })

    it('redirects a plain form post to the payment step with ref, count and company flag only', async () => {
        const res = await handleSubmit(post({ ...company, lang: 'sv' }, 'text/html'), env(), turnstile(true), NOW, gen)
        expect(res.status).toBe(303)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/sv/adoptera/donera/?ref=K-12345&n=2&y=1')
    })

    it('stores a donation without a name (no JS: a plain post) and marks the thanks URL', async () => {
        const { calls, db } = fakeDb()
        const res = await handleSubmit(post(unnamed, 'text/html'), env(db), turnstile(true), NOW, gen)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/adoptoi/lahjoita/?ref=K-12345&n=2&y=0&u=1')
        expect(calls[0].sql).toContain('named, sign_name')
        // named = 0 and sign_name = NULL right after lang.
        expect(calls[0].args.slice(1, 4)).toEqual(['fi', 0, null])
    })

    it('returns a fixed error code and stores nothing', async () => {
        const { calls, db } = fakeDb()
        const res = await handleSubmit(post({ ...valid, quantity: '50' }), env(db), turnstile(true), NOW, gen)
        expect(res.status).toBe(400)
        expect(await res.json()).toEqual({ error: 'quantity' })
        expect(calls).toHaveLength(0)

        const back = await handleSubmit(post({ ...valid, email: 'x', lang: 'en' }, ''), env(db), turnstile(true), NOW)
        expect(back.headers.get('Location')).toBe('https://lavanti.fi/en/adopt/?virhe=email#lomake')
    })

    it('answers a filled honeypot like a success and stores nothing', async () => {
        const { calls, db } = fakeDb()
        const res = await handleSubmit(post({ ...valid, website: 'bot' }), env(db), turnstile(true), NOW, gen)
        expect(await res.json()).toEqual({ ref: 'K-12345', token: 'secret-token' })
        const html = await handleSubmit(post({ ...valid, website: 'bot' }, ''), env(db), turnstile(true), NOW, gen)
        expect(html.headers.get('Location')).toContain('/fi/adoptoi/lahjoita/?ref=K-12345&n=1&y=0')
        expect(calls).toHaveLength(0)
    })

    it('fails closed on Turnstile and on missing bindings', async () => {
        const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const bad = await handleSubmit(post(valid), env(), turnstile(false), NOW, gen)
        expect(await bad.json()).toEqual({ error: 'varmistus' })
        const missing = await handleSubmit(post(valid), {}, turnstile(true), NOW, gen)
        expect(missing.status).toBe(503)
        expect(errorLog).toHaveBeenCalledWith('adoptoi: missing DB binding TURNSTILE_SECRET')
        errorLog.mockRestore()
    })

    it('retries a ref collision and gives up on other storage errors', async () => {
        const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        let attempts = 0
        const refs = ['K-11111', 'K-22222']
        const colliding = {
            prepare: () => ({
                all: async () => ({ results: [] }),
                bind: () => colliding.prepare(),
                first: async () => null,
                run: async () => {
                    attempts++
                    if (attempts === 1) throw new Error('UNIQUE constraint failed: sign_adoptions.ref_code')
                },
            }),
        }
        const res = await handleSubmit(post(valid), { DB: colliding, TURNSTILE_SECRET: 's' }, turnstile(true), NOW, {
            ref: () => refs.shift() ?? 'K-99999',
            token: () => 't',
        })
        expect(await res.json()).toEqual({ ref: 'K-22222', token: 't' })

        const down = await handleSubmit(post(valid), env(fakeDb({}, true).db), turnstile(true), NOW, gen)
        expect(down.status).toBe(503)
        expect(errorLog).toHaveBeenCalledWith('adoptoi: insert failed: db down')
        errorLog.mockRestore()
    })

    it('only asks to retry a malformed post while intake is open', async () => {
        const req = new Request('https://lavanti.fi/api/adoptoi', { body: 'x', method: 'POST' })
        const res = await handleSubmit(req, env(), turnstile(true), NOW)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/adoptoi/?virhe=lomake#lomake')
        const jsonReq = new Request('https://lavanti.fi/api/adoptoi', {
            body: 'x',
            headers: { Accept: 'application/json' },
            method: 'POST',
        })
        const open = await handleSubmit(jsonReq.clone(), env(), turnstile(true), NOW)
        expect(await open.json()).toEqual({ error: 'lomake' })
        const closed = await handleSubmit(jsonReq, env(), turnstile(true), new Date('2027-08-29T21:00:00Z'))
        expect(closed.status).toBe(410)
        expect(await closed.json()).toEqual({ error: 'suljettu' })
    })
})

describe('handleWall', () => {
    it('shows nothing below three approved rows', async () => {
        const { db } = fakeDb({ 'COUNT(*) AS n, COALESCE': [{ n: 2, signs: 9 }] })
        const res = await handleWall({ DB: db })
        expect(await res.json()).toEqual({ messages: [], municipalities: {}, names: [], signs: null })
    })

    it('returns counts, suppressed municipalities, names and approved messages only', async () => {
        const { db } = fakeDb({
            'COUNT(*) AS n, COALESCE': [{ n: 4, signs: 14 }],
            'GROUP BY key': [
                { key: 'kirkkonummi', n: 12 },
                { key: 'espoo', n: 1 },
                { key: 'vantaa', n: 1 },
            ],
            'SELECT sign_name AS name FROM': [{ name: 'Sjoerd' }, { name: 'Anna' }, { name: 'Mikko' }],
            'SELECT sign_name AS name, message': [{ email: 'x@y.fi', message: 'Hei', name: 'Anna' }],
        })
        const res = await handleWall({ DB: db })
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=60')
        expect(await res.json()).toEqual({
            messages: [{ message: 'Hei', name: 'Anna' }],
            municipalities: { kirkkonummi: 12 },
            names: ['Sjoerd', 'Anna', 'Mikko'],
            signs: 14,
        })
    })

    it('counts every approved row but lists only named, opted-in ones', async () => {
        const spy = vi.fn()
        const fake = fakeDb({ 'COUNT(*) AS n, COALESCE': [{ n: 3, signs: 3 }] })
        await handleWall({ DB: { prepare: (sql: string) => (spy(sql), fake.db.prepare(sql)) } })
        const sqls = spy.mock.calls.map(([sql]) => sql as string)
        expect(sqls.find((s) => s.includes('COALESCE'))).not.toContain('named')
        expect(sqls.find((s) => s.includes('GROUP BY'))).not.toContain('named')
        for (const s of sqls.filter((x) => x.includes('sign_name AS name'))) expect(s).toContain('named = 1')
    })

    it('hides names and messages until three names have opted in', async () => {
        const { db } = fakeDb({
            'COUNT(*) AS n, COALESCE': [{ n: 5, signs: 5 }],
            'SELECT sign_name AS name FROM': [{ name: 'Sjoerd' }],
        })
        const body = await (await handleWall({ DB: db })).json()
        expect(body).toMatchObject({ messages: [], names: [], signs: 5 })
    })

    it('reports a missing database without caching', async () => {
        const res = await handleWall({})
        expect(res.status).toBe(503)
        expect(res.headers.get('Cache-Control')).toBe('no-store')
    })
})

const authed = (url: string, init: RequestInit = {}, token = 'admin') =>
    new Request(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...init.headers } })

describe('inbox', () => {
    it('refuses a missing or wrong token', async () => {
        const e = { ADOPTIONS_TOKEN: 'admin', DB: fakeDb().db }
        expect((await handlePending(authed('https://lavanti.fi/api/adoptoi/pending', {}, 'x'), e)).status).toBe(401)
        expect((await handleAction(new Request('https://lavanti.fi/api/adoptoi/1'), e, '1')).status).toBe(401)
        expect((await handleRevoke(new Request('https://lavanti.fi/api/adoptoi/1'), e, '1')).status).toBe(401)
        expect(
            (await handlePending(authed('https://lavanti.fi/api/adoptoi/pending'), { ADOPTIONS_TOKEN: 'admin' })).status
        ).toBe(503)
    })

    it('lists pending rows and messages, or approved rows, without the token hash', async () => {
        const { db } = fakeDb({ 'message_approved_at IS NULL': [{ id: 2 }], "status = 'pending'": [{ id: 1 }] })
        const res = await handlePending(authed('https://lavanti.fi/api/adoptoi/pending'), {
            ADOPTIONS_TOKEN: 'admin',
            DB: db,
        })
        expect(await res.json()).toEqual({ adoptions: [{ id: 1 }], messages: [{ id: 2 }] })

        const spy = vi.fn()
        const recording = {
            prepare: (sql: string) => {
                spy(sql)

                return fakeDb({ '': [{ id: 3 }] }).db.prepare(sql)
            },
        }
        const approved = await handlePending(authed('https://lavanti.fi/api/adoptoi/pending?status=approved'), {
            ADOPTIONS_TOKEN: 'admin',
            DB: recording,
        })
        expect(await approved.json()).toEqual({ adoptions: [{ id: 3 }] })
        expect(spy.mock.calls[0][0]).not.toContain('edit_token_hash')
    })
})

describe('handleAction', () => {
    const act = (body: unknown) =>
        authed('https://lavanti.fi/api/adoptoi/7', { body: JSON.stringify(body), method: 'POST' })
    const e = (row: unknown) => {
        const fake = fakeDb({ 'WHERE id = ?': row ? [row] : [] })

        return { calls: fake.calls, env: { ADOPTIONS_TOKEN: 'admin', DB: fake.db } }
    }

    it('approves a pending row with the payment channel', async () => {
        const { calls, env: x } = e({ id: 7, message: null, status: 'pending' })
        const res = await handleAction(act({ action: 'approve', paid_via: 'mobilepay' }), x, '7', NOW)
        expect(await res.json()).toEqual({ action: 'approve', id: 7 })
        expect(calls[0].sql).toContain("status = 'approved'")
        expect(calls[0].args).toEqual([NOW.toISOString(), 'mobilepay', 7])
    })

    it('records the payer from the report when approving, and refuses a bad one', async () => {
        const { calls, env: x } = e({ id: 7, message: null, status: 'pending' })
        await handleAction(
            act({ action: 'approve', paid_via: 'mobilepay', payer_name: ' Åsa  Ødegaard ' }),
            x,
            '7',
            NOW
        )
        expect(calls[0].sql).toContain('payer_name = ?')
        expect(calls[0].args).toEqual([NOW.toISOString(), 'mobilepay', 'Åsa Ødegaard', 7])
        const bad = e({ id: 7, message: null, status: 'pending' })
        expect((await handleAction(act({ action: 'approve', payer_name: 'A' }), bad.env, '7')).status).toBe(400)
        expect((await handleAction(act({ action: 'approve', payer_name: 5 }), bad.env, '7')).status).toBe(400)
        expect(bad.calls).toHaveLength(0)
    })

    it('accepts a bank transfer as the payment channel', async () => {
        const { calls, env: x } = e({ id: 7, message: null, status: 'pending' })
        await handleAction(act({ action: 'approve', paid_via: 'tilisiirto' }), x, '7', NOW)
        expect(calls[0].args).toEqual([NOW.toISOString(), 'tilisiirto', 7])
    })

    it.each([
        ['reject', 'pending', "status = 'rejected'"],
        ['approve-message', 'approved', 'message_approved_at = ?'],
        ['reject-message', 'approved', 'message = NULL'],
        ['printed', 'approved', 'printed_at = ?'],
    ])('%s updates a %s row', async (action, status, sql) => {
        const { calls, env: x } = e({ id: 7, message: 'Hei', status })
        expect((await handleAction(act({ action, message: 'Hei' }), x, '7', NOW)).status).toBe(200)
        expect(calls[0].sql).toContain(sql)
    })

    it('approves only the message text the owner was shown', async () => {
        const { calls, env: x } = e({ id: 7, message: 'Uusi teksti', status: 'approved' })
        const stale = await handleAction(act({ action: 'approve-message', message: 'Hei' }), x, '7', NOW)
        expect(stale.status).toBe(409)
        expect(await handleAction(act({ action: 'approve-message' }), x, '7', NOW).then((r) => r.status)).toBe(409)
        expect(calls).toHaveLength(0)
        await handleAction(act({ action: 'approve-message', message: 'Uusi teksti' }), x, '7', NOW)
        expect(calls[0].sql).toContain('AND message = ?')
        expect(calls[0].args).toEqual([NOW.toISOString(), 7, 'Uusi teksti'])
    })

    it('refuses impossible transitions, unknown rows and bad input', async () => {
        const approved = e({ id: 7, message: null, status: 'approved' }).env
        expect((await handleAction(act({ action: 'approve' }), approved, '7')).status).toBe(409)
        expect((await handleAction(act({ action: 'reject' }), approved, '7')).status).toBe(409)
        expect((await handleAction(act({ action: 'approve-message' }), approved, '7')).status).toBe(409)
        const pending = e({ id: 7, message: null, status: 'pending' }).env
        expect((await handleAction(act({ action: 'printed' }), pending, '7')).status).toBe(409)
        expect((await handleAction(act({ action: 'approve' }), e(null).env, '7')).status).toBe(404)
        expect((await handleAction(act({ action: 'nuke' }), pending, '7')).status).toBe(400)
        expect((await handleAction(act({ action: 'approve' }), pending, 'x')).status).toBe(404)
        const bad = authed('https://lavanti.fi/api/adoptoi/7', { body: '{', method: 'POST' })
        expect((await handleAction(bad, pending, '7')).status).toBe(400)
    })

    it('stores an unknown payment channel as null', async () => {
        const { calls, env: x } = e({ id: 7, message: null, status: 'pending' })
        await handleAction(act({ action: 'approve', paid_via: 'cash' }), x, '7', NOW)
        expect(calls[0].args).toEqual([NOW.toISOString(), null, 7])
    })
})

describe('handleRevoke', () => {
    it('deletes the row', async () => {
        const { calls, db } = fakeDb()
        const res = await handleRevoke(
            authed('https://lavanti.fi/api/adoptoi/7', { method: 'DELETE' }),
            { ADOPTIONS_TOKEN: 'admin', DB: db },
            '7'
        )
        expect(await res.json()).toEqual({ deleted: 7 })
        expect(calls[0]).toEqual({ args: [7], sql: 'DELETE FROM sign_adoptions WHERE id = ?' })
        expect(
            (await handleRevoke(authed('https://lavanti.fi/api/adoptoi/x'), { ADOPTIONS_TOKEN: 'admin', DB: db }, 'x'))
                .status
        ).toBe(404)
    })
})

describe('handleStats', () => {
    const stats = (q = '') => authed(`https://lavanti.fi/api/adoptoi/stats${q}`, {}, 'stats')

    it('returns counts only', async () => {
        const { db } = fakeDb({ 'COUNT(*)': [{ n: 3 }], 'SUM(quantity)': [{ n: 8 }] })
        const res = await handleStats(stats('?since=2026-11-13'), { DB: db, LIITY_STATS_TOKEN: 'stats' })
        expect(await res.json()).toEqual({ approved: 3, pending: 3, signs: 8, since: '2026-11-13', since_count: 3 })
        const none = await handleStats(stats('?since=2026-02-30'), { DB: db, LIITY_STATS_TOKEN: 'stats' })
        expect(await none.json()).toMatchObject({ since: null, since_count: null })
    })

    it('needs the stats token and a database', async () => {
        expect((await handleStats(stats(), { LIITY_STATS_TOKEN: 'other' })).status).toBe(401)
        expect((await handleStats(stats(), { LIITY_STATS_TOKEN: 'stats' })).status).toBe(503)
        const { db } = fakeDb()
        expect(await (await handleStats(stats(), { DB: db, LIITY_STATS_TOKEN: 'stats' })).json()).toEqual({
            approved: 0,
            pending: 0,
            signs: 0,
            since: null,
            since_count: null,
        })
    })
})

describe('MobilePay online', () => {
    beforeEach(resetTokenCache)

    const T = new Date('2026-11-28T10:00:00Z')
    const REFERENCE = 'adoptoi-K-12345-abc'
    const mpEnv = (results: Record<string, unknown[]> = {}) => {
        const fake = fakeDb(results)

        return { calls: fake.calls, env: { ...MOBILEPAY_ENV, DB: fake.db, MOBILEPAY_WEBHOOK_SECRET: 'whsec' } }
    }
    const owned = async (patch: Record<string, unknown> = {}) => ({
        company_name: null,
        edit_token_hash: await hashToken('tok'),
        id: 7,
        lang: 'fi',
        named: 1,
        paid_at: null,
        quantity: 5,
        status: 'pending',
        ...patch,
    })
    const start = (body: unknown) =>
        new Request('https://lavanti.fi/api/adoptoi/maksu', { body: JSON.stringify(body), method: 'POST' })
    const status = (ref: string) => new Request(`https://lavanti.fi/api/adoptoi/maksu?ref=${ref}`)
    const authorized = {
        aggregate: { authorizedAmount: { value: 10000 }, capturedAmount: { value: 0 } },
        state: 'AUTHORIZED',
        userDetails: { firstName: 'Åsa', lastName: 'Ødegaard' },
    }
    const mobilePayWithCapture = () =>
        fakeMobilePay((url) => {
            if (url.endsWith('/payments')) return { redirectUrl: 'https://example.test/pay' }

            return url.endsWith('/capture') ? { aggregate: { capturedAmount: { value: 10000 } } } : authorized
        })
    const pendingRow = { 'id, status, paid_at': [{ id: 7, paid_at: null, status: 'pending' }] }

    it('answers 503, not a raw error, when the database fails', async () => {
        const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const broken = {
            prepare: () => {
                throw new Error('no such table: sign_adoptions')
            },
        } as unknown as D1Like
        const env = { ...MOBILEPAY_ENV, DB: broken }
        const { fetchFn } = fakeMobilePay()
        expect((await handlePayStatus(status('K-12345'), env, fetchFn)).status).toBe(503)
        expect((await handlePayStart(start({ ref: 'K-12345', token: 'tok' }), env, fetchFn)).status).toBe(503)
        expect(errorLog).toHaveBeenCalledTimes(2)
        errorLog.mockRestore()
    })

    it('reports whether it is switched on', async () => {
        const get = new Request('https://lavanti.fi/api/adoptoi/maksu')
        const off = await handlePayStatus(get, { DB: fakeDb().db }, fakeMobilePay().fetchFn)
        expect(await off.json()).toEqual({ enabled: false })
        const noWebhook = { ...mpEnv().env, MOBILEPAY_WEBHOOK_SECRET: undefined }
        expect(await (await handlePayStatus(get, noWebhook, fakeMobilePay().fetchFn)).json()).toEqual({
            enabled: false,
        })
        expect(await (await handlePayStatus(get, mpEnv().env, fakeMobilePay().fetchFn)).json()).toEqual({
            enabled: true,
        })
    })

    it('starts a payment for the package amount and stores its reference', async () => {
        const { calls, env: x } = mpEnv({ 'WHERE ref_code': [await owned()] })
        const mp = fakeMobilePay({ redirectUrl: 'https://landing.vipps.no?token=x' })
        const res = await handlePayStart(start({ ref: 'K-12345', token: 'tok' }), x, mp.fetchFn, T)
        expect(await res.json()).toEqual({ redirectUrl: 'https://landing.vipps.no?token=x' })
        const reference = `adoptoi-K-12345-${T.getTime().toString(36)}`
        expect(JSON.parse(mp.calls[1].init.body as string)).toMatchObject({
            amount: { currency: 'EUR', value: 10000 },
            paymentDescription: 'Lahjoitus vaalikeräykseen (Adoptoi kyltti)',
            profile: { scope: 'name' },
            reference,
            returnUrl: 'https://lavanti.fi/fi/adoptoi/lahjoita/?ref=K-12345&n=5&y=0&mp=1',
        })
        expect(calls[0]).toEqual({
            args: [reference, 'K-12345'],
            sql: 'UPDATE sign_adoptions SET mp_reference = ? WHERE ref_code = ?',
        })
    })

    describe('on submit', () => {
        const submitEnv = (db = fakeDb().db) => ({
            ...MOBILEPAY_ENV,
            DB: db,
            MOBILEPAY_WEBHOOK_SECRET: 'whsec',
            TURNSTILE_SECRET: 's',
        })
        /** Turnstile passes; every MobilePay call goes to `mp`. */
        const withTurnstile = (mp: ReturnType<typeof fakeMobilePay>) => async (url: string, init?: RequestInit) =>
            url.includes('turnstile') ? turnstile(true)() : mp.fetchFn(url, init)

        it('captures once and keeps the adoption pending for review when MobilePay retries the webhook', async () => {
            const mp = mobilePayWithCapture()
            const { db, sql } = localPages(withTurnstile(mp), T)
            const env = submitEnv(db)
            const submitted = await submitAdoption({ env, request: post({ ...unnamed, quantity: '5' }) })
            expect(submitted.status).toBe(200)
            const { ref }: { ref: string } = await submitted.json()
            const rows = sql.prepare(
                'SELECT ref_code, mp_reference, paid_at, paid_via, payer_name, status FROM sign_adoptions'
            )
            const [pending] = rows.all()
            expect(pending).toMatchObject({ mp_reference: expect.any(String), paid_at: null, ref_code: ref })

            const body = JSON.stringify({ name: 'AUTHORIZED', reference: pending.mp_reference, success: true })
            const event = await signedWebhook(body, env.MOBILEPAY_WEBHOOK_SECRET)
            const notify = async (request: Request) => {
                const res = await receivePayment({ env, request })
                expect(res.status).toBe(200)
                expect(await res.json()).toEqual({ state: 'paid' })
            }
            await notify(event.clone())
            const settled = rows.all()
            expect(settled).toEqual([
                {
                    ...pending,
                    paid_at: T.toISOString(),
                    paid_via: 'mobilepay',
                    payer_name: 'Åsa Ødegaard',
                    status: 'pending',
                },
            ])

            vi.setSystemTime(T.getTime() + 60_000)
            await notify(event)
            const result = await paymentStatus({ env, request: status(ref) })
            expect(result.status).toBe(200)
            expect(await result.json()).toEqual({ state: 'paid' })
            expect(rows.all()).toEqual(settled)
            const captures = mp.calls.filter(({ url }) => url.endsWith('/capture'))
            expect(captures.map(({ url }) => new URL(url).pathname)).toEqual([
                `/epayment/v1/payments/${pending.mp_reference}/capture`,
            ])
            expect(JSON.parse(captures[0].init.body as string)).toEqual({
                modificationAmount: { currency: 'EUR', value: 10000 },
            })
        })

        it('sends a private donor straight to MobilePay', async () => {
            const { calls, db } = fakeDb()
            const mp = fakeMobilePay({ redirectUrl: 'https://landing.vipps.no?token=x' })
            const res = await handleSubmit(post(valid), submitEnv(db), withTurnstile(mp), T, gen)
            expect(await res.json()).toEqual({
                redirectUrl: 'https://landing.vipps.no?token=x',
                ref: 'K-12345',
                token: 'secret-token',
            })
            const reference = `adoptoi-K-12345-${T.getTime().toString(36)}`
            expect(JSON.parse(mp.calls[1].init.body as string)).toMatchObject({
                amount: { currency: 'EUR', value: 5500 },
                reference,
                returnUrl: 'https://lavanti.fi/fi/adoptoi/lahjoita/?ref=K-12345&n=2&y=0&mp=1',
            })
            expect(calls[1]).toEqual({
                args: [reference, 'K-12345'],
                sql: 'UPDATE sign_adoptions SET mp_reference = ? WHERE ref_code = ?',
            })
        })

        it('keeps the payment step for a company, a plain post, MobilePay off or failing', async () => {
            const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
            const mp = fakeMobilePay({ redirectUrl: 'https://landing.vipps.no' })
            const companyRes = await handleSubmit(post(company), submitEnv(), withTurnstile(mp), T, gen)
            expect(await companyRes.json()).toEqual({ ref: 'K-12345', token: 'secret-token' })
            const plain = await handleSubmit(post(valid, 'text/html'), submitEnv(), withTurnstile(mp), T, gen)
            expect(plain.headers.get('Location')).toBe('https://lavanti.fi/fi/adoptoi/lahjoita/?ref=K-12345&n=2&y=0')
            const noWebhook = { ...submitEnv(), MOBILEPAY_WEBHOOK_SECRET: undefined }
            expect(await (await handleSubmit(post(valid), noWebhook, withTurnstile(mp), T, gen)).json()).toEqual({
                ref: 'K-12345',
                token: 'secret-token',
            })
            expect(mp.calls).toHaveLength(0)

            const down = fakeMobilePay({ error: 'down' }, 500)
            const failing = await handleSubmit(post(valid), submitEnv(), withTurnstile(down), T, gen)
            expect(failing.status).toBe(200)
            expect(await failing.json()).toEqual({ ref: 'K-12345', token: 'secret-token' })
            expect(errorLog).toHaveBeenCalledWith(expect.stringMatching(/^adoptoi: MobilePay payment failed/))
            errorLog.mockRestore()
        })

        it('stops waiting for a MobilePay that does not answer', async ({ onTestFinished }) => {
            const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
            onTestFinished(() => {
                vi.useRealTimers()
                errorLog.mockRestore()
            })
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

            const mobilePayRequested = Promise.withResolvers<void>()
            const hang = (url: string) => {
                if (url.includes('turnstile')) return turnstile(true)()
                mobilePayRequested.resolve()

                return new Promise<Response>(() => undefined)
            }
            const submission = handleSubmit(post(valid), submitEnv(), hang, T, gen)
            // Wait through real form parsing and hashing, but fail fast if the handler returns early.
            await expect(Promise.race([mobilePayRequested.promise, submission])).resolves.toBeUndefined()

            await vi.advanceTimersByTimeAsync(7999)
            expect(await Promise.race([submission, 'pending'])).toBe('pending')
            expect(errorLog).not.toHaveBeenCalled()

            await vi.advanceTimersByTimeAsync(1)
            expect(errorLog).toHaveBeenCalledExactlyOnceWith('adoptoi: MobilePay payment failed: no answer in 8000 ms')
            const res = await submission
            expect(res.status).toBe(200)
            expect(await res.json()).toEqual({ ref: 'K-12345', token: 'secret-token' })
        })
    })

    it('refuses a wrong token, a company, a paid row and a missing configuration', async () => {
        const mp = fakeMobilePay({ redirectUrl: 'https://landing.vipps.no' })
        const tryStart = async (body: unknown, patch: Record<string, unknown> = {}) =>
            (await handlePayStart(start(body), mpEnv({ 'WHERE ref_code': [await owned(patch)] }).env, mp.fetchFn))
                .status
        expect(await tryStart({ ref: 'K-12345', token: 'nope' })).toBe(404)
        expect(await tryStart({ ref: 'K-1', token: 'tok' })).toBe(404)
        expect(await tryStart({ ref: 'K-12345', token: 'tok' }, { company_name: '3D-Paja Oy' })).toBe(409)
        expect(await tryStart({ ref: 'K-12345', token: 'tok' }, { paid_at: '2026-11-28T09:00:00Z' })).toBe(409)
        expect(await tryStart({ ref: 'K-12345', token: 'tok' }, { status: 'approved' })).toBe(409)
        const off = await handlePayStart(start({ ref: 'K-12345', token: 'tok' }), { DB: fakeDb().db }, mp.fetchFn)
        expect(off.status).toBe(503)
        const bad = new Request('https://lavanti.fi/api/adoptoi/maksu', { body: '{', method: 'POST' })
        expect((await handlePayStart(bad, mpEnv().env, mp.fetchFn)).status).toBe(400)
        expect(mp.calls).toHaveLength(0)
    })

    it('answers 503 and stores nothing when MobilePay fails', async () => {
        const { calls, env: x } = mpEnv({ 'WHERE ref_code': [await owned()] })
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
        const res = await handlePayStart(start({ ref: 'K-12345', token: 'tok' }), x, fakeMobilePay({}, 500).fetchFn)
        expect(res.status).toBe(503)
        expect(calls).toHaveLength(0)
        expect(spy.mock.calls[0][0]).not.toContain('tok')
        spy.mockRestore()
    })

    it('captures an authorized payment and marks the row paid with the shared name', async () => {
        const { calls, env: x } = mpEnv({
            ...pendingRow,
            'paid_at, mp_reference': [{ mp_reference: REFERENCE, paid_at: null }],
        })
        const mp = mobilePayWithCapture()
        expect(await (await handlePayStatus(status('K-12345'), x, mp.fetchFn, T)).json()).toEqual({ state: 'paid' })
        expect(mp.calls.map((c) => c.url.replace('https://apitest.vipps.no', ''))).toEqual([
            '/accesstoken/get',
            `/epayment/v1/payments/${REFERENCE}`,
            `/epayment/v1/payments/${REFERENCE}/capture`,
        ])
        expect(JSON.parse(mp.calls[2].init.body as string)).toEqual({
            modificationAmount: { currency: 'EUR', value: 10000 },
        })
        expect(calls[0].sql).toContain("paid_at = ?, paid_via = 'mobilepay'")
        expect(calls[0].args).toEqual([T.toISOString(), 'Åsa Ødegaard', 7])
    })

    it('reports paid, failed and pending without capturing', async () => {
        const check = async (
            ref: string,
            results: Record<string, unknown[]>,
            answer: Record<string, unknown> = { state: 'CREATED' }
        ) => {
            const mp = fakeMobilePay(answer)
            const body = await (await handlePayStatus(status(ref), mpEnv(results).env, mp.fetchFn)).json()
            expect(mp.calls.some((c) => c.url.endsWith('/capture'))).toBe(false)

            return body
        }
        const live = { ...pendingRow, 'paid_at, mp_reference': [{ mp_reference: REFERENCE, paid_at: null }] }
        const paid = { 'paid_at, mp_reference': [{ mp_reference: REFERENCE, paid_at: '2026-11-28T09:00:00Z' }] }
        const rejected = { ...live, 'id, status, paid_at': [{ id: 7, paid_at: null, status: 'rejected' }] }
        expect(await check('K-12345', paid)).toEqual({ state: 'paid' })
        expect(await check('K-12345', {})).toEqual({ state: 'failed' })
        expect(await check('<script>', {})).toEqual({ state: 'failed' })
        expect(await check('K-12345', live)).toEqual({ state: 'pending' })
        expect(await check('K-12345', live, { state: 'EXPIRED' })).toEqual({ state: 'failed' })
        expect(await check('K-12345', rejected, authorized)).toEqual({ state: 'failed' })
    })

    it('settles the payment a signed AUTHORIZED webhook names', async () => {
        const { calls, env: x } = mpEnv(pendingRow)
        const body = JSON.stringify({ msn: '123456', name: 'AUTHORIZED', reference: REFERENCE, success: true })
        const res = await handleMobilePayWebhook(
            await signedWebhook(body, 'whsec'),
            x,
            mobilePayWithCapture().fetchFn,
            T
        )
        expect(await res.json()).toEqual({ state: 'paid' })
        expect(calls[0].args).toEqual([T.toISOString(), 'Åsa Ødegaard', 7])
        expect(calls[0].sql).toContain('UPDATE sign_adoptions')
    })

    it('settles a /lahjoita donation as a donation, never as an adoption', async () => {
        const { calls, env: x } = mpEnv(pendingRow)
        const reference = 'lahjoitus-sv-abcdefghij0123456789'
        const body = JSON.stringify({ msn: '123456', name: 'AUTHORIZED', reference, success: true })
        const res = await handleMobilePayWebhook(
            await signedWebhook(body, 'whsec'),
            x,
            mobilePayWithCapture().fetchFn,
            T
        )
        expect(await res.json()).toEqual({ state: 'paid' })
        expect(calls).toHaveLength(1)
        expect(calls[0].sql).toContain('INSERT OR IGNORE INTO donations')
        expect(calls[0].args).toEqual([reference, 10000, 'sv', 'Åsa Ødegaard', T.toISOString()])
    })

    it('refuses an unsigned webhook, ignores other events and needs the secret', async () => {
        const { env: x } = mpEnv(pendingRow)
        const mp = fakeMobilePay()
        const body = JSON.stringify({ name: 'AUTHORIZED', reference: REFERENCE })
        expect((await handleMobilePayWebhook(await signedWebhook(body, 'other'), x, mp.fetchFn)).status).toBe(401)
        const aborted = JSON.stringify({ name: 'ABORTED', reference: REFERENCE })
        expect(
            await (await handleMobilePayWebhook(await signedWebhook(aborted, 'whsec'), x, mp.fetchFn)).json()
        ).toEqual({ ignored: true })
        const noSecret = { ...x, MOBILEPAY_WEBHOOK_SECRET: undefined }
        expect((await handleMobilePayWebhook(await signedWebhook(body, 'whsec'), noSecret, mp.fetchFn)).status).toBe(
            503
        )
        expect(mp.calls).toHaveLength(0)
    })

    it('keeps the online payment channel when the owner approves', async () => {
        const { calls, db } = fakeDb({ 'WHERE id = ?': [{ id: 7, message: null, status: 'pending' }] })
        const req = authed('https://lavanti.fi/api/adoptoi/7', {
            body: JSON.stringify({ action: 'approve', paid_via: 'tilisiirto' }),
            method: 'POST',
        })
        await handleAction(req, { ADOPTIONS_TOKEN: 'admin', DB: db }, '7', T)
        expect(calls[0].sql).toContain('paid_via = COALESCE(paid_via, ?)')
    })
})
