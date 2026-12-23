import { afterEach, describe, expect, it, vi } from 'vitest'

describe.each([
    { ci: undefined, reuse: true },
    { ci: 'true', reuse: false },
])('Playwright target (CI=$ci)', ({ ci, reuse }) => {
    afterEach(() => {
        vi.unstubAllEnvs()
        vi.resetModules()
    })

    async function configFor(url: string | undefined) {
        vi.stubEnv('CI', ci)
        vi.stubEnv('E2E_URL', url)

        return (await import('../playwright.config')).default
    }

    it('uses the deployment without starting a local server', async () => {
        const url = 'https://preview.example.org/'
        const config = await configFor(url)

        expect(config.use?.baseURL).toBe(url)
        expect(config.webServer).toBeUndefined()
    })

    it.each([undefined, ''])('manages the local preview for E2E_URL=%j', async (url) => {
        const config = await configFor(url)

        expect(config.use?.baseURL).toBe('http://localhost:4321')
        expect(config.webServer).toMatchObject({
            command: 'npm run build && npm run preview',
            reuseExistingServer: reuse,
            timeout: 180_000,
            url: config.use?.baseURL,
        })
    })
})
