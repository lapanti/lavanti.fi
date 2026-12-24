/**
 * Server logic for MobilePay online donations (spec: .agents/specs/donate/spec.md): the short link
 * `GET /lahjoita` (the donation page, or straight to MobilePay with `?summa=N`), `/api/lahjoita`
 * (switch, start, status) and the settle step the shared webhook calls for a `lahjoitus-`
 * reference. The Pages Functions are thin wrappers around these handlers.
 *
 * Data rules:
 * - Starting a payment writes nothing. The reference carries the locale and an unguessable random
 *   part, so the status check needs no token and spam can't fill the database.
 * - A row is written only for a captured payment: amount, locale, the name MobilePay shared and the
 *   capture time. No IP, user agent or campaign link.
 * - From DONATION_INTAKE_END no payment starts and no row is written, so nothing outlives the purge
 *   of that day.
 */

import { donateContent } from '../content/donate'
import { type Lang, LANGS } from '../content/nav'
import { DONATE_PATH, isValidEuros, parseSumma } from './donationAmounts'
import { type D1Like, errorMessage, type FetchLike, hasBearer, intakeClosed, json, redirect } from './formHandling'
import {
    capturePayment,
    createPayment,
    getPayment,
    type MobilePayConfig,
    mobilePayConfig,
    type MobilePayEnv,
    onlineConfig,
} from './mobilePay'
import { helsinkiDayStartUtc } from './publishing'
import { countClick, isCrawler, isPrefetch, type VolunteerEnv } from './volunteers'

export interface DonationEnv extends MobilePayEnv, VolunteerEnv {
    DB?: D1Like
    MOBILEPAY_WEBHOOK_SECRET?: string
}

/** The start of the day whose 03:17 UTC purge deletes every donation row. */
const DONATION_INTAKE_END = Date.parse(helsinkiDayStartUtc('2027-08-30'))

/** The MobilePay config while a payment may start, or null: online mode is off or donations have closed. */
const startConfig = (env: DonationEnv, now: Date): MobilePayConfig | null =>
    intakeClosed(DONATION_INTAKE_END, now) ? null : onlineConfig(env)

const RANDOM_LENGTH = 20
const REFERENCE = /^lahjoitus-(en|fi|sv)-[0-9a-z]{20}$/

/** Bytes from 252 up are dropped, so every base36 digit is equally likely (252 = 7 × 36). */
const UNBIASED_BELOW = 252

/** 20 base36 characters from the platform's CSPRNG (about 103 bits). */
const randomPart = (): string => {
    let out = ''
    while (out.length < RANDOM_LENGTH) {
        for (const byte of crypto.getRandomValues(new Uint8Array(RANDOM_LENGTH))) {
            if (byte < UNBIASED_BELOW && out.length < RANDOM_LENGTH) out += (byte % 36).toString(36)
        }
    }

    return out
}

/** `lahjoitus-<lang>-<random>`: 35 characters of `[a-z0-9-]`, inside the API's 8–64. */
export const donationReference = (lang: Lang, random: () => string = randomPart): string =>
    `lahjoitus-${lang}-${random()}`

/** The locale inside a donation reference, or null for anything else (an adoption reference too). */
export const langOfReference = (reference: string): Lang | null => (REFERENCE.exec(reference)?.[1] as Lang) ?? null

export const isDonationReference = (reference: string): boolean => reference.startsWith('lahjoitus-')

/** Profile data asked for in the app, so the giver is known for the 6 000 € cap. */
const PAYMENT_SCOPE = 'name'

/** Creates the payment and returns MobilePay's `redirectUrl`. Stores nothing. */
const startDonation = (
    config: MobilePayConfig,
    fetchFn: FetchLike,
    origin: string,
    lang: Lang,
    euros: number,
    random?: () => string
): Promise<string> => {
    const reference = donationReference(lang, random)

    return createPayment(config, fetchFn, {
        cents: euros * 100,
        description: donateContent[lang].paymentDescription,
        reference,
        returnUrl: `${origin}${DONATE_PATH[lang]}?maksu=${reference}`,
        scope: PAYMENT_SCOPE,
    })
}

/** Final states in which nothing was reserved. */
const FAILED_STATES = new Set(['ABORTED', 'EXPIRED', 'TERMINATED'])

export type DonationState = 'failed' | 'paid' | 'pending'

/**
 * Brings a donation up to date with MobilePay: an authorized payment is captured in full and gets
 * its row. The payment is always read from the API, so a webhook body is never trusted. The row is
 * written after the capture with INSERT OR IGNORE on the unique reference, so a replay, a second
 * status check or a retry after a failed write adds nothing and captures nothing twice. Once
 * donations have closed, a payment still gets captured but no row: reopening an old return URL must
 * not bring back a purged one.
 */
export const settleDonation = async (
    db: D1Like,
    config: MobilePayConfig,
    fetchFn: FetchLike,
    reference: string,
    now: Date
): Promise<DonationState> => {
    const lang = langOfReference(reference)
    if (!lang) return 'failed'

    const payment = await getPayment(config, fetchFn, reference)
    if (FAILED_STATES.has(payment.state)) return 'failed'
    if (payment.state !== 'AUTHORIZED' || payment.authorized === 0) return 'pending'
    if (payment.captured < payment.authorized) {
        await capturePayment(config, fetchFn, reference, payment.authorized - payment.captured)
    }
    if (intakeClosed(DONATION_INTAKE_END, now)) return 'paid'
    await db
        .prepare(
            'INSERT OR IGNORE INTO donations (mp_reference, cents, lang, payer_name, paid_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind(reference, payment.authorized, lang, payment.payerName, now.toISOString())
        .run()

    return 'paid'
}

/**
 * How long the short link waits for MobilePay before it sends the donor to the page instead.
 * The same as the adoption form.
 */
const DIRECT_TIMEOUT_MS = 8000

/** `promise`, or a rejection after `ms`. */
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

/**
 * Whether a GET may start a payment: a followed link in a browser. Link previews, prefetches and
 * scripts get the page, so sharing a link never creates payments. Unlike the click count (isVisit),
 * a browser too old for fetch metadata passes: a donor must not lose the direct link.
 */
const isDonorVisit = (request: Request): boolean => !isPrefetch(request) && !isCrawler(request)

/**
 * GET /lahjoita — with a valid `?summa=N`, online mode on and a donor's browser: count the click
 * as `direct`, create the payment and 302 straight to MobilePay. Anything else, or MobilePay
 * failing or not answering in 8 s: count it as `form` and 302 to the Finnish donation page with
 * the query kept, where `summa` preselects the amount.
 */
export const handleDonateLink = async (
    request: Request,
    env: DonationEnv,
    fetchFn: FetchLike,
    now = new Date(),
    random?: () => string
): Promise<Response> => {
    const url = new URL(request.url)
    const page = `${url.origin}${DONATE_PATH.fi}${url.search}`
    const euros = parseSumma(url.searchParams.get('summa'))
    const config = startConfig(env, now)

    if (euros !== null && config && isDonorVisit(request)) {
        try {
            const redirectUrl = await withTimeout(
                startDonation(config, fetchFn, url.origin, 'fi', euros, random),
                DIRECT_TIMEOUT_MS
            )
            await countClick(request, env, now, 'direct')

            return redirect(redirectUrl, 302)
        } catch (err) {
            console.error(`lahjoita: MobilePay payment failed: ${errorMessage(err)}`)
        }
    }
    await countClick(request, env, now, 'form')

    return redirect(page, 302)
}

/**
 * GET /api/lahjoita — `{enabled}`. With `?maksu=<reference>`, `{state}` for the page the donor
 * returns to; also settles, so a missed webhook never leaves a payment uncaptured. A reference
 * this site didn't make answers `failed` without calling MobilePay.
 */
export const handleDonationStatus = async (
    request: Request,
    env: DonationEnv,
    fetchFn: FetchLike,
    now = new Date()
): Promise<Response> => {
    const reference = new URL(request.url).searchParams.get('maksu')
    if (reference === null) return json({ enabled: startConfig(env, now) !== null })
    const config = mobilePayConfig(env)
    if (!config || !env.DB) return json({ error: 'palvelu' }, 503)
    if (!langOfReference(reference)) return json({ state: 'failed' })

    try {
        return json({ state: await settleDonation(env.DB, config, fetchFn, reference, now) })
    } catch (err) {
        console.error(`lahjoita: MobilePay status failed: ${errorMessage(err)}`)
        return json({ error: 'palvelu' }, 503)
    }
}

/** POST /api/lahjoita — `{euros, lang}` from the page's button → `{redirectUrl}`. */
export const handleDonationStart = async (
    request: Request,
    env: DonationEnv,
    fetchFn: FetchLike,
    now = new Date(),
    random?: () => string
): Promise<Response> => {
    const config = startConfig(env, now)
    if (!config) return json({ error: 'palvelu' }, 503)
    let body: Record<string, unknown>
    try {
        body = (await request.json()) as Record<string, unknown>
    } catch {
        return json({ error: 'lomake' }, 400)
    }
    if (typeof body.lang !== 'string' || !(LANGS as readonly string[]).includes(body.lang)) {
        return json({ error: 'lomake' }, 400)
    }
    if (!isValidEuros(body.euros)) return json({ error: 'summa' }, 400)

    try {
        const origin = new URL(request.url).origin

        return json({
            redirectUrl: await startDonation(config, fetchFn, origin, body.lang as Lang, body.euros, random),
        })
    } catch (err) {
        console.error(`lahjoita: MobilePay payment failed: ${errorMessage(err)}`)
        return json({ error: 'palvelu' }, 503)
    }
}

/** A confirmed donation as the owner CLI lists it. */
export interface DonationRow {
    cents: number
    id: number
    lang: Lang
    paid_at: string
    payer_name: null | string
}

/** GET /api/lahjoita/lista — every confirmed donation, newest first, for `npm run donations:list`. */
export const handleDonationList = async (request: Request, env: DonationEnv & { ADOPTIONS_TOKEN?: string }) => {
    if (!hasBearer(request, env.ADOPTIONS_TOKEN)) return json({ error: 'unauthorized' }, 401)
    if (!env.DB) return json({ error: 'palvelu' }, 503)
    try {
        const { results } = await env.DB.prepare(
            'SELECT id, cents, lang, payer_name, paid_at FROM donations ORDER BY paid_at DESC'
        ).all<DonationRow>()

        return json({ donations: results })
    } catch (err) {
        console.error(`lahjoita: list failed: ${errorMessage(err)}`)
        return json({ error: 'palvelu' }, 503)
    }
}
