import test from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { ElectionSwePage } from './pages/electionSwePage'

test.describe('Election Page på svenska', () => {
    test('should render', async ({ page }) => {
        const electionPage = new ElectionSwePage(page)
        await electionPage.goTo()

        await electionPage.checkContent()
    })

    test('should match aria snapshot', async ({ page }) => {
        const electionPage = new ElectionSwePage(page)
        await electionPage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const electionPage = new ElectionSwePage(page)
        await electionPage.goTo()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const electionPage = new ElectionSwePage(page)
        await electionPage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const electionPage = new ElectionSwePage(page)
        await electionPage.goTo()

        await test.expect(page).toHaveScreenshot()
    })
})
