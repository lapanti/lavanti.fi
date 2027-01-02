/**
 * updated-date.ts
 *
 * Guards the `updatedDate` freshness signal: when a page's or post's content
 * changes, `updatedDate` must change with it. Search engines read the field as
 * schema.org `dateModified` and as the sitemap `lastmod`, so a stale value
 * misreports when the content was last revised.
 *
 * Runs from the commit-msg hook rather than pre-commit, because the opt-out
 * marker lives in the commit message and pre-commit runs before the message
 * exists. CI re-runs it across the whole PR as a backstop.
 *
 * A date already set to today counts as bumped, so a second edit on the same day
 * is fine — the field records the day of the revision, not a counter.
 *
 * Opt out for genuinely non-semantic edits (typography, a link swap) by putting
 * [skip-updated-date] in the commit message. It exempts only that commit's
 * edits; the date itself can still be bumped anywhere in the PR.
 *
 * Two shapes carry the field:
 *   - pages: `updatedDate` in the frontmatter of src/pages/<...>.mdx
 *   - collection entries (posts, newsletters): `updatedDate` in
 *     src/content/<collection>/<id>/meta.json, shared by the fi/sv/en siblings —
 *     so the entry, not the file, is the unit checked.
 *
 * src/content/campaignFinance.ts and src/content/campaignFinanceFigures.json count
 * as content of the three finance pages; src/content/pledges.json as content of the
 * three pledges pages; src/content/books.json,
 * src/content/games.json and src/content/topLists.json as content of the three game pages;
 * src/content/{fi,sv,en}-cv.ts as content of the CV page of that locale.
 */

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'

// eslint-disable-next-line import-x/extensions -- node --experimental-strip-types needs explicit extensions
import { helsinkiDateOf } from '../../src/lib/publishing.ts'
// eslint-disable-next-line import-x/extensions -- node --experimental-strip-types needs explicit extensions
import { FIGURES_PATH, FINANCE_PAGES, MODULE_PATH as FINANCE_MODULE } from '../ci/update-campaign-finance.ts'

export const SKIP_MARKER = '[skip-updated-date]'

const ENTRY_FILE = /^src[/\\]content[/\\](posts|newsletters)[/\\](\d+)[/\\](?:fi|sv|en)\.mdx$/
const ENTRY_META = /^src[/\\]content[/\\](posts|newsletters)[/\\](\d+)[/\\]meta\.json$/
/* A goals unit: src/content/goals/<unit>/{meta.json, fi.md, sv.md, en.md}; the date lives in meta.json. */
const GOALS_FILE = /^src[/\\]content[/\\](goals)[/\\]([a-z0-9-]+)[/\\](?:(?:fi|sv|en)\.md|meta\.json)$/
const PAGE_FILE = /^src[/\\]pages[/\\].+\.mdx$/

export const PLEDGES_PATH = 'src/content/pledges.json'

/** The pages that render the full pledges list; the election-page teaser follows the finance precedent and is not one. */
export const PLEDGE_PAGES = [
    'src/pages/fi/eduskuntavaalit/sitoumukset/index.mdx',
    'src/pages/sv/riksdagsvalet/ataganden/index.mdx',
    'src/pages/en/elections/pledges/index.mdx',
] as const

export const BOOKS_PATH = 'src/content/books.json'
export const GAMES_PATH = 'src/content/games.json'
export const TOP_LISTS_PATH = 'src/content/topLists.json'

/** The pages that render the game shelf and the top lists. */
export const GAME_PAGES = [
    'src/pages/fi/laurista/hylly/index.mdx',
    'src/pages/sv/om-lauri/hylla/index.mdx',
    'src/pages/en/about/shelf/index.mdx',
] as const

/** Each locale's CV data file and the one page that renders it. */
export const CV_PAGES: Readonly<Record<string, string>> = {
    'src/content/en-cv.ts': 'src/pages/en/about/cv/index.mdx',
    'src/content/fi-cv.ts': 'src/pages/fi/laurista/cv/index.mdx',
    'src/content/sv-cv.ts': 'src/pages/sv/om-lauri/cv/index.mdx',
}

export interface Offender {
    /** Where the reader-facing content lives: a page path or a post directory. */
    unit: string
    /** Where updatedDate must be bumped. */
    field: string
}

/** A unit is one page file, or one collection entry directory shared by its three locales. */
export function unitOf(file: string): { unit: string; field: string } | null {
    const normalised = file.replace(/\\/g, '/')
    const entry = ENTRY_FILE.exec(normalised) ?? ENTRY_META.exec(normalised) ?? GOALS_FILE.exec(normalised)
    if (entry) {
        const dir = `src/content/${entry[1]}/${entry[2]}`

        return { field: `${dir}/meta.json`, unit: dir }
    }
    if (PAGE_FILE.test(normalised)) {
        return { field: normalised, unit: normalised }
    }
    return null
}

/**
 * Every unit a changed file belongs to. The shared data files (campaign finance,
 * pledges, games, top lists, CVs) have no date of their own: a change to one is a change to each
 * of the pages that render it.
 */
export function unitsOf(file: string): { unit: string; field: string }[] {
    const normalised = file.replace(/\\/g, '/')
    if (normalised === FINANCE_MODULE || normalised === FIGURES_PATH) {
        return FINANCE_PAGES.map((page) => ({ field: page, unit: page }))
    }
    if (normalised === PLEDGES_PATH) {
        return PLEDGE_PAGES.map((page) => ({ field: page, unit: page }))
    }
    if ([BOOKS_PATH, GAMES_PATH, TOP_LISTS_PATH].includes(normalised)) {
        return GAME_PAGES.map((page) => ({ field: page, unit: page }))
    }
    const cvPage = CV_PAGES[normalised]
    if (cvPage) return [{ field: cvPage, unit: cvPage }]
    const unit = unitOf(file)

    return unit ? [unit] : []
}

/** Keep JSON structured: object key order is irrelevant, but array order and every nested field matter. */
export function withoutUpdatedDate(path: string, content: string): unknown {
    if (!path.endsWith('.json')) {
        if (!path.endsWith('.mdx') || ENTRY_FILE.test(path)) return content
        return content.replace(/^updatedDate:.*$/m, 'updatedDate: <ignored>')
    }

    let data: unknown
    try {
        data = JSON.parse(content)
    } catch (error) {
        // Malformed JSON is the schema check's problem, not ours — compare raw.
        if (!(error instanceof SyntaxError)) throw error
        return content
    }
    if (path.endsWith('meta.json') && data !== null && typeof data === 'object' && 'updatedDate' in data) {
        delete data.updatedDate
    }
    return data
}

/** Value of updatedDate, from either shape. Null when absent or unreadable. */
export function readUpdatedDate(path: string, content: string | null): string | null {
    if (content === null) return null
    if (path.endsWith('.json')) {
        try {
            const parsed = JSON.parse(content) as { updatedDate?: string }

            return parsed.updatedDate ?? null
        } catch {
            return null
        }
    }
    return /^updatedDate:\s*'?"?([\d-]+)'?"?\s*$/m.exec(content)?.[1] ?? null
}

function git(args: string[], cwd?: string, quiet = false): string {
    return execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        // A missing blob is an expected answer here, not an error worth printing.
        stdio: quiet ? ['ignore', 'pipe', 'ignore'] : ['ignore', 'pipe', 'inherit'],
    })
}

/** File content at a revision, or null when the path does not exist there. */
export function readBlob(rev: string, path: string, cwd?: string): string | null {
    try {
        return git(['show', `${rev}:${path}`], cwd, true)
    } catch {
        return null
    }
}

/**
 * Today in the site's date format, on the Helsinki calendar the dates are written in.
 * Not the machine clock: CI runs in UTC, where an updatedDate set just after midnight
 * in Helsinki is still "tomorrow".
 */
export function today(now = new Date()): string {
    return helsinkiDateOf(now)
}

export interface Revisions {
    /** Revision holding the proposed content: '' for the staged index, or a commit. */
    to: string
    /** Revision to compare against: 'HEAD', or a merge base. */
    from: string
    /** Paths that changed between them. */
    files: string[]
    /** Repository root to run git in. Defaults to the current directory. */
    cwd?: string
    /** Date that counts as already-bumped. Defaults to today. */
    now?: string
}

function commits(args: string[], cwd?: string): string[] {
    return git(['log', '--format=%H', ...args], cwd)
        .split('\n')
        .filter(Boolean)
}

function hasUnmarkedEdit(file: string, { cwd, from, to }: Revisions, skipped: ReadonlySet<string>): boolean {
    const contentAt = (rev: string): unknown => {
        const blob = readBlob(rev, file, cwd)

        return blob === null ? undefined : withoutUpdatedDate(file, blob)
    }

    // Only a net change to an existing file needs a bump. An intermediate deletion is still an edit.
    const before = contentAt(from)
    const after = contentAt(to)
    if (before === undefined || after === undefined || isDeepStrictEqual(before, after)) return false
    if (!skipped.size) return true

    // A marked edit and an unmarked edit (or just a key reorder) can touch the very same file.
    return commits([`${from}..${to}`, '--', file], cwd).some(
        (sha) => !skipped.has(sha) && !isDeepStrictEqual(contentAt(`${sha}^`), contentAt(sha))
    )
}

/** Units whose content changed without a matching updatedDate bump. */
export function findOffenders(revisions: Revisions): Offender[] {
    const { cwd, files, from, now = today(), to } = revisions
    const skipped = new Set(to ? commits(['--fixed-strings', `--grep=${SKIP_MARKER}`, `${from}..${to}`], cwd) : [])
    const units = new Map<string, Offender>()
    for (const file of files) {
        const affected = unitsOf(file)
        if (!affected.length || !hasUnmarkedEdit(file, revisions, skipped)) continue
        for (const target of affected) units.set(target.unit, target)
    }

    const offenders: Offender[] = []
    for (const { field, unit } of units.values()) {
        const before = readUpdatedDate(field, readBlob(from, field, cwd))
        const after = readUpdatedDate(field, readBlob(to, field, cwd))
        if (before === null) continue
        // Already dated today is as good as bumped: the page was revised today.
        if (after === now) continue
        // Unchanged, or moved backwards — neither describes a fresh revision.
        if (after === null || after <= before) offenders.push({ field, unit })
    }
    return offenders
}

function usage(): never {
    console.error('usage: updated-date.ts [--message <file>] [--base <ref>]')
    process.exit(2)
}

function main(argv: string[]): void {
    let messageFile: string | null = null
    let base: string | null = null
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--message') messageFile = argv[++i] ?? usage()
        else if (argv[i] === '--base') base = argv[++i] ?? usage()
        else usage()
    }

    /*
     * Range mode compares a whole branch; staged mode compares the pending commit.
     * git addresses the index as ':path', so the staged revision prefix is empty.
     */
    if (!base && messageFile && readFileSync(messageFile, 'utf8').includes(SKIP_MARKER)) return
    const to = base ? 'HEAD' : ''
    const from = base ? git(['merge-base', base, to]).trim() : 'HEAD'
    const diffArgs = base ? [from, to] : ['--cached']
    const files = git(['diff', '--name-only', '--diff-filter=ACMR', '-z', ...diffArgs])
        .split('\0')
        .filter(Boolean)
    const offenders = findOffenders({ files, from, to })
    if (offenders.length === 0) return

    console.error('\nupdatedDate not bumped for changed content:\n')
    for (const { unit, field } of offenders) {
        console.error(`  ${unit}`)
        console.error(`    bump updatedDate in ${field}`)
    }
    console.error(
        `\nupdatedDate feeds schema.org dateModified and the sitemap lastmod, so it must` +
            `\ntrack real revisions. Set it to ${today()}, or add ${SKIP_MARKER} to the commit` +
            `\nmessage when the edit changes nothing a reader or a crawler would notice.\n`
    )
    process.exit(1)
}

if (import.meta.filename === process.argv[1]) main(process.argv.slice(2))
