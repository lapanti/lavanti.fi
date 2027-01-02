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

export interface GoalsTheme {
    /** The theme's goals that exist in this language, by `order`. */
    goals: GoalsUnit<'goal'>[]
    /** The theme's id, the same in every language. */
    id: string
    path: string
    /** URL segment in this language. */
    slug: string
    theme: GoalsUnit<'theme'>
}

/** Everything the goals pages of one language are built from. */
export interface GoalsSite {
    /**
     * Every unit of the collection exists in this language, a hub and a theme among them.
     * The hub, the full-text page, the whole-text Markdown file and the PDF are built only then.
     */
    complete: boolean
    fiscal?: GoalsUnit<'fiscal'>
    hub?: GoalsUnit<'hub'>
    lang: Lang
    /** Themes whose own file exists in this language, in order. */
    themes: GoalsTheme[]
    /** Latest `updatedDate` among this language's units. */
    updatedDate?: string
}

/** A goals page, identified the same way in every language. */
export type GoalsPage = { id: string; kind: 'goal' | 'theme' } | { kind: 'all' | 'fiscal' | 'hub' }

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
 * is shared): a goal has a page once its own file and its theme's file are in the language.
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
        if (!theme) return []
        const slug = theme.slug ?? theme.unit

        return [
            {
                goals: mine
                    .filter(isKind('goal'))
                    .filter((goal) => goal.theme === theme.theme)
                    .toSorted(byOrder),
                id: theme.theme,
                path: goalsSubPath(lang, slug),
                slug,
                theme,
            },
        ]
    })

    const [fiscal, hub] = [one('fiscal'), one('hub')]
    const dates = mine.flatMap((unit) => (unit.updatedDate ? [unit.updatedDate] : []))

    return {
        complete: Boolean(hub) && themes.length > 0 && structure.every((unit) => has(unit.unit)),
        fiscal,
        hub,
        lang,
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

/** A goal's own page, e.g. `/fi/tavoitteet/<slug>/`: the goal file's `slug`, else its unit id. */
export const goalsGoalPath = (goal: GoalsUnit<'goal'>): string => goalsSubPath(goal.lang, goal.slug ?? goal.unit)

/** Every goal that has a page in this language, theme by theme. */
export const goalsOfSite = (site: GoalsSite): GoalsUnit<'goal'>[] => site.themes.flatMap((theme) => theme.goals)

const goalOf = (site: GoalsSite, unitId: string): GoalsUnit<'goal'> | undefined =>
    goalsOfSite(site).find((goal) => goal.unit === unitId)

/** Path of a page in one language, or undefined when that language does not build it. */
export function goalsPagePath(site: GoalsSite, page: GoalsPage): string | undefined {
    if (page.kind === 'goal') {
        const goal = goalOf(site, page.id)

        return goal && goalsGoalPath(goal)
    }
    if (page.kind === 'theme') return site.themes.find((theme) => theme.id === page.id)?.path
    if (page.kind === 'fiscal') return site.fiscal ? goalsFiscalPath(site.lang) : undefined
    if (!site.complete) return undefined

    return page.kind === 'hub' ? goalsHubPath(site.lang) : goalsAllPath(site.lang)
}

/** What a goal's own page shows around the goal block. */
export interface GoalsGoalPage {
    goal: GoalsUnit<'goal'>
    /** The other goals of the same theme, in order, each linked to its page. */
    others: GoalsLink[]
    /** The goal's theme; `href` is left out when this language does not build the page it points at. */
    theme: { href?: string; title: string }
}

/** The page of one goal in one language, or undefined when that language does not build it. */
export function goalsGoalPage(site: GoalsSite, unitId: string): GoalsGoalPage | undefined {
    const theme = site.themes.find((each) => each.goals.some((goal) => goal.unit === unitId))
    const goal = theme?.goals.find((each) => each.unit === unitId)

    return (
        theme &&
        goal && {
            goal,
            others: theme.goals
                .filter((each) => each !== goal)
                .map((each) => ({ href: goalsGoalPath(each), title: each.title })),
            theme: { href: theme.path, title: theme.theme.title },
        }
    )
}

/** Every page one language builds, in a stable order. */
export const goalsPages = (site: GoalsSite): GoalsPage[] => [
    ...(site.complete ? ([{ kind: 'hub' }, { kind: 'all' }] as const) : []),
    ...(site.fiscal ? ([{ kind: 'fiscal' }] as const) : []),
    ...site.themes.map((theme) => ({ id: theme.id, kind: 'theme' as const })),
    ...goalsOfSite(site).map((goal) => ({ id: goal.unit, kind: 'goal' as const })),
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

/** Title of a page as its h1 shows it; the hub and the full-text page add the slogan or a suffix themselves. */
export function goalsPageTitle(site: GoalsSite, page: GoalsPage): string {
    if (page.kind === 'goal') return goalOf(site, page.id)?.title ?? ''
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
 * The goals pages as llms.txt entries: the hub, each theme, each goal and the fiscal page.
 * The full-text page repeats them and is left out. Empty while the section is noindex.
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
                  ...goalsOfSite(site).flatMap((goal) => link({ id: goal.unit, kind: 'goal' }, goal.summary)),
                  ...link({ kind: 'fiscal' }, site.fiscal?.description),
              ]
          })
        : []

/** Segments the slug of a page under the hub may not take, per language. */
export const RESERVED_GOALS_SLUGS: Record<Lang, string[]> = Object.fromEntries(
    LANGS.map((lang) => [lang, [GOALS_ALL_SEGMENTS[lang], GOALS_FISCAL_SEGMENTS[lang]]])
) as Record<Lang, string[]>

/** Throws with every structural problem at once, so one build shows the whole list. */
export function assertGoalsStructure(units: GoalsUnit[]): void {
    const problems = structureProblems(units, RESERVED_GOALS_SLUGS)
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
