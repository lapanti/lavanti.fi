import AxeBuilder from '@axe-core/playwright' /* eslint-disable-line import-x/no-named-as-default */
import test from '@playwright/test'

import { checkSiteImprove } from './helpers/siteimprove'
import { BlogPostPage } from './pages/blogPostPage'

const sectionLinks = {
    '/en/blog/2/the-kirkkonummi-supplement-is-your-benefit-too/': [
        '#why-does-the-supplement-matter-for-a-child',
        '#parents',
        '#kindergarten-workers',
        '#kirkkonummi-residents',
        '#what-does-the-supplement-cost-the-municipality--and-what-does-it-bring-back',
    ],
    '/fi/blog/2/kirkkonummi-lisa-on-sinunkin-etusi/': [
        '#miksi-kuntalisa-on-tarkea-lapselle',
        '#vanhemmat',
        '#paivakotien-tyontekijat',
        '#kirkkonummelaiset',
        '#mita-kuntalisa-maksaa-kunnalle--ja-mita-se-tuo-takaisin',
    ],
    '/sv/blog/2/kirkkonummi-tillaget-ar-aven-din-fordel/': [
        '#varfor-ar-tillaget-viktigt-for-barnet',
        '#foraldrar',
        '#daghemsanstallda',
        '#kyrkslattsbor',
        '#vad-kostar-tillaget-kommunen--och-vad-ger-det-tillbaka',
    ],
}

test.describe('Blog Post Page', () => {
    test('should render', async ({ page }) => {
        const blogPostPage = new BlogPostPage(page)
        await blogPostPage.goTo()

        await blogPostPage.checkContent()
    })

    for (const [url, fragments] of Object.entries(sectionLinks)) {
        test(`should follow section links in the same tab on ${url}`, async ({ page }) => {
            await new BlogPostPage(page, url).goTo()
            const prose = page.locator('.prose')
            const headings = prose.locator('h2[id]')
            await test.expect(headings).toHaveCount(fragments.length)

            for (const [index, fragment] of fragments.entries()) {
                await test.expect(page.locator(fragment)).toHaveCount(1)
                await test.expect(headings.nth(index)).toHaveAttribute('id', fragment.slice(1))
                await prose.locator(`a[href="${fragment}"]`).click()
                await test.expect(page).toHaveURL(url + fragment)
                await test.expect(headings.nth(index)).toBeInViewport()
            }
        })
    }

    test('should match aria snapshot', async ({ page }) => {
        const blogPostPage = new BlogPostPage(page)
        await blogPostPage.goTo()

        await test.expect(page.getByRole('main')).toMatchAriaSnapshot()
    })

    test('should pass accessibility test', async ({ page }) => {
        const blogPostPage = new BlogPostPage(page)
        await blogPostPage.goTo()

        const accessibilityScanResults = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze()
        test.expect(accessibilityScanResults.violations).toEqual([])
    })

    test('should pass siteimprove check', async ({ page }) => {
        const blogPostPage = new BlogPostPage(page)
        await blogPostPage.goTo()

        await checkSiteImprove(page)
    })

    test('should match screenshot', async ({ page }) => {
        const blogPostPage = new BlogPostPage(page)
        await blogPostPage.goTo()

        await test.expect(page).toHaveScreenshot()
    })
})
