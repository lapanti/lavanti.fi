import type { Loader, LoaderContext, ParseDataOptions } from 'astro/loaders'
import type { Lang } from '../nav'

import { glob } from 'astro/loaders'
import { readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

/** `<base>/<unit>/<lang>.md` → the unit id and the language, which the files themselves do not repeat. */
export const goalFileRef = (filePath: string): { lang: Lang; unit: string } => ({
    lang: basename(filePath, '.md') as Lang,
    unit: basename(dirname(filePath)),
})

/**
 * Loader of the `goals` collection: `<base>/<unit>/{meta.json, fi.md, sv.md, en.md}`
 * (.agents/specs/goals/spec.md). Plain Markdown, so the built-in glob() loader renders
 * each body to HTML at load time. Like localizedCollectionLoader it merges the shared
 * meta.json into every language file's frontmatter before schema validation; unlike it,
 * the language and the unit id come from the path, and a missing language file is simply
 * a missing entry.
 */
export function goalsLoader({ base, name }: { base: string; name: string }): Loader {
    const inner = glob({
        base,
        /* The default id is the frontmatter `slug`, which a theme may set and two languages may share. */
        generateId: ({ entry }) => entry.replace(/\.md$/, ''),
        pattern: '*/{fi,sv,en}.md',
    })

    return {
        load: async (context: LoaderContext) => {
            const originalParseData = context.parseData.bind(context)

            context.parseData = async <TData extends Record<string, unknown>>(options: ParseDataOptions<TData>) => {
                const { data, filePath } = options
                if (!filePath) return originalParseData(options)

                /* Re-read per file rather than cached, so an `astro dev` edit to meta.json is never served stale. */
                const meta: Record<string, unknown> = JSON.parse(
                    readFileSync(join(dirname(filePath), 'meta.json'), 'utf-8')
                )

                return originalParseData({ ...options, data: { ...meta, ...data, ...goalFileRef(filePath) } as TData })
            }

            await inner.load(context)
        },
        name,
    }
}
