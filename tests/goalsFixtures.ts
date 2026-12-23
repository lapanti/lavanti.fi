import type { Lang } from '../src/content/nav'
import type { GoalsUnit } from '../src/lib/goals'

/* Units of a small goals collection for the specs: two themes, three goals and the four page units. */

const base = (unit: string, lang: Lang) => ({
    aliases: [] as string[],
    anchor: unit,
    body: `Body of ${unit}.`,
    fiscal: null,
    html: `<p>Body of ${unit}.</p>`,
    lang,
    order: 1,
    relatedPosts: [] as number[],
    reviewFlags: [] as string[],
    sources: [] as GoalsUnit['sources'],
    title: `Title of ${unit}`,
    unit,
})

export const goalUnit = (unit: string, theme: string, order: number, lang: Lang = 'fi'): GoalsUnit<'goal'> => ({
    ...base(unit, lang),
    ai: false,
    aliases: [`${unit}-old`],
    body: 'Because of 42 percent.[^1]',
    commitments: [
        { id: `${unit}-first`, text: 'I will do the first thing.' },
        { id: `${unit}-second`, text: 'I will do the second thing.' },
    ],
    group: null,
    html: '<p>Because of 42 percent.[^1]</p>',
    kind: 'goal',
    order,
    price: 'About 10 million euros a year.',
    proof: 'I have already proposed this.',
    sources: [
        { date: '2026', n: 1, publisher: 'Statistics Office', title: 'A report', url: 'https://example.com/report' },
    ],
    summary: `Summary of ${unit}.`,
    theme,
})

/** A theme of tier `pillar`, pillar 1, without groups. */
export const themeUnit = (theme: string, order: number, lang: Lang = 'fi', slug?: string): GoalsUnit<'theme'> => ({
    ...base(theme, lang),
    also: ['A minor measure.'],
    answer: 'The direct answer.',
    description: `Description of ${theme}`,
    groups: [],
    kind: 'theme',
    linkLine: 'Digitaalisesti itsenäinen Suomi tarvitsee tämän pilarin.',
    order,
    pillar: 1,
    question: 'What does this theme change?',
    slug,
    standLine: `Stand of ${theme}.`,
    theme,
    tier: 'pillar',
})

/** The theme of tier `goal`, which takes the slogan line instead of a link line. */
export const goalThemeUnit = (theme: string, order: number, lang: Lang = 'fi'): GoalsUnit<'theme'> => ({
    ...themeUnit(theme, order, lang),
    linkLine: undefined,
    pillar: null,
    sloganLine: 'Omilla ehdoillamme tarkoittaa, että päätämme itse.',
    tier: 'goal',
})

const pageUnit = <K extends 'closing' | 'fiscal' | 'story'>(kind: K, lang: Lang = 'fi'): GoalsUnit<K> =>
    ({
        ...base(`the-${kind}`, lang),
        body: `Intro of ${kind}.\n\n## Section\n\nMore.`,
        description: `Description of ${kind}`,
        html: `<p>Intro of ${kind}.</p><h2>Section</h2><p>More.</p>`,
        kind,
    }) as GoalsUnit<K>

const hubUnit = (lang: Lang = 'fi'): GoalsUnit<'hub'> => ({
    ...base('the-hub', lang),
    description: 'Description of the hub',
    emphasis: 'Teknologiaa omilla ehdoillamme',
    kind: 'hub',
    lede: 'The campaign story.',
    storyShort: 'The story in two sentences.',
    updatedDate: '2026-12-01',
})

/**
 * Complete in Finnish: theme `one` is pillar 1, theme `two` is the goal, and `goal-b` and
 * `goal-c` are about AI. Swedish has theme `one` with both its goals and nothing else.
 */
export const goalsUnits = (): GoalsUnit[] => [
    hubUnit(),
    pageUnit('story'),
    pageUnit('closing'),
    pageUnit('fiscal'),
    goalThemeUnit('two', 2),
    themeUnit('one', 1, 'fi', 'yksi'),
    { ...goalUnit('goal-b', 'one', 2), ai: true },
    goalUnit('goal-a', 'one', 1),
    { ...goalUnit('goal-c', 'two', 1), ai: true, updatedDate: '2026-12-10' },
    themeUnit('one', 1, 'sv', 'ett'),
    goalUnit('goal-a', 'one', 1, 'sv'),
    goalUnit('goal-b', 'one', 2, 'sv'),
]

/**
 * One Finnish theme, pillar 2, with two groups: `goal-x` (order 1) sits in the second
 * group and `goal-y`, `goal-z` in the first, so page order differs from `order`. The
 * theme's alias `group-b` names its own second group.
 */
export const groupedUnits = (): GoalsUnit[] => [
    {
        ...themeUnit('grouped', 1),
        aliases: ['grouped-old', 'group-b'],
        groups: [
            { id: 'group-a', title: 'Group A' },
            { id: 'group-b', title: 'Group B' },
        ],
        pillar: 2 as const,
    },
    { ...goalUnit('goal-x', 'grouped', 1), group: 'group-b' },
    { ...goalUnit('goal-z', 'grouped', 3), group: 'group-a' },
    { ...goalUnit('goal-y', 'grouped', 2), group: 'group-a' },
]
