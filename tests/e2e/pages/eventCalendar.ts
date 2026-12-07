import type { Locator } from '@playwright/test'

import { expect } from '@playwright/test'

import { campaignEvents } from '../../../src/content/events'
import { filterUpcoming } from '../../../src/lib/events'
import { helsinkiDateOf } from '../../../src/lib/publishing'

/**
 * The build drops past events and omits the calendar section when none remain,
 * so the section is expected only while an upcoming event exists.
 */
export const expectEventCalendar = async (calendar: Locator) => {
    const upcoming = filterUpcoming(campaignEvents, helsinkiDateOf(new Date()))
    await (upcoming.length > 0 ? expect(calendar).toBeVisible() : expect(calendar).toHaveCount(0))
}
