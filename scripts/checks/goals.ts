/**
 * goals.ts
 *
 * Content check for the goals collection, src/content/goals/<unit>/{meta.json, fi.md,
 * sv.md, en.md} (.agents/specs/goals/spec.md). The units are plain Markdown, so the MDX
 * validators (seo.sh, aeo.sh, content.sh, style-fi.sh, mdx-deep.ts, check-overflow.mjs)
 * never see them; this script applies the same rules to them, plus the unit format:
 *
 *   - structure (src/lib/goalsRules.ts structureProblems, which the build also enforces):
 *     Finnish first, one hub/story/closing/fiscal, unique theme ids, slugs, orders and
 *     fragment ids, every goal under an existing theme and, where the theme has groups,
 *     in one of them; a tier per theme (one foundation, one goal, pillars 1–3), with a
 *     sloganLine for the goal tier and a linkLine for the others
 *   - lengths and wording (editorialProblems): description 120–160 characters, goal and
 *     theme word budgets, a question-form heading per theme, a figure per goal, footnotes
 *     matching meta.json sources, no H1 in a body, no year in a slug, no vague quantifier,
 *     no hallintokieli
 *   - display headings that would overflow a phone screen (check-overflow.mjs metrics)
 *   - every post id in a unit's `relatedPosts` has a Finnish post under src/content/posts
 *
 * Usage: node --experimental-strip-types scripts/checks/goals.ts [dir]
 * Exit 0 = clean (also when the directory holds no units). Exit 1 = one line per problem.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

/* eslint-disable import-x/extensions -- node --experimental-strip-types needs explicit extensions */
import { GOALS_ALL_SEGMENTS, GOALS_FISCAL_SEGMENTS } from '../../src/lib/goalsRoutes.ts'
import { editorialProblems, type RuleUnit, structureProblems } from '../../src/lib/goalsRules.ts'
import { findOverflows, HERO_GEOMETRIES, PLATE_HEADING_GEOMETRIES } from '../check-overflow.mjs'
/* eslint-enable import-x/extensions */

const LANGS = ['fi', 'sv', 'en']
const KINDS = ['goal', 'theme', 'hub', 'story', 'closing', 'fiscal']
const KEY = /^([A-Za-z][\w-]*):(?:\s+(.*))?$/

/** A YAML scalar of the kind the unit format uses: quoted or bare, on one line. */
function scalar(raw: string, where: string): unknown {
    const value = raw.trim()
    if (value.startsWith('"')) {
        const end = /^"(?:[^"\\]|\\.)*"/.exec(value)
        if (!end || !/^\s*(#.*)?$/.test(value.slice(end[0].length))) throw new Error(`${where}: unterminated string`)

        return JSON.parse(end[0])
    }
    if (value.startsWith("'")) {
        const end = /^'(?:[^']|'')*'/.exec(value)
        if (!end || !/^\s*(#.*)?$/.test(value.slice(end[0].length))) throw new Error(`${where}: unterminated string`)

        return end[0].slice(1, -1).replaceAll("''", "'")
    }
    if (value === '[]') return []
    if (/^[|>[{&*!%@`]/.test(value))
        throw new Error(`${where}: unsupported YAML ("${value.slice(0, 20)}"); use a quoted one-line string`)
    const bare = value.replace(/\s+#.*$/, '')
    if (bare === '' || bare === 'null' || bare === '~') return null
    if (bare === 'true' || bare === 'false') return bare === 'true'

    return /^-?\d+(\.\d+)?$/.test(bare) ? Number(bare) : bare
}

/**
 * Frontmatter and body of a unit file. Reads the subset of YAML the unit format is
 * written in (one-line scalars, lists of scalars, lists of flat maps) and throws on
 * anything else, so a construct this parser would misread fails the check rather than
 * passing unexamined. The build itself parses the files with Astro's own YAML parser.
 */
export function parseFrontmatter(source: string): { body: string; data: Record<string, unknown> } {
    const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/.exec(source)
    if (!match) throw new Error('no frontmatter block')
    const data: Record<string, unknown> = {}
    let list: unknown[] | undefined
    let item: Record<string, unknown> | undefined

    match[1].split(/\r?\n/).forEach((line, index) => {
        const where = `frontmatter line ${index + 2}`
        if (/^\s*(#.*)?$/.test(line)) return

        const top = KEY.exec(line)
        if (top) {
            item = undefined
            list = top[2] === undefined || top[2].trim() === '' ? [] : undefined
            data[top[1]] = list ?? scalar(top[2] ?? '', where)

            return
        }

        const entry = /^\s+-\s+(.*)$/.exec(line)
        if (entry && list) {
            const first = KEY.exec(entry[1])
            item = first ? { [first[1]]: scalar(first[2] ?? '', where) } : undefined
            list.push(item ?? scalar(entry[1], where))

            return
        }

        const more = /^\s+(.*)$/.exec(line)
        const field = more && KEY.exec(more[1])
        if (field && item) {
            item[field[1]] = scalar(field[2] ?? '', where)

            return
        }

        throw new Error(`${where}: unsupported YAML ("${line.trim().slice(0, 30)}")`)
    })

    return { body: match[2], data }
}

/** Every unit file under `root` as a flat rule unit, plus the files that could not be read. */
export function readUnits(root: string): { problems: string[]; units: RuleUnit[] } {
    const problems: string[] = []
    const units: RuleUnit[] = []
    if (!existsSync(root)) return { problems, units }

    for (const entry of readdirSync(root, { withFileTypes: true }).filter((each) => each.isDirectory())) {
        const dir = join(root, entry.name)
        let meta: Record<string, unknown>
        try {
            meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'))
        } catch (error) {
            problems.push(`${entry.name}/meta.json: ${error instanceof Error ? error.message : String(error)}`)
            continue
        }
        if (!KINDS.includes(String(meta.kind)))
            problems.push(`${entry.name}/meta.json: kind "${String(meta.kind)}" is not one of ${KINDS.join(', ')}`)

        for (const lang of LANGS.filter((each) => existsSync(join(dir, `${each}.md`)))) {
            try {
                const { body, data } = parseFrontmatter(readFileSync(join(dir, `${lang}.md`), 'utf8'))
                units.push({ ...meta, ...data, body, kind: String(meta.kind), lang, unit: entry.name })
            } catch (error) {
                problems.push(`${entry.name}/${lang}.md: ${error instanceof Error ? error.message : String(error)}`)
            }
        }
    }

    return { problems, units }
}

const REQUIRED: Record<string, string[]> = {
    closing: ['title', 'description'],
    fiscal: ['title', 'description'],
    goal: ['title', 'summary'],
    hub: ['title', 'description', 'lede', 'storyShort', 'emphasis'],
    story: ['title', 'description'],
    /* `sloganLine` or `linkLine`, depending on the tier: structureProblems(). */
    theme: ['title', 'standLine', 'question', 'answer', 'description'],
}

/** Frontmatter keys a unit of its kind cannot do without; the build's schema rejects the same. */
export const missingFields = (units: RuleUnit[]): string[] =>
    units.flatMap((unit) =>
        (REQUIRED[unit.kind] ?? [])
            .filter((key) => typeof unit[key] !== 'string' || unit[key].trim() === '')
            .map((key) => `${unit.unit}/${unit.lang}.md: "${key}" is missing or empty`)
    )

/**
 * Display headings that would run off a phone screen: the hero H1 (hub title and slogan,
 * theme and fiscal titles) and the hub's plate headings (story and closing titles).
 * Same glyph metrics and geometries as check-overflow.mjs uses for the MDX pages.
 */
export function overflowProblems(units: RuleUnit[]): string[] {
    const checks = units.flatMap((unit) => {
        const text = (key: string): string => (typeof unit[key] === 'string' ? unit[key] : '')
        const hero = ['hub', 'theme', 'fiscal'].includes(unit.kind)
            ? [
                  { field: 'title', geometries: HERO_GEOMETRIES, value: text('title') },
                  { field: 'emphasis', geometries: HERO_GEOMETRIES, value: text('emphasis') },
              ]
            : []
        const plate = ['story', 'closing'].includes(unit.kind)
            ? [{ field: 'title', geometries: PLATE_HEADING_GEOMETRIES, value: text('title') }]
            : []

        return [...hero, ...plate].map((check) => ({ ...check, unit }))
    })

    return checks.flatMap(({ field, geometries, unit, value }) =>
        findOverflows(value, geometries).map(
            ({ availPx, fontPx, label, segment, widthPx }) =>
                `${unit.unit}/${unit.lang}.md: ${field}: segment "${segment}" estimated ${Math.round(widthPx)}px > ${availPx}px (${label}, ${fontPx}px); add a soft hyphen (U+00AD)`
        )
    )
}

/**
 * `relatedPosts` ids with no Finnish post under `postsRoot`. Finnish is written first, so a
 * post without `fi.mdx` does not exist; a missing translation is no problem, because the
 * page of that language leaves the link out.
 */
export const relatedPostProblems = (units: RuleUnit[], postsRoot: string): string[] =>
    units
        .filter((unit) => unit.lang === 'fi' && Array.isArray(unit.relatedPosts))
        .flatMap((unit) =>
            (unit.relatedPosts as unknown[])
                .filter((id) => !existsSync(join(postsRoot, String(id), 'fi.mdx')))
                .map((id) => `${unit.unit}/meta.json: relatedPosts names post ${String(id)}, which has no fi.mdx`)
        )

/** Every problem of the collection under `root`, one line each. */
export function checkGoals(root: string, postsRoot = 'src/content/posts'): string[] {
    const { problems, units } = readUnits(root)
    const reserved = Object.fromEntries(
        LANGS.map((lang) => [
            lang,
            [GOALS_ALL_SEGMENTS[lang as keyof typeof GOALS_ALL_SEGMENTS], GOALS_FISCAL_SEGMENTS[lang as 'fi']],
        ])
    )

    return [
        ...problems,
        ...missingFields(units),
        ...structureProblems(units, reserved),
        ...editorialProblems(units),
        ...overflowProblems(units),
        ...relatedPostProblems(units, postsRoot),
    ]
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url)

if (isMain) {
    const root = process.argv[2] ?? 'src/content/goals'
    const problems = checkGoals(root)
    for (const problem of problems) process.stderr.write(`\x1b[31mERROR\x1b[0m [goals] ${problem}\n`)
    if (problems.length === 0) console.log(`OK: goals collection under ${root} verified`)
    process.exitCode = problems.length > 0 ? 1 : 0
}
