import test from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { TagSwePage } from './pages/tagSwePage'

test.describe('Tag/Category Page på svenska', () => {
    test('should render', async ({ page }) => {
        const tagPage = new TagSwePage(page)
        await tagPage.goTo()

        await tagPage.checkContent()
    })

    test('should render the start-here, related-topics and FAQ plates with FAQPage JSON-LD', async ({ page }) => {
        const tagPage = new TagSwePage(page)
        await tagPage.goTo()

        await tagPage.checkRichContent()
    })

    test('should match aria snapshot', async ({ page }) => {
        const tagPage = new TagSwePage(page)
        await tagPage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const tagPage = new TagSwePage(page)
        await tagPage.goTo()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const tagPage = new TagSwePage(page)
        await tagPage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const tagPage = new TagSwePage(page)
        await tagPage.goTo()

        await test.expect(page.getByRole('main')).toHaveScreenshot()
    })
})
