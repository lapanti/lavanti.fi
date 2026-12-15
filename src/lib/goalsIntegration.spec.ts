import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, describe, expect, it, vi } from 'vitest'

import { goalsHeaders, withGoalsHeaders } from './goalsIntegration'
import { goalsHeaderRules } from './goalsRoutes'

describe('withGoalsHeaders', () => {
    it('appends the rules under a banner', () => {
        const result = withGoalsHeaders('/*\n  X-Frame-Options: DENY\n', [
            '/fi/tavoitteet/*',
            '  X-Robots-Tag: noindex',
            '',
        ])

        expect(result).toBe(
            '/*\n  X-Frame-Options: DENY\n\n# Goals section, kept out of search until GOALS_INDEXABLE is true (src/lib/goalsRoutes.ts)\n/fi/tavoitteet/*\n  X-Robots-Tag: noindex\n'
        )
    })

    it('returns the file unchanged when there are no rules', () => {
        expect(withGoalsHeaders('/*\n  X-Frame-Options: DENY\n', [])).toBe('/*\n  X-Frame-Options: DENY\n')
    })
})

describe('goalsHeaders', () => {
    const dir = mkdtempSync(join(tmpdir(), 'goals-headers-'))
    afterAll(() => rmSync(dir, { force: true, recursive: true }))

    it('appends the noindex rules to the built _headers file', async () => {
        writeFileSync(join(dir, '_headers'), '/*\n  X-Frame-Options: DENY\n')
        const logger = { info: vi.fn() }
        const hook = goalsHeaders().hooks['astro:build:done'] as unknown as (options: {
            dir: URL
            logger: typeof logger
        }) => Promise<void>

        await hook({ dir: pathToFileURL(`${dir}/`), logger })

        const written = readFileSync(join(dir, '_headers'), 'utf8')
        for (const rule of goalsHeaderRules().filter((line) => line.startsWith('/')))
            expect(written).toContain(`${rule}\n  X-Robots-Tag: noindex`)
        expect(written.startsWith('/*\n  X-Frame-Options: DENY\n')).toBe(true)
        expect(logger.info).toHaveBeenCalledWith('appended 9 noindex rules to _headers')
    })
})
