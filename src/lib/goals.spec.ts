import type { CollectionEntry } from 'astro:content'

import { describe, expect, it } from 'vitest'

import { goalsUnits, goalUnit, themeUnit } from '../../tests/goalsFixtures'
import {
    assertGoalsStructure,
    buildGoalsSite,
    buildGoalsSites,
    goalsAlternates,
    goalsLanguageLinks,
    goalsLlmsLinks,
    goalsOgCards,
    goalSourceId,
    goalsPageHead,
    goalsPagePath,
    goalsPages,
    goalsPageTitle,
    linkFootnotes,
    RESERVED_THEME_SLUGS,
    shiftHeadings,
    toGoalsUnit,
    wrapTables,
} from './goals'

describe('toGoalsUnit', () => {
    it('flattens an entry into its data, Markdown source and rendered HTML', () => {
        const entry = {
            body: 'Text.',
            data: { kind: 'story', title: 'T' },
            rendered: { html: '<p>Text.</p>' },
        } as unknown as CollectionEntry<'goals'>

        expect(toGoalsUnit(entry)).toMatchObject({ body: 'Text.', html: '<p>Text.</p>', kind: 'story', title: 'T' })
    })

    it('falls back to empty strings for an entry without a body', () => {
        const entry = { data: { kind: 'story' } } as unknown as CollectionEntry<'goals'>

        expect(toGoalsUnit(entry)).toMatchObject({ body: '', html: '' })
    })
})

describe('buildGoalsSite', () => {
    const fi = buildGoalsSite(goalsUnits(), 'fi')
    const sv = buildGoalsSite(goalsUnits(), 'sv')

    it('orders themes and their goals by `order`, whatever the file order', () => {
        expect(fi.themes.map((theme) => theme.id)).toEqual(['one', 'two'])
        expect(fi.themes[0].goals.map((goal) => goal.unit)).toEqual(['goal-a', 'goal-b'])
    })

    it('takes the theme slug from the frontmatter and falls back to the unit id', () => {
        expect(fi.themes.map((theme) => theme.path)).toEqual(['/fi/tavoitteet/yksi/', '/fi/tavoitteet/two/'])
        expect(sv.themes[0].path).toBe('/sv/mal/ett/')
    })

    it('is complete only when every unit exists in the language', () => {
        expect(fi.complete).toBe(true)
        expect(sv.complete).toBe(false)
        expect(buildGoalsSite(goalsUnits(), 'en')).toMatchObject({ complete: false, themes: [] })
    })

    it('keeps a theme only when its own file and all its goals are translated', () => {
        const withoutOneGoal = goalsUnits().filter((unit) => !(unit.lang === 'sv' && unit.unit === 'goal-b'))

        expect(sv.themes.map((theme) => theme.id)).toEqual(['one'])
        expect(buildGoalsSite(withoutOneGoal, 'sv').themes).toEqual([])
    })

    it('numbers themes among all themes, translated or not', () => {
        const svTwo = [...goalsUnits(), themeUnit('two', 2, 'sv'), goalUnit('goal-c', 'two', 1, 'sv')].filter(
            (unit) => !(unit.lang === 'sv' && unit.theme === 'one')
        )
        const site = buildGoalsSite(svTwo, 'sv')

        expect(site.themes.map((theme) => theme.n)).toEqual([2])
        expect(site.themeTotal).toBe(2)
    })

    it('reports the latest updatedDate of the language', () => {
        expect(fi.updatedDate).toBe('2026-12-10')
        expect(sv.updatedDate).toBeUndefined()
    })
})

describe('pages and alternates', () => {
    const sites = buildGoalsSites(goalsUnits())

    it('lists every page a language builds', () => {
        expect(goalsPages(sites.fi)).toEqual([
            { kind: 'hub' },
            { kind: 'all' },
            { kind: 'fiscal' },
            { id: 'one', kind: 'theme' },
            { id: 'two', kind: 'theme' },
        ])
        expect(goalsPages(sites.sv)).toEqual([{ id: 'one', kind: 'theme' }])
        expect(goalsPages(sites.en)).toEqual([])
    })

    it('resolves the path of each page kind', () => {
        expect(goalsPagePath(sites.fi, { kind: 'hub' })).toBe('/fi/tavoitteet/')
        expect(goalsPagePath(sites.fi, { kind: 'all' })).toBe('/fi/tavoitteet/kaikki/')
        expect(goalsPagePath(sites.fi, { kind: 'fiscal' })).toBe('/fi/tavoitteet/laskelma/')
        expect(goalsPagePath(sites.sv, { kind: 'hub' })).toBeUndefined()
        expect(goalsPagePath(sites.sv, { kind: 'fiscal' })).toBeUndefined()
        expect(goalsPagePath(sites.sv, { id: 'two', kind: 'theme' })).toBeUndefined()
    })

    it('lists only the languages a page exists in as alternates', () => {
        expect(goalsAlternates(sites, { id: 'one', kind: 'theme' })).toEqual({
            fi: '/fi/tavoitteet/yksi/',
            sv: '/sv/mal/ett/',
        })
        expect(goalsAlternates(sites, { kind: 'hub' })).toEqual({ fi: '/fi/tavoitteet/' })
    })

    it('points a missing language at its front page in the header links', () => {
        expect(goalsLanguageLinks({ fi: '/fi/tavoitteet/' })).toEqual({ en: '/en/', fi: '/fi/tavoitteet/', sv: '/sv/' })
    })

    it('builds the layout props of a page', () => {
        expect(goalsPageHead(sites, 'sv', { id: 'one', kind: 'theme' })).toEqual({
            hreflangLangs: ['fi', 'sv'],
            langAlternates: { en: '/en/', fi: '/fi/tavoitteet/yksi/', sv: '/sv/mal/ett/' },
            noindex: true,
            slug: 'sv/mal/ett',
        })
        expect(goalsPageHead(sites, 'fi', { kind: 'hub' }, true).noindex).toBe(false)
        expect(() => goalsPageHead(sites, 'sv', { kind: 'hub' })).toThrow('no hub page in sv')
    })

    it('titles each page kind', () => {
        expect(goalsPageTitle(sites.fi, { id: 'one', kind: 'theme' })).toBe('Title of one')
        expect(goalsPageTitle(sites.fi, { kind: 'fiscal' })).toBe('Title of the-fiscal')
        expect(goalsPageTitle(sites.fi, { kind: 'all' })).toBe('Title of the-hub')
        expect(goalsPageTitle(sites.sv, { kind: 'hub' })).toBe('')
        expect(goalsPageTitle(sites.sv, { kind: 'fiscal' })).toBe('')
        expect(goalsPageTitle(sites.sv, { id: 'two', kind: 'theme' })).toBe('')
    })

    it('emits OG cards and llms.txt links only once the section is indexable', () => {
        expect(goalsOgCards(sites)).toEqual([])
        expect(goalsLlmsLinks(sites)).toEqual([])

        const cards = goalsOgCards(sites, true)
        expect(cards).toHaveLength(6)
        expect(cards[0]).toEqual({
            emphasis: 'Teknologiaa omilla ehdoillamme',
            lang: 'fi',
            slug: 'fi/tavoitteet',
            title: 'Title of the-hub',
        })
        expect(cards.at(-1)).toMatchObject({ lang: 'sv', slug: 'sv/mal/ett' })

        expect(goalsLlmsLinks(sites, true).map((link) => link.url)).toEqual([
            '/fi/tavoitteet/',
            '/fi/tavoitteet/yksi/',
            '/fi/tavoitteet/two/',
            '/fi/tavoitteet/laskelma/',
            '/sv/mal/ett/',
        ])
    })
})

describe('assertGoalsStructure', () => {
    it('accepts a coherent collection', () => {
        expect(() => assertGoalsStructure(goalsUnits())).not.toThrow()
    })

    it('throws with every problem listed', () => {
        const units = [
            ...goalsUnits(),
            themeUnit('three', 3, 'fi', RESERVED_THEME_SLUGS.fi[0]),
            goalUnit('lost', 'none', 1),
        ]

        expect(() => assertGoalsStructure(units)).toThrow(/theme "none" matches no unit[\s\S]*slug "kaikki" is taken/)
    })
})

describe('HTML helpers', () => {
    it('links footnote markers to the goal’s numbered source', () => {
        expect(linkFootnotes('<p>Fact.[^2]</p>', 'my-goal', 'Lähde')).toBe(
            '<p>Fact.<sup class="goal-ref"><a href="#my-goal-source-2" aria-label="Lähde 2">2</a></sup></p>'
        )
        expect(goalSourceId('my-goal', 2)).toBe('my-goal-source-2')
    })

    it('shifts headings down and caps them at h6', () => {
        expect(shiftHeadings('<h2 id="a">A</h2><h6>B</h6>', 1)).toBe('<h3 id="a">A</h3><h6>B</h6>')
        expect(shiftHeadings('<h2>A</h2>', 0)).toBe('<h2>A</h2>')
    })

    it('wraps a table in a focusable, labelled scroll region', () => {
        expect(wrapTables('<table><tr><td>1</td></tr></table>', 'Laskelma')).toBe(
            '<div class="table-scroll" role="region" aria-label="Laskelma" tabindex="0"><table><tr><td>1</td></tr></table></div>'
        )
    })
})
