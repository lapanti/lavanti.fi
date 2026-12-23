import { defineConfig } from '@playwright/test'

const preview = new URL('http://127.0.0.1:49317')

export default defineConfig({
    forbidOnly: !!process.env.CI,
    outputDir: 'test-results/smoke',
    projects: [
        { name: 'firefox', use: { browserName: 'firefox' } },
        { name: 'webkit', use: { browserName: 'webkit' } },
    ],
    testDir: './tests/e2e',
    // The default Chromium projects discover *.spec.ts, not these behavioural checks.
    testMatch: '**/*.smoke.ts',
    use: { baseURL: preview.origin, reducedMotion: 'reduce', trace: 'retain-on-failure' },
    webServer: {
        command: `npm run build && npm run preview -- --host ${preview.hostname} --port ${preview.port}`,
        reuseExistingServer: false,
        timeout: 180_000,
        url: preview.origin,
    },
})
