import { describe, expect, it } from 'vitest'

import {
    countWords,
    editorialProblems,
    footnoteMarkers,
    fragmentIds,
    plainText,
    renderedAliases,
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

const theme = (overrides: Partial<RuleUnit> = {}): RuleUnit => ({
    also: [words(8)],
    anchor: 'theme-a',
    answer: words(70),
    body: words(30),
    description: 'x'.repeat(140),
    kind: 'theme',
    lang: 'fi',
    order: 1,
    question: 'Mitä tämä muuttaa?',
    sloganLine: `Omilla ehdoillamme tarkoittaa, että ${words(5)}.`,
    standLine: words(10),
    theme: 'theme-a',
    tier: 'goal',
    title: 'Teema',
    unit: 'theme-a',
    ...overrides,
})

/** A theme of tier `pillar` or `foundation`: a link line in place of the slogan line. */
const linked = (overrides: Partial<RuleUnit> = {}): RuleUnit =>
    theme({
        anchor: 'theme-b',
        linkLine: `Digitaalisesti itsenäinen Suomi tarvitsee ${words(4)}.`,
        order: 2,
        pillar: 1,
        sloganLine: undefined,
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

    it('counts a group id once when an alias of the theme names the same group', () => {
        const grouped = linked({
            aliases: ['old-theme', 'group-b'],
            groups: [
                { id: 'group-a', title: 'A' },
                { id: 'group-b', title: 'B' },
            ],
        })

        expect(renderedAliases(grouped)).toEqual(['old-theme'])
        expect(fragmentIds(grouped)).toEqual(['theme-b', 'old-theme', 'group-a', 'group-b'])
        expect(renderedAliases({})).toEqual([])
    })
})

describe('structureProblems', () => {
    const valid = [theme(), goal(), page('hub'), page('story'), page('closing'), page('fiscal')]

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
        expect(problems).toContain('fi: fragment id "goal-a" (anchor, alias, group id or commitment id) is used twice')
        expect(
            structureProblems([...valid, theme({ anchor: 'b', order: 2, slug: 'theme-a', theme: 'b', unit: 'b' })])
        ).toContain('fi: theme slug "theme-a" is used twice')
    })

    it('accepts a foundation, three pillars and a goal, and any smaller set of them', () => {
        const five = [
            linked({
                anchor: 'f',
                linkLine: words(8),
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

    it('gives the goal tier the slogan line and the other tiers the link line', () => {
        expect(structureProblems([theme({ sloganLine: ' ' })])).toEqual([
            'theme-a/fi.md: tier "goal" needs a sloganLine',
        ])
        expect(
            structureProblems([linked({ linkLine: undefined, sloganLine: 'Omilla ehdoillamme tarkoittaa, että x.' })])
        ).toEqual([
            'theme-b/fi.md: tier "pillar" needs a linkLine',
            'theme-b/fi.md: sloganLine is only for tier "goal"; this tier takes a linkLine',
        ])
        expect(
            structureProblems([linked({ linkLine: '', pillar: null, tier: 'foundation' })]).map((problem) =>
                problem.replace(/^.*: /, '')
            )
        ).toEqual(['tier "foundation" needs a linkLine'])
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

    it('checks the shape of the groups', () => {
        expect(structureProblems([linked({ groups: 'kasvu' })])).toEqual(['theme-b/fi.md: groups must be a list'])
        expect(structureProblems([linked({ groups: [{ id: 'a' }, null] })])).toEqual([
            'theme-b/fi.md: every group needs an "id" and a "title"',
            'theme-b/fi.md: every group needs an "id" and a "title"',
        ])
    })

    it('puts every goal of a grouped theme in one of its groups, and no goal of another theme in any', () => {
        const groups = [
            { id: 'group-a', title: 'A' },
            { id: 'group-b', title: 'B' },
        ]
        const grouped = linked({ groups })
        const inB = (overrides: Partial<RuleUnit>) =>
            goal({ aliases: [], commitments: [], theme: 'theme-b', ...overrides })

        expect(
            structureProblems([
                grouped,
                inB({ anchor: 'g1', group: 'group-b', order: 1, unit: 'g1' }),
                inB({ anchor: 'g2', group: 'group-a', order: 2, unit: 'g2' }),
            ])
        ).toEqual([])
        expect(
            structureProblems([
                grouped,
                inB({ anchor: 'g1', order: 1, unit: 'g1' }),
                inB({ anchor: 'g2', group: 'group-c', order: 2, unit: 'g2' }),
            ])
        ).toEqual([
            'g1/fi.md: group null is not a group of theme "theme-b" (group-a, group-b)',
            'g2/fi.md: group "group-c" is not a group of theme "theme-b" (group-a, group-b)',
        ])
        expect(structureProblems([theme(), goal({ group: 'group-a' })])).toEqual([
            'goal-a/fi.md: group "group-a" is set, but theme "theme-a" has no groups',
        ])
    })

    it('reads the groups of a goal’s theme from another language when its own lacks the theme', () => {
        const groups = [{ id: 'group-a', title: 'A' }]
        const problems = structureProblems([
            linked({ groups }),
            goal({ anchor: 'g', commitments: [], group: 'group-a', theme: 'theme-b', unit: 'g' }),
            goal({ anchor: 'g', commitments: [], group: 'nope', lang: 'sv', theme: 'theme-b', unit: 'g' }),
        ])

        expect(problems).toEqual(['g/sv.md: group "nope" is not a group of theme "theme-b" (group-a)'])
    })

    it('rejects a group id that another unit already uses as a fragment id', () => {
        const problems = structureProblems([linked({ groups: [{ id: 'goal-a', title: 'A' }] }), theme(), goal()])

        expect(problems).toContain('fi: fragment id "goal-a" (anchor, alias, group id or commitment id) is used twice')
    })

    it('rejects a theme slug taken by a fixed page', () => {
        expect(structureProblems([theme({ slug: 'laskelma' })], { fi: ['kaikki', 'laskelma'] })).toContain(
            'theme-a/fi.md: slug "laskelma" is taken by a fixed goals page'
        )
    })
})

describe('editorialProblems', () => {
    it('accepts units that follow the format', () => {
        expect(editorialProblems([goal(), theme(), page('story')])).toEqual([])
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
                'goal-a/fi.md: body is 131 words (expected 60–120)',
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
        expect(editorialProblems([goal({ body: `Luku 42.[^1] ${words(60)}`, summary: 'Lyhyt.' })])).toContain(
            'goal-a/fi.md: unit is 115 words (expected 150–220)'
        )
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

    it('checks a theme', () => {
        const problems = editorialProblems([
            theme({
                answer: words(10),
                body: `## Otsikko\n\n${words(30)}`,
                description: 'liian lyhyt',
                question: 'Ei kysymys',
                sloganLine: 'Jotain muuta.',
                slug: 'teema-2027',
            }),
        ])

        expect(problems).toEqual(
            expect.arrayContaining([
                'theme-a/fi.md: description length 11 (expected 120–160)',
                'theme-a/fi.md: unit is 64 words (expected 120–200)',
                'theme-a/fi.md: answer is 10 words (expected 60–90)',
                'theme-a/fi.md: question does not end with "?"',
                'theme-a/fi.md: sloganLine does not start with "Omilla ehdoillamme tarkoittaa, että"',
                'theme-a/fi.md: slug "teema-2027" carries a four-digit year',
                'theme-a/fi.md: body has a heading; a theme body is the lede only',
            ])
        )
    })

    it('does not require the Finnish slogan opening in other languages', () => {
        const problems = editorialProblems([
            theme({ lang: 'sv', sloganLine: 'På våra egna villkor betyder att vi väljer.' }),
        ])

        expect(problems.filter((problem) => problem.includes('sloganLine'))).toEqual([])
    })

    it('counts the link line in a theme’s length and leaves its wording free', () => {
        expect(editorialProblems([linked()])).toEqual([])
        expect(editorialProblems([linked({ linkLine: words(79) })])).toEqual([
            'theme-b/fi.md: unit is 201 words (expected 120–200)',
        ])
    })

    it('keeps AI, the slogan and digital independence out of the Finnish foundation’s link line', () => {
        const foundation = (linkLine: string, lang = 'fi') =>
            editorialProblems([linked({ lang, linkLine, pillar: null, tier: 'foundation' })])

        expect(foundation('Elinkelpoinen planeetta on kaiken muun edellytys.')).toEqual([])
        expect(foundation('Tekoälyn aikakaudella digitaalinen itsenäisyys toteutuu omilla ehdoillamme.')).toEqual([
            'theme-b/fi.md: linkLine of the foundation mentions "tekoäly"; it states the precondition only',
            'theme-b/fi.md: linkLine of the foundation mentions "digitaali"; it states the precondition only',
            'theme-b/fi.md: linkLine of the foundation mentions "omilla ehdoilla"; it states the precondition only',
        ])
        expect(foundation('Tekoäly ja digitaalinen itsenäisyys.', 'sv')).toEqual([])
    })

    it('checks the page units', () => {
        const problems = editorialProblems([
            page('story', { body: `# Pääotsikko\n\n${words(141)}` }),
            page('closing', { body: `### Liian syvä\n\n## Otsikko\n\nTeksti.` }),
            page('hub', { emphasis: 'Teknologiaa omilla ehdoillaan' }),
        ])

        expect(problems).toEqual(
            expect.arrayContaining([
                'the-story/fi.md: body has an H1; headings start at ##',
                'the-story/fi.md: a paragraph is 141 words (max 140)',
                'the-closing/fi.md: body has an H3 before its first H2',
                'the-hub/fi.md: emphasis must be exactly "Teknologiaa omilla ehdoillamme"',
            ])
        )
    })

    it('flags vague quantifiers and hallintokieli', () => {
        const problems = editorialProblems([
            page('story', { body: 'Tämä hoituu nopeasti. On syytä huomata, että asia on tärkeä.' }),
            page('closing', { body: 'This will happen quickly.', lang: 'en' }),
        ])

        expect(problems).toContain('the-story/fi.md: vague quantifier "nopeasti"; replace it with a figure')
        expect(problems).toContain('the-story/fi.md: hallintokieli phrase "on syytä huomata"; rewrite in plain Finnish')
        expect(problems).toContain('the-closing/en.md: vague quantifier "quickly"; replace it with a figure')
    })
})
