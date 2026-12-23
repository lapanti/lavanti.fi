import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { after, test } from 'node:test'

const checks = join(import.meta.dirname, '..', 'scripts', 'checks')
const fixtures = join(checks, 'fixtures')
const fixture = (name) => join(fixtures, `${name}.txt`)
const read = (name) => readFileSync(fixture(name), 'utf8')
const root = mkdtempSync(join(tmpdir(), "author's MDX "))
after(() => rmSync(root, { recursive: true, force: true }))

function stage(path, text, meta) {
    const file = join(root, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
    if (meta) writeFileSync(join(dirname(file), 'meta.json'), JSON.stringify(meta))
    return file
}

// Exercise the executable hook commands. A shell error must not pass a negative test.
function check(rule, file, ...expected) {
    const script = `${rule}.sh`
    test(`${script}: ${relative(file.startsWith(root) ? root : fixtures, file)}`, () => {
        const result = spawnSync(join(checks, script), [file], { encoding: 'utf8' })
        assert.ifError(result.error)
        assert.equal(result.status, expected.length ? 1 : 0, result.stderr || 'No diagnostics on stderr')
        assert.equal(result.stdout, '')
        if (!expected.length) assert.equal(result.stderr, '')
        else assert.ok(result.stderr.startsWith(`\x1b[31mERROR\x1b[0m [${file}] `), result.stderr)
        for (const text of expected) {
            assert.ok(result.stderr.includes(text), `Expected "${text}" in:\n${result.stderr}`)
        }
    })
}

const valid = fixture('valid-en-post')
check('seo', valid)
check('seo', fixture('missing-fields-post'), 'field: pageTitle', 'field: slug', 'field: title', 'field: description')
check('seo', fixture('bad-slug-post'), 'slug contains underscores', 'slug contains a 4-digit year')
check('seo', fixture('h1-in-body-post'), 'H1 (# heading) found in body')
const mismatch = stage('sv/checkout/src/pages/en/blog/99/lang-mismatch-post/index.mdx', read('lang-mismatch-post'))
check('seo', mismatch, "lang 'sv' does not match path locale 'en' — hreflang will be wrong")
const badSlug = read('valid-en-post').replace('valid-fixture-post', 'Bad\u00adslug')
check('seo', stage('en/blog/99/old/index.mdx', badSlug), 'uppercase letters', 'soft hyphen', 'does not match folder')

check('aeo', valid)
check('aeo', fixture('no-question-heading-post'), 'no conversational (question-format) H2/H3 heading')
check('aeo', fixture('vague-quantifiers-post'), 'vague quantifier(s) found', '  line 4:Many', '  line 5:that')
check('aeo', fixture('ai-few-questions-post'), 'require ≥3 question-form H2/H3s; found 1')
check('aeo', fixture('ai-three-questions-post'))

check('content', valid)
check('content', fixture('missing-alt-post'), 'heroImage set but alt is missing', 'body image with empty alt')
const quotedTitle = (value) => `---\npageTitle: ${JSON.stringify(value)}\n---\n`
check('content', stage('quoted.mdx', quotedTitle('A short talk on "freedom" and technology')))
const tooLong = 'What happens when a system calls itself "open" and locks you out'
check('content', stage('quoted-long.mdx', quotedTitle(tooLong)), 'pageTitle length 80', tooLong)
const title = `Lauri Lavanti ${'ä'.repeat(44)}''\u00ad🌲`
const description = `${'ö'.repeat(159)}🌲`
check('content', stage('limits.mdx', `---\npageTitle: '${title}'\ndescription: '${description}'\n---\n`))
const frontPage = `---\nlayout: FrontPageLayout.astro\nlang: fi\ndescription: '${description}'\n---\n`
check('content', stage('fi/index.mdx', frontPage), 'description length')
const unknownLang = `${frontPage.replace('lang: fi', 'lang: de')}### First\n`
const unknownLangError = "front page lang 'de' is not one of: en, fi, sv"
check('content', stage('de/index.mdx', unknownLang), unknownLangError, '  line 1: ### First')
const missingLang = frontPage.replace('lang: fi\n', '')
check('content', stage('no-lang/index.mdx', missingLang), "front page lang '' is not one of: en, fi, sv")
const invalid = stage('invalid.mdx', `---\npageTitle: Short\ndescription: Short\n---\n### First\n![åäö.jpg](pic.jpg)`)
check('content', invalid, 'pageTitle length 21', 'description length 5', '  line 1: ### First', 'filename: "åäö.jpg"')

const jargon = read('jargon-fi-post')
const finnish = stage('en/checkout/src/pages/fi/blog/99/jargon-fi-post/index.mdx', jargon)
check('seo', finnish)
check('style-fi', finnish, "hallintokieli phrase detected: 'on syytä huomata'", '  line 4:On')
check('style-fi', stage('fi/page.mdx', jargon.replace('PostLayout', 'PageLayout')))
check('style-fi', stage('fi/checkout/src/pages/sv/post.mdx', jargon))

const text = read('valid-fi-newsletter')
const newsletter = (id, body) =>
    stage(`src/content/newsletters/${id}/fi.mdx`, body, {
        id,
        publishDate: '2026-04-25',
        sent: '2026-03-14',
        updatedDate: '2026-04-25',
    })
const issue = newsletter(1, text)
for (const rule of ['seo', 'aeo', 'content', 'style-fi']) check(rule, issue)
check('aeo', newsletter(2, text.replace(/^## .*$/m, '## Mitään uutta')), 'no conversational')
check('style-fi', newsletter(3, `${text}\nON SYYTÄ HUOMATA.`), "hallintokieli phrase detected: 'on syytä huomata'")
check('content', newsletter(4, text.replaceAll('](/', '](https://example.org/')), 'internal links: 0 (minimum 3)')
check('content', newsletter(5, text + '[link](/fi/)'.repeat(8)), 'internal links: 11 (maximum 10)')
for (const id of [20, 47]) {
    const year = read('year-slug-fi-newsletter')
    check('seo', newsletter(id, year), 'slug contains a 4-digit year')
    check('seo', stage(`src/content/posts/${id}/fi.mdx`, year, { id, publishDate: '2026-04-25' }))
}

const ai = { id: 43, publishDate: '2026-04-25', tags: ['artificial-intelligence'] }
const post = stage('src/content/posts/43/fi.mdx', text, ai)
check('aeo', post, 'require ≥3 question-form H2/H3s; found 1')
check('content', post)
const headings = `---\nlang: sv\n---
## Mitä nyt
### Päättääkö kunta
<Pillar heading='Är det så' />
<details>
Äskettäin, quickly, prisvärd
</details>
Edullinenkin`
check('aeo', stage('src/content/posts/43/sv.mdx', headings))
check('aeo', stage('vague.mdx', `${headings}\nÄSKETTÄIN`), '  line 8:ÄSKETTÄIN')
const badPost = stage('src/content/posts/44/en.mdx', text, { heroImage: 'pic', id: 44, tags: ['unknown'] })
check('seo', badPost, 'missing required field in meta.json: publishDate', "lang 'fi' does not match path locale 'en'")
check('content', badPost, 'heroImage set but alt is missing', "unknown tag: 'unknown'", 'missing pillar tag (post #44')
