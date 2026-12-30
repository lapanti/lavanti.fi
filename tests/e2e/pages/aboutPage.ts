import type { Locator, Page } from '@playwright/test'

import { expect } from '@playwright/test'

import { AnyPage } from './anyPage'

export class AboutPage extends AnyPage {
    readonly aboutMeTitle: Locator
    readonly briefPlate: Locator
    readonly photoStrips: Locator

    constructor(page: Page) {
        super(page)
        this.aboutMeTitle = page.getByRole('heading', { level: 1 })
        this.briefPlate = page.locator('#lyhyesti')
        this.photoStrips = page.locator('main ul.photo-strip')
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
        await expect(this.photoStrips).toHaveCount(2)
        await expect(this.page.locator('main ul.photo-strip.scroll')).toHaveCount(0)
        await expect(this.photoStrips.nth(0).getByRole('figure')).toHaveCount(3)
        await expect(this.photoStrips.nth(1).getByRole('figure')).toHaveCount(2)

        // The CV and the game shelf live on their own pages.
        await expect(this.page.locator('main a[href="/fi/laurista/cv/"]')).toHaveCount(1)
        await expect(this.page.locator('main a[href="/fi/laurista/pelit/"]')).toHaveCount(1)
        await expect(this.page.locator('main .chips a').first()).toHaveAttribute('href', '/fi/adoptoi/')
    }
}
