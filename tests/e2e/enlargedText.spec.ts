import type { Page } from '@playwright/test'

import { expect, test } from '@playwright/test'

import { AnyPage } from './pages/anyPage'
import { BlogPostPage } from './pages/blogPostPage'
import { CampaignFinanceEnPage } from './pages/campaignFinanceEnPage'
import { CampaignFinancePage } from './pages/campaignFinancePage'
import { CampaignFinanceSwePage } from './pages/campaignFinanceSwePage'

// Setting font-size on html would not change the initial font size used by em media queries.
async function setDefaultFont(page: Page, size: number) {
    const session = await page.context().newCDPSession(page)
    await session.send('Page.setFontSizes', { fontSizes: { standard: size } })
    await expect(page.locator('html')).toHaveCSS('font-size', `${size}px`)
}

const financePages = { en: CampaignFinanceEnPage, fi: CampaignFinancePage, sv: CampaignFinanceSwePage }

test.describe('Horizontal scroll on mobile with enlarged text', () => {
    test.use({ reducedMotion: 'reduce', viewport: { height: 568, width: 320 } })

    for (const lang of ['fi', 'sv', 'en'] as const) {
        test(`home, footer and open menu fit the screen (${lang})`, async ({ isMobile, page }) => {
            const home = new AnyPage(page, lang)
            await page.goto(`/${lang}/`)
            await setDefaultFont(page, isMobile ? 32 : 20)
            await home.checkFooter()
            await home.checkNoHorizontalScroll()

            // The popover is in the top layer; document width alone cannot catch its overflow.
            await home.openMainNavigation()
            const overflow = await home.mobileNav.evaluate((nav) => nav.scrollWidth - nav.clientWidth)
            expect(overflow).toBeLessThanOrEqual(1)
            const links = home.mobileNav.getByRole('link')
            const cramped = await links.evaluateAll((links) =>
                links.filter((link) => link.scrollHeight > link.clientHeight + 1).map((link) => link.textContent)
            )
            expect(cramped).toEqual([])
            await links.last().scrollIntoViewIfNeeded()
            await expect(links.last()).toBeInViewport()
        })

        test(`campaign figures fit below their labels without splitting amounts (${lang})`, async ({
            isMobile,
            page,
        }) => {
            const finance = new financePages[lang](page)
            await finance.goTo()
            await setDefaultFont(page, isMobile ? 32 : 24)
            await finance.checkNoHorizontalScroll()

            const squeezed = await page.locator('.stack .item, .bars .row').evaluateAll((rows) =>
                rows
                    .filter((row) => {
                        const label = row.querySelector('.name, .label')?.getBoundingClientRect()
                        const value = row.querySelector('.figures, .amount')?.getBoundingClientRect()

                        return !label || !value || value.top < label.bottom
                    })
                    .map((row) => row.textContent)
            )
            expect(squeezed).toEqual([])

            // A value can wrap between digits or overlap the next tile without widening the page.
            const amounts = await page.locator('.stats .stat, .stack .item, .bars .row').evaluateAll((rows) => {
                const range = document.createRange()
                const measurements = []
                for (const row of rows) {
                    const box = row.getBoundingClientRect()
                    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
                    while (walker.nextNode()) {
                        const text = walker.currentNode
                        for (const match of (text.textContent ?? '').matchAll(/€[\d,]+|\d[\d\u00a0]*€/g)) {
                            range.setStart(text, match.index)
                            range.setEnd(text, match.index + match[0].length)
                            const parts = range.getClientRects()
                            const fits =
                                parts.length === 1 && parts[0].left >= box.left - 1 && parts[0].right <= box.right + 1
                            measurements.push({ amount: match[0], fits })
                        }
                    }
                }
                return measurements
            })
            expect(amounts.length).toBeGreaterThan(0)
            expect(amounts.filter(({ fits }) => !fits)).toEqual([])
        })
    }

    for (const path of [
        '/fi/blog/41/joukkoliikenne-ei-voi-kallistua-loputtomiin/',
        '/fi/blog/97/tyoelakkeiden-rahoitus-indeksin-jaadytys/',
    ]) {
        test(`the post title fits its column at and above 20em on ${path}`, async ({ page }) => {
            const post = new BlogPostPage(page, path)
            await post.goTo()
            for (const { fontSize, widths } of [
                { fontSize: 20, widths: [400, 412, 428, 430, 440] },
                { fontSize: 24, widths: [480] },
                { fontSize: 32, widths: [640] },
            ]) {
                await setDefaultFont(page, fontSize)
                for (const width of widths) {
                    await page.setViewportSize({ height: 844, width })
                    await post.checkNoHorizontalScroll()

                    // At 440px a long word can spill into the gutter without widening the page.
                    const overflow = await post.titleLocator.evaluate((title) => title.scrollWidth - title.clientWidth)
                    expect(overflow, `${width}px viewport, ${fontSize}px default`).toBeLessThanOrEqual(1)
                }
            }
        })
    }

    test('chart legend entries and axis years do not stack letters or digits', async ({ page }) => {
        const post = new BlogPostPage(page, '/fi/blog/96/julkinen-sektori-mista-rahat-tulevat-mihin-menevat/')
        await post.goTo()
        await setDefaultFont(page, 32)
        await post.checkNoHorizontalScroll()

        const groups = page.locator('[data-waffle]').first().getByRole('button')
        const firstBottom = await groups.first().evaluate((button) => button.getBoundingClientRect().bottom)
        const secondTop = await groups.nth(1).evaluate((button) => button.getBoundingClientRect().top)
        expect(secondTop).toBeGreaterThanOrEqual(firstBottom)

        const axis = page.locator('[data-interest] .x-axis')
        await expect(axis.locator('span').first()).toBeVisible()
        await expect(axis.locator('span').last()).toBeVisible()
        expect(await axis.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
    })
})
