import type { AstroIntegration } from 'astro'

import { readFile, writeFile } from 'node:fs/promises'

import { goalsHeaderRules } from './goalsRoutes'

const BANNER = '# Goals section, kept out of search until GOALS_INDEXABLE is true (src/lib/goalsRoutes.ts)'

/**
 * `_headers` with the goals rules appended. The rules go last: Cloudflare Pages merges
 * every matching rule, so their place in the file does not change what a path receives.
 */
export const withGoalsHeaders = (headers: string, rules: string[]): string =>
    rules.length === 0 ? headers : `${headers.trimEnd()}\n\n${BANNER}\n${rules.join('\n').trimEnd()}\n`

/**
 * Astro integration that appends the goals `X-Robots-Tag: noindex` rules to
 * `dist/_headers` after the build (public/_headers is copied there as is). The `.md` and
 * `.pdf` files cannot carry a robots meta tag, so the header is their only signal. Writes
 * nothing once GOALS_INDEXABLE is true.
 */
export const goalsHeaders = (): AstroIntegration => ({
    hooks: {
        'astro:build:done': async ({ dir, logger }) => {
            const rules = goalsHeaderRules()
            if (rules.length === 0) return
            const file = new URL('_headers', dir)

            await writeFile(file, withGoalsHeaders(await readFile(file, 'utf8'), rules))
            logger.info(`appended ${rules.filter((line) => line.startsWith('/')).length} noindex rules to _headers`)
        },
    },
    name: 'goals-headers',
})
