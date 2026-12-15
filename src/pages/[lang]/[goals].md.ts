import type { APIRoute, GetStaticPaths } from 'astro'
import type { Lang } from '../../content/nav'

import { LANGS } from '../../content/nav'
import { getGoalsSites } from '../../lib/goals'
import { goalsFileMarkdown } from '../../lib/goalsMarkdown'
import { GOALS_SEGMENTS } from '../../lib/goalsRoutes'

/*
 * The whole goals text as Markdown, /fi/tavoitteet.md (/sv/mal.md, /en/goals.md), built
 * from the same units as the pages. Only for a language in which every unit exists.
 */
export const getStaticPaths: GetStaticPaths = async () => {
    const sites = await getGoalsSites()

    return LANGS.filter((lang) => sites[lang].complete).map((lang) => ({
        params: { goals: GOALS_SEGMENTS[lang], lang },
    }))
}

export const GET: APIRoute = async ({ params, site }) => {
    const sites = await getGoalsSites()
    const markdown = goalsFileMarkdown(sites[params.lang as Lang], site!.href)

    return new Response(markdown, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } })
}
