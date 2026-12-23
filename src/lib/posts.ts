import { type CollectionEntry, getCollection } from 'astro:content'
import rehypeStringify from 'rehype-stringify'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'

import { getImage } from './images'
import { isPublishedBy } from './publishing'
import { siteToday } from './siteToday'

export const stripImportsExports = (raw: string): string =>
    raw.replace(/^(import\s+.+|export\s+const\s+components\s*=.+)$/gm, '')

/** Word count and reading time (200 wpm) of an MDX body, shared by every collection. */
export const bodyStats = (rawBody: string | undefined): { readingTime: number; wordCount: number } => {
    const wordCount = stripImportsExports(rawBody ?? '')
        .trim()
        .split(/\s+/)
        .filter(Boolean).length

    return { readingTime: Math.ceil(wordCount / 200), wordCount }
}

export type Post = CollectionEntry<'posts'>['data'] & {
    entry: CollectionEntry<'posts'>
    readingTime: number
    url: string
    wordCount: number
}

/** Shape shared by every localized collection entry that has per-locale alternates. */
export interface LocalizedEntry {
    id: number
    lang: Post['lang']
    publishDate: string
    url: string
}

/**
 * Display order is newest-first by publishDate, with id as a stable tiebreaker.
 * Keying on the date (not id) keeps ordering correct for far-future scheduled
 * entries, whose id — assigned at authoring time — can be lower than entries that
 * publish earlier but are authored later. Shared with the newsletters collection.
 */
export const byPublishDateThenId = <T extends Pick<LocalizedEntry, 'id' | 'publishDate'>>(a: T, b: T): number =>
    b.publishDate.localeCompare(a.publishDate) || b.id - a.id

let cache: Promise<Post[]> | undefined

/*
 * v8 ignore start -- requires getCollection(), which needs Astro's content-layer
 * data store populated by a prior astro build/dev/sync in-process; a plain vitest
 * run doesn't trigger that (known upstream limitation, withastro/astro#7051,
 * #12836), so this is exercised by `npm run build` and the e2e suite instead.
 */
async function loadAllPosts(): Promise<Post[]> {
    const entries = await getCollection('posts')
    const today = siteToday()

    return (
        entries
            /*
             * Scheduled publishing: future-dated posts are built only in dev; the
             * nightly scheduled-publish workflow deploys them once the date arrives.
             */
            .filter((entry) => import.meta.env.DEV || isPublishedBy(entry.data.publishDate, today))
            .map((entry) => ({
                ...entry.data,
                ...bodyStats(entry.body),
                entry,
                url: `/${entry.data.lang}/blog/${entry.data.id}/${entry.data.slug}/`,
            }))
            .toSorted(byPublishDateThenId)
    )
}

export const getAllPosts = (): Promise<Post[]> => (cache ??= loadAllPosts())
/* v8 ignore stop */

export const buildAlternatesMap = <T extends Pick<LocalizedEntry, 'id' | 'lang' | 'url'>>(
    entries: T[],
    id: number
): Record<Post['lang'], string> => {
    const result = {} as Record<Post['lang'], string>
    for (const p of entries.filter((p) => p.id === id)) {
        result[p.lang] = p.url
    }
    return result
}

/* v8 ignore next 2 -- thin getAllPosts() wrapper, see the ignore note above */
export const getPostAlternates = async (id: number): Promise<Record<Post['lang'], string>> =>
    buildAlternatesMap(await getAllPosts(), id)

export interface ExcerptQuery {
    currentSlug?: string
    excludeIds?: number[]
    lang: Post['lang']
    limit?: number
    onlyIds?: number[]
    /** Ids to show first, in this order (from src/lib/related.ts); the rest keep their existing order. */
    rankedIds?: number[]
    relatedTags?: string[]
    tag?: string
}

/** Items whose id is in rankedIds come first in that order; the others follow in their existing order. */
export const byRankedIds = <T extends Pick<LocalizedEntry, 'id'>>(items: T[], rankedIds: number[]): T[] => {
    const rank = new Map(rankedIds.map((id, index) => [id, index]))
    const ranked = items.filter((item) => rank.has(item.id)).toSorted((a, b) => rank.get(a.id)! - rank.get(b.id)!)

    return [...ranked, ...items.filter((item) => !rank.has(item.id))]
}

export const sortByRelatedTags = (posts: Post[], relatedTags: string[]): Post[] =>
    posts
        .map<[Post, number]>((p) => [p, relatedTags.reduce((sum, t) => sum + (p.tags.includes(t) ? 1 : 0), 0)])
        .toSorted(([a, aPoints], [b, bPoints]) => (aPoints === bPoints ? byPublishDateThenId(a, b) : bPoints - aPoints))
        .map(([p]) => p)

export const filterExcerptPosts = (posts: Post[], q: ExcerptQuery): Post[] => {
    const filtered = posts
        .filter((p) => p.lang === q.lang)
        .filter((p) => !q.currentSlug || p.slug !== q.currentSlug)
        .filter((p) => !q.tag || p.tags.includes(q.tag))
        .filter((p) => !q.onlyIds || q.onlyIds.includes(p.id))
        .filter((p) => !q.excludeIds || !q.excludeIds.includes(p.id))

    const sorted = q.relatedTags ? sortByRelatedTags(filtered, q.relatedTags) : filtered
    const ordered = q.rankedIds ? byRankedIds(sorted, q.rankedIds) : sorted

    return q.limit ? ordered.slice(0, q.limit) : ordered
}

export const getExcerptPosts = async (q: ExcerptQuery): Promise<Post[]> => filterExcerptPosts(await getAllPosts(), q)

const MDX_DECLARATION = /^(?:import\s+(?:[^'"]+\sfrom\s*)?['"]|export\s+const\s+components\s*=)/
const MDX_COMMENT = /^\{\s*\/\*.*?\*\/\s*\}/s
const MDX_COMPONENT_START = /^<([A-Z]\w*)(?=\s|\/>)/
const MDX_TAG_TOKEN = /(?:\s(\w+)\s*=\s*)?("[^"]*"|'[^']*')|`[^`]*`|[{}>]/g

// A standalone JSX tag must not swallow subsequent Markdown as a single HTML block.
const sourceParser = unified()
    .use(remarkParse)
    .data('micromarkExtensions', [{ disable: { null: ['htmlFlow'] } }])
const processor = unified().use(remarkParse).use(remarkRehype, { allowDangerousHtml: true }).use(rehypeStringify)

function rssLabel(name: string, attrs: Record<string, string>): string {
    const label = attrs.caption || attrs.title || attrs.alt
    if (!label) return ''

    const text = label.replace(/[\\`*_[\]()<>.!#+&~-]/g, '\\$&')
    if (name === 'ImageWithCaption' && attrs.image) return `[${text}](<${getImage(attrs.image, 'body').src}>)`
    if (name === 'VideoEmbed' && attrs.videoId)
        return `[${text}](<https://www.youtube.com/watch?v=${encodeURIComponent(attrs.videoId)}>)`

    return text
}

/** Read quoted strings as units and skip expressions, whose `>` may be an arrow, not the end of a tag. */
function rssMarkup(source: string): { label: string; length: number } | undefined {
    const comment = MDX_COMMENT.exec(source)
    if (comment) return { label: '', length: comment[0].length }
    const name = MDX_COMPONENT_START.exec(source)?.[1]
    if (!name) return

    const attrs: Record<string, string> = {}
    let depth = 0
    for (const token of source.matchAll(MDX_TAG_TOKEN)) {
        const [value, key, literal] = token
        if (value === '{') depth++
        if (value === '}') depth--
        if (depth !== 0) continue
        if (key) attrs[key] = literal.slice(1, -1)
        if (value !== '>') continue
        if (source[token.index - 1] !== '/') return

        return { label: rssLabel(name, attrs), length: token.index + 1 }
    }
}

/*
 * Replace complete source spans before rendering: a comment containing a link
 * spans several Markdown nodes. Only start matches in prose or tags, never in
 * inline code, fenced code or a link destination.
 */
function rssMarkdown(body: string): string {
    if (!body.includes('/*') && !body.includes('<')) return body
    const { children } = sourceParser.parse(body)
    const candidates: number[] = []
    const visit = (node: (typeof children)[number]) => {
        if ('children' in node) node.children.forEach(visit)
        if (node.type !== 'text' && node.type !== 'html') return
        const start = node.position?.start.offset
        const end = node.position?.end.offset
        if (start === undefined || end === undefined) return
        for (const token of body.slice(start, end).matchAll(/[<{]/g)) candidates.push(start + token.index)
    }
    children.forEach(visit)

    let result = ''
    let cursor = 0
    for (const offset of candidates) {
        if (offset < cursor) continue
        const markup = rssMarkup(body.slice(offset))
        if (!markup) continue

        result += body.slice(cursor, offset)
        cursor = offset + markup.length
        if (!markup.label) continue

        const startsLine = !body.slice(body.lastIndexOf('\n', offset - 1) + 1, offset).trim()
        const endsLine = /^[ \t]*(?:\r?\n|$)/.test(body.slice(cursor))
        result += startsLine && endsLine ? `\n\n${markup.label}\n\n` : markup.label
    }

    return result + body.slice(cursor)
}

/** Render Markdown for RSS without running Astro components or rewriting code examples. */
export const getPostHtml = async (post: Post, absolutePostUrl: string): Promise<string> => {
    const body = rssMarkdown(post.entry.body ?? '')
    const tree = processor.parse(body)
    tree.children = tree.children.filter((node) => {
        if (node.type !== 'paragraph' || !node.position) return true

        return !MDX_DECLARATION.test(body.slice(node.position.start.offset, node.position.end.offset))
    })

    // Links, images and reference definitions share the Markdown `url` field.
    const resolveUrls = (node: (typeof tree.children)[number]) => {
        if ('url' in node && !URL.canParse(node.url)) node.url = new URL(node.url, absolutePostUrl).href
        if ('children' in node) node.children.forEach(resolveUrls)
    }
    tree.children.forEach(resolveUrls)

    return processor.stringify(await processor.run(tree))
}
