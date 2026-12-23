import test from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { RecommendationsSwePage } from './pages/recommendationsSwePage'

test.describe('Recommendations Page in swedish', () => {
    test('should render', async ({ page }) => {
        const recommendationsPage = new RecommendationsSwePage(page)
        await recommendationsPage.goTo()

        await recommendationsPage.checkContent()
    })

    test('should match aria snapshot', async ({ page }) => {
        const recommendationsPage = new RecommendationsSwePage(page)
        await recommendationsPage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const recommendationsPage = new RecommendationsSwePage(page)
        await recommendationsPage.goTo()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const recommendationsPage = new RecommendationsSwePage(page)
        await recommendationsPage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const recommendationsPage = new RecommendationsSwePage(page)
        await recommendationsPage.goTo()

        await test.expect(page).toHaveScreenshot()
    })
})
