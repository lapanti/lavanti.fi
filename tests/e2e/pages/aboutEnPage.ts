import type { Locator, Page } from '@playwright/test'

import { expect } from '@playwright/test'

import { AnyPage } from './anyPage'

export class AboutEnPage extends AnyPage {
    readonly aboutMeEnTitle: Locator
    readonly briefPlate: Locator

    constructor(page: Page) {
        super(page)
        this.aboutMeEnTitle = page.getByRole('heading', { level: 1 })
        this.briefPlate = page.locator('#brief')
    }

    async goTo() {
        await this.page.goto('/en/about/')

        // Wait to ensure we are at the correct page
        await expect(this.aboutMeEnTitle).toBeVisible()
    }

    async checkContent() {
        await expect(this.briefPlate).toBeVisible()

        const strips = this.page.locator('main ul.photo-strip')
        await expect(strips).toHaveCount(2)
        await expect(this.page.locator('main ul.photo-strip.scroll')).toHaveCount(0)

        // The CV and the game shelf live on their own pages.
        await expect(this.page.locator('main a[href="/en/about/cv/"]')).toHaveCount(1)
        await expect(this.page.locator('main a[href="/en/about/games/"]')).toHaveCount(1)
        await expect(this.page.locator('main .chips a').first()).toHaveAttribute('href', '/en/adopt/')
    }
}
