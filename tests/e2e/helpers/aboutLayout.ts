import type { Page } from '@playwright/test'

import { expect } from '@playwright/test'

/**
 * Elements of the about page body that scroll sideways. The newsletter plate is outside the body,
 * and visually hidden labels overflow by design.
 */
const sidewaysScrollers = (page: Page) =>
    page.evaluate(() =>
        [...document.querySelectorAll('main *')]
            .filter((element) => !element.closest('.news') && !element.classList.contains('sr-only'))
            .filter((element) => {
                const overflow = getComputedStyle(element).overflowX

                return overflow !== 'visible' && element.scrollWidth > element.clientWidth + 1
            })
            .map((element) => `${element.tagName.toLowerCase()}.${element.className}`)
    )

/** The two photo grids, three and two photos, and nothing in the body that scrolls sideways. */
export const checkAboutLayout = async (page: Page) => {
    const strips = page.locator('main ul.photo-strip')
    await expect(strips).toHaveCount(2)
    await expect(page.locator('main ul.photo-strip.scroll')).toHaveCount(0)
    await expect(strips.nth(0).getByRole('figure')).toHaveCount(3)
    await expect(strips.nth(1).getByRole('figure')).toHaveCount(2)

    for (const width of [390, 1440]) {
        await page.setViewportSize({ height: 844, width })
        expect(await sidewaysScrollers(page)).toEqual([])
    }
}
