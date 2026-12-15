import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { FIGURES_PATH, FINANCE_PAGES } from '../ci/update-campaign-finance'
import {
    BOOKS_PATH,
    CV_PAGES,
    findOffenders,
    GAME_PAGES,
    GAMES_PATH,
    PLEDGE_PAGES,
    PLEDGES_PATH,
    readUpdatedDate,
    today,
    TOP_LISTS_PATH,
    unitOf,
    unitsOf,
    withoutUpdatedDate,
} from './updated-date'

describe('unitOf', () => {
    it('treats a page as its own unit, carrying updatedDate in its frontmatter', () => {
        expect(unitOf('src/pages/fi/yhteystiedot/index.mdx')).toEqual({
            field: 'src/pages/fi/yhteystiedot/index.mdx',
            unit: 'src/pages/fi/yhteystiedot/index.mdx',
        })
    })

    it('folds every locale of a post into one unit keyed on its meta.json', () => {
        const expected = { field: 'src/content/posts/77/meta.json', unit: 'src/content/posts/77' }
        expect(unitOf('src/content/posts/77/fi.mdx')).toEqual(expected)
        expect(unitOf('src/content/posts/77/sv.mdx')).toEqual(expected)
        expect(unitOf('src/content/posts/77/meta.json')).toEqual(expected)
    })

    it('folds every locale of a newsletter issue into one unit keyed on its meta.json', () => {
        const expected = { field: 'src/content/newsletters/1/meta.json', unit: 'src/content/newsletters/1' }
        expect(unitOf('src/content/newsletters/1/en.mdx')).toEqual(expected)
        expect(unitOf('src/content/newsletters/1/meta.json')).toEqual(expected)
    })

    it('folds every file of a goals unit into one unit keyed on its meta.json', () => {
        const expected = {
            field: 'src/content/goals/talous-toimivaksi/meta.json',
            unit: 'src/content/goals/talous-toimivaksi',
        }
        expect(unitOf('src/content/goals/talous-toimivaksi/fi.md')).toEqual(expected)
        expect(unitOf('src/content/goals/talous-toimivaksi/sv.md')).toEqual(expected)
        expect(unitOf('src/content/goals/talous-toimivaksi/meta.json')).toEqual(expected)
        expect(unitOf('src/content/goals/talous-toimivaksi/notes.txt')).toBeNull()
    })

    it('ignores files that carry no updatedDate', () => {
        expect(unitOf('src/components/Footer.astro')).toBeNull()
        expect(unitOf('src/content/footer.ts')).toBeNull()
        expect(unitOf('README.md')).toBeNull()
    })
})

describe('withoutUpdatedDate', () => {
    it('blanks the frontmatter field so a bump alone reads as unchanged', () => {
        const a = "---\nlang: fi\nupdatedDate: '2026-01-01'\n---\nBody\n"
        const b = "---\nlang: fi\nupdatedDate: '2026-09-11'\n---\nBody\n"
        expect(withoutUpdatedDate('page.mdx', a)).toBe(withoutUpdatedDate('page.mdx', b))
    })

    it('keeps a real body change visible', () => {
        const a = "---\nupdatedDate: '2026-01-01'\n---\nBody\n"
        const b = "---\nupdatedDate: '2026-01-01'\n---\nDifferent\n"
        expect(withoutUpdatedDate('page.mdx', a)).not.toBe(withoutUpdatedDate('page.mdx', b))
    })

    it('ignores object key order at every level and the root date in meta.json', () => {
        const a = '{"authors":[{"name":"A","role":"writer"}],"updatedDate":"2026-01-01"}'
        const b = '{"updatedDate":"2026-09-11","authors":[{"role":"writer","name":"A"}]}'
        expect(withoutUpdatedDate('meta.json', a)).toStrictEqual(withoutUpdatedDate('meta.json', b))
    })

    it('keeps nested dates and dates in data files whose pages carry the revision date', () => {
        const a = '{"updatedDate":"2026-01-01"}'
        const b = '{"updatedDate":"2026-01-02"}'
        expect(withoutUpdatedDate('meta.json', `{"credit":${a}}`)).not.toStrictEqual(
            withoutUpdatedDate('meta.json', `{"credit":${b}}`)
        )
        expect(withoutUpdatedDate(FIGURES_PATH, a)).not.toStrictEqual(withoutUpdatedDate(FIGURES_PATH, b))
    })
})

describe('readUpdatedDate', () => {
    it('reads both shapes', () => {
        expect(readUpdatedDate('page.mdx', "updatedDate: '2026-09-11'\n")).toBe('2026-09-11')
        expect(readUpdatedDate('meta.json', '{"updatedDate":"2026-09-11"}')).toBe('2026-09-11')
    })

    it('returns null when absent or unreadable', () => {
        expect(readUpdatedDate('page.mdx', 'lang: fi\n')).toBeNull()
        expect(readUpdatedDate('meta.json', 'not json')).toBeNull()
        expect(readUpdatedDate('page.mdx', null)).toBeNull()
    })
})

describe('findOffenders', () => {
    const repo = mkdtempSync(join(tmpdir(), 'updated-date-'))
    const git = (...args: string[]): string => execFileSync('git', args, { cwd: repo, encoding: 'utf8' })
    const write = (path: string, content: string): void => {
        mkdirSync(join(repo, path, '..'), { recursive: true })
        writeFileSync(join(repo, path), content)
    }
    const page = (date: string, body: string): string => `---\nlang: fi\nupdatedDate: '${date}'\n---\n${body}\n`
    const commit = (message: string): void => {
        git('add', '-A')
        git('commit', '-qm', message)
    }
    const head = () => git('rev-parse', 'HEAD').trim()
    const check = (...args: string[]) =>
        spawnSync(process.execPath, [join(import.meta.dirname, 'updated-date.ts'), ...args], {
            cwd: repo,
            encoding: 'utf8',
        })
    const metadata = {
        authors: [{ name: 'A', role: 'writer' }, { name: 'B' }],
        externalPublications: [{ date: '2026-01-01', name: 'Paper' }],
        heroImageCredit: { creator: 'A' },
        id: 77,
        updatedDate: '2026-01-01',
    }

    /*
     * The pre-commit hook runs this spec with git's hook env set. GIT_INDEX_FILE in
     * particular would point every git call here, findOffenders' included, at the
     * real repo's index, and the fixture commits would overwrite it.
     */
    const hookEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.startsWith('GIT_')))
    beforeAll(() => {
        for (const key of Object.keys(hookEnv)) delete process.env[key]
        git('init', '-q')
        git('config', 'user.email', 't@example.com')
        git('config', 'user.name', 'Test')
        write('src/pages/fi/sivu/index.mdx', page('2026-01-01', 'Alkuperäinen'))
        mkdirSync(join(repo, 'src/content/posts/77'), { recursive: true })
        write('src/content/posts/77/meta.json', JSON.stringify(metadata))
        write('src/content/posts/77/fi.mdx', '---\nslug: x\n---\nTeksti\n')
        commit('seed')
    })
    afterAll(() => {
        rmSync(repo, { force: true, recursive: true })
        Object.assign(process.env, hookEnv)
    })

    const staged = (files: string[]) => findOffenders({ cwd: repo, files, from: 'HEAD', now: '2026-09-11', to: '' })

    it('flags a page whose body changed without a bump', () => {
        write('src/pages/fi/sivu/index.mdx', page('2026-01-01', 'Muutettu'))
        git('add', '-A')
        expect(staged(['src/pages/fi/sivu/index.mdx'])).toEqual([
            { field: 'src/pages/fi/sivu/index.mdx', unit: 'src/pages/fi/sivu/index.mdx' },
        ])
    })

    it('passes once the page bumps its date', () => {
        write('src/pages/fi/sivu/index.mdx', page('2026-09-11', 'Muutettu'))
        git('add', '-A')
        expect(staged(['src/pages/fi/sivu/index.mdx'])).toEqual([])
    })

    it('passes when only the date moved', () => {
        write('src/pages/fi/sivu/index.mdx', page('2026-09-12', 'Muutettu'))
        git('add', '-A')
        expect(staged(['src/pages/fi/sivu/index.mdx'])).toEqual([])
    })

    it.each([
        ['publication date', { externalPublications: [{ date: '2026-01-02', name: 'Paper' }] }],
        ['author role', { authors: [{ name: 'A', role: 'editor' }, { name: 'B' }] }],
        ['author order', { authors: metadata.authors.toReversed() }],
        ['image credit', { heroImageCredit: { creator: 'B' } }],
    ])('flags a changed %s in otherwise unchanged metadata', (label, change) => {
        const field = 'src/content/posts/77/meta.json'
        write(field, JSON.stringify({ ...metadata, ...change }))
        git('add', field)
        expect(staged([field]), label).toEqual([{ field, unit: 'src/content/posts/77' }])
    })

    it("flags a post whose locale file changed, pointing at the post's meta.json", () => {
        write('src/content/posts/77/fi.mdx', '---\nslug: x\n---\nToinen teksti\n')
        git('add', '-A')
        expect(staged(['src/content/posts/77/fi.mdx'])).toEqual([
            { field: 'src/content/posts/77/meta.json', unit: 'src/content/posts/77' },
        ])
    })

    it('passes when the post bumps meta.json alongside the locale file', () => {
        write('src/content/posts/77/meta.json', JSON.stringify({ ...metadata, updatedDate: '2026-09-11' }))
        git('add', '-A')
        expect(staged(['src/content/posts/77/fi.mdx', 'src/content/posts/77/meta.json'])).toEqual([])
    })

    it('accepts a second edit on a day the page was already dated', () => {
        write('src/pages/fi/samapaiva/index.mdx', page('2026-09-11', 'Ensimmäinen'))
        commit('same-day seed')
        write('src/pages/fi/samapaiva/index.mdx', page('2026-09-11', 'Toinen muokkaus'))
        git('add', '-A')
        expect(staged(['src/pages/fi/samapaiva/index.mdx'])).toEqual([])
    })

    it('still flags a stale date that merely is not today', () => {
        write('src/pages/fi/vanha/index.mdx', page('2026-01-01', 'Ensin'))
        commit('stale seed')
        write('src/pages/fi/vanha/index.mdx', page('2026-01-01', 'Muutettu'))
        git('add', '-A')
        expect(staged(['src/pages/fi/vanha/index.mdx'])).toEqual([
            { field: 'src/pages/fi/vanha/index.mdx', unit: 'src/pages/fi/vanha/index.mdx' },
        ])
    })

    it('flags a date moved backwards, which describes no fresh revision', () => {
        write('src/pages/fi/taakse/index.mdx', page('2026-05-05', 'Ensin'))
        commit('backwards seed')
        write('src/pages/fi/taakse/index.mdx', page('2026-01-01', 'Muutettu'))
        git('add', '-A')
        expect(staged(['src/pages/fi/taakse/index.mdx'])).toEqual([
            { field: 'src/pages/fi/taakse/index.mdx', unit: 'src/pages/fi/taakse/index.mdx' },
        ])
    })

    it('ignores a newly added page, which sets its dates at creation', () => {
        write('src/pages/fi/uusi/index.mdx', page('2026-09-11', 'Uusi'))
        git('add', '-A')
        expect(staged(['src/pages/fi/uusi/index.mdx'])).toEqual([])
    })

    it('requires the finance pages to bump when only the data module changed', () => {
        const module = 'src/content/campaignFinance.ts'
        write(module, 'export const campaignFinance = { spent: 1 }\n')
        for (const financePage of FINANCE_PAGES) write(financePage, page('2026-01-01', 'Rahoitus'))
        commit('finance seed')

        write(module, 'export const campaignFinance = { spent: 2 }\n')
        git('add', '-A')
        expect(staged([module])).toEqual(FINANCE_PAGES.map((p) => ({ field: p, unit: p })))

        for (const financePage of FINANCE_PAGES) write(financePage, page('2026-09-11', 'Rahoitus'))
        git('add', '-A')
        expect(staged([module, ...FINANCE_PAGES])).toEqual([])
    })

    it('requires the finance pages to bump when only the figures file changed', () => {
        write(FIGURES_PATH, '{ "asOf": "2026-01-01" }\n')
        for (const financePage of FINANCE_PAGES) write(financePage, page('2026-01-01', 'Rahoitus'))
        commit('figures seed')

        write(FIGURES_PATH, '{ "asOf": "2026-01-02" }\n')
        git('add', '-A')
        expect(staged([FIGURES_PATH])).toEqual(FINANCE_PAGES.map((p) => ({ field: p, unit: p })))
    })

    it('requires the pledges pages to bump when only the pledges file changed', () => {
        write(PLEDGES_PATH, '[{"locales":{"fi":{"answer":"No"}}}]\n')
        for (const pledgePage of PLEDGE_PAGES) write(pledgePage, page('2026-01-01', 'Sitoumukset'))
        commit('pledges seed')

        write(PLEDGES_PATH, '[{"locales":{"fi":{"answer":"Yes"}}}]\n')
        git('add', '-A')
        expect(staged([PLEDGES_PATH])).toEqual(PLEDGE_PAGES.map((p) => ({ field: p, unit: p })))

        for (const pledgePage of PLEDGE_PAGES) write(pledgePage, page('2026-09-11', 'Sitoumukset'))
        git('add', '-A')
        expect(staged([PLEDGES_PATH, ...PLEDGE_PAGES])).toEqual([])
    })

    it.each([BOOKS_PATH, GAMES_PATH, TOP_LISTS_PATH])(
        'requires the game pages to bump when only %s changed',
        (data) => {
            write(data, '[{"rating":4,"title":"Game"}]\n')
            for (const gamePage of GAME_PAGES) write(gamePage, page('2026-01-01', 'Laurista'))
            commit('games seed')

            write(data, '[{"rating":5,"title":"Game"}]\n')
            git('add', '-A')
            expect(staged([data])).toEqual(GAME_PAGES.map((p) => ({ field: p, unit: p })))

            for (const gamePage of GAME_PAGES) write(gamePage, page('2026-09-11', 'Laurista'))
            git('add', '-A')
            expect(staged([data, ...GAME_PAGES])).toEqual([])
        }
    )

    it.each(Object.entries(CV_PAGES))(
        'requires only the CV page of %s to bump when that file changed',
        (data, cvPage) => {
            write(data, 'export const degrees = []\n')
            write(cvPage, page('2026-01-01', 'CV'))
            commit('cv seed')

            write(data, 'export const degrees = [1]\n')
            git('add', '-A')
            expect(staged([data])).toEqual([{ field: cvPage, unit: cvPage }])

            write(cvPage, page('2026-09-11', 'CV'))
            git('add', '-A')
            expect(staged([data, cvPage])).toEqual([])
        }
    )

    it('exempts only the marked edit and accepts a later shared date bump for another edit', () => {
        const exempt = 'src/pages/fi/typography/index.mdx'
        const field = 'src/content/newsletters/1/meta.json'
        const locale = 'src/content/newsletters/1/sv.mdx'
        write(exempt, page('2026-01-01', 'Text'))
        write(field, '{"updatedDate":"2026-01-01"}')
        write(locale, 'Original')
        commit('seed pages')
        const base = head()

        const message = 'adjust punctuation\n\n[skip-updated-date]'
        write(exempt, page('2026-01-01', 'Text.'))
        write('.git/message', message)
        git('add', exempt)
        expect(check('--message', '.git/message').status).toBe(0)
        commit(message)

        write(locale, 'Revision')
        git('add', locale)
        expect(check().status).toBe(1)
        commit('revise translation')
        const result = check('--base', base)
        expect(result.status).toBe(1)
        expect(result.stderr).toContain(field)
        expect(result.stderr).not.toContain(exempt)

        write(field, '{"updatedDate":"2026-01-02"}')
        commit('bump the shared date')
        expect(check('--base', base).status).toBe(0)
    })

    it('distinguishes reordering from a later unmarked edit to the same metadata', () => {
        const field = 'src/content/posts/78/meta.json'
        write(field, '{"updatedDate":"2026-01-01","authors":[{"name":"A","role":"writer"}]}')
        commit('seed author')
        const base = head()
        write(field, '{"updatedDate":"2026-01-01","authors":[{"name":"A.","role":"writer"}]}')
        commit('punctuation [skip-updated-date]')
        write(field, '{"authors":[{"role":"writer","name":"A."}],"updatedDate":"2026-01-01"}')
        commit('reorder keys')
        const tip = head()
        // Actions checks out a merge commit, not the PR tip.
        git('switch', '-q', '--detach', base)
        git('merge', '--no-ff', '-qm', 'Merge PR', tip)
        expect(check('--base', base).status).toBe(0)

        write(field, '{"authors":[{"role":"editor","name":"A."}],"updatedDate":"2026-01-01"}')
        commit('correct role')
        const result = check('--base', base)
        expect(result.status).toBe(1)
        expect(result.stderr).toContain(field)
    })

    it('checks an existing page replaced across commits, but ignores a fully reverted edit', () => {
        const replaced = 'src/pages/fi/replaced/index.mdx'
        const reverted = 'src/pages/fi/reverted/index.mdx'
        const original = page('2026-01-01', 'Original')
        write(replaced, original)
        write(reverted, original)
        commit('seed pages')
        const base = head()
        write(replaced, page('2026-01-01', 'Original.'))
        commit('punctuation [skip-updated-date]')
        git('rm', '-q', replaced)
        write(reverted, page('2026-01-01', 'Temporary'))
        commit('remove old page and edit another')
        write(replaced, page('2026-01-01', 'Replacement'))
        write(reverted, original)
        commit('replace page and undo the other edit')

        const result = check('--base', base)
        expect(result.status).toBe(1)
        expect(result.stderr).toContain(replaced)
        expect(result.stderr).not.toContain(reverted)
    })

    it('does not let a later opt-out hide a change to the same data behind three pages', () => {
        for (const path of FINANCE_PAGES) write(path, page('2026-01-01', 'Finance'))
        write(FIGURES_PATH, '{"raised":{"own":{"banked":1}}}')
        commit('seed figures')
        const base = head()
        write(FIGURES_PATH, '{"raised":{"own":{"banked":2}}}')
        commit('revise figures')
        write(FIGURES_PATH, '{"raised":{"own":{"banked":2}},"asOf":"2026-01-02"}')
        commit('update timestamp [skip-updated-date]')

        const result = check('--base', base)
        expect(result.status).toBe(1)
        for (const path of FINANCE_PAGES) expect(result.stderr).toContain(path)
    })
})

describe('unitsOf', () => {
    it('maps the campaign finance module to the three finance pages', () => {
        expect(unitsOf('src/content/campaignFinance.ts')).toEqual(FINANCE_PAGES.map((p) => ({ field: p, unit: p })))
    })

    it('wraps unitOf for every other file', () => {
        expect(unitsOf('src/pages/fi/yhteystiedot/index.mdx')).toEqual([unitOf('src/pages/fi/yhteystiedot/index.mdx')])
        expect(unitsOf('README.md')).toEqual([])
    })
})

describe('today', () => {
    it('formats the date the way the frontmatter does', () => {
        expect(today(new Date('2026-09-01T09:00:00Z'))).toBe('2026-09-01')
        expect(today(new Date('2026-12-31T09:00:00Z'))).toBe('2026-12-31')
    })

    /* 22:30 UTC is 01:30 in Helsinki (EEST): the author has already written tomorrow's date. */
    it('reads the Helsinki calendar, not the UTC clock CI runs on', () => {
        expect(today(new Date('2026-09-30T22:30:00Z'))).toBe('2026-10-01')
    })
})
