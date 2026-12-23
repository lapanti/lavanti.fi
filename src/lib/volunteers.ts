/**
 * Server logic for the volunteer sign-up (`POST /api/liity`), the counted donation
 * shortcuts (`GET /lahjoita/puolue`, `GET /mp`; `GET /lahjoita` is in donations.ts) and the
 * aggregate stats endpoint (`GET /api/liity/stats`).
 * The Pages Functions in `functions/` are thin wrappers around these handlers so the
 * logic is unit-tested here (spec: lapanti/lavanti-2027 specs/conversion-tracking).
 *
 * Data rules:
 * - Volunteer rows hold only what the form asks for, plus the consent time and the
 *   campaign link the visitor arrived through. No IP, user agent or cookie is stored.
 * - Donation clicks store the hour, the campaign link and the target only. What a request looks
 *   like (user agent, fetch metadata) decides whether it is stored and is never stored itself:
 *   the privacy notice lists exactly those three fields.
 * - Stats return counts, never rows; any cell below MIN_CELL is merged into "muu".
 */

import { type Lang, LANGS } from '../content/nav'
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
    verifyTurnstile,
} from './formHandling'
import { helsinkiDayStartUtc, isCalendarDay } from './publishing'

export type { FetchLike } from './formHandling'

export interface VolunteerEnv {
    DB?: D1Like
    DONATE_URL?: string
    LIITY_STATS_TOKEN?: string
    MOBILEPAY_URL?: string
    TURNSTILE_SECRET?: string
}

export const DONATE_URL =
    'https://www.vihreat.fi/eduskuntavaaliehdokkaat-2027/?kieli=fi&vaali=eduskuntavaalit-2027&alue=vp2&ehdokas=lavanti-lauri-10202&valilehti=donate'

/**
 * MobilePay's payment link for box 46492 (lavanti-2027 CTA_DESTINATIONS.donate.mobilepay.payUrl).
 * Not the QR's own URL (qr.mobilepay.fi/vp/2EHT5W1np): that one does not open the app from Meta's
 * in-app browsers (Instagram, Threads) and stops on a fallback page; this one does (27.10.2026).
 */
export const MOBILEPAY_URL = 'https://mobilepay.fi/Yrityksille/Maksulinkki/maksulinkki-vastaus?phone=46492'

export const MUNICIPALITIES = ['kirkkonummi', 'espoo', 'vantaa', 'muu-uusimaa', 'muu'] as const
export const HELP_OPTIONS = ['jakaminen', 'tapahtumat', 'some', 'muu'] as const
export const VOLUNTEER_INTAKE_END = Date.parse(helsinkiDayStartUtc('2027-07-31'))

/** Bump when the consent wording on the form or in the privacy notice changes. */
const CONSENT_VERSION = '2026-10'

/** Smallest count a stats cell may show; smaller cells are merged into "muu". */
const MIN_CELL = 3

const UTM_SLUG = /^[a-z0-9._-]{1,64}$/
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/
const PHONE = /^\+?[0-9 ()-]{5,20}$/

const FORM_PATH: Record<Lang, string> = { en: '/en/join/', fi: '/fi/liity/', sv: '/sv/bli-med/' }
const THANKS_PATH: Record<Lang, string> = {
    en: '/en/join/thanks/',
    fi: '/fi/liity/kiitos/',
    sv: '/sv/bli-med/tack/',
}

/** Lowercased slug or null; the same rule as the newsletter form's hidden UTM fields. */
export const utmSlug = (value: null | string | undefined): null | string => {
    const v = (value ?? '').trim().toLowerCase()

    return UTM_SLUG.test(v) ? v : null
}

interface VolunteerRow {
    consent_at: string
    consent_version: string
    created_at: string
    email: string
    help: string
    lang: Lang
    municipality: string
    name: string
    phone: null | string
    utm_campaign: null | string
    utm_source: null | string
}

export type ParseResult = { error: string; ok: false } | { ok: true; row: VolunteerRow }

/** Validates the posted form. Never echoes input back; the error is a code. */
export const parseVolunteer = (form: FormData, now: Date): ParseResult => {
    const lang = text(form, 'lang') as Lang
    if (!LANGS.includes(lang)) return { error: 'lang', ok: false }
    if (text(form, 'website') !== '') return { error: 'honeypot', ok: false }

    const name = text(form, 'name')
    if (name.length < 2 || name.length > 100) return { error: 'name', ok: false }

    const email = text(form, 'email').toLowerCase()
    if (!EMAIL.test(email)) return { error: 'email', ok: false }

    const phone = text(form, 'phone')
    if (phone !== '' && !PHONE.test(phone)) return { error: 'phone', ok: false }

    /*
     * Optional: an empty municipality is stored as '' (the column is NOT NULL) and no help
     * choice as '[]'; a value outside the fixed lists is still rejected.
     */
    const municipality = text(form, 'municipality')
    if (municipality !== '' && !(MUNICIPALITIES as readonly string[]).includes(municipality)) {
        return { error: 'municipality', ok: false }
    }

    const help = form.getAll('help').filter((v): v is string => typeof v === 'string' && v !== '')
    if (help.some((v) => !(HELP_OPTIONS as readonly string[]).includes(v))) return { error: 'help', ok: false }

    if (text(form, 'consent') !== 'yes') return { error: 'consent', ok: false }

    const iso = now.toISOString()

    return {
        ok: true,
        row: {
            consent_at: iso,
            consent_version: CONSENT_VERSION,
            created_at: iso,
            email,
            help: JSON.stringify([...new Set(help)].sort()),
            lang,
            municipality,
            name,
            phone: phone === '' ? null : phone,
            utm_campaign: utmSlug(text(form, 'utm_campaign')),
            utm_source: utmSlug(text(form, 'utm_source')),
        },
    }
}

/** POST /api/liity — form post in, 303 to the thank-you page or back to the form. */
export const handleSignup = async (
    request: Request,
    env: VolunteerEnv,
    fetchFn: FetchLike,
    now?: Date
): Promise<Response> => {
    const origin = new URL(request.url).origin
    const submittedAt = now ?? new Date()
    const { form, lang } = await readLocalizedForm(request)
    const back = backToForm(origin, FORM_PATH[lang])

    if (intakeClosed(VOLUNTEER_INTAKE_END, now)) return back('suljettu')
    if (!form) return back('lomake')
    const parsed = parseVolunteer(form, submittedAt)
    if (!parsed.ok) {
        // A filled honeypot looks like success to the bot, and nothing is stored.
        return parsed.error === 'honeypot' ? redirect(`${origin}${THANKS_PATH[lang]}`, 303) : back(parsed.error)
    }
    /*
     * Configuration and database failures all show the visitor `palvelu`; the log line names
     * which one (Pages → Deployments → Functions → real-time logs). No form data is logged.
     */
    if (!env.DB || !env.TURNSTILE_SECRET) {
        console.error(`liity: missing ${env.DB ? '' : 'DB binding '}${env.TURNSTILE_SECRET ? '' : 'TURNSTILE_SECRET'}`)
        return back('palvelu')
    }
    if (!(await verifyTurnstile(form, request, env.TURNSTILE_SECRET, fetchFn))) return back('varmistus')

    if (intakeClosed(VOLUNTEER_INTAKE_END, now)) return back('suljettu')
    const r = parsed.row
    try {
        await env.DB.prepare(
            `INSERT INTO volunteers (created_at, lang, name, email, phone, municipality, help, utm_source, utm_campaign, consent_at, consent_version)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
            .bind(
                r.created_at,
                r.lang,
                r.name,
                r.email,
                r.phone,
                r.municipality,
                r.help,
                r.utm_source,
                r.utm_campaign,
                r.consent_at,
                r.consent_version
            )
            .run()
    } catch (err) {
        console.error(`liity: insert failed: ${errorMessage(err)}`)
        return back('palvelu')
    }

    return redirect(`${origin}${THANKS_PATH[lang]}`, 303)
}

/**
 * Whether a request is a speculative fetch rather than a visit. Astro's hover prefetch hits
 * /lahjoita through `<link rel="prefetch">` (`Sec-Purpose: prefetch`, mode `no-cors`) or, in
 * Safari, `fetch()` (mode `cors`); a followed link is always mode `navigate`.
 */
export const isPrefetch = (request: Request): boolean => {
    const mode = request.headers.get('Sec-Fetch-Mode')

    return /prefetch/i.test(request.headers.get('Sec-Purpose') ?? '') || (mode !== null && mode !== 'navigate')
}

/**
 * User agents that name themselves as automatic: link previews (fetched once per share, by every
 * Mastodon server that shows the post), search crawlers and headless browsers. `compatible;` and
 * a contact URL (`+https://…`) appear in crawler user agents only. CUBOT is a phone brand.
 */
const CRAWLER =
    /facebookexternalhit|facebot|meta-externalagent|whatsapp|(?<!cu)bot\b|crawler|spider|preview|headless|compatible;|\+https?:/i

/** Every browser's user agent, in-app browsers included, starts with this; scripts' own do not. */
const BROWSER = /^Mozilla\/5\.0 /

/** Whether the user agent is missing, not a browser's, or names a crawler. */
export const isCrawler = (request: Request): boolean => {
    const agent = request.headers.get('User-Agent') ?? ''

    return !BROWSER.test(agent) || CRAWLER.test(agent)
}

/**
 * Whether a request is a person following a link: a browser's user agent and `Sec-Fetch-Mode:
 * navigate`. Browsers have sent that header since Chrome 76, Firefox 90 and Safari 16.4 (March
 * 2023); a script that copies a browser's user agent usually does not. Visits from an older
 * Safari are not counted. A real browser driven by a script still is.
 */
export const isVisit = (request: Request): boolean =>
    request.headers.get('Sec-Fetch-Mode') === 'navigate' && !isPrefetch(request) && !isCrawler(request)

/**
 * Where a donate click went: the donation page (`form`, /lahjoita), straight to MobilePay with an
 * amount (`direct`, /lahjoita?summa=N), the party's card/bank form (`party`, /lahjoita/puolue) or
 * the MobilePay box (`mobilepay`, /mp). Rows before the donation page have `form` for the party form.
 */
export type DonateTarget = 'direct' | 'form' | 'mobilepay' | 'party'

/** Logs one visit (hour + campaign link + target only); best-effort, never blocks the redirect. */
export const countClick = async (
    request: Request,
    env: VolunteerEnv,
    now: Date,
    target: DonateTarget
): Promise<void> => {
    if (!env.DB || !isVisit(request)) return
    const url = new URL(request.url)
    const hour = `${now.toISOString().slice(0, 13)}:00:00Z`
    try {
        await env.DB.prepare('INSERT INTO donate_clicks (ts, utm_source, utm_campaign, target) VALUES (?, ?, ?, ?)')
            .bind(
                hour,
                utmSlug(url.searchParams.get('utm_source')),
                utmSlug(url.searchParams.get('utm_campaign')),
                target
            )
            .run()
    } catch {
        // Counting is best-effort; the donor must always reach the payment page.
    }
}

/** GET /lahjoita/puolue — count the click, then 302 to the party's card and bank form. */
export const handlePartyDonate = async (request: Request, env: VolunteerEnv, now = new Date()): Promise<Response> => {
    await countClick(request, env, now, 'party')

    return redirect(env.DONATE_URL || DONATE_URL, 302)
}

/** GET /mp — count the click, then 302 to MobilePay box 46492 (opens the app on a phone). */
export const handleMobilePay = async (request: Request, env: VolunteerEnv, now = new Date()): Promise<Response> => {
    await countClick(request, env, now, 'mobilepay')

    return redirect(env.MOBILEPAY_URL || MOBILEPAY_URL, 302)
}

/** Merges every cell below MIN_CELL into one "muu" cell; drops "muu" if it is still below. */
export const suppress = (counts: Record<string, number>): Record<string, number> => {
    const out: Record<string, number> = {}
    let other = 0
    for (const [key, n] of Object.entries(counts)) {
        if (n >= MIN_CELL && key !== 'muu') out[key] = n
        else other += n
    }
    if (other >= MIN_CELL) out.muu = other

    return out
}

const tally = (rows: { key: null | string; n: number }[]): Record<string, number> => {
    const out: Record<string, number> = {}
    for (const { key, n } of rows) out[key ?? '(ei linkkiä)'] = (out[key ?? '(ei linkkiä)'] ?? 0) + n

    return out
}

/** GET /api/liity/stats — aggregate counts for the analytics fetch and the morning brief. */
export const handleStats = async (request: Request, env: VolunteerEnv): Promise<Response> => {
    if (!hasBearer(request, env.LIITY_STATS_TOKEN)) return json({ error: 'unauthorized' }, 401)
    if (!env.DB) return json({ error: 'unavailable' }, 503)

    const since = new URL(request.url).searchParams.get('since')
    const sinceDate = since && isCalendarDay(since) ? since : null
    // `since` is a Helsinki calendar day; rows store UTC instants, so compare from its local midnight.
    const sinceStart = sinceDate ? helsinkiDayStartUtc(sinceDate) : null
    const db = env.DB

    const total = (await db.prepare('SELECT COUNT(*) AS n FROM volunteers').first<{ n: number }>())?.n ?? 0
    const sinceCount = sinceStart
        ? ((
              await db
                  .prepare('SELECT COUNT(*) AS n FROM volunteers WHERE created_at >= ?')
                  .bind(sinceStart)
                  .first<{ n: number }>()
          )?.n ?? 0)
        : null
    const byMunicipality = await db
        .prepare(
            "SELECT CASE municipality WHEN '' THEN 'ei-kerrottu' ELSE municipality END AS key, COUNT(*) AS n FROM volunteers GROUP BY key"
        )
        .all<{ key: string; n: number }>()
    const helpRows = await db.prepare('SELECT help FROM volunteers').all<{ help: string }>()
    const byHelp: Record<string, number> = {}
    for (const { help } of helpRows.results) {
        for (const h of JSON.parse(help) as string[]) byHelp[h] = (byHelp[h] ?? 0) + 1
    }
    /*
     * With ?since= the per-link breakdowns cover that window only (the weekly
     * conversions fetch in lavanti-2027 reads them per week); without it, all time.
     */
    const linkKey = "COALESCE(utm_campaign, '-') || ' / ' || COALESCE(utm_source, '-') AS key, COUNT(*) AS n"
    const byLink = (table: 'donate_clicks' | 'volunteers', column: 'created_at' | 'ts') => {
        const where = sinceStart ? ` WHERE ${column} >= ?` : ''
        const stmt = db.prepare(`SELECT ${linkKey} FROM ${table}${where} GROUP BY key`)

        return (sinceStart ? stmt.bind(sinceStart) : stmt).all<{ key: string; n: number }>()
    }
    const volunteerLinks = await byLink('volunteers', 'created_at')
    const clickLinks = await byLink('donate_clicks', 'ts')
    const clickTotal = (await db.prepare('SELECT COUNT(*) AS n FROM donate_clicks').first<{ n: number }>())?.n ?? 0
    const clickSince = sinceStart
        ? ((
              await db
                  .prepare('SELECT COUNT(*) AS n FROM donate_clicks WHERE ts >= ?')
                  .bind(sinceStart)
                  .first<{ n: number }>()
          )?.n ?? 0)
        : null
    /*
     * The target split needs migration 0003. Without the column the query throws; report
     * by_target as null instead of failing the whole endpoint (the conversions fetch and the
     * morning brief read the other fields).
     */
    const byTarget = async (): Promise<null | Record<string, number>> => {
        const where = sinceStart ? ' WHERE ts >= ?' : ''
        const stmt = db.prepare(`SELECT target AS key, COUNT(*) AS n FROM donate_clicks${where} GROUP BY key`)
        try {
            const rows = await (sinceStart ? stmt.bind(sinceStart) : stmt).all<{ key: string; n: number }>()

            return suppress(tally(rows.results))
        } catch {
            return null
        }
    }

    return json({
        donate_clicks: {
            // Tells the endpoint's readers that new rows are visits (isVisit). Older rows are unfiltered.
            bots_excluded: true,
            by_campaign_source: suppress(tally(clickLinks.results)),
            by_target: await byTarget(),
            since: sinceDate,
            since_count: clickSince,
            total: clickTotal,
        },
        volunteers: {
            by_campaign_source: suppress(tally(volunteerLinks.results)),
            by_help: suppress(byHelp),
            by_municipality: suppress(tally(byMunicipality.results)),
            since: sinceDate,
            since_count: sinceCount,
            total,
        },
    })
}
