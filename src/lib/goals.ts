import type { GoalsPillar, GoalsTier } from '../content/goals'
import type { Lang } from '../content/nav'

import { type CollectionEntry, getCollection } from 'astro:content'

import { LANGS } from '../content/nav'
import {
    GOALS_ALL_SEGMENTS,
    GOALS_FISCAL_SEGMENTS,
    GOALS_INDEXABLE,
    goalsAllPath,
    goalsFiscalPath,
    goalsHubPath,
    goalsSubPath,
} from './goalsRoutes'
import { structureProblems } from './goalsRules'
import { getAllPosts } from './posts'

/*
 * The goals section (.agents/specs/goals/spec.md): the `goals` collection turned into
 * one GoalsSite per language, which the route, the Markdown endpoints, the OG cards and
 * llms.txt all read. The pure functions take plain units so they can be fixture-tested;
 * only getGoalsSites() touches astro:content.
 */

type GoalsData = CollectionEntry<'goals'>['data']
type GoalsKind = GoalsData['kind']

/** One unit in one language: meta.json + frontmatter, the Markdown source and its rendered HTML. */
export type GoalsUnit<K extends GoalsKind = GoalsKind> = Extract<GoalsData, { kind: K }> & {
    body: string
    html: string
    /** The published posts its `relatedPosts` name, in the unit's language (withRelatedPosts). */
    related?: GoalsLink[]
}

/** One in-page group of a theme with its goals in order. */
interface GoalsGroup {
    goals: GoalsUnit<'goal'>[]
    /** Fragment id of the group's heading. */
    id: string
    title: string
}

export interface GoalsTheme {
    /** Every goal of the theme in page order: group by group when the theme has groups. */
    goals: GoalsUnit<'goal'>[]
    /** The theme's groups in order; empty when its goals sit directly under it. */
    groups: GoalsGroup[]
    /** The theme's id, the same in every language. */
    id: string
    path: string
    /** URL segment in this language. */
    slug: string
    theme: GoalsUnit<'theme'>
}

/** Everything the goals pages of one language are built from. */
export interface GoalsSite {
    closing?: GoalsUnit<'closing'>
    /**
     * Every unit of the collection exists in this language, a hub and a theme among them.
     * The hub, the full-text page, the whole-text Markdown file and the PDF are built only then.
     */
    complete: boolean
    fiscal?: GoalsUnit<'fiscal'>
    hub?: GoalsUnit<'hub'>
    lang: Lang
    story?: GoalsUnit<'story'>
    /** Themes whose own file and every goal exist in this language, in order. */
    themes: GoalsTheme[]
    /** Latest `updatedDate` among this language's units. */
    updatedDate?: string
}

/** A goals page, identified the same way in every language. */
export type GoalsPage = { id: string; kind: 'theme' } | { kind: 'all' | 'fiscal' | 'hub' }

export const toGoalsUnit = (entry: CollectionEntry<'goals'>): GoalsUnit => ({
    ...entry.data,
    body: entry.body ?? '',
    html: entry.rendered?.html ?? '',
})

const byOrder = (a: { order: number }, b: { order: number }): number => a.order - b.order

const isKind =
    <K extends GoalsKind>(kind: K) =>
    (unit: GoalsUnit): unit is GoalsUnit<K> =>
        unit.kind === kind

/**
 * The pages of one language. Which units exist is decided across all languages (meta.json
 * is shared), so a theme that lacks one goal's translation is left out here rather than
 * built without that goal.
 */
export function buildGoalsSite(units: GoalsUnit[], lang: Lang): GoalsSite {
    const mine = units.filter((unit) => unit.lang === lang)
    const has = (unitId: string): boolean => mine.some((unit) => unit.unit === unitId)
    const one = <K extends GoalsKind>(kind: K): GoalsUnit<K> | undefined => mine.find(isKind(kind))

    /* One representative per unit directory, whatever language it happens to be in. */
    const structure = [...new Map(units.map((unit) => [unit.unit, unit])).values()]
    const themeUnits = structure.filter(isKind('theme')).toSorted(byOrder)

    const themes = themeUnits.flatMap((shared): GoalsTheme[] => {
        const theme = mine.filter(isKind('theme')).find((unit) => unit.unit === shared.unit)
        const goalIds = structure.filter((unit) => unit.kind === 'goal' && unit.theme === shared.theme)
        if (!theme || !goalIds.every((goal) => has(goal.unit))) return []
        const slug = theme.slug ?? theme.unit
        const ordered = mine
            .filter(isKind('goal'))
            .filter((goal) => goal.theme === theme.theme)
            .toSorted(byOrder)
        /* structureProblems() has already made sure every goal names one of the theme's groups. */
        const groups = theme.groups.map((group) => ({
            ...group,
            goals: ordered.filter((goal) => goal.group === group.id),
        }))

        return [
            {
                goals: groups.length > 0 ? groups.flatMap((group) => group.goals) : ordered,
                groups,
                id: theme.theme,
                path: goalsSubPath(lang, slug),
                slug,
                theme,
            },
        ]
    })

    const [closing, fiscal, hub, story] = [one('closing'), one('fiscal'), one('hub'), one('story')]
    const dates = mine.flatMap((unit) => (unit.updatedDate ? [unit.updatedDate] : []))

    return {
        closing,
        complete: Boolean(hub) && themes.length > 0 && structure.every((unit) => has(unit.unit)),
        fiscal,
        hub,
        lang,
        story,
        themes,
        updatedDate: dates.toSorted().at(-1),
    }
}

/** Themes of one tier that follow each other: one band of cards on the hub. */
export interface GoalsBand {
    themes: GoalsTheme[]
    tier: GoalsTier
}

/** The themes in order, cut into bands wherever the tier changes: foundation, pillars, goal. */
export const goalsBands = (themes: GoalsTheme[]): GoalsBand[] =>
    themes.reduce<GoalsBand[]>((bands, theme) => {
        const last = bands.at(-1)
        if (last?.tier === theme.theme.tier) last.themes.push(theme)
        else bands.push({ themes: [theme], tier: theme.theme.tier })

        return bands
    }, [])

export interface GoalsLink {
    href: string
    title: string
}

const goalLink = (theme: GoalsTheme, goal: GoalsUnit<'goal'>): GoalsLink => ({
    href: `${theme.path}#${goal.anchor}`,
    title: goal.title,
})

/** Every goal marked `ai`, in page order, each linked to its anchor on its theme page. */
export const goalsAiLinks = (site: GoalsSite): GoalsLink[] =>
    site.themes.flatMap((theme) => theme.goals.filter((goal) => goal.ai).map((goal) => goalLink(theme, goal)))

/** A theme page and its goals as links, for a block elsewhere on the site that points at them. */
export interface GoalsThemeLinks extends GoalsLink {
    goals: GoalsLink[]
}

/**
 * The theme of a tier (for `pillar`, of that pillar number) as links to its page and its
 * goals. Undefined when this language does not build the theme's page.
 */
export function goalsThemeLinks(
    site: GoalsSite,
    tier: GoalsTier,
    pillar: GoalsPillar | null = null
): GoalsThemeLinks | undefined {
    const theme = site.themes.find((each) => each.theme.tier === tier && each.theme.pillar === pillar)

    return (
        theme && {
            goals: theme.goals.map((goal) => goalLink(theme, goal)),
            href: theme.path,
            title: theme.theme.title,
        }
    )
}

/** Path of a page in one language, or undefined when that language does not build it. */
export function goalsPagePath(site: GoalsSite, page: GoalsPage): string | undefined {
    if (page.kind === 'theme') return site.themes.find((theme) => theme.id === page.id)?.path
    if (page.kind === 'fiscal') return site.fiscal ? goalsFiscalPath(site.lang) : undefined
    if (!site.complete) return undefined

    return page.kind === 'hub' ? goalsHubPath(site.lang) : goalsAllPath(site.lang)
}

/** Every page one language builds, in a stable order. */
export const goalsPages = (site: GoalsSite): GoalsPage[] => [
    ...(site.complete ? ([{ kind: 'hub' }, { kind: 'all' }] as const) : []),
    ...(site.fiscal ? ([{ kind: 'fiscal' }] as const) : []),
    ...site.themes.map((theme) => ({ id: theme.id, kind: 'theme' as const })),
]

export type GoalsSites = Record<Lang, GoalsSite>

/** The languages a page exists in, with its path in each: the hreflang set. */
export const goalsAlternates = (sites: GoalsSites, page: GoalsPage): Partial<Record<Lang, string>> =>
    Object.fromEntries(
        LANGS.flatMap((lang) => {
            const path = goalsPagePath(sites[lang], page)

            return path ? [[lang, path]] : []
        })
    )

/**
 * Header language links for a page: its counterpart where one exists, otherwise that
 * language's front page, so the switch never leads to a 404.
 */
export const goalsLanguageLinks = (alternates: Partial<Record<Lang, string>>): Record<Lang, string> =>
    Object.fromEntries(LANGS.map((lang) => [lang, alternates[lang] ?? `/${lang}/`])) as Record<Lang, string>

export const buildGoalsSites = (units: GoalsUnit[]): GoalsSites =>
    Object.fromEntries(LANGS.map((lang) => [lang, buildGoalsSite(units, lang)])) as GoalsSites

/** Canonical slug of a path: no leading or trailing slash, the form Head and ogId take. */
const slugOf = (path: string): string => path.replace(/^\/|\/$/g, '')

/**
 * The PageLayout props that depend on which languages a page exists in: hreflang only for
 * those, header language links that never 404, and `noindex` until GOALS_INDEXABLE flips.
 */
export function goalsPageHead(
    sites: GoalsSites,
    lang: Lang,
    page: GoalsPage,
    indexable: boolean = GOALS_INDEXABLE
): { hreflangLangs: Lang[]; langAlternates: Record<Lang, string>; noindex: boolean; slug: string } {
    const alternates = goalsAlternates(sites, page)
    const own = alternates[lang]
    if (!own) throw new Error(`goals: no ${page.kind} page in ${lang}`)

    return {
        hreflangLangs: LANGS.filter((l) => alternates[l] !== undefined),
        langAlternates: goalsLanguageLinks(alternates),
        noindex: !indexable,
        slug: slugOf(own),
    }
}

/** Title of a page as the hero shows it; the hub and the full-text page add the slogan or a suffix themselves. */
export function goalsPageTitle(site: GoalsSite, page: GoalsPage): string {
    if (page.kind === 'theme') return site.themes.find((theme) => theme.id === page.id)?.theme.title ?? ''
    if (page.kind === 'fiscal') return site.fiscal?.title ?? ''

    return site.hub?.title ?? ''
}

/** One generated OG card per goals page; none while the section is noindex (PageLayout then uses the default card). */
export const goalsOgCards = (
    sites: GoalsSites,
    indexable: boolean = GOALS_INDEXABLE
): Array<{ emphasis?: string; lang: Lang; slug: string; title: string }> =>
    indexable
        ? LANGS.flatMap((lang) =>
              goalsPages(sites[lang]).flatMap((page) => {
                  const path = goalsPagePath(sites[lang], page)
                  if (!path) return []

                  return [
                      {
                          emphasis: page.kind === 'hub' ? sites[lang].hub?.emphasis : undefined,
                          lang,
                          slug: slugOf(path),
                          title: goalsPageTitle(sites[lang], page),
                      },
                  ]
              })
          )
        : []

export interface GoalsLlmsLink {
    description: string
    lang: Lang
    title: string
    url: string
}

/**
 * The goals pages as llms.txt entries: the hub, each theme and the fiscal page. The
 * full-text page repeats them and is left out. Empty while the section is noindex.
 */
export const goalsLlmsLinks = (sites: GoalsSites, indexable: boolean = GOALS_INDEXABLE): GoalsLlmsLink[] =>
    indexable
        ? LANGS.flatMap((lang) => {
              const site = sites[lang]
              const link = (page: GoalsPage, description: string | undefined): GoalsLlmsLink[] => {
                  const url = goalsPagePath(site, page)

                  return url ? [{ description: description ?? '', lang, title: goalsPageTitle(site, page), url }] : []
              }

              return [
                  ...link({ kind: 'hub' }, site.hub?.description),
                  ...site.themes.flatMap((theme) => link({ id: theme.id, kind: 'theme' }, theme.theme.description)),
                  ...link({ kind: 'fiscal' }, site.fiscal?.description),
              ]
          })
        : []

/** Segments a theme slug may not take, per language. */
export const RESERVED_THEME_SLUGS: Record<Lang, string[]> = Object.fromEntries(
    LANGS.map((lang) => [lang, [GOALS_ALL_SEGMENTS[lang], GOALS_FISCAL_SEGMENTS[lang]]])
) as Record<Lang, string[]>

/** Throws with every structural problem at once, so one build shows the whole list. */
export function assertGoalsStructure(units: GoalsUnit[]): void {
    const problems = structureProblems(units, RESERVED_THEME_SLUGS)
    if (problems.length > 0) throw new Error(`goals collection:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
}

/** What a goal's "read more" list needs of a published blog post. */
export interface GoalsPostRef {
    id: number
    lang: Lang
    title: string
    url: string
}

/**
 * Every unit with its `relatedPosts` ids resolved to the published posts of the unit's own
 * language, in the order the ids are given. An id with no published post in that language
 * is left out, so a post that is still scheduled or untranslated shows no dead link.
 */
export const withRelatedPosts = (units: GoalsUnit[], posts: GoalsPostRef[]): GoalsUnit[] =>
    units.map((unit) => ({
        ...unit,
        related: unit.relatedPosts.flatMap((id) => {
            const post = posts.find((each) => each.id === id && each.lang === unit.lang)

            return post ? [{ href: post.url, title: post.title }] : []
        }),
    }))

/** Fragment id of a goal's numbered source, e.g. `siirrettavat-hankinnat-source-1`. */
export const goalSourceId = (anchor: string, n: number): string => `${anchor}-source-${n}`

/** `[^2]` in a goal's rendered body → a superscript link to source 2 of that goal. */
export const linkFootnotes = (html: string, anchor: string, label: string): string =>
    html.replace(
        /\[\^(\d+)\]/g,
        (_match, n: string) =>
            `<sup class="goal-ref"><a href="#${goalSourceId(anchor, Number(n))}" aria-label="${label} ${n}">${n}</a></sup>`
    )

/** Moves every heading `by` levels down (h2 → h3 for 1), capped at h6: a page body nested under a section heading. */
export const shiftHeadings = (html: string, by: number): string =>
    by === 0
        ? html
        : html.replace(
              /<(\/?)h([1-6])\b/g,
              (_match, slash: string, level: string) => `<${slash}h${Math.min(6, Number(level) + by)}`
          )

/** Wraps each table in a focusable scroll container, so a wide table never widens the page. */
export const wrapTables = (html: string, label: string): string =>
    html
        .replace(/<table\b/g, `<div class="table-scroll" role="region" aria-label="${label}" tabindex="0"><table`)
        .replace(/<\/table>/g, '</table></div>')

/** One row of the summary table that opens the costing body. */
export interface FiscalSummaryRow {
    label: string
    /** The amount as the author wrote it, such as "−4,11". */
    text: string
    /** The bold bottom line. */
    total: boolean
    value: number
}

export interface FiscalSummary {
    /** The body ahead of the summary table: the opening paragraph. */
    lead: string
    /** The body after the summary table. */
    rest: string
    rows: FiscalSummaryRow[]
    /** The header of the amount column, such as "mrd € vuodessa". */
    unit: string
}

/** Text of a rendered cell. Repeats until stable, so a tag split by a removed one goes too. */
const stripTags = (html: string): string => {
    let text = html
    let previous = ''
    while (text !== previous) {
        previous = text
        text = text.replace(/<[^>]+>/g, '')
    }
    return text.trim()
}

const rowCells = (table: string): string[][] =>
    [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((row) =>
        [...(row[1] ?? '').matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g)].map((cell) => cell[1] ?? '')
    )

/**
 * Lifts the summary table out of the costing body, so the page can draw it as a chart.
 * The table counts only when it comes before the first section heading and every amount
 * parses; otherwise the body stays as it is and the table renders as a table.
 */
export const splitFiscalSummary = (html: string): FiscalSummary | undefined => {
    const table = /<table\b[\s\S]*?<\/table>/.exec(html)
    const firstHeading = html.search(/<h2\b/)

    if (!table || (firstHeading !== -1 && table.index > firstHeading)) {
        return undefined
    }

    const [head = [], ...body] = rowCells(table[0])
    const rows = body.map(([label = '', amount = '']) => ({
        label: stripTags(label),
        text: stripTags(amount),
        total: /<strong\b/.test(label),
        value: Number(stripTags(amount).replace('−', '-').replace(',', '.')),
    }))

    if (rows.length === 0 || rows.some((row) => Number.isNaN(row.value))) {
        return undefined
    }

    return {
        lead: html.slice(0, table.index),
        rest: html.slice(table.index + table[0].length),
        rows,
        unit: stripTags(head[1] ?? ''),
    }
}

/**
 * Folds each `##` section of a body into a closed `<details>`, with the heading as its
 * summary. A section that opens with a table also shows that table's header amount, so
 * the reader sees the total without opening the rows.
 */
export const foldSections = (html: string): string =>
    html
        .split(/(?=<h2\b)/)
        .map((section) => {
            const heading = /^<h2\b[^>]*>[\s\S]*?<\/h2>/.exec(section)

            if (!heading) {
                return section
            }

            const body = section.slice(heading[0].length)
            const total =
                /^\s*<table\b[^>]*>\s*<thead>\s*<tr>\s*<th\b[^>]*>[\s\S]*?<\/th>\s*<th\b[^>]*>([\s\S]*?)<\/th>/.exec(
                    body
                )
            const amount = total ? `<span class="goal-fold-total">${stripTags(total[1] ?? '')}</span>` : ''

            return `<details class="goal-fold"><summary>${heading[0]}${amount}</summary>${body}</details>`
        })
        .join('')

let cache: Promise<GoalsSites> | undefined

/*
 * v8 ignore start -- requires getCollection(), which needs Astro's content-layer data
 * store (see the same note in src/lib/posts.ts); exercised by `npm run build`.
 */
async function loadGoalsSites(): Promise<GoalsSites> {
    const units = withRelatedPosts((await getCollection('goals')).map(toGoalsUnit), await getAllPosts())
    assertGoalsStructure(units)

    return buildGoalsSites(units)
}

export const getGoalsSites = (): Promise<GoalsSites> => (cache ??= loadGoalsSites())
/* v8 ignore stop */
