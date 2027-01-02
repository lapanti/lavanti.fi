import type { Locator, Page } from '@playwright/test'
import type { Lang } from '../../../src/content/nav'

import { expect } from '@playwright/test'

import { aboutHref } from '../../../src/content/nav'
import { AnyPage } from './anyPage'

export type AboutSubPageKind = 'cv' | 'games'

const aboutSubPages: Record<AboutSubPageKind, Record<Lang, string>> = {
    cv: { en: '/en/about/cv/', fi: '/fi/laurista/cv/', sv: '/sv/om-lauri/cv/' },
    games: { en: '/en/about/shelf/', fi: '/fi/laurista/hylly/', sv: '/sv/om-lauri/hylla/' },
}

export class AboutSubPage extends AnyPage {
    readonly kind: AboutSubPageKind
    readonly lang: Lang
    readonly title: Locator

    constructor(page: Page, kind: AboutSubPageKind, lang: Lang) {
        super(page)
        this.kind = kind
        this.lang = lang
        this.title = page.getByRole('heading', { level: 1 })
    }

    async goTo() {
        await this.page.goto(aboutSubPages[this.kind][this.lang])

        // Wait to ensure we are at the correct page
        await expect(this.title).toBeVisible()
    }

    async checkContent() {
        // The CV page opens with a link back to the about page of the same locale; the game page ends with it.
        const links = this.page.locator('main .prose a')
        await expect(this.kind === 'cv' ? links.first() : links.last()).toHaveAttribute('href', aboutHref[this.lang])

        for (const [lang, href] of Object.entries(aboutSubPages[this.kind])) {
            await expect(this.page.locator(`head link[rel="alternate"][hreflang="${lang}"]`)).toHaveAttribute(
                'href',
                new RegExp(`${href}$`)
            )
        }

        // Home → About → this page: the middle item must be the about page itself.
        const trail = await this.page.evaluate(() => {
            const nodes = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((script) => {
                const data = JSON.parse(script.textContent ?? '{}')

                return data['@graph'] ?? [data]
            })
            const list = nodes.find((node) => node['@type'] === 'BreadcrumbList')

            return (list?.itemListElement ?? []).map((item: { item?: string }) => item.item)
        })
        expect(trail).toHaveLength(3)
        expect(trail[1]).toBe(`https://lavanti.fi${aboutHref[this.lang]}`)
        expect(trail[2]).toBe(`https://lavanti.fi${aboutSubPages[this.kind][this.lang]}`)

        if (this.kind === 'cv') {
            // The opening plate, the Kirkkonummi plate and the three CV sections; the footer has headings of its own.
            await expect(this.page.locator('main h2')).toHaveCount(5)
        } else {
            await expect(this.page.locator('main a[href^="https://steamcommunity.com/"]')).toHaveCount(1)
        }
    }
}
