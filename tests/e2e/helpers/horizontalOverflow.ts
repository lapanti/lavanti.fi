import type { Page } from '@playwright/test'

// Some Chromium builds reserve a 1px scrollbar gutter with no visible layout change.
export const OVERFLOW_TOLERANCE = 1

export function horizontalOverflow(page: Page): Promise<number> {
    return page.evaluate(async () => {
        await document.fonts.ready
        const { clientWidth, scrollWidth } = document.documentElement

        return scrollWidth - clientWidth
    })
}
