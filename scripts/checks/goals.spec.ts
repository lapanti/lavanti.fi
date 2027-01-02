import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import { checkGoals, missingFields, overflowProblems, parseFrontmatter, readUnits, relatedPostProblems } from './goals'

const root = mkdtempSync(join(tmpdir(), 'goals-check-'))
afterAll(() => rmSync(root, { force: true, recursive: true }))

const writeUnit = (dir: string, unit: string, meta: unknown, files: Record<string, string>): void => {
    mkdirSync(join(dir, unit), { recursive: true })
    writeFileSync(join(dir, unit, 'meta.json'), typeof meta === 'string' ? meta : JSON.stringify(meta))
    for (const [name, source] of Object.entries(files)) writeFileSync(join(dir, unit, name), source)
}

describe('parseFrontmatter', () => {
    it('reads scalars, lists of scalars and lists of flat maps', () => {
        const { body, data } = parseFrontmatter(
            [
                '---',
                '# a comment',
                'title: "Quoted: \\"title\\"" # trailing',
                "summary: 'It''s single'",
                'price: Bare text # note',
                'count: 12',
                'ratio: -1.5',
                'flag: true',
                'off: false',
                'nothing: null',
                'empty: []',
                'also:',
                '  - First',
                '  - "Second"',
                'commitments:',
                '  - id: first',
                '    text: "Do it"',
                '  - id: second',
                '    text: Do more',
                '---',
                'Body text.',
                '',
            ].join('\n')
        )

        expect(data).toEqual({
            also: ['First', 'Second'],
            commitments: [
                { id: 'first', text: 'Do it' },
                { id: 'second', text: 'Do more' },
            ],
            count: 12,
            empty: [],
            flag: true,
            nothing: null,
            off: false,
            price: 'Bare text',
            ratio: -1.5,
            summary: "It's single",
            title: 'Quoted: "title"',
        })
        expect(body).toBe('Body text.\n')
    })

    it('throws on YAML it would misread', () => {
        expect(() => parseFrontmatter('No frontmatter')).toThrow('no frontmatter block')
        expect(() => parseFrontmatter('---\ntitle: >\n  folded\n---\n')).toThrow('unsupported YAML')
        expect(() => parseFrontmatter('---\ntitle: "open\n---\n')).toThrow('unterminated string')
        expect(() => parseFrontmatter("---\ntitle: 'open\n---\n")).toThrow('unterminated string')
        expect(() => parseFrontmatter('---\n  stray: line\n---\n')).toThrow('frontmatter line 2: unsupported YAML')
        expect(() => parseFrontmatter('---\ntitle: T\n  - orphan\n---\n')).toThrow('unsupported YAML')
    })
})

describe('readUnits', () => {
    it('returns nothing for a directory that does not exist', () => {
        expect(readUnits(join(root, 'missing'))).toEqual({ problems: [], units: [] })
    })

    it('merges meta.json, frontmatter and the path, and reports unreadable files', () => {
        const dir = join(root, 'read')
        writeUnit(
            dir,
            'a-page',
            { anchor: 'a', kind: 'fiscal' },
            { 'fi.md': '---\ntitle: T\n---\nBody.', 'sv.md': 'x' }
        )
        writeUnit(dir, 'broken', '{', {})
        writeUnit(dir, 'odd', { kind: 'poem' }, {})

        const { problems, units } = readUnits(dir)

        expect(units).toEqual([{ anchor: 'a', body: 'Body.', kind: 'fiscal', lang: 'fi', title: 'T', unit: 'a-page' }])
        expect(problems).toHaveLength(3)
        expect(problems[0]).toBe('a-page/sv.md: no frontmatter block')
        expect(problems[1]).toMatch(/^broken\/meta\.json: /)
        expect(problems[2]).toBe('odd/meta.json: kind "poem" is not one of goal, theme, hub, fiscal')
    })
})

describe('missingFields', () => {
    it('lists the frontmatter keys a unit of its kind lacks', () => {
        const unit = { anchor: 'h', body: '', kind: 'hub', lang: 'fi', order: 1, title: 'T', unit: 'the-hub' }

        expect(missingFields([{ ...unit, description: ' ' }])).toEqual([
            'the-hub/fi.md: "description" is missing or empty',
            'the-hub/fi.md: "lede" is missing or empty',
            'the-hub/fi.md: "emphasis" is missing or empty',
        ])
        expect(missingFields([{ ...unit, kind: 'unknown' }])).toEqual([])
    })
})

describe('overflowProblems', () => {
    const unit = { anchor: 'x', body: '', lang: 'fi', order: 1, unit: 'x' }

    it('accepts headings that fit a phone screen', () => {
        expect(
            overflowProblems([
                { ...unit, emphasis: 'Teknologiaa omilla ehdoillamme', kind: 'hub', title: 'Tavoitteeni' },
                { ...unit, kind: 'fiscal', title: 'Laskelma' },
                { ...unit, kind: 'goal', title: 'Digitaalisenitsenäisyydenedistämisohjelma' },
            ])
        ).toEqual([])
    })

    it('flags a hero heading with a word too long to fit', () => {
        const long = 'Digitaalisenitsenäisyydenedistämisohjelmakokonaisuus'
        const problems = overflowProblems([
            { ...unit, kind: 'theme', title: long },
            { ...unit, kind: 'fiscal', title: long },
            { ...unit, kind: 'hub', title: long },
        ])

        expect(problems.length).toBeGreaterThanOrEqual(2)
        expect(overflowProblems([{ ...unit, kind: 'theme', title: long }])).toEqual([])
        expect(problems[0]).toMatch(/^x\/fi\.md: title: segment ".+" estimated \d+px > \d+px .*add a soft hyphen/)
    })
})

describe('checkGoals', () => {
    it('passes the collection in the repository', () => {
        expect(checkGoals('src/content/goals')).toEqual([])
    })

    it('collects read, schema, structure and editorial problems', () => {
        const dir = join(root, 'check')
        writeUnit(
            dir,
            'a-theme',
            { anchor: 'a-theme', kind: 'theme', order: 1, theme: 'a-theme' },
            { 'fi.md': '---\ntitle: Teema\n---\n' }
        )
        writeUnit(
            dir,
            'a-goal',
            { anchor: 'a-goal', kind: 'goal', order: 1, theme: 'a-theme' },
            { 'fi.md': '---\ntitle: Tavoite\nsummary: Lyhyesti.\nslug: kaikki\n---\nLyhyt.' }
        )

        const problems = checkGoals(dir)

        expect(problems).toContain('a-theme/fi.md: "standLine" is missing or empty')
        expect(problems).toContain('a-goal/fi.md: slug "kaikki" is taken by a fixed goals page')
        expect(problems.some((problem) => problem.startsWith('a-goal/fi.md: body is 1 words'))).toBe(true)
    })
})

describe('relatedPostProblems', () => {
    it('flags a related post id that has no Finnish post', () => {
        const posts = join(root, 'posts')
        mkdirSync(join(posts, '3'), { recursive: true })
        writeFileSync(join(posts, '3', 'fi.mdx'), '')
        const unit = (lang: string) => ({ body: '', kind: 'goal', lang, relatedPosts: [3, 8], unit: 'goal-a' })

        expect(
            relatedPostProblems([unit('fi'), unit('sv'), { ...unit('fi'), relatedPosts: undefined }], posts)
        ).toEqual(['goal-a/meta.json: relatedPosts names post 8, which has no fi.mdx'])
    })
})
