import test from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { MediaSwePage } from './pages/mediaSwePage'

test.describe('Media Page på svenska', () => {
    test('should render', async ({ page }) => {
        const mediaPage = new MediaSwePage(page)
        await mediaPage.goTo()

        await mediaPage.checkContent()
    })

    test('should match aria snapshot', async ({ page }) => {
        const mediaPage = new MediaSwePage(page)
        await mediaPage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const mediaPage = new MediaSwePage(page)
        await mediaPage.goTo()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const mediaPage = new MediaSwePage(page)
        await mediaPage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const mediaPage = new MediaSwePage(page)
        await mediaPage.goTo()

        await test.expect(page).toHaveScreenshot()
    })
})
