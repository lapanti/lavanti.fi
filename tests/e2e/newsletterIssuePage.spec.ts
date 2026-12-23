import test from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { NewsletterIssuePage } from './pages/newsletterIssuePage'

test.describe('Newsletter Issue Page', () => {
    test('should render', async ({ page }) => {
        const issuePage = new NewsletterIssuePage(page)
        await issuePage.goTo()

        await issuePage.checkContent()
    })

    test('should render the FAQ section', async ({ page }) => {
        const issuePage = new NewsletterIssuePage(page)
        await issuePage.goTo()

        await issuePage.checkFaq()
    })

    test('should match aria snapshot', async ({ page }) => {
        const issuePage = new NewsletterIssuePage(page)
        await issuePage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const issuePage = new NewsletterIssuePage(page)
        await issuePage.goTo()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const issuePage = new NewsletterIssuePage(page)
        await issuePage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const issuePage = new NewsletterIssuePage(page)
        await issuePage.goTo()

        await test.expect(page).toHaveScreenshot()
    })
})
