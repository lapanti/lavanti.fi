/**
 * Rules of the goals collection (.agents/specs/goals/spec.md), as pure functions over
 * plain objects. No runtime imports: the build (src/lib/goals.ts) and the plain-Node
 * check (scripts/checks/goals.ts) both run them, and a module with extensionless
 * imports does not load under `node --experimental-strip-types`.
 *
 * - structureProblems(): what the build cannot work without. The build throws on these.
 * - editorialProblems(): lengths and wording of the unit format. Check script only, so
 *   a sentence that runs two words long fails CI rather than the dev server.
 */

/** One unit in one language: meta.json and the frontmatter flattened, plus the Markdown body. */
export interface RuleUnit {
    [key: string]: unknown
    body: string
    kind: string
    lang: string
    /** Directory name. */
    unit: string
}

const SINGLETON_KINDS = ['hub', 'story', 'closing', 'fiscal']
const PAGE_KINDS = [...SINGLETON_KINDS, 'theme']

/**
 * A theme's place in the campaign story: what the rest stands on, one of the pillars, or
 * what the pillars carry. A collection has at most one foundation and one goal.
 */
const TIERS = ['foundation', 'pillar', 'goal']
const SINGLE_TIERS = ['foundation', 'goal']
const PILLARS = [1, 2, 3]

const DESCRIPTION_MIN = 120
const DESCRIPTION_MAX = 160
const GOAL_TITLE_MAX = 80
const GOAL_SUMMARY_WORDS_MAX = 25
const GOAL_WORDS: [number, number] = [150, 220]
const GOAL_BODY_WORDS: [number, number] = [60, 120]
const GOAL_COMMITMENTS: [number, number] = [2, 4]
const GOAL_PARAGRAPH_WORDS_MAX = 120
const GOAL_RELATED_POSTS_MAX = 3
const THEME_WORDS: [number, number] = [120, 200]
const THEME_ANSWER_WORDS: [number, number] = [60, 90]
const PAGE_PARAGRAPH_WORDS_MAX = 140

/** The slogan in its locked form, per language (src/content/slogan.ts: prefix + restingWord). */
const GOALS_EMPHASIS: Record<string, string> = {
    en: 'Technology on our own terms',
    fi: 'Teknologiaa omilla ehdoillamme',
    sv: 'Teknik på våra egna villkor',
}

/** Opening of a Finnish theme's `sloganLine`. */
const SLOGAN_LINE_FI = 'Omilla ehdoillamme tarkoittaa, että '

/**
 * What a Finnish foundation theme's `linkLine` leaves out: the foundation is the
 * precondition of the campaign story, not an argument for a part of it.
 */
const FOUNDATION_LINK_LINE_FI = ['tekoäly', 'digitaali', 'omilla ehdoilla']

/** Stock bureaucratic Finnish, the same list as scripts/checks/style-fi.sh. */
const JARGON_FI = [
    'on syytä huomata',
    'on tärkeää korostaa',
    'tulee ottaa huomioon',
    'toimenpiteisiin ryhtyminen',
    'asian käsittelyn yhteydessä',
    'mainittu seikka',
    'asianmukainen',
    'tarkoituksenmukaisella tavalla',
    'siten kuin',
    'edellä mainittu',
    'jäljempänä mainittu',
    'ao. asiassa',
]

/** Vague quantifiers, the same lists as scripts/checks/aeo.sh. */
const VAGUE: Record<string, string[]> = {
    en: ['affordable', 'quickly', 'recently', 'a lot of', 'various kinds'],
    fi: ['nopeasti', 'edullinen', 'edulliset', 'edullista', 'äskettäin', 'viime aikoina'],
    sv: ['snabbt', 'prisvärd', 'prisvärda', 'prisvärt', 'nyligen'],
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '')
const list = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : [])

/** Markdown reduced to its prose: no footnote markers, link targets, emphasis marks or table rules. */
export const plainText = (markdown: string): string =>
    markdown
        .replace(/\[\^[^\]]+\]/g, '')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, '')
        .replace(/[*_`#>|]/g, ' ')

export const countWords = (text: string): number => plainText(text).trim().split(/\s+/).filter(Boolean).length

/** Footnote numbers a body cites, e.g. `[^2]` → 2, in order of first appearance. */
export const footnoteMarkers = (body: string): number[] => [
    ...new Set([...body.matchAll(/\[\^(\d+)\]/g)].map((match) => Number(match[1]))),
]

/** Blocks of a Markdown body separated by blank lines. */
const blocks = (body: string): string[] =>
    body
        .split(/\n\s*\n/)
        .map((block) => block.trim())
        .filter(Boolean)

const isTable = (block: string): boolean => block.split('\n').every((line) => line.trim().startsWith('|'))
const isHeading = (block: string): boolean => /^#{1,6} /.test(block)

const commitmentsOf = (unit: RuleUnit): Array<{ id: string; text: string }> => list(unit.commitments)

/** Ids of a theme's in-page groups, in order. */
const groupIds = (unit: { [key: string]: unknown; groups?: unknown }): string[] =>
    list<{ id?: unknown }>(unit.groups).map((group) => str(group && typeof group === 'object' ? group.id : ''))

/**
 * A unit's aliases that are rendered as empty anchors. An alias that names one of the
 * theme's own groups is left out: the group heading carries that id, so a legacy link
 * to a theme that became a group lands on the group.
 */
export const renderedAliases = (unit: { [key: string]: unknown; aliases?: unknown; groups?: unknown }): string[] => {
    const groups = groupIds(unit)

    return list<string>(unit.aliases).filter((alias) => !groups.includes(alias))
}

/** Every fragment id a unit puts on a page: its anchor, its aliases, its groups' ids and its commitments' ids. */
export const fragmentIds = (unit: RuleUnit): string[] => [
    str(unit.anchor),
    ...renderedAliases(unit),
    ...groupIds(unit),
    ...commitmentsOf(unit).map((commitment) => commitment.id),
]

const ref = (unit: RuleUnit): string => `${unit.unit}/${unit.lang}.md`

const duplicates = (values: string[]): string[] => [
    ...new Set(values.filter((value, index) => values.indexOf(value) !== index)),
]

const filled = (value: unknown): boolean => str(value).trim() !== ''

/** A theme's tier, its pillar number, the line its tier takes and the shape of its groups. */
function themeTierProblems(theme: RuleUnit): string[] {
    const found: string[] = []
    const tier = str(theme.tier)
    const isPillar = tier === 'pillar'

    if (!TIERS.includes(tier)) return [`${ref(theme)}: tier "${tier}" is not one of ${TIERS.join(', ')}`]
    if (isPillar && !PILLARS.includes(theme.pillar as number))
        found.push(`tier "pillar" needs "pillar" to be one of ${PILLARS.join(', ')}`)
    if (!isPillar && theme.pillar !== null && theme.pillar !== undefined)
        found.push(`"pillar" must be null for tier "${tier}"`)
    if (tier === 'goal') {
        if (!filled(theme.sloganLine)) found.push('tier "goal" needs a sloganLine')
    } else {
        if (!filled(theme.linkLine)) found.push(`tier "${tier}" needs a linkLine`)
        if (theme.sloganLine !== undefined) found.push('sloganLine is only for tier "goal"; this tier takes a linkLine')
    }
    if (theme.groups !== undefined && !Array.isArray(theme.groups)) found.push('groups must be a list')
    for (const group of list<Record<string, unknown> | null>(theme.groups)) {
        if (!group || typeof group !== 'object' || !filled(group.id) || !filled(group.title))
            found.push('every group needs an "id" and a "title"')
    }

    return found.map((problem) => `${ref(theme)}: ${problem}`)
}

/**
 * Problems that leave the build without a coherent set of pages. `reservedSlugs` holds,
 * per language, the segments a theme slug may not take (the fiscal and full-text pages).
 */
export function structureProblems(units: RuleUnit[], reservedSlugs: Record<string, string[]> = {}): string[] {
    const problems: string[] = []
    const langs = [...new Set(units.map((unit) => unit.lang))]
    const unitIds = [...new Set(units.map((unit) => unit.unit))]

    for (const unitId of unitIds) {
        if (!units.some((unit) => unit.unit === unitId && unit.lang === 'fi'))
            problems.push(`${unitId}: no fi.md. Finnish is written first, so every unit needs it`)
    }

    for (const lang of langs) {
        const mine = units.filter((unit) => unit.lang === lang)
        const themes = mine.filter((unit) => unit.kind === 'theme')
        const themeIds = themes.map((theme) => str(theme.theme))

        for (const kind of SINGLETON_KINDS) {
            const found = mine.filter((unit) => unit.kind === kind)
            if (found.length > 1)
                problems.push(`${lang}: ${found.length} units of kind "${kind}" (${found.map(ref).join(', ')})`)
        }

        for (const id of duplicates(themeIds)) problems.push(`${lang}: theme id "${id}" is used by several themes`)

        for (const theme of themes) problems.push(...themeTierProblems(theme))
        for (const tier of SINGLE_TIERS) {
            const found = themes.filter((theme) => theme.tier === tier)
            if (found.length > 1)
                problems.push(`${lang}: ${found.length} themes of tier "${tier}" (${found.map(ref).join(', ')})`)
        }
        for (const pillar of duplicates(
            themes.filter((theme) => theme.tier === 'pillar').map((theme) => String(theme.pillar))
        ))
            problems.push(`${lang}: pillar ${pillar} is used by several themes`)

        for (const goal of mine.filter((unit) => unit.kind === 'goal')) {
            /* The theme is shared meta, so it is looked up across languages: it may just lack this translation. */
            const owner =
                themes.find((theme) => theme.theme === goal.theme) ??
                units.find((unit) => unit.kind === 'theme' && unit.theme === goal.theme)
            if (!owner) {
                problems.push(`${ref(goal)}: theme "${str(goal.theme)}" matches no unit of kind "theme"`)
                continue
            }
            const groups = groupIds(owner)
            const group = goal.group ?? null
            if (groups.length > 0 && !groups.includes(str(group)))
                problems.push(
                    `${ref(goal)}: group ${JSON.stringify(group)} is not a group of theme "${str(goal.theme)}" (${groups.join(', ')})`
                )
            if (groups.length === 0 && group !== null)
                problems.push(
                    `${ref(goal)}: group ${JSON.stringify(group)} is set, but theme "${str(goal.theme)}" has no groups`
                )
        }

        const slugs = themes.map((theme) => str(theme.slug) || theme.unit)
        for (const slug of duplicates(slugs)) problems.push(`${lang}: theme slug "${slug}" is used twice`)
        for (const theme of themes) {
            const slug = str(theme.slug) || theme.unit
            if ((reservedSlugs[lang] ?? []).includes(slug))
                problems.push(`${ref(theme)}: slug "${slug}" is taken by a fixed goals page`)
        }

        for (const id of duplicates(mine.flatMap(fragmentIds)))
            problems.push(`${lang}: fragment id "${id}" (anchor, alias, group id or commitment id) is used twice`)

        for (const scope of ['', ...themeIds]) {
            const siblings = mine.filter((unit) =>
                scope ? unit.kind === 'goal' && unit.theme === scope : unit.kind === 'theme'
            )
            for (const order of duplicates(siblings.map((unit) => String(unit.order))))
                problems.push(`${lang}: order ${order} is used twice ${scope ? `in theme "${scope}"` : 'among themes'}`)
        }
    }

    return problems
}

const range = (label: string, value: number, [min, max]: [number, number], what: string): string | undefined =>
    value < min || value > max ? `${label} is ${value} ${what} (expected ${min}–${max})` : undefined

/** A body's `[^n]` markers against the unit's numbered sources: each marker has a source, each source is cited once defined. */
function footnoteProblems(unit: RuleUnit): string[] {
    const sourceNumbers = list<{ n: number }>(unit.sources).map((source) => source.n)
    const markers = footnoteMarkers(unit.body)

    return [
        ...markers
            .filter((marker) => !sourceNumbers.includes(marker))
            .map((n) => `footnote [^${n}] has no entry in meta.json sources`),
        ...sourceNumbers
            .filter((source) => !markers.includes(source))
            .map((n) => `source ${n} in meta.json is never cited in the body`),
        ...duplicates(sourceNumbers.map(String)).map((n) => `source number ${n} is used twice`),
    ]
}

/** Lengths and wording of one unit, per the unit format in the spec. */
function unitEditorialProblems(unit: RuleUnit): string[] {
    const found: Array<string | undefined> = []
    const { body, kind, lang } = unit
    const title = str(unit.title)
    const paragraphs = blocks(body).filter((block) => !isTable(block) && !isHeading(block))

    if (PAGE_KINDS.includes(kind)) {
        const length = [...str(unit.description)].length
        if (length < DESCRIPTION_MIN || length > DESCRIPTION_MAX)
            found.push(`description length ${length} (expected ${DESCRIPTION_MIN}–${DESCRIPTION_MAX})`)
    }

    if (kind === 'goal') {
        const commitments = commitmentsOf(unit)
        const total = countWords(
            [title, str(unit.summary), body, str(unit.price), str(unit.proof), ...commitments.map((c) => c.text)].join(
                ' '
            )
        )

        if ([...title].length > GOAL_TITLE_MAX) found.push(`title length ${[...title].length} (max ${GOAL_TITLE_MAX})`)
        if (countWords(str(unit.summary)) > GOAL_SUMMARY_WORDS_MAX)
            found.push(`summary is ${countWords(str(unit.summary))} words (max ${GOAL_SUMMARY_WORDS_MAX})`)
        found.push(
            range('unit', total, GOAL_WORDS, 'words'),
            range('body', countWords(body), GOAL_BODY_WORDS, 'words'),
            range('commitments', commitments.length, GOAL_COMMITMENTS, 'items')
        )
        if (unit.noFigure !== true && !/\d/.test(plainText(body)))
            found.push('body has no figure; add a sourced one or set "noFigure": true in meta.json')
        if (/^#{1,6} /m.test(body)) found.push('body has a heading; a goal body is prose only')
        for (const paragraph of paragraphs) {
            if (countWords(paragraph) > GOAL_PARAGRAPH_WORDS_MAX)
                found.push(`a paragraph is ${countWords(paragraph)} words (max ${GOAL_PARAGRAPH_WORDS_MAX})`)
        }
        found.push(...footnoteProblems(unit))
        const related = list<number>(unit.relatedPosts)
        if (related.length > GOAL_RELATED_POSTS_MAX)
            found.push(`relatedPosts has ${related.length} posts (max ${GOAL_RELATED_POSTS_MAX})`)
        for (const id of duplicates(related.map(String))) found.push(`relatedPosts names post ${id} twice`)
    }

    if (kind === 'theme') {
        const also = list<string>(unit.also)
        const total = countWords(
            [
                title,
                str(unit.standLine),
                str(unit.sloganLine),
                str(unit.linkLine),
                str(unit.question),
                str(unit.answer),
                body,
                ...also,
            ].join(' ')
        )
        const slug = str(unit.slug)

        found.push(
            range('unit', total, THEME_WORDS, 'words'),
            range('answer', countWords(str(unit.answer)), THEME_ANSWER_WORDS, 'words')
        )
        /* The one question-form heading of the page, the rule scripts/checks/aeo.sh applies to MDX. */
        if (!str(unit.question).trim().endsWith('?')) found.push('question does not end with "?"')
        /* Which tier takes which line is structureProblems(); here only the wording of the line that is there. */
        if (lang === 'fi' && filled(unit.sloganLine) && !str(unit.sloganLine).startsWith(SLOGAN_LINE_FI))
            found.push(`sloganLine does not start with "${SLOGAN_LINE_FI.trim()}"`)
        if (lang === 'fi' && unit.tier === 'foundation') {
            const linkLine = str(unit.linkLine).toLowerCase()
            for (const word of FOUNDATION_LINK_LINE_FI.filter((each) => linkLine.includes(each)))
                found.push(`linkLine of the foundation mentions "${word}"; it states the precondition only`)
        }
        /* scripts/checks/seo.sh: a year in a slug dates the URL. */
        if (/\d{4}/.test(slug)) found.push(`slug "${slug}" carries a four-digit year`)
        if (/^#{1,6} /m.test(body)) found.push('body has a heading; a theme body is the lede only')
    }

    if (SINGLETON_KINDS.includes(kind)) {
        /* scripts/checks/seo.sh: the layout renders the only H1. */
        if (/^# /m.test(body)) found.push('body has an H1; headings start at ##')
        if (/^#{3,6} /m.test(body.split(/^## /m)[0])) found.push('body has an H3 before its first H2')
        for (const paragraph of paragraphs) {
            if (countWords(paragraph) > PAGE_PARAGRAPH_WORDS_MAX)
                found.push(`a paragraph is ${countWords(paragraph)} words (max ${PAGE_PARAGRAPH_WORDS_MAX})`)
        }
        found.push(...footnoteProblems(unit))
    }

    if (kind === 'hub' && GOALS_EMPHASIS[lang] && str(unit.emphasis) !== GOALS_EMPHASIS[lang])
        found.push(`emphasis must be exactly "${GOALS_EMPHASIS[lang]}"`)

    const text = [body, ...Object.values(unit).filter((value) => typeof value === 'string')].join('\n').toLowerCase()
    for (const phrase of VAGUE[lang] ?? []) {
        if (new RegExp(`(^|[^\\p{L}])${phrase}([^\\p{L}]|$)`, 'u').test(text))
            found.push(`vague quantifier "${phrase}"; replace it with a figure`)
    }
    if (lang === 'fi') {
        for (const phrase of JARGON_FI) {
            if (text.includes(phrase)) found.push(`hallintokieli phrase "${phrase}"; rewrite in plain Finnish`)
        }
    }

    return found.filter((problem) => problem !== undefined).map((problem) => `${ref(unit)}: ${problem}`)
}

export const editorialProblems = (units: RuleUnit[]): string[] => units.flatMap(unitEditorialProblems)
