import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { checksProblem, prMerge, REQUIRED_CHECKS, run } from './pr-merge.mjs'

const SHA = 'a'.repeat(40)
const PARENT = 'b'.repeat(40)
const PUSH = `git push origin ${SHA}:refs/heads/main`
const COMMITS = `git rev-list origin/main..${SHA}`
const BEHIND = `git rev-list --count ${SHA}..origin/main`
const check = (name, conclusion = 'SUCCESS') => ({ name, status: 'COMPLETED', conclusion })
const GREEN = [...REQUIRED_CHECKS.map((name) => check(name)), check('E2E production axe', 'SKIPPED')]

function fail() {
    throw new Error('exit 1')
}

/** A mergeable PR; `pr` overrides its fields, `table` maps a command to its output or a function. */
function fake({ pr = {}, table = {}, verified = [SHA, PARENT] } = {}) {
    const calls = []
    const answers = {
        'gh pr view 7 --json state': JSON.stringify({ state: 'MERGED' }),
        'git rev-parse origin/feat/x': `${SHA}\n`,
        [COMMITS]: `${SHA}\n${PARENT}\n`,
        [BEHIND]: '0\n',
        ...table,
    }
    const view = {
        state: 'OPEN',
        isDraft: false,
        isCrossRepository: false,
        baseRefName: 'main',
        headRefName: 'feat/x',
        headRefOid: SHA,
        statusCheckRollup: GREEN,
        ...pr,
    }
    const exec = (cmd, args) => {
        const key = [cmd, ...args].join(' ')
        calls.push(key)
        if (key.startsWith('gh pr view 7 --json state,')) return JSON.stringify(view)
        if (key.startsWith('gh api ')) return `${verified.join('\n')}\n`
        const answer = answers[key] ?? ''
        return typeof answer === 'function' ? answer() : answer
    }
    return { exec, pushes: () => calls.filter((c) => c.startsWith('git push')) }
}

const go = (f, opts = {}) => prMerge(7, { exec: f.exec, log: () => {}, wait: () => {}, ...opts })

function expectRefused(over, reason) {
    const f = fake(over)
    expect(() => go(f)).toThrow(reason)
    expect(f.pushes()).toEqual([])
}

describe('prMerge', () => {
    it("pushes the PR's exact head to main, without force", () => {
        const f = fake()
        expect(go(f)).toEqual({ merged: true, sha: SHA })
        expect(f.pushes()).toEqual([PUSH])
    })

    it('never pushes on a dry run', () => {
        const f = fake()
        expect(go(f, { dryRun: true }).merged).toBe(false)
        expect(f.pushes()).toEqual([])
    })

    it.each([
        [{ state: 'MERGED' }, /is MERGED/],
        [{ isDraft: true }, /draft/],
        [{ isCrossRepository: true }, /fork/],
        [{ baseRefName: 'feat/y' }, /based on feat\/y/],
    ])('refuses a PR with %o', (pr, reason) => {
        expectRefused({ pr }, reason)
    })

    it('refuses a head that is not a clean fast-forward of main', () => {
        expectRefused({ table: { 'git rev-parse origin/feat/x': PARENT } }, /not caught up/)
        expectRefused({ table: { [COMMITS]: '' } }, /already on main/)
        expectRefused({ table: { [BEHIND]: '2\n' } }, /behind main/)
        expectRefused({ table: { [`git rev-list --merges origin/main..${SHA}`]: PARENT } }, /merge commit/)
    })

    it('refuses commits that GitHub does not show as verified, by name', () => {
        expectRefused({ verified: [SHA] }, /signature on bbbbbbbbb:/)
        expectRefused({ verified: [] }, /signature on aaaaaaaaa, bbbbbbbbb:/)
    })

    it('refuses red checks', () => {
        expectRefused({ pr: { statusCheckRollup: [...GREEN, check('Lint', 'FAILURE')] } }, /Lint FAILURE/)
    })

    it('reports a rejected push', () => {
        expect(() => go(fake({ table: { [PUSH]: fail } }))).toThrow(/push rejected/)
    })

    it.each([[JSON.stringify({ state: 'OPEN' })], [fail]])(
        'warns, but does not fail, when GitHub does not show the merge',
        (answer) => {
            const lines = []
            const f = fake({ table: { 'gh pr view 7 --json state': answer } })
            expect(go(f, { log: (line) => lines.push(line) }).merged).toBe(true)
            expect(lines.at(-1)).toMatch(/not show PR #7 as merged/)
        }
    )
})

describe('checksProblem', () => {
    it('accepts green checks and ignores skipped ones', () => {
        expect(checksProblem(GREEN)).toBeNull()
    })

    it.each(REQUIRED_CHECKS)('needs %s to have run', (name) => {
        const rest = GREEN.filter((c) => c.name !== name)
        expect(checksProblem(rest)).toBe(`checks have not run: ${name}`)
        expect(checksProblem([...rest, check(name, 'SKIPPED')])).toBe(`checks have not run: ${name}`)
    })

    it('refuses when no checks exist', () => {
        expect(checksProblem([])).toMatch(/have not run/)
        expect(checksProblem(null)).toMatch(/have not run/)
    })

    it('refuses while anything is running or red, commit statuses included', () => {
        expect(checksProblem([...GREEN, { name: 'Lint', status: 'IN_PROGRESS', conclusion: null }])).toMatch(
            /Lint IN_PROGRESS/
        )
        expect(checksProblem([...GREEN, { context: 'pages', state: 'PENDING' }])).toMatch(/pages PENDING/)
        expect(checksProblem([...GREEN, { context: 'pages', state: 'SUCCESS' }])).toBeNull()
    })

    it('names jobs that exist in the pipeline', () => {
        const workflow = readFileSync(new URL('../.github/workflows/main.yml', import.meta.url), 'utf8')
        const jobs = [...workflow.matchAll(/^ {4}name: (.+)$/gm)].map((m) => m[1])
        expect(jobs).toEqual(expect.arrayContaining(REQUIRED_CHECKS))
    })
})

describe('run', () => {
    const quiet = { log: () => {}, err: () => {}, wait: () => {} }

    it.each([[[]], [['x']], [['7', '8']], [['7', '--force']]])('rejects the arguments %o', (argv) => {
        const f = fake()
        expect(run(argv, { ...quiet, exec: f.exec })).toBe(2)
        expect(f.pushes()).toEqual([])
    })

    it('exits 0 on a merge and 1 on a refusal', () => {
        expect(run(['7'], { ...quiet, exec: fake().exec })).toBe(0)
        expect(run(['7'], { ...quiet, exec: fake({ pr: { isDraft: true } }).exec })).toBe(1)
    })
})
