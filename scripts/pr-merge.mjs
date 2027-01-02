#!/usr/bin/env node
// pr-merge — merge a reviewed pull request by fast-forwarding main to its head
// commit. `gh pr merge --rebase` recreates every commit on GitHub, even when the
// branch already sits on the newest main, and so drops the signatures. A
// fast-forward keeps the commits, their SHAs and their signatures. GitHub marks
// the PR merged once its head commit is on main.
//
//   node scripts/pr-merge.mjs <n> [--dry-run]
//
// The push happens only when every check passes, in this order:
//   1. the PR is open, not a draft, from this repo and based on main
//   2. its head is a fast-forward of origin/main, with no merge commits
//   3. GitHub shows every commit as verified (covers Renovate's and API-signed
//      commits, whose keys are not in the local keyring)
//   4. every job in REQUIRED_CHECKS passed on that head, and nothing else is
//      red or running
// The push is never forced: if main moved in between, the remote rejects it.
//
// Exit 0 = merged, or the dry run passed; 1 = refused, with the reason; 2 = usage.

import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

class Stop extends Error {}

function stop(message) {
    throw new Stop(message)
}

const REBASE =
    '`git fetch origin && git rebase origin/main && git push --force-with-lease`, wait for the checks, then run this again'
const FIELDS = 'state,isDraft,isCrossRepository,baseRefName,headRefName,headRefOid,statusCheckRollup'

// Job names in .github/workflows/main.yml. `Deploy` covers the build, the static
// checks and the unit tests; the others start only after the preview is up, so a
// green `Deploy` alone does not mean that they have run.
export const REQUIRED_CHECKS = [
    'Deploy',
    'E2E snapshots',
    'E2E screenshots',
    'E2E axe',
    'E2E siteimprove',
    'E2E other',
    'E2E horizontal scroll',
    'Lighthouse',
]

/** checksProblem(rollup) -> why the checks do not allow a merge, or null. */
export function checksProblem(rollup) {
    // A commit status has `context` + `state` instead of a check run's fields.
    const ran = (rollup ?? [])
        .map((c) =>
            c.context
                ? { name: c.context, result: c.state }
                : { name: c.name, result: c.status === 'COMPLETED' ? c.conclusion : c.status }
        )
        .filter((c) => c.result !== 'SKIPPED' && c.result !== 'NEUTRAL')
    const bad = ran.filter((c) => c.result !== 'SUCCESS')
    if (bad.length) return `checks not green: ${bad.map((c) => `${c.name} ${c.result}`).join(', ')}`
    const missing = REQUIRED_CHECKS.filter((name) => !ran.some((c) => c.name === name))
    if (missing.length) return `checks have not run: ${missing.join(', ')}`
    return null
}

function pause() {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000)
}

/**
 * prMerge(n, { exec, dryRun, log, wait }) -> { merged, sha }
 * exec(cmd, args) -> stdout string, throws on a non-zero exit.
 * wait() pauses between reads of the PR's state after the push.
 * Throws Stop with the reason when a check fails.
 */
export function prMerge(n, { exec, dryRun = false, log = console.log, wait = pause }) {
    const git = (...args) => exec('git', args).trim()
    const view = (fields) => JSON.parse(exec('gh', ['pr', 'view', String(n), '--json', fields]))

    const pr = view(FIELDS)
    const { headRefOid: sha, headRefName: branch } = pr
    if (pr.state !== 'OPEN') stop(`the PR is ${pr.state}.`)
    if (pr.isDraft) stop('the PR is a draft: it is marked ready only after human review.')
    if (pr.isCrossRepository) stop('the PR comes from a fork.')
    if (pr.baseRefName !== 'main') stop(`the PR is based on ${pr.baseRefName}, not main: merge the PR below it first.`)

    git(
        'fetch',
        'origin',
        '+refs/heads/main:refs/remotes/origin/main',
        `+refs/heads/${branch}:refs/remotes/origin/${branch}`
    )
    if (git('rev-parse', `origin/${branch}`) !== sha)
        stop(`GitHub has not caught up with the last push to ${branch}: run this again.`)
    const commits = git('rev-list', `origin/main..${sha}`).split('\n').filter(Boolean)
    if (!commits.length) stop('nothing to merge: the head is already on main.')
    if (git('rev-list', '--count', `${sha}..origin/main`) !== '0') stop(`${branch} is behind main: ${REBASE}.`)
    if (git('rev-list', '--merges', `origin/main..${sha}`)) stop(`${branch} has a merge commit: ${REBASE}.`)

    const verified = exec('gh', [
        'api',
        '--paginate',
        `repos/{owner}/{repo}/pulls/${n}/commits?per_page=100`,
        '--jq',
        '.[] | select(.commit.verification.verified) | .sha',
    ]).split('\n')
    const unsigned = commits.filter((c) => !verified.includes(c)).map((c) => c.slice(0, 9))
    if (unsigned.length)
        stop(
            `GitHub shows no valid signature on ${unsigned.join(', ')}: \`git rebase --force-rebase origin/main && git push --force-with-lease\` signs them again.`
        )

    const problem = checksProblem(pr.statusCheckRollup)
    if (problem) stop(`${problem}. Wait with \`gh pr checks ${n} --watch\`.`)

    const what = `${commits.length} signed commit(s) from ${branch}`
    if (dryRun) {
        log(`pr-merge: dry run, main would fast-forward to ${sha.slice(0, 9)} (${what})`)
        return { merged: false, sha }
    }
    try {
        git('push', 'origin', `${sha}:refs/heads/main`)
    } catch (e) {
        stop(`push rejected: ${(e.stderr || e.message).trim()}\nIf main moved: ${REBASE}.`)
    }
    log(`pr-merge: main fast-forwarded to ${sha.slice(0, 9)} (${what})`)

    // The branch is not deleted here: a branch deleted before GitHub sees the
    // merge closes the PR as unmerged.
    for (let i = 0; i < 10; i++) {
        let state
        try {
            state = view('state').state
        } catch (e) {
            // The push is done: a failed read must not look like a failed merge.
            log(`pr-merge: could not read the PR's state: ${e.message}`)
        }
        if (state === 'MERGED') {
            log(`pr-merge: GitHub shows PR #${n} as merged`)
            return { merged: true, sha }
        }
        wait()
    }
    log(
        `pr-merge: main has the commits, but GitHub does not show PR #${n} as merged; check it before deleting ${branch}`
    )
    return { merged: true, sha }
}

const USAGE = 'usage: pr-merge.mjs <n> [--dry-run]'

function execCommand(cmd, args) {
    return execFileSync(cmd, args, {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
    })
}

export function run(argv = process.argv.slice(2), { exec = execCommand, log, err = console.error, wait } = {}) {
    const flags = argv.filter((a) => a.startsWith('--'))
    const [n, ...extra] = argv.filter((a) => !a.startsWith('--'))
    if (!/^\d+$/.test(n ?? '') || extra.length || flags.some((f) => f !== '--dry-run')) {
        err(USAGE)
        return 2
    }
    try {
        prMerge(n, { exec, dryRun: flags.includes('--dry-run'), log, wait })
        return 0
    } catch (e) {
        if (!(e instanceof Stop)) throw e
        err(`pr-merge: PR #${n}: ${e.message}`)
        return 1
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exit(run())
}
