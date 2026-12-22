import type { Locator, Page } from '@playwright/test'

import { expect } from '@playwright/test'

import { AnyPage } from './anyPage'

export class BlogPostPage extends AnyPage {
    readonly url: string
    readonly titleLocator: Locator
    readonly tagLinks: Locator
    readonly otherPostsSection: Locator
    readonly authorCard: Locator

    constructor(page: Page, url = '/fi/blog/10/sote-on-hyvinvointiyhteiskunnan-kulmakivi/') {
        super(page)
        this.url = url
        this.titleLocator = page.getByRole('heading', { level: 1 })
        this.tagLinks = page.locator('a[href*="/kategoria/"], a[href*="/kategori/"], a[href*="/category/"]')
        this.otherPostsSection = page.getByRole('heading', { level: 2 }).first()
        this.authorCard = page.getByRole('complementary', { name: 'Lauri Lavanti' })
    }

    async goTo() {
        await this.page.goto(this.url)

        // Wait to ensure we are at the correct page
        await expect(this.titleLocator).toBeVisible()
    }

    async checkChartYears() {
        const axes = await this.page.locator('figure .x-axis').evaluateAll((axes) =>
            axes.map((axis) => {
                const ticks = [...axis.children]
                const shown = ticks.filter((tick) => tick.getClientRects().length)
                const range = document.createRange()
                let right = 0
                const crowded = shown.filter((tick) => {
                    range.selectNodeContents(tick)
                    const box = range.getBoundingClientRect()
                    const overlaps = box.left < right
                    right = box.right

                    return overlaps || range.getClientRects().length !== 1
                })

                return {
                    allFit: ticks.length * ticks[0].getBoundingClientRect().width <= axis.clientWidth,
                    crowded: crowded.map((tick) => tick.textContent),
                    endpoints: shown[0] === ticks[0] && shown.at(-1) === ticks.at(-1),
                    shown: shown.length,
                    total: ticks.length,
                }
            })
        )
        expect(axes.length).toBeGreaterThan(0)
        for (const axis of axes) {
            expect(axis.endpoints).toBe(true)
            expect(axis.crowded).toEqual([])
            if (axis.allFit) expect(axis.shown).toBe(axis.total)
        }
    }

    async checkContent() {
        expect(await this.tagLinks.count()).toBeGreaterThanOrEqual(1)

        await expect(this.otherPostsSection).toBeVisible()

        // Post 10 is from 2021, so it gets the first-era portrait.
        await expect(this.authorCard.getByRole('link', { name: 'Lauri Lavanti' })).toHaveAttribute(
            'href',
            '/fi/laurista/'
        )
        await expect(this.authorCard.locator('img')).toHaveAttribute('src', /Lauri-Lavanti-kadet-puuskassa-ulkona/)
    }
}
