/**
 * Server logic for the recommendation form (`POST /api/suosittele`) and the private inbox the
 * `npm run recommendations` CLI reads (spec: .agents/specs/recommendations/submission-form.md).
 * The Pages Functions in `functions/api/suosittele*` are thin wrappers around these handlers.
 *
 * Data rules:
 * - Only a pending D1 row and its R2 photo are usable. Uploading and deleting rows track
 *   unfinished work. Nothing is public until the approve command copies it into a PR.
 * - Rows hold only what the form asks for plus the consent time. No IP, user agent or email.
 * - The stats endpoint returns counts only: never a name, title or recommendation text.
 */

import { recommendations } from '../content/recommendations'
import {
    backToForm,
    type D1Like,
    type FetchLike,
    hasBearer,
    json,
    redirect,
    text,
    verifyTurnstile,
} from './formHandling'
import { helsinkiDayStartUtc, isCalendarDay } from './publishing'

/** Minimal R2 surface used here, so no Workers type package is needed. */
export interface R2Like {
    delete(key: string): Promise<void>
    get(key: string): Promise<null | { body: ReadableStream; httpMetadata?: { contentType?: string } }>
    put(key: string, value: ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>
}

export interface RecommendationEnv {
    DB?: D1Like
    LIITY_STATS_TOKEN?: string
    RECOMMENDATION_PHOTOS?: R2Like
    RECOMMENDATIONS_TOKEN?: string
    TURNSTILE_SECRET?: string
}

/** Bump when the consent wording on the form or in the privacy notice changes. */
const CONSENT_VERSION = '2026-10'

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024

const FORM_PATH = '/fi/suosittele/'
const THANKS_PATH = '/fi/suosittele/kiitos/'
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const UPLOAD_GRACE_MS = 60 * 60 * 1000

export type PhotoType = 'image/jpeg' | 'image/png' | 'image/webp'

/** The type the bytes actually are; the browser-sent Content-Type is not trusted. */
export const sniffPhotoType = (bytes: Uint8Array): null | PhotoType => {
    const at = (i: number, ...xs: number[]) => xs.every((x, j) => bytes[i + j] === x)
    if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg'
    if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
    // RIFF....WEBP
    if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp'

    return null
}

interface SubmissionRow {
    consent_at: string
    consent_version: string
    created_at: string
    name: string
    photo_type: PhotoType
    recommendation: string
    title_en: null | string
    title_fi: string
    title_sv: null | string
}

export type ParseResult = { error: string; ok: false } | { ok: true; photo: ArrayBuffer; row: SubmissionRow }

const inRange = (v: string, min: number, max: number) => v.length >= min && v.length <= max

/** Validates the posted form. Never echoes input back; the error is a code. */
export const parseSubmission = async (form: FormData, now: Date): Promise<ParseResult> => {
    if (text(form, 'website') !== '') return { error: 'honeypot', ok: false }

    const name = text(form, 'name')
    if (!inRange(name, 2, 100)) return { error: 'name', ok: false }

    const titleFi = text(form, 'title_fi')
    if (!inRange(titleFi, 2, 100)) return { error: 'title_fi', ok: false }
    const titleSv = text(form, 'title_sv')
    if (titleSv.length > 100) return { error: 'title_sv', ok: false }
    const titleEn = text(form, 'title_en')
    if (titleEn.length > 100) return { error: 'title_en', ok: false }

    const recommendation = text(form, 'recommendation')
    if (!inRange(recommendation, 20, 800)) return { error: 'recommendation', ok: false }

    const file = form.get('photo')
    if (!(file instanceof Blob) || file.size === 0 || file.size > MAX_PHOTO_BYTES) {
        return { error: 'photo', ok: false }
    }
    const photo = await file.arrayBuffer()
    const photoType = sniffPhotoType(new Uint8Array(photo, 0, Math.min(12, photo.byteLength)))
    if (!photoType) return { error: 'photo', ok: false }

    if (text(form, 'consent') !== 'yes') return { error: 'consent', ok: false }

    const iso = now.toISOString()

    return {
        ok: true,
        photo,
        row: {
            consent_at: iso,
            consent_version: CONSENT_VERSION,
            created_at: iso,
            name,
            photo_type: photoType,
            recommendation,
            title_en: titleEn === '' ? null : titleEn,
            title_fi: titleFi,
            title_sv: titleSv === '' ? null : titleSv,
        },
    }
}

const photoKey = (id: string) => `submissions/${id}`

interface Inbox {
    db: D1Like
    photos: R2Like
}

/** Only for rows already marked deleting. R2 delete also succeeds if an earlier attempt removed the photo. */
const finishDelete = async ({ db, photos }: Inbox, id: string): Promise<boolean> => {
    try {
        await photos.delete(photoKey(id))
    } catch {
        console.error('suosittele: photo deletion failed; retry cleanup')
        return false
    }
    try {
        await db.prepare("DELETE FROM recommendation_submissions WHERE id = ? AND status = 'deleting'").bind(id).run()
    } catch {
        console.error('suosittele: row deletion failed; retry cleanup')
        return false
    }

    return true
}

/*
 * Change and read the state in one statement. A moderator must not cancel an active upload,
 * and upload compensation must not delete a pending pair if D1 committed but lost the reply.
 */
const markDeleting = (db: D1Like, id: string, from: 'pending' | 'uploading') =>
    db
        .prepare(
            `UPDATE recommendation_submissions
             SET status = CASE WHEN status = ? THEN 'deleting' ELSE status END
             WHERE id = ? RETURNING status`
        )
        .bind(from, id)
        .first<{ status: 'deleting' | 'pending' | 'uploading' }>()

const isMultipart = (request: Request) =>
    (request.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data')

/** POST /api/suosittele — form post in, 303 to the thank-you page or back to the form. */
export const handleSubmit = async (
    request: Request,
    env: RecommendationEnv,
    fetchFn: FetchLike,
    now?: Date,
    newId: () => string = () => crypto.randomUUID()
): Promise<Response> => {
    const origin = new URL(request.url).origin
    const back = backToForm(origin, FORM_PATH)
    let form: FormData
    try {
        form = await request.formData()
    } catch {
        return back('lomake')
    }

    /*
     * A multipart file field that arrives as a string means the runtime's FormData parser predates
     * file support: Pages needs compatibility flag `formdata_parser_supports_files` (or a date from
     * 2021-11-03 on). The visitor still sees `photo`, which the CI smoke check keys on.
     */
    const photoField = form.get('photo')
    if (typeof photoField === 'string' && photoField !== '' && isMultipart(request)) {
        console.error('suosittele: photo arrived as a string; enable formdata_parser_supports_files')
    }

    const parsed = await parseSubmission(form, now ?? new Date())
    if (!parsed.ok) {
        // A filled honeypot looks like success to the bot, and nothing is stored.
        return parsed.error === 'honeypot' ? redirect(`${origin}${THANKS_PATH}`, 303) : back(parsed.error)
    }
    /*
     * Configuration and storage failures all show the visitor `palvelu`; the log line names
     * which one (Pages → Deployments → Functions → real-time logs). No form data is logged.
     */
    const { DB: db, RECOMMENDATION_PHOTOS: photos, TURNSTILE_SECRET: secret } = env
    if (!db || !photos || !secret) {
        const missing = [!db && 'DB', !photos && 'RECOMMENDATION_PHOTOS', !secret && 'TURNSTILE_SECRET']
        console.error(`suosittele: missing ${missing.filter(Boolean).join(' ')}`)
        return back('palvelu')
    }
    if (!(await verifyTurnstile(form, request, secret, fetchFn))) return back('varmistus')

    const id = newId()
    const r = parsed.row
    const insert = (status: 'deleting' | 'uploading') =>
        db
            .prepare(
                `INSERT INTO recommendation_submissions (id, created_at, name, title_fi, title_sv, title_en, recommendation, photo_type, consent_at, consent_version, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
                id,
                r.created_at,
                r.name,
                r.title_fi,
                r.title_sv,
                r.title_en,
                r.recommendation,
                r.photo_type,
                r.consent_at,
                r.consent_version,
                status
            )
            .run()
    try {
        await insert('uploading')
    } catch {
        console.error('suosittele: insert failed')
        return back('palvelu')
    }

    let step = 'photo upload'
    try {
        const photo = await photos.put(photoKey(id), parsed.photo, { httpMetadata: { contentType: r.photo_type } })
        if (photo === null) throw new Error('photo not stored')
        step = 'marking submission pending'
        const ready = await db
            .prepare(
                `UPDATE recommendation_submissions SET status = 'pending'
                 WHERE id = ? AND status = 'uploading' RETURNING id`
            )
            .bind(id)
            .first()
        if (ready) return redirect(`${origin}${THANKS_PATH}`, 303)
        console.error('suosittele: upload no longer active')
    } catch {
        console.error(`suosittele: ${step} failed`)
    }

    try {
        const row = await markDeleting(db, id, 'uploading')
        if (row?.status === 'pending') return redirect(`${origin}${THANKS_PATH}`, 303)
        // A late R2 write can finish after a stale-upload sweep. Restore its cleanup marker first.
        if (!row) await insert('deleting')
    } catch {
        console.error('suosittele: could not mark failed upload for cleanup')
        return back('palvelu')
    }
    await finishDelete({ db, photos }, id)

    return back('palvelu')
}

/** The inbox bindings once the bearer token checks out, or the response to send instead. */
const inbox = (request: Request, env: RecommendationEnv): Inbox | Response => {
    if (!hasBearer(request, env.RECOMMENDATIONS_TOKEN)) return json({ error: 'unauthorized' }, 401)
    if (!env.DB || !env.RECOMMENDATION_PHOTOS) return json({ error: 'unavailable' }, 503)

    return { db: env.DB, photos: env.RECOMMENDATION_PHOTOS }
}

const unavailable = (operation: string) => {
    console.error(`suosittele: ${operation} failed`)

    return json({ error: 'unavailable' }, 503)
}

/** GET /api/suosittele/pending — every pending submission, oldest first, without photo bytes. */
export const handlePending = async (request: Request, env: RecommendationEnv): Promise<Response> => {
    const box = inbox(request, env)
    if (box instanceof Response) return box
    try {
        const { results } = await box.db
            .prepare(
                `SELECT id, created_at, name, title_fi, title_sv, title_en, recommendation, photo_type
                 FROM recommendation_submissions WHERE status = 'pending' ORDER BY created_at`
            )
            .all()

        return json({ submissions: results })
    } catch {
        return unavailable('listing pending submissions')
    }
}

/** GET /api/suosittele/photo/:id — the stored photo bytes. */
export const handlePhoto = async (request: Request, env: RecommendationEnv, id: string): Promise<Response> => {
    const box = inbox(request, env)
    if (box instanceof Response) return box
    if (!ID.test(id)) return json({ error: 'not found' }, 404)
    try {
        const pending = await box.db
            .prepare("SELECT id FROM recommendation_submissions WHERE id = ? AND status = 'pending'")
            .bind(id)
            .first()
        if (!pending) return json({ error: 'not found' }, 404)
        const object = await box.photos.get(photoKey(id))
        if (!object) return json({ error: 'not found' }, 404)

        return new Response(object.body, {
            headers: {
                'Cache-Control': 'no-store',
                'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream',
            },
        })
    } catch {
        return unavailable('reading photo')
    }
}

/** DELETE /api/suosittele/:id — approve and reject hide the submission before removing either part. */
export const handleDelete = async (request: Request, env: RecommendationEnv, id: string): Promise<Response> => {
    const box = inbox(request, env)
    if (box instanceof Response) return box
    if (!ID.test(id)) return json({ error: 'not found' }, 404)
    try {
        const row = await markDeleting(box.db, id, 'pending')
        if (row && row.status !== 'deleting') return json({ error: 'not found' }, 404)
        if (row && !(await finishDelete(box, id))) return json({ error: 'unavailable' }, 503)
    } catch {
        return unavailable('marking submission for deletion')
    }

    return json({ deleted: id })
}

/** POST /api/suosittele/cleanup — claim one bounded batch atomically with respect to upload completion. */
export const handleCleanup = async (request: Request, env: RecommendationEnv, now = new Date()): Promise<Response> => {
    const box = inbox(request, env)
    if (box instanceof Response) return box
    const cutoff = new Date(now.getTime() - UPLOAD_GRACE_MS).toISOString()
    try {
        const { results } = await box.db
            .prepare(
                `UPDATE recommendation_submissions SET status = 'deleting'
                 WHERE id IN (
                     SELECT id FROM recommendation_submissions
                     WHERE status = 'deleting' OR (status = 'uploading' AND created_at < ?)
                     ORDER BY created_at LIMIT 10
                 ) RETURNING id`
            )
            .bind(cutoff)
            .all<{ id: string }>()
        let failed = 0
        for (const { id } of results) {
            if (!(await finishDelete(box, id))) failed++
        }

        return json({ cleaned: results.length - failed, failed }, failed ? 503 : 200)
    } catch {
        return unavailable('claiming cleanup batch')
    }
}

/**
 * GET /api/suosittele/stats — counts for the morning brief, shaped like `/api/liity/stats`:
 * pending rows, pending rows created since a Helsinki calendar day (`?since=YYYY-MM-DD`),
 * published entries in `src/content/recommendations.json` (bundled at build time) and their sum.
 * A submission approved on the day it arrived has left the table, so `since_count` misses it.
 */
export const handleStats = async (request: Request, env: RecommendationEnv): Promise<Response> => {
    if (!hasBearer(request, env.LIITY_STATS_TOKEN)) return json({ error: 'unauthorized' }, 401)
    if (!env.DB) return json({ error: 'unavailable' }, 503)

    const db = env.DB
    const sinceParam = new URL(request.url).searchParams.get('since')
    const since = sinceParam && isCalendarDay(sinceParam) ? sinceParam : null
    const count = async (where = '', ...args: string[]) =>
        (
            await db
                .prepare(`SELECT COUNT(*) AS n FROM recommendation_submissions WHERE status = 'pending'${where}`)
                .bind(...args)
                .first<{ n: number }>()
        )?.n ?? 0

    try {
        const pending = await count()
        // `since` is a Helsinki calendar day; rows store UTC instants, so compare from its local midnight.
        const sinceCount = since ? await count(' AND created_at >= ?', helsinkiDayStartUtc(since)) : null
        const published = recommendations.length

        return json({ pending, published, since, since_count: sinceCount, total: published + pending })
    } catch {
        return unavailable('counting pending submissions')
    }
}
