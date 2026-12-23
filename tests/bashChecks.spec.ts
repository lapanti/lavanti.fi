import { spawnSync } from 'node:child_process'
import { expect, it } from 'vitest'

// Runs the node:test suite under Vitest so subprocess coverage reaches scripts/checks/mdx-file.mjs.
it('passes the node:test cases for the MDX validators', { timeout: 60_000 }, () => {
    const { status, stderr, stdout } = spawnSync('bash', ['scripts/checks/test-bash-checks.sh'], { encoding: 'utf8' })

    expect(status, stdout + stderr).toBe(0)
})
