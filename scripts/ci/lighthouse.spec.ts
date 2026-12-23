import { describe, expect, it } from 'vitest'

import { summarize } from './lighthouse'

function assertions(url: string, lcp: number, limit = 3500) {
    const common = { level: 'error' as const, name: 'maxNumericValue', passed: true, url }

    return [
        {
            ...common,
            actual: 0.94,
            auditId: 'categories',
            auditProperty: 'performance',
            expected: 0.9,
            name: 'minScore',
            values: [0.74, 0.97, 0.94],
        },
        {
            ...common,
            actual: lcp,
            auditId: 'largest-contentful-paint',
            expected: limit,
            passed: lcp <= limit,
            values: [2000, 5000, lcp],
        },
        { ...common, actual: 0, auditId: 'total-blocking-time', expected: 300, values: [800, 0, 0] },
        { ...common, actual: 0, auditId: 'cumulative-layout-shift', expected: 0.1, values: [0, 0, 0] },
    ]
}

describe('Lighthouse lab report', () => {
    it('warns per URL only above the target, through the inclusive blocking limit', () => {
        const report = summarize([
            ...assertions('/fi/', 2500),
            ...assertions('/en/', 2500.1),
            ...assertions('/sv/', 3500),
        ])
        expect(report.failed).toBe(false)
        expect(report.warnings).toEqual([
            expect.stringContaining('/en/ median LCP 2500.1 ms'),
            expect.stringContaining('/sv/ median LCP 3500 ms'),
        ])
    })

    it('keeps a production failure out of warnings but warns for the same median on preview', () => {
        expect(summarize(assertions('/fi/', 3501))).toMatchObject({ failed: true, warnings: [] })
        expect(summarize(assertions('/fi/', 3501, 4000))).toMatchObject({
            failed: false,
            warnings: [expect.stringContaining('2500 ms target (blocking limit: 4000 ms)')],
        })
    })

    it('reports configured thresholds and units even when another assertion failed', () => {
        const rows = assertions('/fi/', 2800, 3750)
        const other = { ...rows[0], auditProperty: 'accessibility', expected: 1, passed: false }
        const report = summarize([...rows, other])
        expect(report.failed).toBe(true)
        expect(report.budgets).toBe('performance >= 0.9, LCP <= 3750 ms, TBT <= 300 ms, CLS <= 0.1')
        expect(report.warnings).toHaveLength(1)
    })

    it('does not interpret missing or partial results as a recovery', () => {
        expect(() => summarize([])).toThrow(/Missing/)
        const rows = assertions('/fi/', 2700)
        rows[1].values.pop()
        expect(() => summarize(rows)).toThrow(/incomplete.*largest-contentful-paint/)
    })
})
