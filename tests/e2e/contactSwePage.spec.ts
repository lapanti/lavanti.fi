import test from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { ContactSwePage } from './pages/contactSwePage'

test.describe('Contact Page på svenska', () => {
    test('should render', async ({ page }) => {
        const contactPage = new ContactSwePage(page)
        await contactPage.goTo()

        await contactPage.checkContent()
    })

    test('should match aria snapshot', async ({ page }) => {
        const contactPage = new ContactSwePage(page)
        await contactPage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const contactPage = new ContactSwePage(page)
        await contactPage.goTo()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const contactPage = new ContactSwePage(page)
        await contactPage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const contactPage = new ContactSwePage(page)
        await contactPage.goTo()

        await test.expect(page).toHaveScreenshot()
    })
})
