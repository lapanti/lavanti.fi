/**
 * The Helsinki day a build treats as today: what decides which scheduled posts,
 * newsletter issues and campaign events the static output contains.
 *
 * `SITE_TODAY=YYYY-MM-DD` overrides the clock so the publish rehearsal
 * (publish-rehearsal.yml) can build and test tomorrow's site a day ahead, and
 * the e2e helpers must read the same day as the build they test.
 *
 * Kept out of publishing.ts: that module is bundled into the Pages Functions,
 * where `process` does not exist.
 */

import { helsinkiDateOf, isCalendarDay } from './publishing'

export const siteToday = (now: Date = new Date()): string => {
    const override = process.env.SITE_TODAY
    if (override === undefined || override === '') return helsinkiDateOf(now)
    // A typo must not fall back to the clock: the rehearsal would pass against today's site.
    if (!isCalendarDay(override)) throw new Error(`SITE_TODAY must be a YYYY-MM-DD day, got "${override}"`)

    return override
}
