import test from '@playwright/test'

import { adoptionContent } from '../../src/content/signAdoption'
import { volunteerContent } from '../../src/content/volunteer'
import { helsinkiDateOf } from '../../src/lib/publishing'
import { siteToday } from '../../src/lib/siteToday'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(async ({ baseURL, page }) => {
    const origin = new URL(baseURL!).origin
    await page.route('**/*', (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort()

        return route.continue()
    })
})

for (const { cutoff, pages } of [
    {
        cutoff: '2027-07-30T21:00:00Z',
        pages: [
            ['/fi/liity/', volunteerContent.fi.errors.suljettu],
            ['/sv/bli-med/', volunteerContent.sv.errors.suljettu],
            ['/en/join/', volunteerContent.en.errors.suljettu],
        ],
    },
    {
        cutoff: '2027-08-29T21:00:00Z',
        pages: [
            ['/fi/adoptoi/', adoptionContent.fi.form.errors.suljettu],
            ['/sv/adoptera/', adoptionContent.sv.form.errors.suljettu],
            ['/en/adopt/', adoptionContent.en.form.errors.suljettu],
        ],
    },
]) {
    const [[firstPath]] = pages
    test(`closes ${firstPath} at Helsinki midnight in open tabs and on subsequent visits`, async ({ page }) => {
        const midnight = Date.parse(cutoff)
        await page.clock.install({ time: midnight - 60_000 })
        await page.clock.pauseAt(midnight - 1)
        await page.goto(firstPath)
        if (siteToday() < helsinkiDateOf(new Date(midnight))) {
            await test.expect(page.locator('#lomake')).toBeVisible()
            await test.expect(page.locator('#suljettu')).toBeHidden()
        } else {
            // A post-deadline build stays closed even when the browser clock is behind.
            await test.expect(page.locator('#lomake')).toBeHidden()
        }
        await page.clock.runFor(1)

        for (const [path, message] of pages) {
            if (path !== firstPath) await page.goto(path)
            await test.expect(page.locator('#suljettu')).toBeVisible()
            await test.expect(page.locator('#suljettu')).toHaveText(message)
            await test.expect(page.locator('#lomake')).toBeHidden()
        }
    })
}

test.describe('plain post redirects', () => {
    test.use({ javaScriptEnabled: false })

    test('shows the closed notice instead of a retry even on a pre-deadline build', async ({ page }) => {
        for (const [path, day] of [
            ['/sv/bli-med/', '2027-07-31'],
            ['/en/adopt/', '2027-08-30'],
        ]) {
            await page.goto(path)
            await test.expect(page.locator('#suljettu')).toBeVisible({ visible: siteToday() >= day })
            await page.goto(`${path}?virhe=suljettu#suljettu`)
            await test.expect(page.locator('#suljettu')).toBeVisible()
            await test.expect(page.locator('#lomake')).toBeHidden()
        }
    })
})

test('honours a closed JSON response even when the browser clock is behind', async ({ page }) => {
    // Only a stale build can submit to a closed server. The tests above cover already-closed builds.
    test.skip(siteToday() >= '2027-08-30', 'Requires a build that still offers the form')
    await page.clock.setFixedTime(new Date('2027-08-29T20:59:00Z'))
    await page.route('**/api/adoptoi', (route) => route.fulfill({ json: { error: 'suljettu' }, status: 410 }))
    await page.goto('/fi/adoptoi/')
    await page.getByLabel('En halua nimeäni kylttiin').check()
    await page.getByRole('textbox', { name: 'Sähköposti' }).fill('test@example.org')
    await page.locator('#lomake button[type="submit"]').click()
    await test.expect(page.locator('#suljettu')).toBeVisible()
    await test.expect(page.locator('#lomake')).toBeHidden()
})
