import type { D1Like } from './formHandling'

import { describe, expect, it, vi } from 'vitest'

import { onRequestPost } from '../../functions/api/liity'
import { fakeDb, localPages, turnstile } from '../../tests/formFakes'
import {
    DONATE_URL,
    handleMobilePay,
    handlePartyDonate,
    handleSignup,
    handleStats,
    MOBILEPAY_URL,
    parseVolunteer,
    suppress,
    utmSlug,
} from './volunteers'

const form = (fields: Record<string, string | string[]>) => {
    const f = new FormData()
    for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x)

    return f
}

const valid = {
    'cf-turnstile-response': 'tok',
    consent: 'yes',
    email: 'Testi@Example.fi',
    help: ['tapahtumat', 'jakaminen'],
    lang: 'fi',
    municipality: 'kirkkonummi',
    name: 'Testi Henkilö',
    utm_campaign: 'Sote-2026',
    utm_source: 'linkedin',
}

const post = (fields: Record<string, string | string[]>) =>
    new Request('https://lavanti.fi/api/liity', { body: form(fields), method: 'POST' })

const NOW = new Date('2026-10-02T12:34:56Z')

describe('utmSlug', () => {
    it('lowercases valid slugs and rejects everything else', () => {
        expect(utmSlug(' LinkedIn ')).toBe('linkedin')
        expect(utmSlug('<x>')).toBeNull()
        expect(utmSlug('a'.repeat(65))).toBeNull()
        expect(utmSlug(null)).toBeNull()
    })
})

describe('parseVolunteer', () => {
    it('accepts a valid form and normalises it', () => {
        const r = parseVolunteer(form(valid), NOW)
        expect(r.ok).toBe(true)
        if (!r.ok) return
        expect(r.row).toMatchObject({
            consent_at: NOW.toISOString(),
            email: 'testi@example.fi',
            help: '["jakaminen","tapahtumat"]',
            municipality: 'kirkkonummi',
            phone: null,
            utm_campaign: 'sote-2026',
            utm_source: 'linkedin',
        })
    })

    it('accepts a sign-up with only name, email and consent', () => {
        const result = parseVolunteer(form({ ...valid, help: [], municipality: '' }), NOW)
        expect(result.ok && result.row.municipality).toBe('')
        expect(result.ok && result.row.help).toBe('[]')
    })

    it.each([
        ['consent', { consent: '' }],
        ['email', { email: '' }],
        ['name', { name: '' }],
        ['email', { email: 'not-an-email' }],
        ['name', { name: 'x' }],
        ['municipality', { municipality: 'helsinki' }],
        ['help', { help: ['hacking'] }],
        ['phone', { phone: 'call me' }],
        ['lang', { lang: 'de' }],
        ['honeypot', { website: 'http://spam' }],
    ])('rejects %s', (code, patch) => {
        expect(parseVolunteer(form({ ...valid, ...patch }), NOW)).toEqual({ error: code, ok: false })
    })
})

describe('handleSignup', () => {
    const env = (db: D1Like) => ({ DB: db, TURNSTILE_SECRET: 'secret' })

    it('stores the row and redirects to the thank-you page', async () => {
        const { calls, db } = fakeDb()
        const res = await handleSignup(post(valid), env(db), turnstile(true), NOW)
        expect(res.status).toBe(303)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/liity/kiitos/')
        expect(calls).toHaveLength(1)
        expect(calls[0].sql).toContain('INSERT INTO volunteers')
        expect(calls[0].args).toContain('testi@example.fi')
    })

    it('sends invalid input back to the form in its own language', async () => {
        const { calls, db } = fakeDb()
        const res = await handleSignup(post({ ...valid, consent: '', lang: 'sv' }), env(db), turnstile(true), NOW)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/sv/bli-med/?virhe=consent#lomake')
        expect(calls).toHaveLength(0)
    })

    it('stores nothing when Turnstile fails', async () => {
        const { calls, db } = fakeDb()
        const res = await handleSignup(post(valid), env(db), turnstile(false), NOW)
        expect(res.headers.get('Location')).toContain('virhe=varmistus')
        expect(calls).toHaveLength(0)
    })

    it('rejects a Turnstile token solved on another hostname', async () => {
        const { calls, db } = fakeDb()
        const res = await handleSignup(post(valid), env(db), turnstile(true, 'example.com'), NOW)
        expect(res.headers.get('Location')).toContain('virhe=varmistus')
        expect(calls).toHaveLength(0)
    })

    it('answers a bot with the thank-you page but stores nothing', async () => {
        const { calls, db } = fakeDb()
        const res = await handleSignup(post({ ...valid, website: 'x' }), env(db), turnstile(true), NOW)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/liity/kiitos/')
        expect(calls).toHaveLength(0)
    })

    it('fails closed without a database or Turnstile secret, and logs which is missing', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const res = await handleSignup(post(valid), {}, turnstile(true), NOW)
        expect(res.headers.get('Location')).toContain('virhe=palvelu')
        expect(log).toHaveBeenCalledWith('liity: missing DB binding TURNSTILE_SECRET')
        log.mockRestore()
    })

    it('reports a database error instead of thanking, and logs it without form data', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const { db } = fakeDb({}, true)
        const res = await handleSignup(post(valid), env(db), turnstile(true), NOW)
        expect(res.headers.get('Location')).toContain('virhe=palvelu')
        expect(log.mock.calls[0]?.[0]).toMatch(/^liity: insert failed: /)
        expect(String(log.mock.calls[0]?.[0])).not.toContain('Testi')
        log.mockRestore()
    })
})

it('POST /api/liity stores only the consenting, verified sign-up in the form language', async () => {
    const verify = vi.fn(turnstile(true))
    const { db, sql } = localPages(verify, NOW)
    const env = { DB: db, TURNSTILE_SECRET: 'secret' }
    const { help, ...fields } = valid
    const body = new URLSearchParams({ ...fields, lang: 'sv' })
    for (const option of help) body.append('help', option)
    body.delete('consent')
    const submit = () =>
        onRequestPost({ env, request: new Request('https://lavanti.fi/api/liity', { body, method: 'POST' }) })
    const rows = sql.prepare('SELECT * FROM volunteers')

    const refused = await submit()
    expect(refused.status).toBe(303)
    expect(refused.headers.get('Location')).toBe('https://lavanti.fi/sv/bli-med/?virhe=consent#lomake')
    expect(rows.all()).toEqual([])

    body.set('consent', 'yes')
    verify.mockImplementationOnce(turnstile(false))
    const unverified = await submit()
    expect(unverified.status).toBe(303)
    expect(unverified.headers.get('Location')).toBe('https://lavanti.fi/sv/bli-med/?virhe=varmistus#lomake')
    expect(rows.all()).toEqual([])

    const accepted = await submit()
    expect(accepted.status).toBe(303)
    expect(accepted.headers.get('Location')).toBe('https://lavanti.fi/sv/bli-med/tack/')
    expect(rows.all()).toMatchObject([
        {
            consent_at: NOW.toISOString(),
            consent_version: expect.stringMatching(/\S/),
            created_at: NOW.toISOString(),
            email: 'testi@example.fi',
            help: '["jakaminen","tapahtumat"]',
            lang: 'sv',
            municipality: valid.municipality,
            name: valid.name,
            phone: null,
            utm_campaign: 'sote-2026',
            utm_source: valid.utm_source,
        },
    ])
})

describe('handlePartyDonate', () => {
    it('logs the hour and campaign link, then redirects to the party form', async () => {
        const { calls, db } = fakeDb()
        const res = await handlePartyDonate(
            new Request('https://lavanti.fi/lahjoita/puolue?utm_source=Bluesky&utm_campaign=sote&x=1'),
            { DB: db },
            NOW
        )
        expect(res.status).toBe(302)
        expect(res.headers.get('Location')).toBe(DONATE_URL)
        expect(calls[0].args).toEqual(['2026-10-02T12:00:00Z', 'bluesky', 'sote', 'party'])
    })

    it.each([
        ['Facebook', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'],
        ['LinkedIn', 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)'],
        ['a generic crawler', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'],
    ])('redirects without counting the %s link-preview crawler', async (_, ua) => {
        const { calls, db } = fakeDb()
        const res = await handlePartyDonate(
            new Request('https://lavanti.fi/lahjoita', { headers: { 'User-Agent': ua } }),
            { DB: db },
            NOW
        )
        expect(res.status).toBe(302)
        expect(calls).toHaveLength(0)
    })

    it.each([
        ['a <link rel=prefetch>', { 'Sec-Fetch-Mode': 'no-cors', 'Sec-Purpose': 'prefetch' }],
        ['a Safari fetch() prefetch', { 'Sec-Fetch-Mode': 'cors' }],
    ])('redirects without counting %s', async (_, headers) => {
        const { calls, db } = fakeDb()
        const res = await handlePartyDonate(new Request('https://lavanti.fi/lahjoita', { headers }), { DB: db }, NOW)
        expect(res.status).toBe(302)
        expect(calls).toHaveLength(0)
    })

    it('counts a followed link', async () => {
        const { calls, db } = fakeDb()
        const headers = { 'Sec-Fetch-Mode': 'navigate' }
        await handlePartyDonate(new Request('https://lavanti.fi/lahjoita', { headers }), { DB: db }, NOW)
        expect(calls).toHaveLength(1)
    })

    it('still redirects when the database fails or is missing', async () => {
        const { db } = fakeDb({}, true)
        expect((await handlePartyDonate(new Request('https://lavanti.fi/lahjoita'), { DB: db }, NOW)).status).toBe(302)
        expect((await handlePartyDonate(new Request('https://lavanti.fi/lahjoita'), {}, NOW)).status).toBe(302)
    })
})

describe('handleMobilePay', () => {
    const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Instagram 350.0'

    it('logs the click as a mobilepay target, then redirects to the MobilePay box', async () => {
        const { calls, db } = fakeDb()
        const res = await handleMobilePay(
            new Request('https://lavanti.fi/mp?utm_source=threads&utm_campaign=lahjoitus-02', {
                headers: { 'User-Agent': phone },
            }),
            { DB: db },
            NOW
        )
        expect(res.status).toBe(302)
        expect(res.headers.get('Location')).toBe(MOBILEPAY_URL)
        expect(MOBILEPAY_URL).toBe('https://mobilepay.fi/Yrityksille/Maksulinkki/maksulinkki-vastaus?phone=46492')
        expect(calls[0].args).toEqual(['2026-10-02T12:00:00Z', 'threads', 'lahjoitus-02', 'mobilepay'])
    })

    it('honours the MOBILEPAY_URL override', async () => {
        const res = await handleMobilePay(
            new Request('https://lavanti.fi/mp'),
            { MOBILEPAY_URL: 'https://example.test/box' },
            NOW
        )
        expect(res.headers.get('Location')).toBe('https://example.test/box')
    })

    it('skips prefetches and crawlers, and still redirects without a database', async () => {
        const { calls, db } = fakeDb()
        await handleMobilePay(
            new Request('https://lavanti.fi/mp', { headers: { 'Sec-Purpose': 'prefetch' } }),
            { DB: db },
            NOW
        )
        await handleMobilePay(
            new Request('https://lavanti.fi/mp', { headers: { 'User-Agent': 'facebookexternalhit/1.1' } }),
            { DB: db },
            NOW
        )
        expect(calls).toHaveLength(0)
        expect((await handleMobilePay(new Request('https://lavanti.fi/mp'), {}, NOW)).status).toBe(302)
    })
})

describe('suppress', () => {
    it('merges cells below three into muu and drops a small muu', () => {
        expect(suppress({ a: 5, b: 1, c: 2 })).toEqual({ a: 5, muu: 3 })
        expect(suppress({ a: 5, b: 1 })).toEqual({ a: 5 })
    })
})

describe('handleStats', () => {
    const req = (auth?: string, q = '') =>
        new Request(`https://lavanti.fi/api/liity/stats${q}`, auth ? { headers: { Authorization: auth } } : {})

    it('rejects a missing or wrong token', async () => {
        const { db } = fakeDb()
        expect((await handleStats(req(), { DB: db, LIITY_STATS_TOKEN: 't' })).status).toBe(401)
        expect((await handleStats(req('Bearer x'), { DB: db, LIITY_STATS_TOKEN: 't' })).status).toBe(401)
        expect((await handleStats(req('Bearer t'), { DB: db })).status).toBe(401)
    })

    it('returns counts only, with small cells merged', async () => {
        const { db } = fakeDb({
            'COUNT(*) AS n FROM donate_clicks': [{ n: 9 }],
            'COUNT(*) AS n FROM donate_clicks WHERE ts >= ?': [{ n: 7 }],
            'COUNT(*) AS n FROM donate_clicks WHERE ts >= ? GROUP BY key': [{ key: 'sote / linkedin', n: 7 }],
            'FROM volunteers WHERE created_at >= ? GROUP BY key': [
                { key: 'sote / linkedin', n: 3 },
                { key: '- / -', n: 1 },
            ],
            'SELECT COUNT(*) AS n FROM volunteers': [{ n: 4 }],
            'SELECT help FROM volunteers': [
                { help: '["jakaminen"]' },
                { help: '["jakaminen","some"]' },
                { help: '["jakaminen"]' },
                { help: '["tapahtumat"]' },
            ],
            'SELECT target AS key, COUNT(*) AS n FROM donate_clicks WHERE ts >= ? GROUP BY key': [
                { key: 'mobilepay', n: 4 },
                { key: 'form', n: 3 },
            ],
            "THEN 'ei-kerrottu' ELSE municipality END AS key": [
                { key: 'kirkkonummi', n: 3 },
                { key: 'espoo', n: 1 },
            ],
        })
        // fakeDb records run() calls only; the stats queries use first()/all(), so wrap bind.
        const binds: unknown[][] = []
        const { db: base } = fakeDb()
        const probe: D1Like = {
            prepare(sql) {
                const stmt = base.prepare(sql)
                const bind = stmt.bind.bind(stmt)
                stmt.bind = (...values: unknown[]) => {
                    binds.push(values)

                    return bind(...values)
                }

                return stmt
            },
        }
        await handleStats(req('Bearer t', '?since=2026-10-01'), { DB: probe, LIITY_STATS_TOKEN: 't' })
        // Helsinki midnight on 1 October (+03:00), not UTC midnight; every windowed query uses it.
        expect(binds).toHaveLength(5)
        expect(new Set(binds.flat())).toEqual(new Set(['2026-09-30T21:00:00.000Z']))

        const res = await handleStats(req('Bearer t', '?since=2026-10-01'), { DB: db, LIITY_STATS_TOKEN: 't' })
        expect(res.status).toBe(200)
        expect(res.headers.get('Cache-Control')).toBe('no-store')
        const body = (await res.json()) as { donate_clicks: unknown; volunteers: Record<string, unknown> }
        expect(body.volunteers).toMatchObject({
            by_campaign_source: { 'sote / linkedin': 3 },
            by_help: { jakaminen: 3 },
            by_municipality: { kirkkonummi: 3 },
            since: '2026-10-01',
            total: 4,
        })
        expect(body.donate_clicks).toEqual({
            by_campaign_source: { 'sote / linkedin': 7 },
            by_target: { form: 3, mobilepay: 4 },
            since: '2026-10-01',
            since_count: 7,
            total: 9,
        })
        expect(JSON.stringify(body)).not.toContain('@')
    })

    it('counts the per-link breakdowns over all time without ?since', async () => {
        const { db } = fakeDb({
            'FROM donate_clicks GROUP BY key': [{ key: 'sote / linkedin', n: 4 }],
            'FROM donate_clicks WHERE ts >= ? GROUP BY key': [{ key: 'sote / linkedin', n: 99 }],
            'FROM volunteers GROUP BY key': [{ key: 'sote / linkedin', n: 5 }],
            'FROM volunteers WHERE created_at >= ? GROUP BY key': [{ key: 'sote / linkedin', n: 99 }],
        })
        const res = await handleStats(req('Bearer t'), { DB: db, LIITY_STATS_TOKEN: 't' })
        const body = (await res.json()) as {
            donate_clicks: Record<string, unknown>
            volunteers: Record<string, unknown>
        }
        expect(body.volunteers.by_campaign_source).toEqual({ 'sote / linkedin': 5 })
        expect(body.donate_clicks).toMatchObject({ by_campaign_source: { 'sote / linkedin': 4 }, since_count: null })
    })

    it.each(['2026-13-01', '2026-02-30', 'eilen'])('ignores ?since=%s, which is no calendar day', async (since) => {
        const { db } = fakeDb()
        const res = await handleStats(req('Bearer t', `?since=${since}`), { DB: db, LIITY_STATS_TOKEN: 't' })
        expect(res.status).toBe(200)
        const body = (await res.json()) as { donate_clicks: Record<string, unknown> }
        expect(body.donate_clicks).toMatchObject({ since: null, since_count: null })
    })

    it('reports by_target as null instead of failing when the target column is missing', async () => {
        const { db: base } = fakeDb({ 'COUNT(*) AS n FROM donate_clicks': [{ n: 9 }] })
        const noColumn: D1Like = {
            prepare(sql) {
                const stmt = base.prepare(sql)
                if (sql.includes('SELECT target')) {
                    stmt.all = () => Promise.reject(new Error('D1_ERROR: no such column: target'))
                }

                return stmt
            },
        }
        const res = await handleStats(req('Bearer t'), { DB: noColumn, LIITY_STATS_TOKEN: 't' })
        expect(res.status).toBe(200)
        const body = (await res.json()) as { donate_clicks: Record<string, unknown> }
        expect(body.donate_clicks).toMatchObject({ by_target: null, total: 9 })
    })
})
