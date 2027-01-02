import { describe, expect, it } from 'vitest'

import {
    countWords,
    editorialProblems,
    footnoteMarkers,
    fragmentIds,
    plainText,
    type RuleUnit,
    structureProblems,
} from './goalsRules'

const words = (count: number, word = 'sana'): string => Array.from({ length: count }, () => word).join(' ')

const goal = (overrides: Partial<RuleUnit> = {}): RuleUnit => ({
    aliases: ['old-anchor'],
    anchor: 'goal-a',
    body: `Luku on 42 prosenttia.[^1] ${words(80)}`,
    commitments: [
        { id: 'goal-a-1', text: words(12) },
        { id: 'goal-a-2', text: words(12) },
    ],
    kind: 'goal',
    lang: 'fi',
    order: 1,
    price: words(12),
    proof: words(12),
    sources: [{ n: 1 }],
    summary: words(20),
    theme: 'theme-a',
    title: 'Tavoite on kokonainen virke',
    unit: 'goal-a',
    ...overrides,
})

/** A theme of tier `goal`. */
const theme = (overrides: Partial<RuleUnit> = {}): RuleUnit => ({
    anchor: 'theme-a',
    body: '',
    kind: 'theme',
    lang: 'fi',
    order: 1,
    standLine: words(10),
    theme: 'theme-a',
    tier: 'goal',
    title: 'Teema',
    unit: 'theme-a',
    ...overrides,
})

/** A theme of tier `pillar`, pillar 1. */
const linked = (overrides: Partial<RuleUnit> = {}): RuleUnit =>
    theme({
        anchor: 'theme-b',
        order: 2,
        pillar: 1,
        theme: 'theme-b',
        tier: 'pillar',
        unit: 'theme-b',
        ...overrides,
    })

const page = (kind: string, overrides: Partial<RuleUnit> = {}): RuleUnit => ({
    anchor: kind,
    body: `${words(20)}\n\n## Otsikko\n\n${words(20)}`,
    description: 'x'.repeat(140),
    kind,
    lang: 'fi',
    order: 1,
    title: 'Sivu',
    unit: `the-${kind}`,
    ...overrides,
})

describe('text helpers', () => {
    it('reduces Markdown to its prose', () => {
        expect(plainText('A **bold** [link](https://example.com) claim.[^1]').replace(/\s+/g, ' ')).toBe(
            'A bold link claim.'
        )
    })

    it('counts words without footnotes, link targets or table rules', () => {
        expect(countWords('Yksi kaksi[^1] [kolme](https://example.com/a-b)')).toBe(3)
        expect(countWords('| A | B |\n| --- | ---: |\n| 1 | 2 |')).toBe(4)
    })

    it('lists the footnote numbers a body cites once each', () => {
        expect(footnoteMarkers('A[^2] b[^1] c[^2]')).toEqual([2, 1])
    })

    it('collects every fragment id of a unit', () => {
        expect(fragmentIds(goal())).toEqual(['goal-a', 'old-anchor', 'goal-a-1', 'goal-a-2'])
    })
})

describe('structureProblems', () => {
    const valid = [theme(), goal(), page('hub'), page('fiscal')]

    it('accepts a coherent collection', () => {
        expect(structureProblems(valid, { fi: ['kaikki', 'laskelma'] })).toEqual([])
    })

    it('requires a Finnish file for every unit', () => {
        expect(structureProblems([...valid, theme({ lang: 'sv', theme: 'theme-b', unit: 'theme-b' })])).toContain(
            'theme-b: no fi.md. Finnish is written first, so every unit needs it'
        )
    })

    it('rejects two units of a singleton kind', () => {
        const problems = structureProblems([...valid, page('hub', { anchor: 'hub-2', unit: 'second-hub' })])

        expect(problems).toContain('fi: 2 units of kind "hub" (the-hub/fi.md, second-hub/fi.md)')
    })

    it('rejects a goal whose theme does not exist', () => {
        const problems = structureProblems([...valid, goal({ anchor: 'x', commitments: [], theme: 'nope', unit: 'x' })])

        expect(problems).toContain('x/fi.md: theme "nope" matches no unit of kind "theme"')
    })

    it('rejects duplicate theme ids, slugs, orders and fragment ids', () => {
        const problems = structureProblems([
            ...valid,
            theme({ anchor: 'theme-a2', unit: 'theme-a2' }),
            goal({ unit: 'goal-a-copy' }),
        ])

        expect(problems).toContain('fi: theme id "theme-a" is used by several themes')
        expect(problems).toContain('fi: order 1 is used twice among themes')
        expect(problems).toContain('fi: order 1 is used twice in theme "theme-a"')
        expect(problems).toContain('fi: fragment id "goal-a" (anchor, alias or commitment id) is used twice')
        expect(
            structureProblems([...valid, goal({ anchor: 'g2', commitments: [], order: 2, slug: 'goal-a', unit: 'g2' })])
        ).toContain('fi: goal slug "goal-a" is used twice')
        expect(structureProblems([theme(), goal({ slug: 'kaikki' })], { fi: ['kaikki', 'laskelma'] })).toEqual([
            'goal-a/fi.md: slug "kaikki" is taken by a fixed goals page',
        ])
        expect(editorialProblems([goal({ slug: 'tavoite-2027' })])).toEqual([
            'goal-a/fi.md: slug "tavoite-2027" carries a four-digit year',
        ])
    })

    it('allows at most three featured goals', () => {
        const featured = (n: number): RuleUnit =>
            goal({ aliases: [], anchor: `g${n}`, commitments: [], featured: true, order: n, unit: `g${n}` })

        expect(structureProblems([theme(), featured(1), featured(2), featured(3)])).toEqual([])
        expect(structureProblems([theme(), featured(1), featured(2), featured(3), featured(4)])).toEqual([
            'fi: 4 goals are featured (max 3: g1/fi.md, g2/fi.md, g3/fi.md, g4/fi.md)',
        ])
    })

    it('accepts a foundation, three pillars and a goal, and any smaller set of them', () => {
        const five = [
            linked({
                anchor: 'f',
                order: 1,
                pillar: null,
                theme: 'f',
                tier: 'foundation',
                unit: 'f',
            }),
            linked({ anchor: 'p1', order: 2, pillar: 1, theme: 'p1', unit: 'p1' }),
            linked({ anchor: 'p2', order: 3, pillar: 2, theme: 'p2', unit: 'p2' }),
            linked({ anchor: 'p3', order: 4, pillar: 3, theme: 'p3', unit: 'p3' }),
            theme({ order: 5 }),
        ]

        expect(structureProblems(five)).toEqual([])
        expect(structureProblems(five.slice(1, 3))).toEqual([])
    })

    it('requires a known tier, and a pillar number for the pillar tier only', () => {
        expect(structureProblems([theme({ tier: undefined })])).toEqual([
            'theme-a/fi.md: tier "" is not one of foundation, pillar, goal',
        ])
        expect(structureProblems([linked({ pillar: 'Toimiva talous' })])).toEqual([
            'theme-b/fi.md: tier "pillar" needs "pillar" to be one of 1, 2, 3',
        ])
        expect(structureProblems([linked({ pillar: null })])).toHaveLength(1)
        expect(structureProblems([theme({ pillar: 2 })])).toEqual([
            'theme-a/fi.md: "pillar" must be null for tier "goal"',
        ])
    })

    it('allows one foundation, one goal and each pillar number once', () => {
        const problems = structureProblems([
            theme(),
            theme({ anchor: 'c', order: 3, theme: 'c', unit: 'c' }),
            linked(),
            linked({ anchor: 'd', order: 4, theme: 'd', unit: 'd' }),
        ])

        expect(problems).toEqual([
            'fi: 2 themes of tier "goal" (theme-a/fi.md, c/fi.md)',
            'fi: pillar 1 is used by several themes',
        ])
    })
})

describe('editorialProblems', () => {
    it('accepts units that follow the format', () => {
        expect(editorialProblems([goal(), theme(), page('fiscal')])).toEqual([])
        expect(
            editorialProblems([page('hub', { emphasis: 'Teknologiaa omilla ehdoillamme', storyShort: words(10) })])
        ).toEqual([])
    })

    it('checks the lengths of a goal', () => {
        const problems = editorialProblems([
            goal({
                body: `# Otsikko\n\n${words(130)}`,
                commitments: [{ id: 'a', text: 'x' }],
                summary: words(26),
                title: 'x'.repeat(81),
            }),
        ])

        expect(problems).toEqual(
            expect.arrayContaining([
                'goal-a/fi.md: title length 81 (max 80)',
                'goal-a/fi.md: summary is 26 words (max 25)',
                'goal-a/fi.md: body is 131 words (expected 40–120)',
                'goal-a/fi.md: commitments is 1 items (expected 2–4)',
                'goal-a/fi.md: body has no figure; add a sourced one or set "noFigure": true in meta.json',
                'goal-a/fi.md: body has a heading; a goal body is prose only',
                'goal-a/fi.md: a paragraph is 130 words (max 120)',
                'goal-a/fi.md: source 1 in meta.json is never cited in the body',
            ])
        )
    })

    it('waives the figure for a goal marked noFigure', () => {
        const body = `Tässä ei ole lukua. ${words(80)}`
        const figure = (unit: RuleUnit): string[] =>
            editorialProblems([unit]).filter((problem) => problem.includes('figure'))

        expect(figure(goal({ body, sources: [] }))).toHaveLength(1)
        expect(figure(goal({ body, noFigure: true, sources: [] }))).toEqual([])
        expect(figure(goal({ body, noFigure: 'true', sources: [] }))).toHaveLength(1)
    })

    it('limits a goal to three related posts, each named once', () => {
        const related = (relatedPosts: number[]): string[] =>
            editorialProblems([goal({ relatedPosts })]).filter((problem) => problem.includes('relatedPosts'))

        expect(related([1, 2, 3])).toEqual([])
        expect(related([1, 2, 3, 4])).toEqual(['goal-a/fi.md: relatedPosts has 4 posts (max 3)'])
        expect(related([5, 5])).toEqual(['goal-a/fi.md: relatedPosts names post 5 twice'])
    })

    it('checks the total length of a goal', () => {
        expect(editorialProblems([goal({ body: `Luku 42.[^1] ${words(40)}`, summary: 'Lyhyt.' })])).toEqual([
            'goal-a/fi.md: unit is 95 words (expected 110–220)',
        ])
        expect(editorialProblems([goal({ body: `Luku 42.[^1] ${words(37)}` })])).toEqual([
            'goal-a/fi.md: body is 39 words (expected 40–120)',
        ])
    })

    it('matches the footnotes of a page unit against its sources', () => {
        const problems = editorialProblems([page('fiscal', { body: `${words(20)}[^2]`, sources: [{ n: 1 }] })])

        expect(problems).toEqual([
            'the-fiscal/fi.md: footnote [^2] has no entry in meta.json sources',
            'the-fiscal/fi.md: source 1 in meta.json is never cited in the body',
        ])
    })

    it('matches footnotes against the sources', () => {
        const problems = editorialProblems([
            goal({ body: `Luku 42.[^1][^3] ${words(80)}`, sources: [{ n: 1 }, { n: 1 }] }),
        ])

        expect(problems).toContain('goal-a/fi.md: footnote [^3] has no entry in meta.json sources')
        expect(problems).toContain('goal-a/fi.md: source number 1 is used twice')
    })

    it('allows a theme a title and a stand line, and no body', () => {
        expect(editorialProblems([theme(), linked()])).toEqual([])
        expect(editorialProblems([theme({ body: 'Johdanto.\n' })])).toEqual([
            'theme-a/fi.md: a theme has no body; its text is the title and the stand line',
        ])
        expect(editorialProblems([theme({ standLine: 'Tämä hoituu nopeasti.' })])).toEqual([
            'theme-a/fi.md: vague quantifier "nopeasti"; replace it with a figure',
        ])
    })

    it('checks the page units', () => {
        const problems = editorialProblems([
            page('fiscal', { body: `# Pääotsikko\n\n${words(141)}` }),
            page('hub', { body: `### Liian syvä\n\n## Otsikko\n\nTeksti.`, emphasis: 'Teknologiaa omilla ehdoillaan' }),
        ])

        expect(problems).toEqual(
            expect.arrayContaining([
                'the-fiscal/fi.md: body has an H1; headings start at ##',
                'the-fiscal/fi.md: a paragraph is 141 words (max 140)',
                'the-hub/fi.md: body has an H3 before its first H2',
                'the-hub/fi.md: emphasis must be exactly "Teknologiaa omilla ehdoillamme"',
            ])
        )
    })

    it('flags vague quantifiers and hallintokieli', () => {
        const problems = editorialProblems([
            page('fiscal', { body: 'Tämä hoituu nopeasti. On syytä huomata, että asia on tärkeä.' }),
            page('hub', { body: 'This will happen quickly.', lang: 'en' }),
        ])

        expect(problems).toContain('the-fiscal/fi.md: vague quantifier "nopeasti"; replace it with a figure')
        expect(problems).toContain(
            'the-fiscal/fi.md: hallintokieli phrase "on syytä huomata"; rewrite in plain Finnish'
        )
        expect(problems).toContain('the-hub/en.md: vague quantifier "quickly"; replace it with a figure')
    })
})
