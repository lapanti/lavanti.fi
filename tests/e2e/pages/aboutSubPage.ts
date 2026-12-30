import type { Locator, Page } from '@playwright/test'
import type { Lang } from '../../../src/content/nav'

import { expect } from '@playwright/test'

import { aboutHref } from '../../../src/content/nav'
import { AnyPage } from './anyPage'

export type AboutSubPageKind = 'cv' | 'games'

const aboutSubPages: Record<AboutSubPageKind, Record<Lang, string>> = {
    cv: { en: '/en/about/cv/', fi: '/fi/laurista/cv/', sv: '/sv/om-lauri/cv/' },
    games: { en: '/en/about/games/', fi: '/fi/laurista/pelit/', sv: '/sv/om-lauri/spel/' },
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
        // The first link of the body leads back to the about page of the same locale.
        await expect(this.page.locator('main .prose a').first()).toHaveAttribute('href', aboutHref[this.lang])

        for (const [lang, href] of Object.entries(aboutSubPages[this.kind])) {
            await expect(this.page.locator(`head link[rel="alternate"][hreflang="${lang}"]`)).toHaveAttribute(
                'href',
                new RegExp(`${href}$`)
            )
        }

        const breadcrumbs = await this.page.locator('script[type="application/ld+json"]').allTextContents()
        expect(breadcrumbs.join('')).toContain('BreadcrumbList')
        expect(breadcrumbs.join('')).toContain(`https://lavanti.fi${aboutHref[this.lang]}`)

        if (this.kind === 'cv') {
            // The opening plate and the three CV sections; the footer has headings of its own.
            await expect(this.page.locator('main h2')).toHaveCount(4)
        } else {
            await expect(this.page.locator('main a[href^="https://steamcommunity.com/"]')).toHaveCount(1)
        }
    }
}
