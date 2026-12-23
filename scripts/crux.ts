import { fileURLToPath } from 'node:url'

const ORIGIN = 'https://lavanti.fi'
const ENDPOINT = 'https://chromeuxreport.googleapis.com/v1/records:queryRecord'
const METRICS = [
    { id: 'largest_contentful_paint', label: 'LCP', limit: 2500, unit: ' ms' },
    { id: 'interaction_to_next_paint', label: 'INP', limit: 200, unit: ' ms' },
    { id: 'cumulative_layout_shift', label: 'CLS (unitless)', limit: 0.1, unit: '' },
]

interface CruxDate {
    day: number
    month: number
    year: number
}

interface CruxRecord {
    collectionPeriod?: { firstDate?: CruxDate; lastDate?: CruxDate }
    key: { formFactor: string; origin: string }
    metrics?: Record<string, { percentiles?: { p75?: unknown } }>
}

type Result = { record: CruxRecord | null } | { error: string }

async function query(formFactor: 'PHONE' | 'DESKTOP', key: string, fetchImpl: typeof fetch): Promise<Result> {
    let response: Response
    try {
        response = await fetchImpl(ENDPOINT, {
            body: JSON.stringify({ formFactor, metrics: METRICS.map(({ id }) => id), origin: ORIGIN }),
            headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.timeout(10_000),
        })
    } catch {
        // Never echo request errors or response bodies: they can contain credentials.
        return { error: 'CrUX API error: network failure or timeout.' }
    }

    const status = `HTTP ${response.status}`
    if ([400, 401, 403].includes(response.status)) {
        return { error: `Setup error (${status}): check the API key and Chrome UX Report API access.` }
    }
    if (!response.ok && response.status !== 404) return { error: `CrUX API error (${status}).` }

    let body: { error?: { status?: string }; record?: CruxRecord }
    try {
        body = await response.json()
    } catch {
        return { error: `CrUX API error: invalid response (${status}).` }
    }
    if (response.status === 404 && body?.error?.status === 'NOT_FOUND') return { record: null }
    const record = body?.record
    if (!response.ok || record?.key?.origin !== ORIGIN || record.key.formFactor !== formFactor) {
        return { error: `CrUX API error: unexpected record (${status}).` }
    }

    return { record }
}

function isoDate(date?: CruxDate): string | undefined {
    if (!date) return
    const { day, month, year } = date
    if (![day, month, year].every(Number.isInteger)) return
    const value = new Date(Date.UTC(year, month - 1, day))
    if (value.getUTCFullYear() !== year || value.getUTCMonth() + 1 !== month || value.getUTCDate() !== day) return

    return value.toISOString().slice(0, 10)
}

function period(result: Result): string {
    if ('error' in result) return `Unknown — ${result.error}`
    if (!result.record) return 'Unknown — insufficient CrUX data'
    const first = isoDate(result.record.collectionPeriod?.firstDate)
    const last = isoDate(result.record.collectionPeriod?.lastDate)

    return first && last && first <= last ? `${first} to ${last}` : 'Unknown'
}

function measurement(result: Result, { id, limit, unit }: (typeof METRICS)[number]): string {
    if ('error' in result) return 'Unknown'
    const raw = result.record?.metrics?.[id]?.percentiles?.p75
    // CrUX encodes CLS as a decimal string. Empty strings and null must not become zero.
    const value = typeof raw === 'string' && /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 'Unknown'

    return `${value}${unit} (${value <= limit ? 'good' : 'above threshold'})`
}

export async function cruxReport(apiKey: string | undefined, fetchImpl: typeof fetch = fetch) {
    const heading = `## Field Core Web Vitals (CrUX) — ${ORIGIN}`
    const key = apiKey?.trim()
    if (!key) {
        const message = 'Missing CRUX_API_KEY. No field data queried; configure the repository Actions secret.'

        return { summary: `${heading}\n\n${message}`, warnings: [message] }
    }

    const [mobile, desktop] = await Promise.all([query('PHONE', key, fetchImpl), query('DESKTOP', key, fetchImpl)])
    const warnings: string[] = []
    if ('error' in mobile) warnings.push(`Mobile: ${mobile.error}`)
    if ('error' in desktop) warnings.push(`Desktop: ${desktop.error}`)
    const summary = [
        heading,
        '',
        `- Mobile collection period: ${period(mobile)}`,
        `- Desktop collection period: ${period(desktop)}`,
        '',
        '| Metric (p75) | Good threshold | Mobile | Desktop |',
        '| --- | --- | --- | --- |',
        ...METRICS.map(
            (m) => `| ${m.label} | ≤ ${m.limit}${m.unit} | ${measurement(mobile, m)} | ${measurement(desktop, m)} |`
        ),
    ].join('\n')

    return { summary, warnings }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const { summary, warnings } = await cruxReport(process.env.CRUX_API_KEY)
    for (const warning of warnings) console.warn(`::warning title=CrUX::${warning}`)
    console.log(summary)
}
