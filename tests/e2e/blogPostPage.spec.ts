import test from '@playwright/test'

import { checkAxe } from './helpers/axe'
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

        await checkAxe(page)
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

test.describe('Mobile post hero', () => {
    test.use({ deviceScaleFactor: 1.75, viewport: { height: 823, width: 412 } })

    test('reuses a single preload sized for the inset photo', async ({ page }) => {
        await new BlogPostPage(page, '/fi/blog/1/kotihoidon-tuen-kuntalisa/').goTo()

        const hero = await page.locator('img[fetchpriority="high"]').evaluate((img: HTMLImageElement) => {
            const directory = new URL('.', img.src).href
            const requests = performance
                .getEntriesByType('resource')
                .flatMap((entry) =>
                    entry instanceof PerformanceResourceTiming && entry.name.startsWith(directory)
                        ? [{ url: entry.name, via: entry.initiatorType }]
                        : []
                )

            return { requests, src: img.currentSrc }
        })

        // The 380px slot needs 665 physical pixels. Using 100vw would ask for 721 and skip 720w.
        test.expect(hero.src).toContain('/w=720,h=550,')
        test.expect(hero.requests).toEqual([{ url: hero.src, via: 'link' }])
    })
})
