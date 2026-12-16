import { describe, expect, it } from 'vitest'

import {
    GOALS_INDEXABLE,
    goalsAllPath,
    goalsFiscalPath,
    goalsHeaderRules,
    goalsHubPath,
    goalsMarkdownPath,
    goalsPdfPath,
    goalsPillarAnchor,
    goalsPillarHomePath,
    goalsSubPath,
    goalsThemeMarkdownPath,
    isGoalsPath,
} from './goalsRoutes'

describe('goalsRoutes', () => {
    it('keeps the section out of search until the flag is flipped on purpose', () => {
        expect(GOALS_INDEXABLE).toBe(false)
    })

    it('builds the localized hub and sub-page paths', () => {
        expect(goalsHubPath('fi')).toBe('/fi/tavoitteet/')
        expect(goalsHubPath('sv')).toBe('/sv/mal/')
        expect(goalsHubPath('en')).toBe('/en/goals/')
        expect(goalsSubPath('fi', 'talous-toimivaksi')).toBe('/fi/tavoitteet/talous-toimivaksi/')
        expect(goalsFiscalPath('fi')).toBe('/fi/tavoitteet/laskelma/')
        expect(goalsFiscalPath('sv')).toBe('/sv/mal/kalkyl/')
        expect(goalsAllPath('fi')).toBe('/fi/tavoitteet/kaikki/')
        expect(goalsAllPath('en')).toBe('/en/goals/full-text/')
    })

    it('builds the file paths', () => {
        expect(goalsMarkdownPath('fi')).toBe('/fi/tavoitteet.md')
        expect(goalsThemeMarkdownPath('sv', 'ett')).toBe('/sv/mal/ett.md')
        expect(goalsPdfPath('en')).toBe('/en/goals.pdf')
    })

    it('names the anchor of a pillar block and its address on the home page', () => {
        expect(goalsPillarAnchor('fi', 2)).toBe('pilari-2')
        expect(goalsPillarAnchor('sv', 1)).toBe('pelare-1')
        expect(goalsPillarHomePath('fi', 1)).toBe('/fi/#pilari-1')
        expect(goalsPillarHomePath('en', 3)).toBe('/en/#pillar-3')
    })

    it('recognises every goals URL and nothing else', () => {
        for (const path of ['/fi/tavoitteet/', '/fi/tavoitteet', '/fi/tavoitteet.md', '/sv/mal/ett/', '/en/goals.pdf'])
            expect(isGoalsPath(path)).toBe(true)
        for (const path of ['/fi/', '/fi/tavoitteetx/', '/en/tavoitteet/', '/sv/malet/', '/fi/blog/1/tavoitteet/'])
            expect(isGoalsPath(path)).toBe(false)
    })

    it('writes a noindex header rule for the pages and both files of each language', () => {
        const rules = goalsHeaderRules(false)

        expect(rules.filter((line) => line.startsWith('/'))).toEqual([
            '/en/goals/*',
            '/en/goals.md',
            '/en/goals.pdf',
            '/fi/tavoitteet/*',
            '/fi/tavoitteet.md',
            '/fi/tavoitteet.pdf',
            '/sv/mal/*',
            '/sv/mal.md',
            '/sv/mal.pdf',
        ])
        expect(rules.filter((line) => line === '  X-Robots-Tag: noindex')).toHaveLength(9)
    })

    it('writes no header rules once the section is indexable', () => {
        expect(goalsHeaderRules(true)).toEqual([])
    })
})
