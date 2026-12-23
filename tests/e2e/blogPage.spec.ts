import test from '@playwright/test'

import { checkAxe } from './helpers/axe'
import { checkSiteImprove } from './helpers/siteimprove'
import { BlogPage } from './pages/blogPage'

test.describe('Blog Page', () => {
    test('should render', async ({ page }) => {
        const blogPage = new BlogPage(page)
        await blogPage.goTo()

        await blogPage.checkContent()
    })

    test('should match aria snapshot', async ({ page }) => {
        const blogPage = new BlogPage(page)
        await blogPage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const blogPage = new BlogPage(page)
        await blogPage.goTo()

        await checkAxe(page)
    })

    test('should pass siteimprove check', async ({ page }) => {
        const blogPage = new BlogPage(page)
        await blogPage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const blogPage = new BlogPage(page)
        await blogPage.goTo()

        await test.expect(page.getByRole('main')).toHaveScreenshot()
    })
})
