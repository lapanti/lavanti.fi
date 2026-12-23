import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const LCP_TARGET_MS = 2500

interface Assertion {
    actual: number
    auditId: string
    auditProperty?: string
    expected: number
    level: 'error' | 'warn'
    name: string
    passed: boolean
    url: string
    values: number[]
}

function metric(rows: Assertion[], id: string, property?: string): Assertion {
    const row = rows.find((r) => r.level === 'error' && r.auditId === id && r.auditProperty === property)
    if (
        !row ||
        row.name !== (id === 'categories' ? 'minScore' : 'maxNumericValue') ||
        !Number.isFinite(row.expected) ||
        !Number.isFinite(row.actual) ||
        !Array.isArray(row.values) ||
        row.values.length !== 3 ||
        !row.values.every(Number.isFinite)
    ) {
        throw new Error(`Missing or incomplete Lighthouse metric ${property ?? id} for ${rows[0].url}`)
    }

    return row
}

/*
 * With includePassedAssertions, LHCI supplies both the per-metric median (actual)
 * and its configured limit (expected), even when no blocking assertion failed.
 */
export function summarize(results: Assertion[]) {
    if (!Array.isArray(results) || results.some((row) => !row.url || typeof row.passed !== 'boolean')) {
        throw new Error('Invalid Lighthouse assertion results')
    }
    const budgets = new Set<string>()
    const warnings: string[] = []
    for (const [url, rows] of Map.groupBy(results, (row) => row.url)) {
        const performance = metric(rows, 'categories', 'performance')
        const lcp = metric(rows, 'largest-contentful-paint')
        const tbt = metric(rows, 'total-blocking-time')
        const cls = metric(rows, 'cumulative-layout-shift')
        budgets.add(
            `performance >= ${performance.expected}, LCP <= ${lcp.expected} ms, TBT <= ${tbt.expected} ms, CLS <= ${cls.expected}`
        )
        if (lcp.passed && lcp.actual > LCP_TARGET_MS) {
            warnings.push(
                `${url} median LCP ${lcp.actual} ms exceeds the ${LCP_TARGET_MS} ms target (blocking limit: ${lcp.expected} ms).`
            )
        }
    }
    if (budgets.size !== 1) throw new Error('Missing or inconsistent Lighthouse budgets')

    return {
        budgets: [...budgets][0],
        failed: results.some((row) => row.level === 'error' && !row.passed),
        warnings,
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const { GITHUB_OUTPUT, RESULTS_PATH } = process.env
    if (!RESULTS_PATH || !GITHUB_OUTPUT) throw new Error('Missing Lighthouse results path or GitHub output file')
    const results = JSON.parse(readFileSync(join(RESULTS_PATH, 'assertion-results.json'), 'utf8'))
    const { budgets, failed, warnings } = summarize(results)
    for (const message of warnings) {
        console.log(`::warning::${message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}`)
    }
    appendFileSync(GITHUB_OUTPUT, `budgets=${budgets}\nfailed=${failed}\nlcp_target=${LCP_TARGET_MS}\n`)
}
