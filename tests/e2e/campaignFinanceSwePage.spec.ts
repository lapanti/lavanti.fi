import test from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { CampaignFinanceSwePage } from './pages/campaignFinanceSwePage'

test.describe('Campaign Finance Page in Swedish', () => {
    test('should render', async ({ page }) => {
        const financePage = new CampaignFinanceSwePage(page)
        await financePage.goTo()

        await financePage.checkContent()
    })

    test('should match aria snapshot', async ({ page }) => {
        const financePage = new CampaignFinanceSwePage(page)
        await financePage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const financePage = new CampaignFinanceSwePage(page)
        await financePage.goTo()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const financePage = new CampaignFinanceSwePage(page)
        await financePage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const financePage = new CampaignFinanceSwePage(page)
        await financePage.goTo()

        await test.expect(page).toHaveScreenshot()
    })
})
