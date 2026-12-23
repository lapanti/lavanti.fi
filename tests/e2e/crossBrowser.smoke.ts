import { expect, test } from '@playwright/test'

import { helsinkiDayStartUtc } from '../../src/lib/publishing'
import { siteToday } from '../../src/lib/siteToday'
import { AboutEnPage } from './pages/aboutEnPage'
import { BlogPostPage } from './pages/blogPostPage'
import { LangSwapPage } from './pages/langSwapPage'

const phone = { height: 844, width: 390 }

// WebKit on macOS uses Option+Tab to include links in the tab order.
const linkTab = (browserName: string) => (browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab')

test.beforeEach(async ({ baseURL, context }) => {
    // Only serve local assets and pages: no analytics, Turnstile or form submissions.
    await context.route('**/*', (route) => {
        const request = route.request()

        return request.method() === 'GET' && new URL(request.url()).origin === baseURL
            ? route.continue()
            : route.abort()
    })
})

test('Tab enters the open mobile menu and Escape returns focus to the button', async ({ browserName, page }) => {
    await page.setViewportSize(phone)
    const about = new AboutEnPage(page)
    await about.goTo()

    await expect(about.mobileNav).toBeHidden()
    await about.navButton.press('Enter')
    await expect(about.mobileNav).toBeVisible()
    await page.keyboard.press(linkTab(browserName))
    await expect(about.mobileNav.getByRole('link').first()).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(about.mobileNav).toBeHidden()
    await expect(about.navButton).toBeFocused()
    await page.keyboard.press(linkTab(browserName))
    await expect(page.locator('main :focus')).toBeVisible()
})

for (const target of ['main', 'footer']) {
    test(`the next Tab after skipping to #${target} lands inside it`, async ({ browserName, page }) => {
        await new AboutEnPage(page).goTo()
        const tab = linkTab(browserName)
        await page.keyboard.press(tab)
        if (target === 'footer') await page.keyboard.press(tab)
        await expect(page.locator(`a[href="#${target}"]`)).toBeFocused()

        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(`/en/about/#${target}`)
        await page.keyboard.press(tab)
        await expect(page.locator(`#${target} :focus`)).toBeVisible()
    })
}

test('language links keep the same page across translated paths', async ({ page }) => {
    const languages = new LangSwapPage(page)
    await languages.goTo('/fi/laurista/')
    await languages.langLinkSv.click()
    await expect(page).toHaveURL('/sv/om-lauri/')
    await languages.langLinkEn.click()
    await expect(page).toHaveURL('/en/about/')
    await expect(languages.langLinkFi).toHaveAttribute('href', '/fi/laurista/')
})

test.describe('Without JavaScript', () => {
    test.use({ javaScriptEnabled: false, viewport: phone })

    test('the mobile menu links to the translated post slug', async ({ page }) => {
        const post = new BlogPostPage(page)
        const languages = new LangSwapPage(page)
        await post.goTo()
        await languages.openMainNavigation()
        await languages.langLinkEn.click()
        await expect(page).toHaveURL('/en/blog/10/sote-is-the-cornerstone-of-the-welfare-society/')
        await expect(languages.langLinkFi).toHaveAttribute('href', post.url)
    })
})

test('volunteer sign-up requires a valid email and consent until intake closes', async ({ page }) => {
    const day = siteToday()
    await page.clock.setFixedTime(new Date(helsinkiDayStartUtc(day)))
    await page.goto('/en/join/')
    if (day >= '2027-07-31') {
        await expect(page.getByText('Volunteer sign-ups are closed.', { exact: true })).toBeVisible()
        await expect(page.locator('form[action="/api/liity"]')).toBeHidden()
        return
    }

    const email = page.getByRole('textbox', { name: 'Email' })
    const consent = page.getByRole('checkbox', { name: /I consent/ })
    const submit = page.getByRole('button', { name: 'Sign up' })
    await page.getByRole('textbox', { name: 'Name' }).fill('Test Volunteer')
    await email.fill('not-an-email')
    await consent.check()
    await expect(submit).toBeDisabled()

    await email.fill('test@example.invalid')
    await expect(submit).toBeEnabled()
    await consent.uncheck()
    await expect(submit).toBeDisabled()
})

test('the donation pay button is on the first screen, upright and on its side', async ({ page }) => {
    await page.route('**/api/lahjoita', (route) => route.fulfill({ json: { enabled: true } }))
    const pay = page.locator('[data-pay]')
    for (const path of ['/fi/lahjoita/', '/sv/donera/', '/en/donate/']) {
        for (const viewport of [
            { height: 454, width: 320 },
            { height: 553, width: 375 },
            { height: 331, width: 844 },
        ]) {
            await page.setViewportSize(viewport)
            await page.goto(path)
            await expect(pay).toBeVisible()
            await page.waitForFunction(() => document.fonts.status === 'loaded')
            const box = (await pay.boundingBox())!
            expect(box.y + box.height, `${path} ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(
                viewport.height
            )
        }
        // On its side: the own amount is beside the preset buttons, level with them.
        const chips = (await page.locator('.chips').boundingBox())!
        const own = (await page.locator('[data-own]').boundingBox())!
        expect(own.x).toBeGreaterThanOrEqual(chips.x + chips.width)
        expect(Math.abs(own.y + own.height - chips.y - chips.height)).toBeLessThanOrEqual(4)
    }
})
