import type { GoalsSite, GoalsTheme, GoalsUnit } from './goals'

import { goalsLabels } from '../content/goals'
import { formatDate } from './campaignFinance'
import { goalsFiscalPath, goalsHubPath } from './goalsRoutes'

/*
 * The goals as plain Markdown (.agents/specs/goals/spec.md): `/fi/tavoitteet.md` and one
 * file per theme, built from the same units as the pages so the two cannot drift. Meant
 * for readers who paste the text elsewhere and for AI assistants, so every goal carries
 * the address of its own anchor and its sources as footnote definitions.
 */

const heading = (level: number, text: string): string => `${'#'.repeat(level)} ${text}`

/** Moves every ATX heading of a Markdown body `by` levels down, capped at h6. */
export const shiftMarkdownHeadings = (markdown: string, by: number): string =>
    markdown.replace(/^(#{1,6})(?= )/gm, (hashes) => '#'.repeat(Math.min(6, hashes.length + by)))

/** `[^1]` → `[^<anchor>-1]`: footnote labels are per goal, a Markdown file needs them unique. */
const scopeFootnotes = (body: string, anchor: string): string => body.replace(/\[\^(\d+)\]/g, `[^${anchor}-$1]`)

const sourceLine = (anchor: string, source: GoalsUnit<'goal'>['sources'][number]): string =>
    `[^${anchor}-${source.n}]: ${[source.publisher, source.title, source.date].filter(Boolean).join(', ')}. ${source.url}`

const blocks = (parts: Array<string | false | undefined>): string =>
    parts
        .filter((part): part is string => Boolean(part))
        .map((part) => part.trim())
        .join('\n\n')

/** One goal as a section whose heading is at `level`. `pageUrl` is the absolute address of the page it sits on. */
export function goalMarkdown(goal: GoalsUnit<'goal'>, level: number, pageUrl: string, site: GoalsSite): string {
    const t = goalsLabels[site.lang]
    const fiscal = site.fiscal && goal.price ? ` (${new URL(goalsFiscalPath(site.lang), pageUrl).href})` : ''
    const related = goal.related ?? []

    return blocks([
        heading(level, goal.title),
        `<${pageUrl}#${goal.anchor}>`,
        goal.summary,
        `**${t.why}.** ${scopeFootnotes(goal.body.trim(), goal.anchor)}`,
        `**${t.commitments}**`,
        goal.commitments.map((commitment, index) => `${index + 1}. ${commitment.text}`).join('\n'),
        goal.price && `**${t.price}:** ${goal.price}${fiscal}`,
        goal.proof && `**${t.proof}:** ${goal.proof}`,
        related.length > 0 && `**${t.related}**`,
        related.map((post) => `- [${post.title}](${new URL(post.href, pageUrl).href})`).join('\n'),
        goal.sources.map((source) => sourceLine(goal.anchor, source)).join('\n'),
    ])
}

/**
 * One theme with its goals. The theme's heading is at `level` and opens with the tier
 * label ("Pilari yksi: Talous toimivaksi"); the goals are one level below, or two when the
 * theme has groups, each of which then gets a heading of its own in between.
 */
function themeMarkdown(theme: GoalsTheme, level: number, origin: string, site: GoalsSite): string {
    const t = goalsLabels[site.lang]
    const pageUrl = new URL(theme.path, origin).href
    const { linkLine, pillar, sloganLine, tier, title } = theme.theme
    const goals =
        theme.groups.length > 0
            ? theme.groups.flatMap((group) => [
                  heading(level + 1, group.title),
                  ...group.goals.map((goal) => goalMarkdown(goal, level + 2, pageUrl, site)),
              ])
            : theme.goals.map((goal) => goalMarkdown(goal, level + 1, pageUrl, site))

    return blocks([
        heading(level, `${t.tier(tier, pillar)}: ${title}`),
        `*${sloganLine ?? linkLine}*`,
        theme.theme.body,
        heading(level + 1, theme.theme.question),
        theme.theme.answer,
        ...goals,
        theme.theme.also.length > 0 && heading(level + 1, t.also),
        theme.theme.also.map((item) => `- ${item}`).join('\n'),
    ])
}

const pageUnit = (unit: GoalsUnit<'closing' | 'fiscal' | 'story'> | undefined): string | undefined =>
    unit &&
    blocks([
        heading(2, unit.title),
        scopeFootnotes(shiftMarkdownHeadings(unit.body, 1), unit.anchor),
        unit.sources.map((source) => sourceLine(unit.anchor, source)).join('\n'),
    ])

/** One theme as its own file, e.g. `/fi/tavoitteet/<slug>.md`. */
export const themeFileMarkdown = (theme: GoalsTheme, origin: string, site: GoalsSite): string =>
    `${themeMarkdown(theme, 1, origin, site)}\n`

/** The whole text in the order of the full-text page. Undefined when the language is not complete. */
export function goalsFileMarkdown(site: GoalsSite, origin: string): string | undefined {
    const { hub } = site
    if (!site.complete || !hub) return undefined
    const t = goalsLabels[site.lang]

    return `${blocks([
        heading(1, hub.pageTitle ?? `${hub.title}: ${hub.emphasis}`),
        `> ${hub.lede}`,
        [
            `<${new URL(goalsHubPath(site.lang), origin).href}>`,
            site.updatedDate && `${t.updated} ${formatDate(site.updatedDate, site.lang)}`,
        ]
            .filter(Boolean)
            .join(' · '),
        hub.storyShort,
        hub.body,
        pageUnit(site.story),
        ...site.themes.map((theme) => themeMarkdown(theme, 2, origin, site)),
        pageUnit(site.fiscal),
        pageUnit(site.closing),
    ])}\n`
}
