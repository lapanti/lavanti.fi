/**
 * Server logic for Adoptoi kyltti (spec: .agents/specs/sign-adoption/spec.md): the adoption form
 * (`POST /api/adoptoi`, which also takes the optional message), the public wall
 * (`GET /api/adoptoi/seina`), MobilePay online (`/api/adoptoi/maksu` and the webhook
 * `/api/adoptoi/mobilepay`), the owner inbox the `npm run adoptions` CLI reads and the stats
 * endpoint. The Pages Functions in `functions/api/adoptoi*` are thin wrappers around these handlers.
 *
 * Data rules:
 * - A row holds what the form asks for, the consent times and the campaign link. No IP, user agent
 *   or Turnstile token.
 * - The edit token is returned once and only its SHA-256 is stored; it never travels in a URL.
 * - The wall returns approved, opted-in names and aggregate counts only, and nothing below the
 *   suppression threshold. Never an email, payer, company detail, ref or id.
 */

import { type Lang, LANGS } from '../content/nav'
import { adoptionContent } from '../content/signAdoption'
import { isDonationReference, settleDonation } from './donations'
import {
    backToForm,
    type D1Like,
    errorMessage,
    type FetchLike,
    hasBearer,
    intakeClosed,
    json,
    readLocalizedForm,
    redirect,
    text,
    timingSafeEqual,
    verifyTurnstile,
} from './formHandling'
import {
    capturePayment,
    createPayment,
    getPayment,
    type MobilePayConfig,
    mobilePayConfig,
    type MobilePayEnv,
    onlineConfig,
    paymentReference,
    refOfPayment,
    verifyWebhook,
} from './mobilePay'
import { helsinkiDayStartUtc, isCalendarDay } from './publishing'
import { isPackage, packageEuros } from './signPackages'
import { suppress, utmSlug } from './volunteers'

export interface AdoptionEnv extends MobilePayEnv {
    ADOPTIONS_TOKEN?: string
    DB?: D1Like
    LIITY_STATS_TOKEN?: string
    /** The secret `npm run adoptions:mobilepay-webhook` prints when it registers the webhook. */
    MOBILEPAY_WEBHOOK_SECRET?: string
    TURNSTILE_SECRET?: string
}

/** The 25 municipalities of the Uusimaa electoral district (Uusimaa without Helsinki). */
export const DISTRICT_MUNICIPALITIES = [
    'askola',
    'espoo',
    'hanko',
    'hyvinkaa',
    'inkoo',
    'jarvenpaa',
    'karkkila',
    'kauniainen',
    'kerava',
    'kirkkonummi',
    'lapinjarvi',
    'lohja',
    'loviisa',
    'myrskyla',
    'mantsala',
    'nurmijarvi',
    'pornainen',
    'porvoo',
    'pukkila',
    'raasepori',
    'sipoo',
    'siuntio',
    'tuusula',
    'vantaa',
    'vihti',
] as const

export const NO_PREFERENCE = 'ei-toivetta'
export const ADOPTION_MUNICIPALITIES = [...DISTRICT_MUNICIPALITIES, NO_PREFERENCE] as const
export type AdoptionMunicipality = (typeof ADOPTION_MUNICIPALITIES)[number]

export const MAX_NAME_LENGTH = 24
export const ADOPTION_INTAKE_END = Date.parse(helsinkiDayStartUtc('2027-08-30'))
const MAX_MESSAGE_LENGTH = 140
/** Smallest number of approved rows (or opted-in names) the wall shows anything for. */
const MIN_WALL = 3
const MAX_WALL_NAMES = 50
const MAX_WALL_MESSAGES = 20

/** Bump when the consent wording on the form or in the privacy notice changes. */
const CONSENT_VERSION = '2026-12-09'

export const FORM_PATH: Record<Lang, string> = { en: '/en/adopt/', fi: '/fi/adoptoi/', sv: '/sv/adoptera/' }
export const THANKS_PATH: Record<Lang, string> = {
    en: '/en/adopt/thanks/',
    fi: '/fi/adoptoi/kiitos/',
    sv: '/sv/adoptera/tack/',
}
/** The payment step the form lands on; its "Lahjoitin" leads on to THANKS_PATH. */
export const PAY_PATH: Record<Lang, string> = {
    en: '/en/adopt/donate/',
    fi: '/fi/adoptoi/lahjoita/',
    sv: '/sv/adoptera/donera/',
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/
const PERSON_NAME = /^\p{L}[\p{L} .'’-]*$/u
const COMPANY_NAME = /^[\p{L}\p{N}][\p{L}\p{N} .'’&-]*$/u

/** NFC, whitespace runs collapsed to one space, trimmed: the form the length rule measures. */
/**
 * Control characters and bidi overrides left after whitespace is collapsed. Terminal escapes in a
 * message could show the owner other text than the one stored. Zero-width joiners stay (emoji).
 */
const CONTROL = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/u

export const normaliseName = (value: string): string => value.normalize('NFC').replace(/\s+/g, ' ').trim()

/**
 * A sign name: 2–24 characters of letters, spaces, hyphens, apostrophes and periods. Digits and
 * "&" only for a company ("3D-Paja Oy"). Measured in code points after NFC, as the visitor sees it.
 */
export const isValidSignName = (name: string, company: boolean): boolean => {
    const length = [...name].length
    if (length < 2 || length > MAX_NAME_LENGTH) return false

    return (company ? COMPANY_NAME : PERSON_NAME).test(name)
}

/** Finnish business ID (Y-tunnus) `NNNNNNN-C` with a valid check digit. */
export const isValidBusinessId = (value: string): boolean => {
    const m = /^(\d{7})-(\d)$/.exec(value)
    if (!m) return false
    const weights = [7, 9, 10, 5, 8, 4, 2]
    const sum = [...m[1]].reduce((acc, d, i) => acc + Number(d) * weights[i], 0)
    const r = sum % 11
    if (r === 1) return false

    return Number(m[2]) === (r === 0 ? 0 : 11 - r)
}

interface AdoptionRow {
    billing_address: null | string
    business_id: null | string
    company_name: null | string
    consent_company_at: null | string
    consent_page_at: null | string
    /** Null for a donation without a name on the sign. */
    consent_print_at: null | string
    consent_public_at: null | string
    consent_version: string
    created_at: string
    email: string
    lang: Lang
    /** The optional "Miksi adoptoin?", unmoderated until the owner approves it. */
    message: null | string
    municipality: AdoptionMunicipality
    /** 0: the donor supports signs without their name on them. */
    named: 0 | 1
    public: 0 | 1
    quantity: number
    sign_name: null | string
    utm_campaign: null | string
    utm_source: null | string
}

export type ParseResult = { error: string; ok: false } | { ok: true; row: AdoptionRow }

/** Validates the posted form. Never echoes input back; the error is a code. */
export const parseAdoption = (form: FormData, now: Date): ParseResult => {
    const lang = text(form, 'lang') as Lang
    if (!LANGS.includes(lang)) return { error: 'lang', ok: false }
    if (text(form, 'website') !== '') return { error: 'honeypot', ok: false }

    const companyName = normaliseName(text(form, 'company_name'))
    const company = companyName !== ''
    // "En halua nimeäni kylttiin": no name, no print or person consent, never listed or paged.
    const named = text(form, 'unnamed') !== 'yes'

    const signName = named ? normaliseName(text(form, 'sign_name')) : null
    if (signName !== null && !isValidSignName(signName, company)) return { error: 'sign_name', ok: false }

    // Only a package's sign count (1, 2, 3, 5, 10) is accepted; the price follows from it.
    const quantityText = text(form, 'quantity')
    const quantity = /^\d{1,2}$/.test(quantityText) ? Number(quantityText) : 0
    if (!isPackage(quantity)) return { error: 'quantity', ok: false }

    // Optional: no choice means no preference.
    const municipality = (text(form, 'municipality') || NO_PREFERENCE) as AdoptionMunicipality
    if (!ADOPTION_MUNICIPALITIES.includes(municipality)) return { error: 'municipality', ok: false }

    const email = text(form, 'email').toLowerCase()
    if (!EMAIL.test(email)) return { error: 'email', ok: false }

    let businessId: null | string = null
    let billing: null | string = null
    if (company) {
        if (companyName.length > 100) return { error: 'company_name', ok: false }
        businessId = text(form, 'business_id').replace(/\s/g, '')
        if (!isValidBusinessId(businessId)) return { error: 'business_id', ok: false }
        billing = text(form, 'billing_address')
        if (billing.length < 5 || billing.length > 200) return { error: 'billing_address', ok: false }
        if (text(form, 'consent_company') !== 'yes') return { error: 'consent_company', ok: false }
    }

    // One box covers both the print permission and "the name is my own, I am 18 or older".
    if (named && text(form, 'consent_print') !== 'yes') return { error: 'consent_print', ok: false }

    // "Miksi adoptoin?" shows next to the name, so a donation without a name carries none.
    const message = named ? normaliseName(text(form, 'message')) : ''
    if (CONTROL.test(message) || [...message].length > MAX_MESSAGE_LENGTH) return { error: 'message', ok: false }

    const iso = now.toISOString()
    // Opt-ins posted with the toggle on (ticked before it was switched) are ignored.
    const page = named && text(form, 'page') === 'yes'
    // A personal page lists the name too, so it implies the list opt-in.
    const listed = page || (named && text(form, 'public') === 'yes')

    return {
        ok: true,
        row: {
            billing_address: billing,
            business_id: businessId,
            company_name: company ? companyName : null,
            consent_company_at: company ? iso : null,
            consent_page_at: page ? iso : null,
            consent_print_at: named ? iso : null,
            consent_public_at: listed ? iso : null,
            consent_version: CONSENT_VERSION,
            created_at: iso,
            email,
            lang,
            message: message === '' ? null : message,
            municipality,
            named: named ? 1 : 0,
            public: listed ? 1 : 0,
            quantity,
            sign_name: signName,
            utm_campaign: utmSlug(text(form, 'utm_campaign')),
            utm_source: utmSlug(text(form, 'utm_source')),
        },
    }
}

const base64url = (bytes: Uint8Array): string =>
    btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')

/** 128 random bits, base64url (22 characters). */
export const newEditToken = (): string => base64url(crypto.getRandomValues(new Uint8Array(16)))

/** Largest multiple of 90 000 below 2^32; draws at or above it are redrawn so every code is equally likely. */
const REF_LIMIT = Math.floor(2 ** 32 / 90000) * 90000

/** `K-` and five random digits (10000–99999), by rejection sampling. */
export const newRefCode = (): string => {
    const buf = new Uint32Array(1)
    do crypto.getRandomValues(buf)
    while (buf[0] >= REF_LIMIT)

    return `K-${10000 + (buf[0] % 90000)}`
}

export const hashToken = async (token: string): Promise<string> => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))

    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export interface Generators {
    ref: () => string
    token: () => string
}

const defaultGenerators: Generators = { ref: newRefCode, token: newEditToken }

const wantsJson = (request: Request): boolean => (request.headers.get('Accept') ?? '').includes('application/json')

/**
 * The payment-step URL: only the validated ref, count, company flag and, for a donation without a name
 * on the sign, `u=1`; never the name or token.
 */
const payUrl = (
    origin: string,
    lang: Lang,
    ref: string,
    row: { company_name: null | string; named: 0 | 1; quantity: number }
) => `${origin}${PAY_PATH[lang]}?ref=${ref}&n=${row.quantity}&y=${row.company_name ? 1 : 0}${row.named ? '' : '&u=1'}`

/** Profile data asked for in the MobilePay app, so the giver is known without the payer-name field. */
const PAYMENT_SCOPE = 'name'

/**
 * Creates a MobilePay payment for a row's package amount and returns the `redirectUrl` that opens
 * MobilePay. Every call makes a new reference and stores it on the row; MobilePay sends the donor
 * back to the payment step with `&mp=1`.
 */
const startPayment = async (
    db: D1Like,
    config: MobilePayConfig,
    fetchFn: FetchLike,
    origin: string,
    ref: string,
    row: { company_name: null | string; lang: Lang; named: 0 | 1; quantity: number },
    now: Date
): Promise<string> => {
    const reference = paymentReference(ref, now)
    const redirectUrl = await createPayment(config, fetchFn, {
        cents: packageEuros(row.quantity) * 100,
        description: adoptionContent[row.lang].mobilePay.paymentDescription,
        reference,
        returnUrl: `${payUrl(origin, row.lang, ref, row)}&mp=1`,
        scope: PAYMENT_SCOPE,
    })
    /*
     * The status check polls this reference. The webhook finds the row from the reference itself,
     * so a payment is matched even if this write fails.
     */
    await db.prepare('UPDATE sign_adoptions SET mp_reference = ? WHERE ref_code = ?').bind(reference, ref).run()

    return redirectUrl
}

/**
 * How long the form waits for MobilePay. The row is already stored, so a hang must not keep the
 * donor on "Lähetetään…" and make them send the form again.
 */
const SUBMIT_PAYMENT_TIMEOUT_MS = 8000

/** `promise`, or a rejection after `ms`; the slower one is left to finish on its own. */
const withTimeout = async <T>(promise: Promise<T>, ms: number): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`no answer in ${ms} ms`)), ms)
    })
    try {
        return await Promise.race([promise, timeout])
    } finally {
        clearTimeout(timer)
    }
}

const INSERT_ATTEMPTS = 5

/**
 * POST /api/adoptoi. A fetch with `Accept: application/json` gets `{ref, token}` (or `{error}`),
 * plus `redirectUrl` when MobilePay online took a private donor's payment; a plain form post gets
 * a 303 to the payment step (or back to the form with `?virhe=`).
 */
export const handleSubmit = async (
    request: Request,
    env: AdoptionEnv,
    fetchFn: FetchLike,
    now?: Date,
    gen: Generators = defaultGenerators
): Promise<Response> => {
    const origin = new URL(request.url).origin
    const submittedAt = now ?? new Date()
    const asJson = wantsJson(request)
    const { form, lang } = await readLocalizedForm(request)
    const fail = (code: string, status = 400) =>
        asJson ? json({ error: code }, status) : backToForm(origin, FORM_PATH[lang])(code)

    if (intakeClosed(ADOPTION_INTAKE_END, now)) return fail('suljettu', 410)
    if (!form) return fail('lomake')
    const parsed = parseAdoption(form, submittedAt)
    if (!parsed.ok) {
        if (parsed.error !== 'honeypot') return fail(parsed.error)
        // A filled honeypot looks like success to the bot, and nothing is stored.
        const ref = gen.ref()

        return asJson
            ? json({ ref, token: gen.token() })
            : redirect(payUrl(origin, lang, ref, { company_name: null, named: 1, quantity: 1 }), 303)
    }
    /*
     * Configuration and database failures all show the visitor `palvelu`; the log line names
     * which one (Pages → Deployments → Functions → real-time logs). No form data is logged.
     */
    if (!env.DB || !env.TURNSTILE_SECRET) {
        console.error(
            `adoptoi: missing ${env.DB ? '' : 'DB binding '}${env.TURNSTILE_SECRET ? '' : 'TURNSTILE_SECRET'}`
        )
        return fail('palvelu', 503)
    }
    if (!(await verifyTurnstile(form, request, env.TURNSTILE_SECRET, fetchFn))) return fail('varmistus')

    const r = parsed.row
    const token = gen.token()
    const tokenHash = await hashToken(token)
    let ref: string
    for (let attempt = 1; ; attempt++) {
        if (intakeClosed(ADOPTION_INTAKE_END, now)) return fail('suljettu', 410)
        ref = gen.ref()
        try {
            await env.DB.prepare(
                `INSERT INTO sign_adoptions (created_at, status, lang, named, sign_name, quantity, municipality, email, company_name, business_id, billing_address, public, message, ref_code, edit_token_hash, consent_print_at, consent_public_at, consent_page_at, consent_company_at, consent_version, utm_source, utm_campaign)
                 VALUES (?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
                .bind(
                    r.created_at,
                    r.lang,
                    r.named,
                    r.sign_name,
                    r.quantity,
                    r.municipality,
                    r.email,
                    r.company_name,
                    r.business_id,
                    r.billing_address,
                    r.public,
                    r.message,
                    ref,
                    tokenHash,
                    r.consent_print_at,
                    r.consent_public_at,
                    r.consent_page_at,
                    r.consent_company_at,
                    r.consent_version,
                    r.utm_source,
                    r.utm_campaign
                )
                .run()
            break
        } catch (err) {
            const message = errorMessage(err)
            // A ref collision is retried with a fresh ref; anything else is a storage failure.
            if (/UNIQUE/i.test(message) && attempt < INSERT_ATTEMPTS) continue
            console.error(`adoptoi: insert failed: ${message}`)
            return fail('palvelu', 503)
        }
    }
    // A plain post has no script to come back from MobilePay with, so it keeps the payment step.
    if (!asJson) return redirect(payUrl(origin, lang, ref, r), 303)

    /*
     * A private donor goes straight to MobilePay: the payment is created here and the page opens
     * `redirectUrl`. The row is already stored, so a MobilePay failure only leaves the field out
     * and the page falls back to the payment step. A company pays by invoice.
     */
    const config = r.company_name ? null : onlineConfig(env)
    if (config && env.DB) {
        try {
            const redirectUrl = await withTimeout(
                startPayment(env.DB, config, fetchFn, origin, ref, r, submittedAt),
                SUBMIT_PAYMENT_TIMEOUT_MS
            )

            return json({ redirectUrl, ref, token })
        } catch (err) {
            console.error(`adoptoi: MobilePay payment failed: ${errorMessage(err)}`)
        }
    }

    return json({ ref, token })
}

/** An adoption ref as the payment step carries it. */
const REF = /^K-\d{5}$/

/** Final states in which nothing was reserved. */
const FAILED_STATES = ['ABORTED', 'EXPIRED', 'TERMINATED']

type PaymentState = 'failed' | 'paid' | 'pending'

/**
 * Brings a row up to date with a MobilePay payment: an authorized payment is captured in full and
 * the row gets paid_at, paid_via 'mobilepay' and the name the donor shared in the app. The payment
 * is always read from the API, so a webhook body is never trusted and a replay changes nothing.
 * A second payment for an already paid row, or one for a rejected row, is left uncaptured and its
 * reservation lapses.
 */
const settlePayment = async (
    db: D1Like,
    config: MobilePayConfig,
    fetchFn: FetchLike,
    reference: string,
    now: Date
): Promise<PaymentState> => {
    const ref = refOfPayment(reference)
    if (!ref) return 'failed'
    const row = await db
        .prepare('SELECT id, status, paid_at FROM sign_adoptions WHERE ref_code = ?')
        .bind(ref)
        .first<{ id: number; paid_at: null | string; status: string }>()
    if (!row || row.status === 'rejected') return 'failed'
    if (row.paid_at) return 'paid'

    const payment = await getPayment(config, fetchFn, reference)
    if (FAILED_STATES.includes(payment.state)) return 'failed'
    if (payment.state !== 'AUTHORIZED' || payment.authorized === 0) return 'pending'
    if (payment.captured < payment.authorized) {
        await capturePayment(config, fetchFn, reference, payment.authorized - payment.captured)
    }
    await db
        .prepare(
            "UPDATE sign_adoptions SET paid_at = ?, paid_via = 'mobilepay', payer_name = COALESCE(?, payer_name) WHERE id = ? AND paid_at IS NULL"
        )
        .bind(now.toISOString(), payment.payerName, row.id)
        .run()

    return 'paid'
}

/**
 * GET /api/adoptoi/maksu — `{enabled}`: whether MobilePay online payments are switched on.
 * With `?ref=K-NNNNN`, `{state}` (paid, pending or failed) for the page the donor returns to from
 * MobilePay. That page often opens in a new tab without the edit token, so the ref alone is
 * enough; an unknown ref answers `failed`, like an unpaid one. Also settles the payment, so a
 * missed webhook never leaves a paid row unmarked.
 */
export const handlePayStatus = async (
    request: Request,
    env: AdoptionEnv,
    fetchFn: FetchLike,
    now = new Date()
): Promise<Response> => {
    const config = mobilePayConfig(env)
    const ref = new URL(request.url).searchParams.get('ref')
    if (ref === null) return json({ enabled: onlineConfig(env) !== null })
    if (!config || !env.DB) return json({ error: 'palvelu' }, 503)
    if (!REF.test(ref)) return json({ state: 'failed' })

    try {
        const row = await env.DB.prepare('SELECT paid_at, mp_reference FROM sign_adoptions WHERE ref_code = ?')
            .bind(ref)
            .first<{ mp_reference: null | string; paid_at: null | string }>()
        if (row?.paid_at) return json({ state: 'paid' })
        if (!row?.mp_reference) return json({ state: 'failed' })

        return json({ state: await settlePayment(env.DB, config, fetchFn, row.mp_reference, now) })
    } catch (err) {
        console.error(`adoptoi: MobilePay status failed: ${errorMessage(err)}`)
        return json({ error: 'palvelu' }, 503)
    }
}

interface PayRow {
    company_name: null | string
    edit_token_hash: string
    id: number
    lang: Lang
    named: 0 | 1
    paid_at: null | string
    quantity: number
    status: string
}

/**
 * POST /api/adoptoi/maksu — `{ref, token}` from the payment step's button. Checks the token and
 * returns `{redirectUrl}` from `startPayment` for the page to open.
 */
export const handlePayStart = async (
    request: Request,
    env: AdoptionEnv,
    fetchFn: FetchLike,
    now = new Date()
): Promise<Response> => {
    const config = mobilePayConfig(env)
    if (!config || !env.DB) return json({ error: 'palvelu' }, 503)
    let body: Record<string, unknown>
    try {
        body = (await request.json()) as Record<string, unknown>
    } catch {
        return json({ error: 'lomake' }, 400)
    }
    const ref = typeof body.ref === 'string' ? body.ref : ''
    const token = typeof body.token === 'string' ? body.token : ''
    if (!REF.test(ref) || token === '') return json({ error: 'not found' }, 404)

    let row: null | PayRow
    try {
        row = await env.DB.prepare(
            'SELECT id, status, lang, named, quantity, company_name, edit_token_hash, paid_at FROM sign_adoptions WHERE ref_code = ?'
        )
            .bind(ref)
            .first<PayRow>()
    } catch (err) {
        console.error(`adoptoi: MobilePay payment failed: ${errorMessage(err)}`)
        return json({ error: 'palvelu' }, 503)
    }
    if (!row || !timingSafeEqual(row.edit_token_hash, await hashToken(token))) {
        return json({ error: 'not found' }, 404)
    }
    // A company gets an invoice; a paid or handled row needs no new payment.
    if (row.company_name || row.paid_at || row.status !== 'pending') return json({ error: 'suljettu' }, 409)

    try {
        return json({
            redirectUrl: await startPayment(env.DB, config, fetchFn, new URL(request.url).origin, ref, row, now),
        })
    } catch (err) {
        console.error(`adoptoi: MobilePay payment failed: ${errorMessage(err)}`)
        return json({ error: 'palvelu' }, 503)
    }
}

/**
 * POST /api/adoptoi/mobilepay — the Vipps MobilePay webhook. Checks the signature, then settles
 * the payment an AUTHORIZED event names: an adoption, or a donation from /lahjoita
 * (`settleDonation`). A 5xx makes MobilePay retry.
 */
export const handleMobilePayWebhook = async (
    request: Request,
    env: AdoptionEnv,
    fetchFn: FetchLike,
    now = new Date()
): Promise<Response> => {
    const config = mobilePayConfig(env)
    if (!config || !env.DB || !env.MOBILEPAY_WEBHOOK_SECRET) return json({ error: 'palvelu' }, 503)
    const body = await request.text()
    if (!(await verifyWebhook(request, body, env.MOBILEPAY_WEBHOOK_SECRET))) {
        return json({ error: 'unauthorized' }, 401)
    }
    let event: { name?: unknown; reference?: unknown }
    try {
        event = JSON.parse(body) as typeof event
    } catch {
        return json({ error: 'bad request' }, 400)
    }
    if (event.name !== 'AUTHORIZED' || typeof event.reference !== 'string') return json({ ignored: true })
    // One webhook serves the sales unit: a lahjoitus- reference is a /lahjoita donation.
    const settle = isDonationReference(event.reference) ? settleDonation : settlePayment
    try {
        return json({ state: await settle(env.DB, config, fetchFn, event.reference, now) })
    } catch (err) {
        console.error(`adoptoi: MobilePay webhook failed: ${errorMessage(err)}`)
        return json({ error: 'palvelu' }, 503)
    }
}

/** GET /api/adoptoi/seina — the public wall. Cached for a minute at the edge and in the browser. */
export const handleWall = async (env: AdoptionEnv): Promise<Response> => {
    const wall = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), {
            headers: {
                'Cache-Control': status === 200 ? 'public, max-age=60' : 'no-store',
                'Content-Type': 'application/json; charset=utf-8',
            },
            status,
        })
    if (!env.DB) return wall({ error: 'unavailable' }, 503)
    const db = env.DB

    const totals = await db
        .prepare(
            "SELECT COUNT(*) AS n, COALESCE(SUM(quantity), 0) AS signs FROM sign_adoptions WHERE status = 'approved'"
        )
        .first<{ n: number; signs: number }>()
    const approved = totals?.n ?? 0
    if (approved < MIN_WALL) return wall({ messages: [], municipalities: {}, names: [], signs: null })

    const byMunicipality = await db
        .prepare(
            "SELECT municipality AS key, SUM(quantity) AS n FROM sign_adoptions WHERE status = 'approved' AND municipality != ? GROUP BY key"
        )
        .bind(NO_PREFERENCE)
        .all<{ key: string; n: number }>()
    const municipalities: Record<string, number> = {}
    for (const { key, n } of byMunicipality.results) municipalities[key] = n

    const names = (
        await db
            .prepare(
                `SELECT sign_name AS name FROM sign_adoptions WHERE status = 'approved' AND named = 1 AND public = 1 ORDER BY approved_at DESC LIMIT ${MAX_WALL_NAMES}`
            )
            .all<{ name: string }>()
    ).results.map((r) => r.name)
    const shown = names.length >= MIN_WALL
    const messages = shown
        ? (
              await db
                  .prepare(
                      `SELECT sign_name AS name, message FROM sign_adoptions WHERE status = 'approved' AND named = 1 AND public = 1 AND message IS NOT NULL AND message_approved_at IS NOT NULL ORDER BY message_approved_at DESC LIMIT ${MAX_WALL_MESSAGES}`
                  )
                  .all<{ message: string; name: string }>()
          ).results.map(({ message, name }) => ({ message, name }))
        : []

    return wall({
        messages,
        municipalities: suppress(municipalities),
        names: shown ? names : [],
        signs: totals?.signs ?? 0,
    })
}

/** The inbox database once the bearer token checks out, or the response to send instead. */
const inbox = (request: Request, env: AdoptionEnv): D1Like | Response => {
    if (!hasBearer(request, env.ADOPTIONS_TOKEN)) return json({ error: 'unauthorized' }, 401)
    if (!env.DB) return json({ error: 'unavailable' }, 503)

    return env.DB
}

/** Every column the owner needs, without the token hash. */
const INBOX_COLUMNS =
    'id, created_at, status, lang, named, sign_name, quantity, municipality, email, payer_name, company_name, business_id, billing_address, public, message, message_approved_at, ref_code, consent_page_at, approved_at, paid_via, paid_at, printed_at'

/**
 * GET /api/adoptoi/pending — pending rows and messages awaiting moderation;
 * `?status=approved` returns the approved rows instead (print list, per-payer totals).
 */
export const handlePending = async (request: Request, env: AdoptionEnv): Promise<Response> => {
    const db = inbox(request, env)
    if (db instanceof Response) return db
    if (new URL(request.url).searchParams.get('status') === 'approved') {
        const { results } = await db
            .prepare(`SELECT ${INBOX_COLUMNS} FROM sign_adoptions WHERE status = 'approved' ORDER BY approved_at`)
            .all()

        return json({ adoptions: results })
    }
    const { results: adoptions } = await db
        .prepare(`SELECT ${INBOX_COLUMNS} FROM sign_adoptions WHERE status = 'pending' ORDER BY created_at`)
        .all()
    const { results: messages } = await db
        .prepare(
            `SELECT ${INBOX_COLUMNS} FROM sign_adoptions WHERE status != 'rejected' AND message IS NOT NULL AND message_approved_at IS NULL ORDER BY COALESCE(message_at, created_at)`
        )
        .all()

    return json({ adoptions, messages })
}

const ACTIONS = ['approve', 'reject', 'approve-message', 'reject-message', 'printed'] as const
type Action = (typeof ACTIONS)[number]
const PAID_VIA = ['mobilepay', 'tilisiirto', 'lasku'] as const

const ID = /^\d{1,10}$/

/**
 * POST /api/adoptoi/:id — `{action, paid_via?, payer_name?}` from the CLI. `payer_name` on approve
 * records the giver from the MobilePay report or bank statement (needed when no name is on the sign).
 */
export const handleAction = async (
    request: Request,
    env: AdoptionEnv,
    id: string,
    now = new Date()
): Promise<Response> => {
    const db = inbox(request, env)
    if (db instanceof Response) return db
    if (!ID.test(id)) return json({ error: 'not found' }, 404)
    let body: { action?: unknown; message?: unknown; paid_via?: unknown; payer_name?: unknown }
    try {
        body = (await request.json()) as typeof body
    } catch {
        return json({ error: 'bad request' }, 400)
    }
    const action = body.action as Action
    if (!ACTIONS.includes(action)) return json({ error: 'bad action' }, 400)

    const row = await db
        .prepare('SELECT id, status, message FROM sign_adoptions WHERE id = ?')
        .bind(Number(id))
        .first<{ id: number; message: null | string; status: string }>()
    if (!row) return json({ error: 'not found' }, 404)

    const iso = now.toISOString()
    const update = (sql: string, ...args: unknown[]) =>
        db
            .prepare(`UPDATE sign_adoptions SET ${sql} WHERE id = ?`)
            .bind(...args, row.id)
            .run()
    const conflict = () => json({ error: `cannot ${action} a ${row.status} row` }, 409)

    if (action === 'approve') {
        if (row.status !== 'pending') return conflict()
        const via = (PAID_VIA as readonly unknown[]).includes(body.paid_via) ? (body.paid_via as string) : null
        if (body.payer_name !== undefined) {
            const payer = typeof body.payer_name === 'string' ? normaliseName(body.payer_name) : ''
            if (payer.length < 2 || payer.length > 100) return json({ error: 'payer_name' }, 400)
            await update(
                "status = 'approved', approved_at = ?, paid_via = COALESCE(paid_via, ?), payer_name = ?",
                iso,
                via,
                payer
            )
        } else {
            // A MobilePay online payment already set paid_via; approval keeps it.
            await update("status = 'approved', approved_at = ?, paid_via = COALESCE(paid_via, ?)", iso, via)
        }
    } else if (action === 'reject') {
        if (row.status !== 'pending') return conflict()
        await update("status = 'rejected'")
    } else if (action === 'approve-message') {
        if (row.message === null) return json({ error: 'no message' }, 409)
        // Approve only the text the owner was shown: the adopter can edit it until approval.
        if (body.message !== row.message) return json({ error: 'message changed' }, 409)
        const result = (await db
            .prepare('UPDATE sign_adoptions SET message_approved_at = ? WHERE id = ? AND message = ?')
            .bind(iso, row.id, row.message)
            .run()) as undefined | { meta?: { changes?: number } }
        if (result?.meta?.changes === 0) return json({ error: 'message changed' }, 409)
    } else if (action === 'reject-message') {
        await update('message = NULL, message_approved_at = NULL')
    } else {
        if (row.status !== 'approved') return conflict()
        await update('printed_at = ?', iso)
    }

    return json({ action, id: row.id })
}

/** DELETE /api/adoptoi/:id — revocation: the row is deleted; the CLI handles a printed name. */
export const handleRevoke = async (request: Request, env: AdoptionEnv, id: string): Promise<Response> => {
    const db = inbox(request, env)
    if (db instanceof Response) return db
    if (!ID.test(id)) return json({ error: 'not found' }, 404)
    await db.prepare('DELETE FROM sign_adoptions WHERE id = ?').bind(Number(id)).run()

    return json({ deleted: Number(id) })
}

/**
 * GET /api/adoptoi/stats — counts for the morning brief, shaped like `/api/suosittele/stats`:
 * pending and approved rows, approved signs, and rows created since a Helsinki calendar day.
 */
export const handleStats = async (request: Request, env: AdoptionEnv): Promise<Response> => {
    if (!hasBearer(request, env.LIITY_STATS_TOKEN)) return json({ error: 'unauthorized' }, 401)
    if (!env.DB) return json({ error: 'unavailable' }, 503)
    const db = env.DB
    const sinceParam = new URL(request.url).searchParams.get('since')
    const since = sinceParam && isCalendarDay(sinceParam) ? sinceParam : null
    const count = async (where: string, ...args: string[]) =>
        (
            await db
                .prepare(`SELECT COUNT(*) AS n FROM sign_adoptions WHERE ${where}`)
                .bind(...args)
                .first<{ n: number }>()
        )?.n ?? 0

    const pending = await count('status = ?', 'pending')
    const approved = await count('status = ?', 'approved')
    const signs =
        (
            await db
                .prepare("SELECT COALESCE(SUM(quantity), 0) AS n FROM sign_adoptions WHERE status = 'approved'")
                .first<{ n: number }>()
        )?.n ?? 0
    // `since` is a Helsinki calendar day; rows store UTC instants, so compare from its local midnight.
    const sinceCount = since
        ? await count("status != 'rejected' AND created_at >= ?", helsinkiDayStartUtc(since))
        : null

    return json({ approved, pending, signs, since, since_count: sinceCount })
}
