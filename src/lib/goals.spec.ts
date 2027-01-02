import type { CollectionEntry } from 'astro:content'

import { describe, expect, it } from 'vitest'

import { goalsUnits, goalThemeUnit, goalUnit, themeUnit } from '../../tests/goalsFixtures'
import {
    assertGoalsStructure,
    buildGoalsSite,
    buildGoalsSites,
    foldSections,
    goalsAiLinks,
    goalsAlternates,
    goalsBands,
    goalsGoalPage,
    goalsGoalPath,
    goalsLanguageLinks,
    goalsLlmsLinks,
    goalsOgCards,
    goalSourceId,
    goalsPageHead,
    goalsPagePath,
    goalsPages,
    goalsPageTitle,
    goalsThemeLinks,
    type GoalsUnit,
    linkFootnotes,
    RESERVED_GOALS_SLUGS,
    shiftHeadings,
    splitFiscalSummary,
    toGoalsUnit,
    withRelatedPosts,
    wrapTables,
} from './goals'

describe('withRelatedPosts', () => {
    const posts = [
        { id: 7, lang: 'fi' as const, title: 'Seitsemäs', url: '/fi/blog/7/seitsemas/' },
        { id: 3, lang: 'fi' as const, title: 'Kolmas', url: '/fi/blog/3/kolmas/' },
        { id: 3, lang: 'sv' as const, title: 'Tredje', url: '/sv/blog/3/tredje/' },
    ]
    const related = (lang: 'fi' | 'sv', relatedPosts: number[]) =>
        withRelatedPosts([{ ...goalUnit('goal-a', 'one', 1, lang), relatedPosts }], posts)[0].related

    it('resolves the ids to the posts of the unit’s language, in the order given', () => {
        expect(related('fi', [3, 7])).toEqual([
            { href: '/fi/blog/3/kolmas/', title: 'Kolmas' },
            { href: '/fi/blog/7/seitsemas/', title: 'Seitsemäs' },
        ])
    })

    it('leaves out a post that is not published in that language', () => {
        expect(related('sv', [7, 3])).toEqual([{ href: '/sv/blog/3/tredje/', title: 'Tredje' }])
        expect(related('fi', [99])).toEqual([])
    })
})

describe('toGoalsUnit', () => {
    it('flattens an entry into its data, Markdown source and rendered HTML', () => {
        const entry = {
            body: 'Text.',
            data: { kind: 'fiscal', title: 'T' },
            rendered: { html: '<p>Text.</p>' },
        } as unknown as CollectionEntry<'goals'>

        expect(toGoalsUnit(entry)).toMatchObject({ body: 'Text.', html: '<p>Text.</p>', kind: 'fiscal', title: 'T' })
    })

    it('falls back to empty strings for an entry without a body', () => {
        const entry = { data: { kind: 'fiscal' } } as unknown as CollectionEntry<'goals'>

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

    it('keeps a theme whose own file is translated, with the goals that are', () => {
        const withoutOneGoal = goalsUnits().filter((unit) => !(unit.lang === 'sv' && unit.unit === 'goal-b'))

        expect(sv.themes.map((theme) => theme.id)).toEqual(['one'])
        expect(buildGoalsSite(withoutOneGoal, 'sv').themes[0].goals.map((goal) => goal.unit)).toEqual(['goal-a'])
    })

    it('reports the latest updatedDate of the language', () => {
        expect(fi.updatedDate).toBe('2026-12-10')
        expect(sv.updatedDate).toBeUndefined()
    })
})

describe('tiers', () => {
    const sites = buildGoalsSites(goalsUnits())

    it('cuts the themes into bands wherever the tier changes, whatever their number', () => {
        const themes = [
            { ...themeUnit('ground', 1), linkLine: 'Kaikki muu edellyttää tätä.', pillar: null, tier: 'foundation' },
            themeUnit('first', 2),
            { ...themeUnit('second', 3), pillar: 2 },
            goalThemeUnit('aim', 4),
        ] as GoalsUnit[]
        const bands = goalsBands(buildGoalsSite(themes, 'fi').themes)

        expect(bands.map((band) => [band.tier, band.themes.map((theme) => theme.id)])).toEqual([
            ['foundation', ['ground']],
            ['pillar', ['first', 'second']],
            ['goal', ['aim']],
        ])
        expect(goalsBands([])).toEqual([])
    })

    it('links every AI goal to its anchor on its theme page, in page order', () => {
        expect(goalsAiLinks(sites.fi)).toEqual([
            { href: '/fi/tavoitteet/yksi/#goal-b', title: 'Title of goal-b' },
            { href: '/fi/tavoitteet/two/#goal-c', title: 'Title of goal-c' },
        ])
        expect(goalsAiLinks(sites.en)).toEqual([])
    })

    it('finds the theme of a pillar or of the goal tier with its goals as links', () => {
        expect(goalsThemeLinks(sites.fi, 'pillar', 1)).toEqual({
            goals: [
                { href: '/fi/tavoitteet/yksi/#goal-a', title: 'Title of goal-a' },
                { href: '/fi/tavoitteet/yksi/#goal-b', title: 'Title of goal-b' },
            ],
            href: '/fi/tavoitteet/yksi/',
            title: 'Title of one',
        })
        expect(goalsThemeLinks(sites.fi, 'goal')).toMatchObject({ href: '/fi/tavoitteet/two/' })
    })

    it('finds no theme for a pillar or a language that has no such page', () => {
        expect(goalsThemeLinks(sites.fi, 'pillar', 2)).toBeUndefined()
        expect(goalsThemeLinks(sites.fi, 'foundation')).toBeUndefined()
        expect(goalsThemeLinks(sites.sv, 'goal')).toBeUndefined()
        expect(goalsThemeLinks(sites.en, 'pillar', 1)).toBeUndefined()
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
            { id: 'goal-a', kind: 'goal' },
            { id: 'goal-b', kind: 'goal' },
            { id: 'goal-c', kind: 'goal' },
        ])
        expect(goalsPages(sites.sv)).toEqual([
            { id: 'one', kind: 'theme' },
            { id: 'goal-a', kind: 'goal' },
            { id: 'goal-b', kind: 'goal' },
        ])
        expect(goalsPages(sites.en)).toEqual([])
    })

    it('resolves the path of each page kind', () => {
        expect(goalsPagePath(sites.fi, { kind: 'hub' })).toBe('/fi/tavoitteet/')
        expect(goalsPagePath(sites.fi, { kind: 'all' })).toBe('/fi/tavoitteet/kaikki/')
        expect(goalsPagePath(sites.fi, { kind: 'fiscal' })).toBe('/fi/tavoitteet/laskelma/')
        expect(goalsPagePath(sites.sv, { kind: 'hub' })).toBeUndefined()
        expect(goalsPagePath(sites.sv, { kind: 'fiscal' })).toBeUndefined()
        expect(goalsPagePath(sites.sv, { id: 'two', kind: 'theme' })).toBeUndefined()
        expect(goalsPagePath(sites.fi, { id: 'goal-c', kind: 'goal' })).toBe('/fi/tavoitteet/goal-c/')
        expect(goalsPagePath(sites.sv, { id: 'goal-c', kind: 'goal' })).toBeUndefined()
    })

    it('takes the slug of a goal page from the frontmatter and falls back to the unit id', () => {
        expect(goalsGoalPath(goalUnit('goal-a', 'one', 1))).toBe('/fi/tavoitteet/goal-a/')
        expect(goalsGoalPath({ ...goalUnit('goal-a', 'one', 1, 'sv'), slug: 'mal-a' })).toBe('/sv/mal/mal-a/')
    })

    it('gives a goal page its theme and the other goals of that theme', () => {
        expect(goalsGoalPage(sites.fi, 'goal-a')).toMatchObject({
            goal: { unit: 'goal-a' },
            others: [{ href: '/fi/tavoitteet/goal-b/', title: 'Title of goal-b' }],
            theme: { href: '/fi/tavoitteet/yksi/', title: 'Title of one' },
        })
        expect(goalsGoalPage(sites.fi, 'goal-c')?.others).toEqual([])
        expect(goalsGoalPage(sites.sv, 'goal-c')).toBeUndefined()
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
        expect(goalsPageTitle(sites.fi, { id: 'goal-a', kind: 'goal' })).toBe('Title of goal-a')
        expect(goalsPageTitle(sites.sv, { id: 'goal-c', kind: 'goal' })).toBe('')
    })

    it('emits OG cards and llms.txt links only once the section is indexable', () => {
        expect(goalsOgCards(sites)).toEqual([])
        expect(goalsLlmsLinks(sites)).toEqual([])

        const cards = goalsOgCards(sites, true)
        expect(cards).toHaveLength(11)
        expect(cards[0]).toEqual({
            emphasis: 'Teknologiaa omilla ehdoillamme',
            lang: 'fi',
            slug: 'fi/tavoitteet',
            title: 'Title of the-hub',
        })
        expect(cards.at(-1)).toMatchObject({ lang: 'sv', slug: 'sv/mal/goal-b', title: 'Title of goal-b' })

        expect(goalsLlmsLinks(sites, true).map((link) => link.url)).toEqual([
            '/fi/tavoitteet/',
            '/fi/tavoitteet/yksi/',
            '/fi/tavoitteet/two/',
            '/fi/tavoitteet/goal-a/',
            '/fi/tavoitteet/goal-b/',
            '/fi/tavoitteet/goal-c/',
            '/fi/tavoitteet/laskelma/',
            '/sv/mal/ett/',
            '/sv/mal/goal-a/',
            '/sv/mal/goal-b/',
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
            themeUnit('three', 3, 'fi', RESERVED_GOALS_SLUGS.fi[0]),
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

    describe('splitFiscalSummary', () => {
        const table =
            '<table><thead><tr><th>Yhteenveto</th><th>mrd € vuodessa</th></tr></thead><tbody>' +
            '<tr><td>Menoleikkaukset</td><td>6,53</td></tr><tr><td>Menolisäykset</td><td>−4,11</td></tr>' +
            '<tr><td><strong>Julkinen talous vahvistuu</strong></td><td><strong>2,42</strong></td></tr></tbody></table>'

        it('lifts the opening table out as rows and keeps the body on both sides of it', () => {
            expect(splitFiscalSummary(`<p>Lede.</p>${table}<p>After.</p><h2>Rows</h2>`)).toEqual({
                lead: '<p>Lede.</p>',
                rest: '<p>After.</p><h2>Rows</h2>',
                rows: [
                    { label: 'Menoleikkaukset', text: '6,53', total: false, value: 6.53 },
                    { label: 'Menolisäykset', text: '−4,11', total: false, value: -4.11 },
                    { label: 'Julkinen talous vahvistuu', text: '2,42', total: true, value: 2.42 },
                ],
                unit: 'mrd € vuodessa',
            })
        })

        it('leaves the body alone without a table ahead of the first section', () => {
            expect(splitFiscalSummary('<p>Lede.</p>')).toBeUndefined()
            expect(splitFiscalSummary(`<p>Lede.</p><h2>Rows</h2>${table}`)).toBeUndefined()
        })

        it('leaves the body alone when an amount does not parse or the table has no rows', () => {
            expect(splitFiscalSummary(table.replace('6,53', 'noin kuusi'))).toBeUndefined()
            expect(splitFiscalSummary('<table><thead><tr><th>A</th></tr></thead></table>')).toBeUndefined()
        })
    })

    describe('foldSections', () => {
        it('folds each section under its heading and keeps what comes before the first one', () => {
            expect(foldSections('<p>Lede.</p><h2 id="a">A</h2><p>One.</p><h2>B</h2><p>Two.</p>')).toBe(
                '<p>Lede.</p>' +
                    '<details class="goal-fold"><summary><h2 id="a">A</h2></summary><p>One.</p></details>' +
                    '<details class="goal-fold"><summary><h2>B</h2></summary><p>Two.</p></details>'
            )
        })

        it('shows the header amount of a table that opens the section', () => {
            const rows =
                '<table><thead><tr><th>Leikkaukset</th><th style="text-align:right">6,53</th></tr></thead></table>'

            expect(foldSections(`<h2>Leikkaukset</h2>\n${rows}`)).toBe(
                `<details class="goal-fold"><summary><h2>Leikkaukset</h2><span class="goal-fold-total">6,53</span></summary>\n${rows}</details>`
            )
        })

        it('returns a body without sections unchanged', () => {
            expect(foldSections('<p>Lede.</p>')).toBe('<p>Lede.</p>')
        })
    })

    it('wraps a table in a focusable, labelled scroll region', () => {
        expect(wrapTables('<table><tr><td>1</td></tr></table>', 'Laskelma')).toBe(
            '<div class="table-scroll" role="region" aria-label="Laskelma" tabindex="0"><table><tr><td>1</td></tr></table></div>'
        )
    })
})
