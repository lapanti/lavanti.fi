import type { APIRoute, GetStaticPaths } from 'astro'
import type { Lang } from '../../../content/nav'
import type { GoalsTheme } from '../../../lib/goals'

import { LANGS } from '../../../content/nav'
import { getGoalsSites } from '../../../lib/goals'
import { themeFileMarkdown } from '../../../lib/goalsMarkdown'
import { GOALS_SEGMENTS } from '../../../lib/goalsRoutes'

/*
 * One theme as Markdown, /fi/tavoitteet/<theme>.md, beside the theme's page and built
 * from the same units.
 */
export const getStaticPaths: GetStaticPaths = async () => {
    const sites = await getGoalsSites()

    return LANGS.flatMap((lang) =>
        sites[lang].themes.map((theme) => ({
            params: { goals: GOALS_SEGMENTS[lang], lang, page: theme.slug },
            props: { theme },
        }))
    )
}

export const GET: APIRoute = async ({ params, props, site }) => {
    const sites = await getGoalsSites()
    const { theme } = props as { theme: GoalsTheme }

    return new Response(themeFileMarkdown(theme, site!.href, sites[params.lang as Lang]), {
        headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
    })
}
