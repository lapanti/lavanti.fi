import { describe, expect, it, vi } from 'vitest'

import { cruxReport } from './crux'

const record = (formFactor: string, metrics: Record<string, unknown>, month = 9) =>
    Response.json({
        record: {
            collectionPeriod: { firstDate: { day: 1, month, year: 2026 }, lastDate: { day: 28, month, year: 2026 } },
            key: { formFactor, origin: 'https://lavanti.fi' },
            metrics,
        },
    })

const p75 = (value: unknown) => ({ percentiles: { p75: value } })

describe('CrUX field report', () => {
    it('queries only the production origin and rates each device at and just above the good limits', async () => {
        const fetchImpl = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(
                record('PHONE', {
                    cumulative_layout_shift: p75('0.10'),
                    interaction_to_next_paint: p75(200),
                    largest_contentful_paint: p75(2500),
                })
            )
            .mockResolvedValueOnce(
                record(
                    'DESKTOP',
                    {
                        cumulative_layout_shift: p75('0.11'),
                        interaction_to_next_paint: p75(201),
                        largest_contentful_paint: p75(2501),
                    },
                    10
                )
            )

        const { summary, warnings } = await cruxReport('test-key', fetchImpl)
        expect(fetchImpl).toHaveBeenCalledTimes(2)
        for (const [i, [url, init]] of fetchImpl.mock.calls.entries()) {
            expect(url).toBe('https://chromeuxreport.googleapis.com/v1/records:queryRecord')
            expect(init?.method).toBe('POST')
            expect(new Headers(init?.headers).get('X-Goog-Api-Key')).toBe('test-key')
            expect(JSON.parse(String(init?.body))).toEqual({
                formFactor: i === 0 ? 'PHONE' : 'DESKTOP',
                metrics: ['largest_contentful_paint', 'interaction_to_next_paint', 'cumulative_layout_shift'],
                origin: 'https://lavanti.fi',
            })
        }
        expect(warnings).toEqual([])
        expect(summary).toContain('Mobile collection period: 2026-09-01 to 2026-09-28')
        expect(summary).toContain('Desktop collection period: 2026-10-01 to 2026-10-28')
        expect(summary).toContain('| LCP | ≤ 2500 ms | 2500 ms (good) | 2501 ms (above threshold) |')
        expect(summary).toContain('| INP | ≤ 200 ms | 200 ms (good) | 201 ms (above threshold) |')
        expect(summary).toContain('| CLS (unitless) | ≤ 0.1 | 0.1 (good) | 0.11 (above threshold) |')
    })

    it('keeps insufficient samples and missing p75s unknown without losing real zeroes', async () => {
        const fetchImpl = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(Response.json({ error: { status: 'NOT_FOUND' } }, { status: 404 }))
            .mockResolvedValueOnce(
                record('DESKTOP', { cumulative_layout_shift: p75('0.00'), largest_contentful_paint: p75(null) })
            )
        const { summary, warnings } = await cruxReport('test-key', fetchImpl)
        expect(warnings).toEqual([])
        expect(summary).toContain('Mobile collection period: Unknown — insufficient CrUX data')
        expect(summary).toContain('| LCP | ≤ 2500 ms | Unknown | Unknown |')
        expect(summary).toContain('| INP | ≤ 200 ms | Unknown | Unknown |')
        expect(summary).toContain('| CLS (unitless) | ≤ 0.1 | Unknown | 0 (good) |')
    })

    it.each([undefined, ''])('makes no requests when the key is missing (%s)', async (key) => {
        const fetchImpl = vi.fn<typeof fetch>()
        const { summary, warnings } = await cruxReport(key, fetchImpl)
        expect(fetchImpl).not.toHaveBeenCalled()
        expect(summary).toContain('Missing CRUX_API_KEY')
        expect(warnings[0]).toContain('Missing CRUX_API_KEY')
    })

    it('distinguishes setup and API failures without disclosing error bodies', async () => {
        const fetchImpl = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(new Response('test-key', { status: 403 }))
            .mockResolvedValueOnce(new Response('test-key', { status: 503 }))
        const report = await cruxReport('test-key', fetchImpl)
        expect(report.warnings).toEqual([
            expect.stringContaining('Mobile: Setup error (HTTP 403)'),
            'Desktop: CrUX API error (HTTP 503).',
        ])
        expect(report.summary).not.toContain('insufficient')
        expect(report.summary).not.toContain('(good)')
        expect(JSON.stringify(report)).not.toContain('test-key')
    })

    it('does not mistake a generic 404 for insufficient data or report a mismatched device', async () => {
        const fetchImpl = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(new Response('Not found', { status: 404 }))
            .mockResolvedValueOnce(record('PHONE', { largest_contentful_paint: p75(1800) }))
        const { summary, warnings } = await cruxReport('test-key', fetchImpl)
        expect(warnings).toHaveLength(2)
        expect(summary).toContain('CrUX API error: invalid response (HTTP 404)')
        expect(summary).toContain('CrUX API error: unexpected record (HTTP 200)')
        expect(summary).toContain('| LCP | ≤ 2500 ms | Unknown | Unknown |')
    })

    it('keeps desktop data after a mobile network failure', async () => {
        const fetchImpl = vi
            .fn<typeof fetch>()
            .mockRejectedValueOnce(new Error('test-key'))
            .mockResolvedValueOnce(
                record('DESKTOP', { cumulative_layout_shift: p75(''), interaction_to_next_paint: p75(172) })
            )
        const report = await cruxReport('test-key', fetchImpl)
        expect(report.warnings[0]).toContain('Mobile: CrUX API error: network failure')
        expect(report.summary).toContain('| INP | ≤ 200 ms | Unknown | 172 ms (good) |')
        expect(report.summary).toContain('| CLS (unitless) | ≤ 0.1 | Unknown | Unknown |')
        expect(JSON.stringify(report)).not.toContain('test-key')
    })
})
