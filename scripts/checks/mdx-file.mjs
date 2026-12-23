// Per-file MDX checks. The Validate content job runs these without installing packages.
import { readFileSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'

import { frontPageMetaDescription, sloganContent } from '../../src/content/slogan.ts'
import { stripSoftHyphens } from '../../src/lib/text.ts'
import { isQuestionHeading } from '../jev/faq.ts'
import { linkCount } from '../jev/links.ts'
import { loadTagLabels, PILLAR_TAGS } from '../jev/tags.ts'
import { fmField, splitMdx, wordCount } from './mdx-deep.ts'

const [rule, file] = process.argv.slice(2)
if (!file) {
    console.error(`Usage: ${rule}.sh FILE`)
    process.exit(1)
}

const repoPath = relative(join(import.meta.dirname, '../..'), file)
const entry = repoPath.match(/(?:^|\/)content\/(posts|newsletters)\/(\d+)\/(fi|sv|en)\.mdx$/)
const [, collection, entryId, entryLang] = entry ?? []
// Only the route below src/pages determines the locale, not a checkout parent named fi, sv or en.
const pageRoute = repoPath.split(/(?:^|\/)src\/pages\//).at(-1)
const locale = entryLang ?? pageRoute.match(/(?:^|\/)(fi|sv|en)\//)?.[1]
if (rule === 'style-fi' && locale !== 'fi') process.exit(0)

const { frontmatter, body } = splitMdx(readFileSync(file, 'utf8').replaceAll('\r\n', '\n'))
const lines = body.split('\n')
const fields = new Map()
for (const [line, key] of frontmatter.matchAll(/^(\w+):.*/gm)) {
    fields.set(key, fmField(line, key) ?? '')
}
const field = (key) => fields.get(key) ?? ''
const isPost = Boolean(collection) || field('layout').includes('PostLayout')
const metaPath = join(dirname(file), 'meta.json')
const meta = collection && rule !== 'style-fi' ? JSON.parse(readFileSync(metaPath, 'utf8')) : null

function error(message, hits = []) {
    process.stderr.write(`\x1b[31mERROR\x1b[0m [${file}] ${message}\n`)
    for (const hit of hits) process.stderr.write(`  line ${hit}\n`)
    process.exitCode = 1
}

function checkRequiredFields() {
    const required = ['pageTitle', 'title', 'description', 'lang', 'slug']
    if (!collection) required.push('layout')
    for (const key of required) {
        if (!fields.has(key)) error(`missing required frontmatter field: ${key}`)
    }
    if (collection && !meta.publishDate) {
        error('missing required field in meta.json: publishDate (required for blog posts)')
    } else if (!collection && isPost && !fields.has('publishDate')) {
        error('missing required frontmatter field: publishDate (required for blog posts)')
    }
}

function checkSlug() {
    const slug = field('slug')
    if (/[A-Z]/.test(slug)) error(`slug contains uppercase letters: '${slug}'`)
    if (slug.includes('_')) error(`slug contains underscores (use hyphens): '${slug}'`)
    if (slug.includes('\u00ad')) error(`slug contains a soft hyphen (U+00AD): '${slug}'`)

    // Two established blog URLs contain years. Newsletter ids have their own namespace.
    const legacyId = collection ? undefined : pageRoute.match(/(?:^|\/)blog\/(\d+)\//)?.[1]
    const exempt = collection !== 'newsletters' && ['20', '47'].includes(entryId ?? legacyId)
    if (!exempt && /(?:19|20)\d{2}/.test(slug)) {
        error(`slug contains a 4-digit year (makes content appear stale): '${slug}'`)
    }
    const folder = basename(dirname(file))
    if (legacyId && slug && slug !== folder) error(`slug '${slug}' does not match folder name '${folder}'`)
}

function seo() {
    checkRequiredFields()
    const lang = field('lang')
    if (locale && lang !== locale) {
        error(`lang '${lang}' does not match path locale '${locale}' — hreflang will be wrong`)
    }
    checkSlug()
    if (lines.some((line) => /^# [^#]/.test(line))) {
        error('H1 (# heading) found in body — layout already renders the title as H1')
    }
}

function hasQuestion(line) {
    const heading = /^#{2,3} (.+)/.exec(line)
    if (heading && isQuestionHeading(heading[1])) return true
    for (const match of line.matchAll(/heading=(["'])(.*?)\1/g)) {
        if (isQuestionHeading(match[2])) return true
    }
    return false
}

// JS \b is ASCII-only. Finnish and Swedish letters must participate in word boundaries.
const vague = [
    'affordable|quickly|recently|a lot of|various kinds|very quickly|quite quickly',
    'nopeasti|edullinen|edulliset|edullista|äskettäin|viime aikoina',
    'snabbt|prisvärd|prisvärda|prisvärt|nyligen',
].join('|')
const vagueWord = new RegExp(String.raw`(?<![\p{L}\p{N}_])(?:${vague})(?![\p{L}\p{N}_])`, 'iu')

function aeo() {
    const count = lines.filter(hasQuestion).length
    if (!count) error('no conversational (question-format) H2/H3 heading found — site style requires at least one')

    // Quoted source material in <details> stays verbatim. Keep the original body line numbers.
    const hits = []
    let inDetails = false
    for (const [index, line] of lines.entries()) {
        if (line.includes('<details>')) inDetails = true
        if (!inDetails && vagueWord.test(line)) hits.push(`${index + 1}:${line}`)
        if (line.includes('</details>')) inDetails = false
    }
    if (hits.length) error('vague quantifier(s) found — clarify the claim or cite a specific figure:', hits)

    const aiPost = collection
        ? meta.tags?.includes('artificial-intelligence')
        : isPost && frontmatter.includes('artificial-intelligence')
    if (aiPost && count < 3) error(`artificial-intelligence posts require ≥3 question-form H2/H3s; found ${count}`)
}

function checkLengths() {
    if (field('pageTitle')) {
        const title = stripSoftHyphens(field('pageTitle'))
        const final = title.startsWith('Lauri Lavanti') ? title : `${title} | Lauri Lavanti`
        const length = [...final].length
        if (length < 50 || length > 60) error(`pageTitle length ${length} (expected 50–60): "${final}"`)
    }
    let description = field('description')
    if (description && field('layout').includes('FrontPageLayout')) {
        const lang = field('lang')
        if (!(lang in sloganContent)) {
            const known = Object.keys(sloganContent).join(', ')
            error(`front page lang '${lang}' is not one of: ${known} — cannot check description length`)
            return
        }
        description = frontPageMetaDescription(lang, description)
    }
    const chars = [...description]
    if (description && (chars.length < 120 || chars.length > 160)) {
        error(`description length ${chars.length} (expected 120–160): "${chars.slice(0, 80).join('')}"`)
    }
}

function checkImages() {
    const filename = /^[\p{L}\p{N}_-]+\.(?:jpe?g|png|gif|webp|avif|svg)$/iu
    const hero = collection ? meta.heroImage : field('heroImage')
    if (hero) {
        const alt = field('alt')
        if (!alt) error('heroImage set but alt is missing — required for og:image:alt and accessibility')
        else if (filename.test(alt)) error(`alt looks like a filename: "${alt}" — use descriptive text`)
        else if (wordCount(alt) < 3) error(`alt is fewer than 3 words: "${alt}" — not descriptive enough`)
    }
    for (const [, alt, src] of body.matchAll(/!\[([^\]\n]*)\]\(([^)\n]*)\)/g)) {
        if (!alt) error(`body image with empty alt: ![](${src})`)
        else if (filename.test(alt)) error(`body image alt looks like a filename: "${alt}"`)
        else if (wordCount(alt) < 3) error(`body image alt fewer than 3 words: "${alt}"`)
    }
}

function legacyTags() {
    const rows = frontmatter.split('\n')
    const start = rows.findIndex((row) => row.startsWith('tags:'))
    if (start === -1) return []
    const tags = []
    for (const row of rows.slice(start + 1)) {
        if (!row.startsWith('  - ')) break
        tags.push(
            row
                .slice(4)
                .trim()
                .replace(/^(['"])(.*)\1$/, '$2')
        )
    }
    return tags
}

async function checkTags() {
    const tags = collection ? (meta.tags ?? []).map((tag) => tag.trim()) : legacyTags()
    if (!tags.length) {
        error('tags array is empty — add at least one tag')
    } else {
        // Use the tag files themselves, not the subset imported by the site's registry.
        const valid = new Set((await loadTagLabels()).map((tag) => tag.id))
        for (const tag of tags) {
            if (!valid.has(tag)) error(`unknown tag: '${tag}' — not found in src/content/tags`)
        }
    }
    const id = collection ? meta.id : field('id')
    if (Number(id) >= 43 && !tags.some((tag) => PILLAR_TAGS.includes(tag))) {
        error(`missing pillar tag (post #${id} ≥ 43) — add one of: ${PILLAR_TAGS.join(', ')}`)
    }
}

async function content() {
    checkLengths()
    const hits = []
    for (const [index, line] of lines.entries()) {
        if (/^## [^#]/.test(line)) break
        if (/^### [^#]/.test(line)) hits.push(`${index + 1}: ${line}`)
    }
    if (hits.length) error('H3 without preceding H2:', hits)
    checkImages()
    if (!isPost) return

    const links = lines.reduce((count, line) => count + linkCount({ body: line }), 0)
    if (links < 3) error(`internal links: ${links} (minimum 3) — add links to related content`)
    if (links > 10) error(`internal links: ${links} (maximum 10) — excessive link density`)
    if (collection !== 'newsletters') await checkTags()
}

const jargon = [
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

function styleFi() {
    if (!isPost) return
    for (const phrase of jargon) {
        const hits = lines.flatMap((line, i) => (line.toLowerCase().includes(phrase) ? [`${i + 1}:${line}`] : []))
        if (hits.length) error(`hallintokieli phrase detected: '${phrase}' — rewrite in plain Finnish`, hits)
    }
}

if (rule === 'seo') seo()
else if (rule === 'aeo') aeo()
else if (rule === 'content') await content()
else if (rule === 'style-fi') styleFi()
else throw new Error(`Unknown MDX check: ${rule}`)
