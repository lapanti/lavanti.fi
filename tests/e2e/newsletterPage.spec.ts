import AxeBuilder from '@axe-core/playwright' /* eslint-disable-line import-x/no-named-as-default */
import test from '@playwright/test'

import { checkSiteImprove } from './helpers/siteimprove'
import { NewsletterPage } from './pages/newsletterPage'

test.describe('Newsletter Page', () => {
    test('should render', async ({ page }) => {
        const newsletterPage = new NewsletterPage(page)
        await newsletterPage.goTo()

        await newsletterPage.checkContent()
    })

    test('should match aria snapshot', async ({ page }) => {
        const newsletterPage = new NewsletterPage(page)
        await newsletterPage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const newsletterPage = new NewsletterPage(page)
        await newsletterPage.goTo()

        const accessibilityScanResults = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze()
        test.expect(accessibilityScanResults.violations).toEqual([])
    })

    test('should pass siteimprove check', async ({ page }) => {
        const newsletterPage = new NewsletterPage(page)
        await newsletterPage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const newsletterPage = new NewsletterPage(page)
        await newsletterPage.goTo()

        await test.expect(page).toHaveScreenshot()
    })

    test('keeps the submit button in the tab order across the mobile breakpoint', async ({ page }) => {
        const newsletterPage = new NewsletterPage(page)
        await newsletterPage.goTo()

        const privacy = page.getByRole('main').getByRole('link', { name: 'tietosuojaseloste' })
        for (const width of [390, 400, 401]) {
            await page.setViewportSize({ height: 844, width })
            await newsletterPage.emailInput.press('Tab')
            await test.expect(newsletterPage.submitButton).toBeFocused()
            await page.keyboard.press('Tab')
            await test.expect(privacy).toBeFocused()
        }
    })
})
