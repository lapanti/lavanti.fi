import type { Locator, Page } from '@playwright/test'

import { expect } from '@playwright/test'

import { checkAboutLayout } from '../helpers/aboutLayout'
import { AnyPage } from './anyPage'

export class AboutSwePage extends AnyPage {
    readonly aboutMeSweTitle: Locator
    readonly briefPlate: Locator

    constructor(page: Page) {
        super(page)
        this.aboutMeSweTitle = page.getByRole('heading', { level: 1 })
        this.briefPlate = page.locator('#brief')
    }

    async goTo() {
        await this.page.goto('/sv/om-lauri/')

        // Wait to ensure we are at the correct page
        await expect(this.aboutMeSweTitle).toBeVisible()
    }

    async checkContent() {
        await expect(this.briefPlate).toBeVisible()

        await checkAboutLayout(this.page)
        // Only the Finnish page carries the JSON-LD Person anchor.
        await expect(this.page.locator('#person')).toHaveCount(0)

        // The CV and the game shelf live on their own pages.
        await expect(this.page.locator('main a[href="/sv/om-lauri/cv/"]')).toHaveCount(1)
        await expect(this.page.locator('main a[href="/sv/om-lauri/hylla/"]')).toHaveCount(1)
        await expect(this.page.locator('main .chips a').first()).toHaveAttribute('href', '/sv/adoptera/')
    }
}
