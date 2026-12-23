import { test } from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { HomeSwePage } from './pages/homeSwePage'

test.describe('Home Page på svenska', () => {
    test('should render', async ({ page }) => {
        const homePage = new HomeSwePage(page)
        await homePage.goTo()

        await homePage.checkTitles()
    })

    test('should match aria snapshot', async ({ page }) => {
        const homePage = new HomeSwePage(page)
        await homePage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const homePage = new HomeSwePage(page)
        await homePage.goTo()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const homePage = new HomeSwePage(page)
        await homePage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const homePage = new HomeSwePage(page)
        await homePage.goTo()

        await test.expect(page).toHaveScreenshot()
    })

    test('should mark home nav link as current page', async ({ page }) => {
        const homePage = new HomeSwePage(page)
        await homePage.goTo()

        await homePage.checkNavLinkHomeAriaCurrent()
    })
})
