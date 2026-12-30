import type { Locator, Page } from '@playwright/test'

import { expect } from '@playwright/test'

import { checkAboutLayout } from '../helpers/aboutLayout'
import { AnyPage } from './anyPage'

export class AboutPage extends AnyPage {
    readonly aboutMeTitle: Locator
    readonly briefPlate: Locator

    constructor(page: Page) {
        super(page)
        this.aboutMeTitle = page.getByRole('heading', { level: 1 })
        this.briefPlate = page.locator('#lyhyesti')
    }

    async goTo() {
        await this.page.goto('/fi/laurista/')

        // Wait to ensure we are at the correct page
        await expect(this.aboutMeTitle).toBeVisible()
    }

    async checkContent() {
        await expect(this.briefPlate).toBeVisible()
        // The JSON-LD Person `@id` ends in `#person`, so the page must carry the anchor.
        await expect(this.page.locator('#person')).toHaveCount(1)

        // The aria golden matches partially, so the below-fold grids need an explicit check.
        await checkAboutLayout(this.page)

        // The CV and the game shelf live on their own pages.
        await expect(this.page.locator('main a[href="/fi/laurista/cv/"]')).toHaveCount(1)
        await expect(this.page.locator('main a[href="/fi/laurista/pelit/"]')).toHaveCount(1)
        await expect(this.page.locator('main .chips a').first()).toHaveAttribute('href', '/fi/adoptoi/')
    }

    /** The first call to action starts within the first six screens of a 390 × 844 phone. */
    async checkFirstCallToActionIsEarly() {
        await this.page.setViewportSize({ height: 844, width: 390 })
        const top = await this.page
            .locator('main .chips a')
            .first()
            .evaluate((link) => link.getBoundingClientRect().top + window.scrollY)
        expect(top).toBeLessThanOrEqual(6 * 844)
    }
}
