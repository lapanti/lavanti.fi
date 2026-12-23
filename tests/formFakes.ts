import type { D1Like, D1Statement, FetchLike } from '../src/lib/formHandling'

import { globSync, readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { onTestFinished, vi } from 'vitest'

/** The Pages entry points use global fetch and the current time. Run their SQL on a fresh local schema. */
export const localPages = (fetchFn: FetchLike, now: Date) => {
    const sql = new DatabaseSync(':memory:')
    onTestFinished(() => {
        vi.unstubAllGlobals()
        vi.useRealTimers()
        sql.close()
    })
    vi.stubGlobal('fetch', fetchFn)
    vi.useFakeTimers({ now, toFake: ['Date'] })
    for (const file of globSync('migrations/*.sql').sort()) sql.exec(readFileSync(file, 'utf8'))

    const db: D1Like = {
        prepare(query) {
            const statement = sql.prepare(query)
            const bind = (...args: SQLInputValue[]): D1Statement => ({
                all: async <T>() => ({ results: statement.all(...args) as T[] }),
                bind,
                first: async <T>() => (statement.get(...args) ?? null) as null | T,
                run: async () => ({ meta: statement.run(...args) }),
            })

            return bind()
        },
    }

    return { db, sql }
}

interface Call {
    args: unknown[]
    sql: string
}

/**
 * Records every statement run; `results` maps a SQL fragment to the rows `all()`/`first()` return
 * (`''` matches every statement). With `fail`, `run()` throws as if the database were down.
 */
export const fakeDb = (results: Record<string, unknown[]> = {}, fail = false) => {
    const calls: Call[] = []
    const db: D1Like = {
        prepare(sql: string) {
            const call: Call = { args: [], sql }
            // Longest matching fragment wins, so a GROUP BY query isn't caught by its plain COUNT prefix.
            const rowsFor = () =>
                Object.entries(results)
                    .filter(([frag]) => sql.includes(frag))
                    .sort(([a], [b]) => b.length - a.length)[0]?.[1] ?? []
            const stmt: D1Statement = {
                all: async <T>() => ({ results: rowsFor() as T[] }),
                bind(...values: unknown[]) {
                    call.args = values

                    return stmt
                },
                first: async <T>() => (rowsFor()[0] ?? null) as null | T,
                run: async () => {
                    if (fail) throw new Error('db down')
                    calls.push(call)
                },
            }

            return stmt
        },
    }

    return { calls, db }
}

/** A Turnstile siteverify stub answering `success` for `hostname`. */
export const turnstile =
    (success: boolean, hostname = 'lavanti.fi') =>
    async () =>
        new Response(JSON.stringify({ hostname, success }))
