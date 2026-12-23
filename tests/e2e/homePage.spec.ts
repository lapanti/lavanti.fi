import { test } from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { HomeEnPage } from './pages/homeEnPage'
import { HomePage } from './pages/homePage'

test.describe('Home Page', () => {
    test('should render', async ({ page }) => {
        const homePage = new HomePage(page)
        await homePage.goHome()

        await homePage.checkTitles()
    })

    test('should match aria snapshot', async ({ page }) => {
        const homePage = new HomeEnPage(page)
        await homePage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const homePage = new HomePage(page)
        await homePage.goHome()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const homePage = new HomePage(page)
        await homePage.goHome()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const homePage = new HomePage(page)
        await homePage.goHome()

        await test.expect(page).toHaveScreenshot()
    })

    test('should mark home nav link as current page', async ({ page }) => {
        const homePage = new HomePage(page)
        await homePage.goHome()

        await homePage.checkNavLinkHomeAriaCurrent()
    })
})
