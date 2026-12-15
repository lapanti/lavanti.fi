import type { LoaderContext } from 'astro/loaders'

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import { goalFileRef, goalsLoader } from './goalsLoader'

describe('goalFileRef', () => {
    it('reads the unit id and the language from the file path', () => {
        expect(goalFileRef('/repo/src/content/goals/talous-toimivaksi/fi.md')).toEqual({
            lang: 'fi',
            unit: 'talous-toimivaksi',
        })
        expect(goalFileRef('src/content/goals/the-hub/sv.md')).toEqual({ lang: 'sv', unit: 'the-hub' })
    })
})

describe('goalsLoader', () => {
    const root = mkdtempSync(join(tmpdir(), 'goals-loader-'))
    afterAll(() => rmSync(root, { force: true, recursive: true }))

    it('carries the name it is given', () => {
        expect(goalsLoader({ base: root, name: 'goals-loader' }).name).toBe('goals-loader')
    })

    it('merges meta.json and the path into each file’s frontmatter before validation', async () => {
        mkdirSync(join(root, 'first-goal'))
        writeFileSync(
            join(root, 'first-goal', 'meta.json'),
            JSON.stringify({ anchor: 'first', kind: 'goal', title: 'Meta' })
        )

        const loader = goalsLoader({ base: root, name: 'goals-loader' })
        const context = {
            parseData: async ({ data }: { data: Record<string, unknown> }) => data,
        } as unknown as LoaderContext
        /* The wrapped glob() loader needs a full Astro context; the parseData wrapper is installed before it runs. */
        await loader.load(context).catch(() => undefined)

        const data = await context.parseData({
            data: { title: 'From frontmatter' },
            filePath: join(root, 'first-goal', 'fi.md'),
            id: 'first-goal/fi',
        })
        const passthrough = await context.parseData({ data: { title: 'No file' }, id: 'none' })

        expect(data).toEqual({
            anchor: 'first',
            kind: 'goal',
            lang: 'fi',
            title: 'From frontmatter',
            unit: 'first-goal',
        })
        expect(passthrough).toEqual({ title: 'No file' })
    })
})
