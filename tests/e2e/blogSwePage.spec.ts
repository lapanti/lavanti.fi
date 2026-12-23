import test from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { BlogSwePage } from './pages/blogSwePage'

test.describe('Blog Page på svenska', () => {
    test('should render', async ({ page }) => {
        const blogPage = new BlogSwePage(page)
        await blogPage.goTo()

        await blogPage.checkContent()
    })

    test('should match aria snapshot', async ({ page }) => {
        const blogPage = new BlogSwePage(page)
        await blogPage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const blogPage = new BlogSwePage(page)
        await blogPage.goTo()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const blogPage = new BlogSwePage(page)
        await blogPage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const blogPage = new BlogSwePage(page)
        await blogPage.goTo()

        await test.expect(page.getByRole('main')).toHaveScreenshot()
    })
})
