import test from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { ContactEnPage } from './pages/contactEnPage'

test.describe('Contact Page in English', () => {
    test('should render', async ({ page }) => {
        const contactPage = new ContactEnPage(page)
        await contactPage.goTo()

        await contactPage.checkContent()
    })

    test('should match aria snapshot', async ({ page }) => {
        const contactPage = new ContactEnPage(page)
        await contactPage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const contactPage = new ContactEnPage(page)
        await contactPage.goTo()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const contactPage = new ContactEnPage(page)
        await contactPage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const contactPage = new ContactEnPage(page)
        await contactPage.goTo()

        await test.expect(page).toHaveScreenshot()
    })
})
