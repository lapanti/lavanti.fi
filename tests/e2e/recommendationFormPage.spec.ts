import test, { type Page, type Request } from '@playwright/test'

import { jpeg, truncatedJpeg } from '../recommendationPhotos'
import { checkAxe } from './helpers/axe'

/*
 * The /suosittele form (spec: .agents/specs/recommendations/submission-form.md). Behavioural
 * checks only: the page is noindex and Finnish only, so it has no screenshot or aria goldens.
 * The Turnstile script is blocked and submissions go to a fake endpoint.
 */
const photo = { buffer: jpeg, mimeType: 'image/jpeg', name: 'k.jpg' }
const truncated = { ...photo, buffer: truncatedJpeg }

const fillText = async (page: Page) => {
    await page.getByLabel('Nimi').fill('Testi Henkilö')
    await page.locator('#recommendation-title-fi').fill('Toimitusjohtaja')
    await page.locator('#recommendation-text').fill('Lauri on osaava ja aikaansaava ehdokas.')
}

const prepareSubmission = async (page: Page) => {
    const posts: Request[] = []
    await page.route('**/api/suosittele', async (route) => {
        posts.push(route.request())
        await route.fulfill({ status: 204 })
    })
    await page.goto('/fi/suosittele/')
    await fillText(page)
    await page.locator('input[name="consent"]').check()

    return posts
}

/** Hold one real decode result so a submit or file change can happen before it settles. */
const pauseDecode = async (page: Page) => {
    const preview = page.locator('#recommendation-preview')
    await preview.evaluate((image: HTMLImageElement) => {
        const decode = image.decode.bind(image)
        const release = new Promise<void>((resolve) =>
            image.addEventListener('release', () => resolve(), { once: true })
        )
        image.decode = async () => {
            image.decode = decode
            try {
                await decode()
            } finally {
                await release
            }
        }
    })

    return () => preview.dispatchEvent('release')
}

test.describe('Recommendation form page', () => {
    test.beforeEach(async ({ page }) => {
        await page.route('https://challenges.cloudflare.com/**', (route) => route.abort())
    })

    test('should render the form and stay out of search', async ({ page }) => {
        await page.goto('/fi/suosittele/')

        await test.expect(page.getByRole('heading', { level: 1 })).toHaveText('Suosittele Lauria')
        await test.expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
        await test.expect(page.locator('link[rel="canonical"]')).toHaveCount(0)
        const form = page.locator('form#lomake')
        await test.expect(form).toHaveAttribute('action', '/api/suosittele')
        await test.expect(form).toHaveAttribute('enctype', 'multipart/form-data')
        for (const label of ['Nimi', 'Titteli', 'Suositus', 'Kuva itsestäsi']) {
            await test.expect(page.getByLabel(label, { exact: false }).first()).toBeVisible()
        }
    })

    test('should be absent from the sitemap', async ({ request }) => {
        const sitemap = await (await request.get('/sitemap-0.xml')).text()
        test.expect(sitemap).not.toContain('suosittele')
    })

    test('should enable sending once the required fields, photo and consent are given', async ({ page }) => {
        await page.goto('/fi/suosittele/')
        const button = page.getByRole('button', { name: 'Lähetä suositus' })
        await test.expect(button).toHaveAttribute('aria-disabled', 'true')

        await fillText(page)
        await page.locator('#recommendation-photo').setInputFiles(photo)
        await test.expect(page.locator('#recommendation-preview')).toBeVisible()
        await test.expect(page.locator('#recommendation-preview')).toHaveJSProperty('naturalWidth', 3)
        await test.expect(button).toHaveAttribute('aria-disabled', 'true')

        await page.locator('input[name="consent"]').check()
        await test.expect(button).toHaveAttribute('aria-disabled', 'false')
    })

    test('should reject a truncated JPEG and send a readable replacement with the same name', async ({ page }) => {
        const posts = await prepareSubmission(page)
        const input = page.locator('#recommendation-photo')
        const button = page.getByRole('button', { name: 'Lähetä suositus' })
        const alert = page.getByRole('alert')
        await input.setInputFiles(photo)
        await test.expect(button).toHaveAttribute('aria-disabled', 'false')
        await input.setInputFiles(truncated)
        await test.expect(alert).toContainText('Kuvaa ei voitu avata. Valitse toinen kuva')
        await test.expect(input).toBeFocused()
        await test.expect(input).toHaveAttribute('aria-invalid', 'true')
        await test.expect(input).toHaveAccessibleDescription(/Kuvaa ei voitu avata/)
        await test.expect(input).toHaveValue('')
        await test.expect(page.locator('#recommendation-preview')).toBeHidden()
        await test.expect(page.locator('#recommendation-photo-name')).toHaveText('Ei kuvaa valittuna')
        await test.expect(button).toHaveAttribute('aria-disabled', 'true')
        await page.locator('#lomake').evaluate((form: HTMLFormElement) => form.requestSubmit())
        test.expect(posts).toHaveLength(0)

        await input.setInputFiles(photo)
        await test.expect(button).toHaveAttribute('aria-disabled', 'false')
        await test.expect(alert).toBeHidden()
        await test.expect(input).not.toHaveAttribute('aria-invalid')
        await test.expect(input).toHaveAccessibleDescription(/Kasvokuva.*k\.jpg/)
        await button.click()
        await test.expect.poll(() => posts.length).toBe(1)
        test.expect(posts[0].postDataBuffer()?.includes(jpeg)).toBe(true)
    })

    test('should wait for decoding and send only once after an early submit', async ({ page }) => {
        const posts = await prepareSubmission(page)
        const release = await pauseDecode(page)
        await page.locator('#recommendation-photo').setInputFiles(photo)
        await page.locator('#lomake').evaluate((form: HTMLFormElement) => {
            form.requestSubmit()
            form.requestSubmit()
        })
        test.expect(await page.evaluate(() => sessionStorage.getItem('recommendation-form'))).toBeNull()
        test.expect(posts).toHaveLength(0)
        await release()
        await test.expect.poll(() => posts.length).toBe(1)
        test.expect(posts[0].postDataBuffer()?.includes(jpeg)).toBe(true)
    })

    test('should not submit or invalidate a replacement when the previous decode finishes', async ({ page }) => {
        const posts = await prepareSubmission(page)
        const preview = page.locator('#recommendation-preview')
        const input = page.locator('#recommendation-photo')
        const button = page.getByRole('button', { name: 'Lähetä suositus' })
        const release = await pauseDecode(page)
        await input.setInputFiles(truncated)
        await test.expect(button).toHaveAttribute('aria-disabled', 'true')
        await test.expect(preview).toBeHidden()
        await page.locator('#lomake').evaluate((form: HTMLFormElement) => form.requestSubmit())
        await input.setInputFiles(photo)
        await test.expect(preview).toBeVisible()
        await release()
        await test.expect(button).toHaveAttribute('aria-disabled', 'false')
        await test.expect(preview).toHaveJSProperty('naturalWidth', 3)
        await test.expect(page.getByRole('alert')).toBeHidden()
        test.expect(posts).toHaveLength(0)
        test.expect(await page.evaluate(() => sessionStorage.getItem('recommendation-form'))).toBeNull()
    })

    test('should show the error a rejected post sends back', async ({ page }) => {
        await page.goto('/fi/suosittele/?virhe=photo#lomake')

        await test.expect(page.getByRole('alert')).toContainText('Valitse kuva uudelleen')
        await test.expect(page.locator('#recommendation-photo')).toHaveAttribute('aria-invalid', 'true')
    })

    test('should pass accessibility test', async ({ page }) => {
        await page.goto('/fi/suosittele/')

        await checkAxe(page)
    })

    test('should pass accessibility test with a name validation error', async ({ page }) => {
        await page.goto('/fi/suosittele/?virhe=name#lomake')
        await test.expect(page.getByRole('alert')).toBeVisible()
        await test.expect(page.getByLabel('Nimi')).toHaveAttribute('aria-invalid', 'true')

        await checkAxe(page)
    })

    test.describe('without JavaScript', () => {
        test.use({ javaScriptEnabled: false })

        test('should still submit the native multipart form', async ({ page }) => {
            const posts = await prepareSubmission(page)
            await page.locator('#recommendation-photo').setInputFiles(photo)
            await page.getByRole('button', { name: 'Lähetä suositus' }).click()
            await test.expect.poll(() => posts.length).toBe(1)
            test.expect(posts[0].headers()['content-type']).toContain('multipart/form-data')
            test.expect(posts[0].postDataBuffer()?.includes(jpeg)).toBe(true)
        })
    })
})
