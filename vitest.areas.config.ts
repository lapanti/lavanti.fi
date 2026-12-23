import { defineConfig } from 'vitest/config'

/* eslint-disable import-x/extensions -- Vite's native config loader requires explicit extensions */
import { areaCoverage } from './scripts/ci/coverage-areas.ts'
import vitestConfig from './vitest.config.ts'
/* eslint-enable import-x/extensions */

export default defineConfig(async (env) => {
    const config = await vitestConfig(env)

    // Reuse the full suite, but replace (not merge) the library thresholds and reporters.
    return { ...config, test: { ...config.test, coverage: areaCoverage } }
})
