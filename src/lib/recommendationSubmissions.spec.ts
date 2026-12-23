import type { D1Like, D1Statement } from './formHandling'

import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { describe, expect, it, onTestFinished, vi } from 'vitest'

import { onRequestPost as submitRecommendation } from '../../functions/api/suosittele'
import { onRequestDelete as removeRecommendation } from '../../functions/api/suosittele/[id]'
import { onRequestGet as listPending } from '../../functions/api/suosittele/pending'
import { onRequestGet as getPhoto } from '../../functions/api/suosittele/photo/[id]'
import { fakeDb, localPages, turnstile } from '../../tests/formFakes'
import { recommendations } from '../content/recommendations'
import {
    handleCleanup,
    handleDelete,
    handlePending,
    handlePhoto,
    handleStats,
    handleSubmit,
    MAX_PHOTO_BYTES,
    parseSubmission,
    type R2Like,
    type RecommendationEnv,
    sniffPhotoType,
} from './recommendationSubmissions'

const fakeR2 = () => {
    const objects = new Map<string, { bytes: ArrayBuffer; type?: string }>()
    const r2: R2Like = {
        delete: async (key) => {
            objects.delete(key)
        },
        get: async (key) => {
            const o = objects.get(key)

            return o ? { body: new Blob([o.bytes]).stream(), httpMetadata: { contentType: o.type } } : null
        },
        put: async (key, value, options) =>
            objects.set(key, { bytes: value, type: options?.httpMetadata?.contentType }),
    }

    return { objects, r2 }
}

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1])
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d])
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0])

const valid = {
    'cf-turnstile-response': 'tok',
    consent: 'yes',
    name: 'Testi Henkilö',
    recommendation: 'Lauri on osaava ja aikaansaava ehdokas, jota suosittelen lämpimästi.',
    title_en: '',
    title_fi: 'Toimitusjohtaja',
    title_sv: 'Verkställande direktör',
}

const form = (fields: Record<string, string>, photo: Blob | null = new File([JPEG], 'kuva.jpg')) => {
    const f = new FormData()
    for (const [k, v] of Object.entries(fields)) f.append(k, v)
    if (photo) f.append('photo', photo)

    return f
}

const post = (fields: Record<string, string>, photo?: Blob | null) =>
    new Request('https://lavanti.fi/api/suosittele', { body: form(fields, photo), method: 'POST' })

const NOW = new Date('2026-10-09T12:00:00Z')
const ID = '0b5e6a1c-2f3d-4e5f-8a9b-0c1d2e3f4a5b'
const OTHER = '0b5e6a1c-2f3d-4e5f-8a9b-0c1d2e3f4a5c'
const API = 'https://lavanti.fi/api/suosittele'
const authed = (url: string, method = 'GET', token = 'inbox') =>
    new Request(url, { headers: { Authorization: `Bearer ${token}` }, method })

/** Execute the handlers' SQL against the real migrations, with no D1 or R2 connection. */
const storage = ({ legacy = false } = {}) => {
    const sql = new DatabaseSync(':memory:')
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    onTestFinished(() => {
        sql.close()
        log.mockRestore()
    })
    sql.exec(readFileSync('migrations/0002_recommendation_submissions.sql', 'utf8'))
    const migrate = () => sql.exec(readFileSync('migrations/0007_recommendation_submission_status.sql', 'utf8'))
    if (!legacy) migrate()
    const db: D1Like = {
        prepare(query) {
            const statement = sql.prepare(query)
            let args: SQLInputValue[] = []
            const stmt: D1Statement = {
                all: async <T>() => ({ results: statement.all(...args) as T[] }),
                bind(...values: SQLInputValue[]) {
                    args = values

                    return stmt
                },
                first: async <T>() => (statement.get(...args) ?? null) as null | T,
                run: async () => statement.run(...args),
            }

            return stmt
        },
    }
    const { objects, r2 } = fakeR2()
    const env = {
        DB: db,
        LIITY_STATS_TOKEN: 'stats',
        RECOMMENDATION_PHOTOS: r2,
        RECOMMENDATIONS_TOKEN: 'inbox',
        TURNSTILE_SECRET: 'secret',
    }
    const legacyInsert = (id: string, date = NOW.toISOString()) => {
        sql.prepare(
            `INSERT INTO recommendation_submissions
             (id, created_at, name, title_fi, recommendation, photo_type, consent_at, consent_version)
             VALUES (?, ?, 'Testi', 'Title', 'Text', 'image/jpeg', ?, 'v1')`
        ).run(id, date, date)
        objects.set(`submissions/${id}`, { bytes: JPEG.buffer, type: 'image/jpeg' })
    }

    return {
        cleanup: (now = NOW) => handleCleanup(authed(`${API}/cleanup`, 'POST'), env, now),
        env,
        legacyInsert,
        log,
        migrate,
        objects,
        photo: () => handlePhoto(authed(`${API}/photo/${ID}`), env, ID),
        r2,
        remove: () => handleDelete(authed(`${API}/${ID}`, 'DELETE'), env, ID),
        sql,
        status: () => sql.prepare('SELECT status FROM recommendation_submissions WHERE id = ?').get(ID)?.status,
        submit: () => handleSubmit(post(valid), env, turnstile(true), NOW, () => ID),
    }
}

describe('sniffPhotoType', () => {
    it('reads the type from the bytes', () => {
        expect(sniffPhotoType(JPEG)).toBe('image/jpeg')
        expect(sniffPhotoType(PNG)).toBe('image/png')
        expect(sniffPhotoType(WEBP)).toBe('image/webp')
        expect(sniffPhotoType(GIF)).toBeNull()
    })
})

describe('parseSubmission', () => {
    it('accepts a valid form and stores empty optional titles as null', async () => {
        const r = await parseSubmission(form(valid), NOW)
        expect(r.ok).toBe(true)
        if (!r.ok) return
        expect(r.row).toMatchObject({
            consent_at: NOW.toISOString(),
            name: 'Testi Henkilö',
            photo_type: 'image/jpeg',
            title_en: null,
            title_fi: 'Toimitusjohtaja',
            title_sv: 'Verkställande direktör',
        })
    })

    it('counts CRLF line breaks as one character, as maxlength does', async () => {
        const recommendation = `${'x'.repeat(794)}\r\n${'x'.repeat(5)}`
        const r = await parseSubmission(form({ ...valid, recommendation }), NOW)
        expect(r.ok && r.row.recommendation).toBe(`${'x'.repeat(794)}\n${'x'.repeat(5)}`)
    })

    it('trusts the bytes over the browser-sent type', async () => {
        const r = await parseSubmission(form(valid, new File([PNG], 'x.jpg', { type: 'image/jpeg' })), NOW)
        expect(r.ok && r.row.photo_type).toBe('image/png')
    })

    it.each([
        ['honeypot', { website: 'http://spam' }],
        ['name', { name: 'x' }],
        ['title_fi', { title_fi: '' }],
        ['title_sv', { title_sv: 'x'.repeat(101) }],
        ['title_en', { title_en: 'x'.repeat(101) }],
        ['recommendation', { recommendation: 'Liian lyhyt.' }],
        ['recommendation', { recommendation: 'x'.repeat(801) }],
        ['consent', { consent: '' }],
    ])('rejects %s', async (code, patch) => {
        expect(await parseSubmission(form({ ...valid, ...patch }), NOW)).toEqual({ error: code, ok: false })
    })

    it.each([
        ['a missing photo', null],
        ['an empty photo', new File([], 'x.jpg')],
        ['a GIF', new File([GIF], 'x.gif', { type: 'image/gif' })],
        ['an oversize photo', new File([JPEG, new Uint8Array(MAX_PHOTO_BYTES)], 'x.jpg')],
    ])('rejects %s', async (_, photo) => {
        expect(await parseSubmission(form(valid, photo), NOW)).toEqual({ error: 'photo', ok: false })
    })
})

describe('handleSubmit', () => {
    const setup = (dbFail = false) => {
        const d = fakeDb({}, dbFail)
        const r = fakeR2()

        return { ...d, ...r, env: { DB: d.db, RECOMMENDATION_PHOTOS: r.r2, TURNSTILE_SECRET: 'secret' } }
    }

    it('stores the row and the photo, then redirects to the thank-you page', async () => {
        const { objects, status, submit } = storage()
        const res = await submit()
        expect(res.status).toBe(303)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/suosittele/kiitos/')
        expect(status()).toBe('pending')
        expect(objects.get(`submissions/${ID}`)?.type).toBe('image/jpeg')
    })

    it('sends invalid input back to the form and stores nothing', async () => {
        const { calls, env, objects } = setup()
        const res = await handleSubmit(post({ ...valid, consent: '' }), env, turnstile(true), NOW)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/suosittele/?virhe=consent#lomake')
        expect(calls).toHaveLength(0)
        expect(objects.size).toBe(0)
    })

    it.each([
        ['fails', turnstile(false)],
        ['was solved on another hostname', turnstile(true, 'example.com')],
    ])('stores nothing when Turnstile %s', async (_, fetchFn) => {
        const { calls, env, objects } = setup()
        const res = await handleSubmit(post(valid), env, fetchFn, NOW)
        expect(res.headers.get('Location')).toContain('virhe=varmistus')
        expect(calls).toHaveLength(0)
        expect(objects.size).toBe(0)
    })

    it('answers a bot with the thank-you page but stores nothing', async () => {
        const { calls, env, objects } = setup()
        const res = await handleSubmit(post({ ...valid, website: 'x' }), env, turnstile(true), NOW)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/suosittele/kiitos/')
        expect(calls).toHaveLength(0)
        expect(objects.size).toBe(0)
    })

    it('fails closed without its bindings and logs which are missing', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const res = await handleSubmit(post(valid), { TURNSTILE_SECRET: 'secret' }, turnstile(true), NOW)
        expect(res.headers.get('Location')).toContain('virhe=palvelu')
        expect(log).toHaveBeenCalledWith('suosittele: missing DB RECOMMENDATION_PHOTOS')
        log.mockRestore()
    })

    /*
     * Without compatibility flag formdata_parser_supports_files (Pages date before 2021-11-03),
     * Workers hands a multipart file field over as its text. Node always parses files, so the
     * old parser is simulated on a genuine multipart request.
     */
    it('names the missing compatibility flag when the photo arrives as a string', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const { calls, env, objects } = setup()
        const req = post(valid)
        const oldParser = form(valid, null)
        oldParser.append('photo', new TextDecoder().decode(JPEG))
        Object.defineProperty(req, 'formData', { value: async () => oldParser })

        const res = await handleSubmit(req, env, turnstile(true), NOW)
        expect(req.headers.get('content-type')).toMatch(/^multipart\/form-data/)
        expect(res.headers.get('Location')).toBe('https://lavanti.fi/fi/suosittele/?virhe=photo#lomake')
        expect(log).toHaveBeenCalledWith('suosittele: photo arrived as a string; enable formdata_parser_supports_files')
        expect(calls).toHaveLength(0)
        expect(objects.size).toBe(0)
        log.mockRestore()
    })

    it('does not blame the runtime for an url-encoded post', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const body = new URLSearchParams({ ...valid, photo: 'kuva.jpg' })
        const req = new Request('https://lavanti.fi/api/suosittele', { body, method: 'POST' })
        const res = await handleSubmit(req, setup().env, turnstile(true), NOW)
        expect(res.headers.get('Location')).toContain('virhe=photo')
        expect(log).not.toHaveBeenCalled()
        log.mockRestore()
    })

    it('never touches R2 when the initial D1 insert fails', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const { env, r2 } = setup(true)
        const put = vi.spyOn(r2, 'put')
        const del = vi.spyOn(r2, 'delete')
        const res = await handleSubmit(post(valid), env, turnstile(true), NOW, () => ID)
        expect(res.headers.get('Location')).toContain('virhe=palvelu')
        expect(put).not.toHaveBeenCalled()
        expect(del).not.toHaveBeenCalled()
        log.mockRestore()
    })

    it('removes both parts when R2 writes the photo but reports an error', async () => {
        const { log, objects, r2, status, submit } = storage()
        const put = r2.put
        vi.spyOn(r2, 'put').mockImplementationOnce(async (...args) => {
            await put(...args)
            throw new Error(valid.name)
        })
        expect((await submit()).headers.get('Location')).toContain('virhe=palvelu')
        expect(objects.size).toBe(0)
        expect(status()).toBeUndefined()
        expect(log.mock.calls).toEqual([['suosittele: photo upload failed']])
    })

    it('does not compensate a committed pending pair if only the D1 response was lost', async () => {
        const { photo, sql, status, submit } = storage()
        // RAISE(FAIL) leaves the preceding change in place, unlike RAISE(ABORT).
        sql.exec(`CREATE TRIGGER lost_reply AFTER UPDATE ON recommendation_submissions
                  WHEN OLD.status = 'uploading' AND NEW.status = 'pending'
                  BEGIN SELECT RAISE(FAIL, 'lost reply'); END`)
        expect((await submit()).headers.get('Location')).toContain('/kiitos/')
        expect(status()).toBe('pending')
        expect((await photo()).status).toBe(200)
    })
})

describe('inbox endpoints', () => {
    it.each([
        ['pending', (env: RecommendationEnv) => handlePending(authed(`${API}/pending`, 'GET', 'x'), env)],
        ['photo', (env: RecommendationEnv) => handlePhoto(authed(`${API}/photo/${ID}`, 'GET', 'x'), env, ID)],
        ['delete', (env: RecommendationEnv) => handleDelete(authed(`${API}/${ID}`, 'DELETE', 'x'), env, ID)],
        ['cleanup', (env: RecommendationEnv) => handleCleanup(authed(`${API}/cleanup`, 'POST', 'stats'), env)],
        ['stats', (env: RecommendationEnv) => handleStats(authed(`${API}/stats`, 'GET', 'x'), env)],
    ])('%s answers 401 to a wrong token', async (_, call) => {
        const { env } = storage()
        const res = await call(env)
        expect(res.status).toBe(401)
    })

    it('does not accept the stats token for the inbox', async () => {
        const { env } = storage()
        const res = await handlePending(authed('https://lavanti.fi/api/suosittele/pending', 'GET', 'stats'), env)
        expect(res.status).toBe(401)
    })

    it('keeps existing rows and legacy inserts pending, and serves their photos', async () => {
        const { env, legacyInsert, migrate, photo } = storage({ legacy: true })
        legacyInsert(ID)
        migrate()
        legacyInsert(OTHER, '2026-10-10T00:00:00.000Z')
        const list = await handlePending(authed(`${API}/pending`), env)
        expect(await list.json()).toMatchObject({ submissions: [{ id: ID, name: 'Testi' }, { id: OTHER }] })
        const res = await photo()
        expect(res.headers.get('Content-Type')).toBe('image/jpeg')
        expect(res.headers.get('Cache-Control')).toBe('no-store')
        expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPEG)
    })

    it('fails closed without the migration, including for an existing R2 photo', async () => {
        const { cleanup, env, legacyInsert, objects, photo, remove, submit } = storage({ legacy: true })
        legacyInsert(ID)
        expect((await submit()).headers.get('Location')).toContain('virhe=palvelu')
        expect((await handlePending(authed(`${API}/pending`), env)).status).toBe(503)
        expect((await handleStats(authed(`${API}/stats`, 'GET', 'stats'), env)).status).toBe(503)
        expect((await photo()).status).toBe(503)
        expect((await remove()).status).toBe(503)
        expect((await cleanup()).status).toBe(503)
        expect(objects.size).toBe(1)
    })

    it('answers 404 for an unknown or malformed id', async () => {
        const { env, objects } = storage()
        objects.set(`submissions/${ID}`, { bytes: JPEG.buffer })
        expect((await handlePhoto(authed('https://lavanti.fi/x'), env, ID)).status).toBe(404)
        expect((await handlePhoto(authed('https://lavanti.fi/x'), env, '../etc')).status).toBe(404)
    })

    it('deletes both the photo and the row and accepts a repeat DELETE', async () => {
        const { objects, remove, status, submit } = storage()
        await submit()
        expect(await (await remove()).json()).toEqual({ deleted: ID })
        expect(objects.size).toBe(0)
        expect(status()).toBeUndefined()
        expect(await (await remove()).json()).toEqual({ deleted: ID })
    })
})

describe('interrupted recommendation cleanup', () => {
    const later = new Date('2026-10-09T13:00:01Z')
    const expectHidden = async ({ env, photo }: ReturnType<typeof storage>) => {
        expect(await (await handlePending(authed(`${API}/pending`), env)).json()).toEqual({ submissions: [] })
        const stats = await handleStats(authed(`${API}/stats?since=2026-10-09`, 'GET', 'stats'), env)
        expect(await stats.json()).toMatchObject({ pending: 0, since_count: 0, total: recommendations.length })
        expect((await photo()).status).toBe(404)
    }

    it('keeps a failed upload hidden and retryable when both promotion and photo cleanup fail', async () => {
        const store = storage()
        const { cleanup, log, objects, r2, sql, status, submit } = store
        sql.exec(`CREATE TRIGGER no_promotion BEFORE UPDATE ON recommendation_submissions
                  WHEN NEW.status = 'pending' BEGIN SELECT RAISE(ABORT, 'Testi Henkilö'); END`)
        vi.spyOn(r2, 'delete').mockRejectedValueOnce(new Error(valid.recommendation))

        expect((await submit()).headers.get('Location')).toContain('virhe=palvelu')
        expect(status()).toBe('deleting')
        expect(objects.size).toBe(1)
        await expectHidden(store)
        expect(log.mock.calls).toEqual([
            ['suosittele: marking submission pending failed'],
            ['suosittele: photo deletion failed; retry cleanup'],
        ])
        expect(await (await cleanup()).json()).toEqual({ cleaned: 1, failed: 0 })
        expect(objects.size).toBe(0)
        expect(status()).toBeUndefined()
        expect(await (await cleanup()).json()).toEqual({ cleaned: 0, failed: 0 })
    })

    it('recovers a stranded upload after a D1 outage without sweeping active uploads or pending pairs', async () => {
        const store = storage()
        const { cleanup, legacyInsert, objects, remove, sql, status, submit } = store
        sql.exec(`CREATE TRIGGER offline BEFORE UPDATE ON recommendation_submissions
                  BEGIN SELECT RAISE(ABORT, 'offline'); END`)
        expect((await submit()).headers.get('Location')).toContain('virhe=palvelu')
        sql.exec('DROP TRIGGER offline')
        expect(status()).toBe('uploading')
        await expectHidden(store)
        expect((await remove()).status).toBe(404)
        expect(await (await cleanup()).json()).toEqual({ cleaned: 0, failed: 0 })
        expect(objects.size).toBe(1)

        legacyInsert(OTHER)
        expect(await (await cleanup(later)).json()).toEqual({ cleaned: 1, failed: 0 })
        expect(status()).toBeUndefined()
        expect([...objects.keys()]).toEqual([`submissions/${OTHER}`])
    })

    it('never promotes a late R2 write after a sweep and keeps it retryable if deletion fails', async () => {
        const { cleanup, objects, r2, status, submit } = storage()
        const put = r2.put
        vi.spyOn(r2, 'put').mockImplementationOnce(async (...args) => {
            await cleanup(later)
            vi.spyOn(r2, 'delete').mockRejectedValueOnce(new Error('offline'))

            return put(...args)
        })
        expect((await submit()).headers.get('Location')).toContain('virhe=palvelu')
        expect(status()).toBe('deleting')
        expect(objects.size).toBe(1)
        expect(await (await cleanup(later)).json()).toEqual({ cleaned: 1, failed: 0 })
        expect(objects.size).toBe(0)
    })

    it('limits a batch and continues after a partial failure without returning submission data', async () => {
        const { cleanup, legacyInsert, objects, r2, sql } = storage()
        for (let i = 0; i < 11; i++) legacyInsert(crypto.randomUUID())
        sql.exec("UPDATE recommendation_submissions SET status = 'deleting'")
        vi.spyOn(r2, 'delete').mockRejectedValueOnce(new Error(valid.name))
        const res = await cleanup()
        expect(res.status).toBe(503)
        expect(res.headers.get('Cache-Control')).toBe('no-store')
        expect(await res.json()).toEqual({ cleaned: 9, failed: 1 })
        expect(objects.size).toBe(2)
        expect(await (await cleanup()).json()).toEqual({ cleaned: 2, failed: 0 })
        expect(objects.size).toBe(0)
    })

    it('leaves the complete pending pair untouched if D1 cannot start deletion', async () => {
        const { photo, remove, sql, status, submit } = storage()
        await submit()
        sql.exec(`CREATE TRIGGER offline BEFORE UPDATE ON recommendation_submissions
                  BEGIN SELECT RAISE(ABORT, 'offline'); END`)
        expect((await remove()).status).toBe(503)
        expect(status()).toBe('pending')
        expect((await photo()).status).toBe(200)
    })

    it('resumes a moderator DELETE after an R2 failure without exposing the remaining photo', async () => {
        const store = storage()
        const { objects, r2, remove, status, submit } = store
        await submit()
        vi.spyOn(r2, 'delete').mockRejectedValueOnce(new Error(valid.name))
        expect((await remove()).status).toBe(503)
        expect(status()).toBe('deleting')
        expect(objects.size).toBe(1)
        await expectHidden(store)
        expect((await remove()).status).toBe(200)
        expect(objects.size).toBe(0)
        expect(status()).toBeUndefined()
    })

    it('retries a failed final D1 deletion even when the photo is already gone', async () => {
        const store = storage()
        const { cleanup, objects, remove, sql, status, submit } = store
        await submit()
        sql.exec(`CREATE TRIGGER offline BEFORE DELETE ON recommendation_submissions
                  BEGIN SELECT RAISE(ABORT, 'offline'); END`)
        expect((await remove()).status).toBe(503)
        expect(objects.size).toBe(0)
        expect(status()).toBe('deleting')
        await expectHidden(store)
        const failed = await cleanup()
        expect(failed.status).toBe(503)
        expect(await failed.json()).toEqual({ cleaned: 0, failed: 1 })
        sql.exec('DROP TRIGGER offline')
        expect(await (await cleanup()).json()).toEqual({ cleaned: 1, failed: 0 })
        expect(status()).toBeUndefined()
    })
})

describe('handleStats', () => {
    const published = recommendations.length
    const stats = (query = '') =>
        new Request(`https://lavanti.fi/api/suosittele/stats${query}`, { headers: { Authorization: 'Bearer stats' } })
    /** One row immediately before the cutoff, one at it (6 November is on +02:00). */
    const setup = () => {
        const { env, legacyInsert } = storage()
        legacyInsert(ID, '2026-11-05T21:59:59.999Z')
        legacyInsert(OTHER, '2026-11-05T22:00:00.000Z')

        return { env }
    }

    it('counts pending, published and total, with since fields null when ?since is absent', async () => {
        const { env } = setup()
        const res = await handleStats(stats(), env)
        expect(res.status).toBe(200)
        expect(res.headers.get('Cache-Control')).toBe('no-store')
        expect(await res.json()).toEqual({
            pending: 2,
            published,
            since: null,
            since_count: null,
            total: published + 2,
        })
    })

    it('counts pending rows from Helsinki midnight of ?since', async () => {
        const { env } = setup()
        const res = await handleStats(stats('?since=2026-11-06'), env)
        expect(await res.json()).toEqual({
            pending: 2,
            published,
            since: '2026-11-06',
            since_count: 1,
            total: published + 2,
        })
    })

    it.each(['2026-13-01', '2026-02-30', 'eilen', ''])('ignores ?since=%s, which is no calendar day', async (since) => {
        const { env } = setup()
        const res = await handleStats(stats(`?since=${since}`), env)
        expect(res.status).toBe(200)
        expect(await res.json()).toMatchObject({ pending: 2, since: null, since_count: null })
    })

    it('carries counts only, never a published name or text', async () => {
        const { env } = setup()
        const body = JSON.stringify(await (await handleStats(stats(), env)).json())
        expect(published).toBeGreaterThan(0)
        for (const entry of recommendations) {
            expect(body).not.toContain(entry.name)
            expect(body).not.toContain(entry.recommendation.slice(0, 20))
        }
    })
})

it('POST /api/suosittele makes the submission and its photo available to the private inbox until removal', async () => {
    const { db } = localPages(turnstile(true), NOW)
    const { objects, r2 } = fakeR2()
    const env = { DB: db, RECOMMENDATION_PHOTOS: r2, RECOMMENDATIONS_TOKEN: 'inbox', TURNSTILE_SECRET: 'secret' }
    const api = 'https://lavanti.fi/api/suosittele'
    const headers = { Authorization: 'Bearer inbox' }
    const pending = () => listPending({ env, request: new Request(`${api}/pending`, { headers }) })

    const sent = await submitRecommendation({ env, request: post(valid) })
    expect(sent.status).toBe(303)
    expect(sent.headers.get('Location')).toBe('https://lavanti.fi/fi/suosittele/kiitos/')
    const anonymous = await listPending({ env, request: new Request(`${api}/pending`) })
    expect(anonymous.status).toBe(401)
    expect(await anonymous.json()).toEqual({ error: 'unauthorized' })

    const inbox = await pending()
    expect(inbox.status).toBe(200)
    const { submissions }: { submissions: { id: string }[] } = await inbox.json()
    expect(submissions).toEqual([
        {
            created_at: NOW.toISOString(),
            id: expect.any(String),
            name: valid.name,
            photo_type: 'image/jpeg',
            recommendation: valid.recommendation,
            title_en: null,
            title_fi: valid.title_fi,
            title_sv: valid.title_sv,
        },
    ])
    const params = { id: submissions[0].id }
    const photo = () => getPhoto({ env, params, request: new Request(`${api}/photo/${params.id}`, { headers }) })
    const image = await photo()
    expect(image.status).toBe(200)
    expect(image.headers.get('Content-Type')).toBe('image/jpeg')
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(JPEG)

    const request = new Request(`${api}/${params.id}`, { headers, method: 'DELETE' })
    expect((await removeRecommendation({ env, params, request })).status).toBe(200)
    expect(await (await pending()).json()).toEqual({ submissions: [] })
    expect((await photo()).status).toBe(404)
    expect(objects.size).toBe(0)
})
