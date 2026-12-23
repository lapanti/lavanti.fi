import test, { type Page } from '@playwright/test'

import { checkAxe } from './helpers/axe'

/*
 * Donation page (spec: .agents/specs/donate/spec.md). /api/lahjoita is mocked: the run never
 * creates a payment.
 */

const PATHS = ['/fi/lahjoita/', '/sv/donera/', '/en/donate/']

/** Visible page area, with the browser's own bars taken off on phones. */
const SCREENS = [
    { height: 454, name: 'iPhone SE (1st gen)', width: 320 },
    { height: 553, name: 'iPhone SE (3rd gen)', width: 375 },
    { height: 560, name: 'small Android', width: 360 },
    { height: 663, name: 'iPhone 15', width: 390 },
    { height: 331, name: 'phone on its side', width: 844 },
    { height: 954, name: 'iPad', width: 768 },
    { height: 698, name: 'iPad on its side', width: 1024 },
    { height: 600, name: 'small laptop', width: 1280 },
    { height: 900, name: 'desktop', width: 1440 },
]

const mockOnline = (page: Page, enabled = true) =>
    page.route('**/api/lahjoita', (route) => route.fulfill({ json: { enabled } }))

test.describe('Donation page', () => {
    for (const path of PATHS) {
        test(`should fit the amounts and the pay button on the first screen at ${path}`, async ({ page }) => {
            await mockOnline(page)
            for (const { height, name, width } of SCREENS) {
                await page.setViewportSize({ height, width })
                await page.goto(path)
                const pay = page.locator('[data-pay]')
                await test.expect(pay).toBeVisible()
                await page.evaluate(() => document.fonts.ready)
                const box = await pay.boundingBox()
                test.expect(box!.y + box!.height, `${name} ${width}x${height}`).toBeLessThanOrEqual(height)
            }
        })
    }

    test('should have one h1 and no hero', async ({ page }) => {
        await mockOnline(page)
        await page.goto('/fi/lahjoita/')
        await test.expect(page.getByRole('heading', { level: 1 })).toHaveText('Paljonko haluat lahjoittaa?')
        await test.expect(page.locator('main .hero')).toHaveCount(0)
        await test.expect(page.locator('link[rel="preload"][as="image"]')).toHaveCount(0)
    })

    test('should drop the picker and keep the other methods when online payment is off', async ({ page }) => {
        await mockOnline(page, false)
        await page.goto('/fi/lahjoita/')
        await test.expect(page.locator('[data-picker]')).toBeHidden()
        await test.expect(page.locator('#tavat')).toBeVisible()
    })

    test('should have no accessibility violations', async ({ page }) => {
        await mockOnline(page)
        await page.goto('/fi/lahjoita/')
        await test.expect(page.locator('[data-pay]')).toBeVisible()
        await checkAxe(page)
    })
})
