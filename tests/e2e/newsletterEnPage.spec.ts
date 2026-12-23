import test from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { NewsletterEnPage } from './pages/newsletterEnPage'

test.describe('Newsletter Page (English)', () => {
    test('should render', async ({ page }) => {
        const newsletterPage = new NewsletterEnPage(page)
        await newsletterPage.goTo()

        await newsletterPage.checkContent()
    })

    test('should match aria snapshot', async ({ page }) => {
        const newsletterPage = new NewsletterEnPage(page)
        await newsletterPage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const newsletterPage = new NewsletterEnPage(page)
        await newsletterPage.goTo()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const newsletterPage = new NewsletterEnPage(page)
        await newsletterPage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const newsletterPage = new NewsletterEnPage(page)
        await newsletterPage.goTo()

        await test.expect(page).toHaveScreenshot()
    })

    test('should render the newsletter form', async ({ page }) => {
        const newsletterPage = new NewsletterEnPage(page)
        await newsletterPage.goTo()

        await test.expect(newsletterPage.emailInput).toBeVisible()
    })
})
